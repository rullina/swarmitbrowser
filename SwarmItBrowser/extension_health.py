"""Transient extension evidence. A generated directory alone proves no installation."""
from __future__ import annotations
import time


def report(store, uid, data):
    if set(data) != {"binding","permissions","content","error"}:
        raise ValueError()
    if type(data["permissions"]) is not bool or type(data["content"]) is not bool:
        raise ValueError()
    if data["error"] not in ("", "receiver", "permission", "content"):
        raise ValueError()
    now = int(time.time())
    with store.contact_lock:
        state = store.extension_health.setdefault(uid, {})
        state.update(permissions=data["permissions"], workerAt=now)
        if data["content"]:
            state["contentAt"] = now
        if data["error"]:
            state.update(error=data["error"], errorAt=now)
    store.contact(uid)


def describe(store, item):
    uid, online = item["id"], item["extension_online"]
    with store.contact_lock:
        info = dict(store.extension_health.get(uid, {}))
    linked = bool(item["usage"].get("linked"))
    path = store.root / "usage-addon" / uid
    prepared = linked and (path / "manifest.json").is_file() and (path / "worker.js").is_file()
    # Chrome's command-line load and Web Store installs cannot be inferred from each other.
    info.update(prepared=prepared, connected=online, installed=True if online else None,
                loaded=True if online else None, enabled=True if online else None,
                worker=online, content=True if online and time.time()-info.get("contentAt",0)<=95 else None)
    if not store.receiver:
        info["problem"]="Приёмник недоступен. Закройте второй менеджер."
    elif item["usage"].get("disabled"):
        info["problem"]="Приём отключён в менеджере."
    elif linked and not prepared:
        info["problem"]="Повреждена папка расширения."
    elif "," in str(path) and item["auto_extension"]:
        info["problem"]="Автозагрузка не поддерживает запятую в пути."
    elif not online:
        info["problem"]="Нет недавнего сигнала от расширения."
    elif info.get("permissions") is False:
        info["problem"]="Проверьте разрешения расширения в браузере."
    return info
