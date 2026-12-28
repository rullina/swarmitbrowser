"""Local receiver for profiles, usage snapshots, chat status, and site credentials."""
from __future__ import annotations

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import hashlib
import json
import os
import shutil
import tempfile
import re
import secrets
import sqlite3
import time
from urllib.parse import urlsplit

import identity
import extension_health
# @full-only
import monitor
# @end-full
from app_paths import APP_DIR
import characters
import vault
from chat_state import PRIORITY

PORT = 38746
# @full-only
USAGE_PAGE = "https://chatgpt.com/codex/settings/usage"
# @end-full
GITHUB_PAGE = "https://github.com/"
TEMPLATE = APP_DIR / "extension"
EXT_ASSETS = (
              # @full-only
              "watch.js", "parse.js", "chat_status.js",
              # @end-full
              "worker.js", "badge.js", "popup.html", "language.js", "panel.js", "sidepanel.html",
              "newtab.html", "newtab.js", "ext.css", "site_credentials.js")


LOGIN_ROUTES = {
    "github.com": ("/login", "/sessions/two-factor"),
    "chatgpt.com": ("/auth/login",),
    "auth.openai.com": (
        "/log-in", "/login", "/u/login", "/mfa", "/mfa-challenge",
        "/mfa-verify", "/mfa-otp-challenge", "/u/mfa", "/u/mfa-otp-challenge",
    ),
}
CHATGPT_VAULT_SITES = ("chatgpt.com", "chat.openai.com", "auth.openai.com", "openai.com")


def login_page(url):
    if not isinstance(url, str) or not url:
        return False
    parts = urlsplit(url)
    return parts.scheme == "https" and any(
        parts.path == start or parts.path.startswith(start + "/")
        for start in LOGIN_ROUTES.get(parts.netloc, ())
    )


def profile_extensions(folder: Path) -> list[str]:
    """Mirror enabled, installed MV3 packages from this profile's Default directory."""
    default = folder / "Default"
    if default.resolve() != folder.resolve() / "Default":
        return []
    settings = {}
    for filename in ("Preferences", "Secure Preferences"):
        path = default / filename
        if not path.is_file() or path.is_symlink():
            continue
        data = json.loads(path.read_text(encoding="utf-8"))
        settings.update(data.get("extensions", {}).get("settings", {}))
    paths = []
    for key, entry in settings.items():
        if not re.fullmatch("[a-p]{32}", key) or not isinstance(entry, dict):
            continue
        if entry.get("location") != 1 or entry.get("state", 1) != 1 or entry.get("disable_reasons"):
            continue
        relative = Path(entry.get("path") or "")
        if len(relative.parts) != 2 or relative.parts[0] != key or not re.fullmatch(r"[0-9._]+", relative.name):
            continue
        package = default / "Extensions" / relative
        manifest = package / "manifest.json"
        if not manifest.is_file() or manifest.resolve() != folder.resolve() / "Default" / "Extensions" / relative / "manifest.json":
            continue
        try:
            meta = json.loads(manifest.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        if meta.get("manifest_version") == 3 and "theme" not in meta:
            paths.append(str(package.resolve()))
    return paths


def extension_origin(target: Path) -> str:
    """Chromium crx_file::GenerateIdForPath for unpacked extensions without a key."""
    path = str(target.resolve())
    if os.name == "nt":
        if path[1:2] == ":":
            path = path[0].upper() + path[1:]
        raw = path.encode("utf-16-le")
    else:
        raw = os.fsencode(path)
    digits = hashlib.sha256(raw).hexdigest()[:32]
    return "chrome-extension://" + digits.translate(str.maketrans("0123456789abcdef", "abcdefghijklmnop"))


def initialize(c):
    c.execute("""CREATE TABLE IF NOT EXISTS readings (
        uid TEXT PRIMARY KEY, five INTEGER, week INTEGER, stamp INTEGER, source TEXT,
        binding TEXT UNIQUE, reload INTEGER DEFAULT 0)""")

    columns = {row["name"] for row in c.execute("PRAGMA table_info(readings)")}
    for name, kind in (("origin", "TEXT"), ("disabled", "INTEGER DEFAULT 0")):
        if name not in columns:
            c.execute(f"ALTER TABLE readings ADD COLUMN {name} {kind}")
            if name == "disabled":
                # A legacy manual reading with no link must not opt in implicitly.
                c.execute("UPDATE readings SET disabled=1 WHERE binding IS NULL")


def readings(c):
    return {x["uid"]: dict(x) for x in c.execute("""SELECT uid, five, week, stamp, source,
                  binding IS NOT NULL AND origin IS NOT NULL AS linked, reload, disabled FROM readings""")}


def validate(obj):
    for key in ("five", "week"):
        x = obj.get(key)
        if x is not None and (type(x) is not int or not 0 <= x <= 100):
            raise ValueError("Invalid percentage")
    return obj.get("five"), obj.get("week")


def _binding_profile(c, binding, origin, *, github_login=False):
    if not isinstance(binding, str) or not re.fullmatch("[0-9a-f]{64}", binding):
        raise ValueError()
    r = c.execute("""SELECT p.id, p.name, p.number, p.character, p.color, p.mascot, p.sub_date, r.reload, b.label AS proxy_label
                     FROM readings r
                     JOIN profiles p ON r.uid = p.id
                     LEFT JOIN proxy_book b ON p.proxy = b.address
                     WHERE r.binding=? AND r.origin=? AND (p.archived=0 OR (p.github_template=1 AND ?))""",
                  (binding, origin, github_login)).fetchone()
    if not r:
        raise ValueError()
    return r


def _identity(row):
    m = identity.mascot_info(row["mascot"])
    col = identity.character_color(row["character"], row["color"])
    return {
        "number": row["number"] or 0, "name": row["name"],
        "character": row["character"], "badge": characters.code(row),
        "color": col["hex"], "bg": col["bg"], "fg": col["fg"],
        "mascot": m["id"], "portrait": m["id"] in characters.FILES, "mascot_name": m["name"], "emoji": m["emoji"],
        "sub_date": row["sub_date"] or "", "proxy_label": row["proxy_label"] or "",
    }


def _target(store, uid):
    target = store.root / "usage-addon" / uid
    if target.resolve() != store.root.resolve() / "usage-addon" / uid or target.is_symlink():
        raise OSError("Проверьте папку расширения.")
    return target


def write_extension_files(target: Path, row, code: str) -> None:
    target.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    m = identity.mascot_info(row["mascot"])
    col = identity.character_color(row["character"], row["color"])
    prefix = row["character"][:1] + " · "

    files = {}
    for f in EXT_ASSETS:
        src = TEMPLATE / f
        files[f] = src.read_text("utf8")

    manifest = json.loads((TEMPLATE / "manifest.json").read_text("utf8"))
    # @full-only
    # Chromium сохраняет старый обработчик при обновлении распакованного расширения на месте.
    if "webNavigation" in manifest.get("permissions",[]) and not row["github_template"]:
        manifest["version"] = "2.3.0"
        entry = "worker-research-v1.js"
        files[entry] = files["worker.js"]
        manifest["background"]["service_worker"] = entry
    # @end-full
    manifest["name"] = f"SwarmIt Browser · {prefix}{m['emoji']} {row['name'][:30].replace('_', ' ')}"
    if row["github_template"]:
        manifest["content_scripts"] = [{"matches": ["https://github.com/*"], "run_at": "document_idle",
                                         "js": ["login_routes.js", "site_credentials.js"]}]
    files["manifest.json"] = json.dumps(manifest, ensure_ascii=False, indent=2)
    files["login_routes.js"] = "const POLKA_LOGIN_ROUTES = " + json.dumps(LOGIN_ROUTES) + ";\n"
    files["local.js"] = "const LOCAL_BINDING = " + json.dumps(code) + ";\n"

    files["identity.js"] = "const POLKA_PROFILE = " + json.dumps(_identity(row), ensure_ascii=False) + ";\n"
    # Prepare a complete generation on the same volume before touching the destination.
    staging = Path(tempfile.mkdtemp(prefix=".prepare-", dir=target.parent))
    try:
        for name, text in files.items():
            (staging / name).write_text(text, encoding="utf8")
        ui = TEMPLATE.parent / "ui"
        shutil.copyfile(ui / "faces.js", staging / "faces.js")
        # @full-only
        for script in ("prompts.js", "observe.js"):
            shutil.copyfile(TEMPLATE.parent / "desk" / script, staging / script)
        # @end-full
        face = m["id"]
        if face in characters.FILES:
            sizes = characters.FILES[face]
            def photo(requested):
                return ui / "avatars" / (requested if requested in sizes else sizes[0]) / (face+".png")
            shutil.copyfile(photo("256px"), staging / ("face-"+face+".png"))
            for size, source in ((16,"32px"), (48,"64px"), (128,"256px")):
                shutil.copyfile(photo(source), staging / f"icon{size}.png")
        else:
            atlas = ui / "faces-1.png"
            existing = target / atlas.name
            if not existing.is_file() or existing.stat().st_size != atlas.stat().st_size:
                shutil.copyfile(atlas, staging / atlas.name)
            for size in (16, 48, 128):
                (staging / f"icon{size}.png").write_bytes(identity.make_badge_png(col["hex"], size))
        if not target.exists():
            staging.rename(target)
            return
        # Keep the absolute location stable. Manifest published last, per-file atomic refresh.
        for item in sorted(staging.iterdir(), key=lambda p: p.name == "manifest.json"):
            item.replace(target / item.name)
    finally:
        if staging.is_dir():
            shutil.rmtree(staging)


def sync_extension_if_exists(store, uid: str) -> bool:
    """Serialize with setup/off. Never remove the committed profile on refresh failure."""
    try:
        with store.tx() as c:
            target = _target(store, uid)
            if not target.is_dir():
                return True
            row = c.execute("""SELECT p.*, b.label AS proxy_label, r.binding
                               FROM profiles p JOIN readings r ON r.uid=p.id
                               LEFT JOIN proxy_book b ON p.proxy=b.address
                               WHERE p.id=? AND p.archived=0 AND r.origin=? AND r.binding IS NOT NULL""",
                            (uid, extension_origin(target))).fetchone()
            if row:
                write_extension_files(target, row, row["binding"])
    except (OSError, sqlite3.Error, ValueError):
        return False
    return True


def prepare(store, c, uid, reload=False):
    target = _target(store, uid)
    row = c.execute("""SELECT p.*, b.label AS proxy_label FROM profiles p
                       LEFT JOIN proxy_book b ON p.proxy=b.address
                       WHERE p.id=? AND (p.archived=0 OR p.github_template=1)""", (uid,)).fetchone()
    if not row:
        raise ValueError("Профиль недоступен.")
    origin = extension_origin(target)
    current = c.execute("SELECT binding FROM readings WHERE uid=? AND origin=?", (uid, origin)).fetchone()
    code = current[0] if current and current[0] else secrets.token_hex(32)
    write_extension_files(target, row, code)
    c.execute("""INSERT INTO readings(uid,binding,origin,reload) VALUES(?,?,?,?)
                 ON CONFLICT(uid) DO UPDATE SET binding=excluded.binding, origin=excluded.origin,
                 reload=excluded.reload, disabled=0""", (uid, code, origin, int(reload)))
    # Chromium hashes the supplied path and can preserve Windows short names.
    return target.resolve()


def apply(store, payload, error):
    uid = payload.get("id")
    if not isinstance(uid, str) or not re.fullmatch("[0-9a-f]{32}", uid):
        raise error("Профиль не выбран.")
    action = payload["action"]
    with store.tx() as c:
        row = c.execute("""SELECT p.*, b.label AS proxy_label
                           FROM profiles p
                           LEFT JOIN proxy_book b ON p.proxy = b.address
                           WHERE p.id=? AND p.archived=0""", (uid,)).fetchone()
        if not row:
            raise error("Профиль недоступен.")
        c.execute("INSERT OR IGNORE INTO readings(uid) VALUES(?)", (uid,))
        if action == "usage_save":
            try:
                five, week = validate(payload)
            except ValueError:
                raise error("Введите целые проценты от 0 до 100.") from None
            stamp = int(time.time()) if five is not None or week is not None else None
            c.execute("UPDATE readings SET five=?,week=?,stamp=?,source='manual' WHERE uid=?",
                      (five, week, stamp, uid))
        elif action == "usage_off":
            c.execute("UPDATE readings SET binding=NULL,origin=NULL,reload=0,disabled=1 WHERE uid=?", (uid,))
        elif action == "usage_setup":
            if not store.receiver:
                raise error("Приём данных недоступен. Закройте второе окно SwarmIt Browser или используйте ручной ввод.")
            return {"path": str(prepare(store, c, uid, payload.get("reload") is True))}
    if action == "usage_off":
        store.chats.forget(uid)
        with store.contact_lock:
            store.last_contact.pop(uid, None)
            store.extension_health.pop(uid, None)
            # @full-only
            store.extension_observed.discard(uid)
            # @end-full
    return {}


def accept(store, data, origin):
    if not isinstance(data, dict) or set(data) != {"binding", "five", "week"}:
        raise ValueError()
    binding = data["binding"]
    if not isinstance(binding, str) or not re.fullmatch("[0-9a-f]{64}", binding):
        raise ValueError()
    five, week = validate(data)
    if five is None and week is None:
        raise ValueError()
    with store.tx() as c:
        r = _binding_profile(c, binding, origin)
        c.execute("UPDATE readings SET five=?, week=?, stamp=?, source='page' WHERE uid=?",
                  (five, week, int(time.time()), r["id"]))
        store.contact(r["id"])
        return {"reload": bool(r["reload"])}


def handle_profile(store, data, origin):
    if not isinstance(data, dict) or set(data) != {"binding"}:
        raise ValueError()
    with store.tx(write=False) as c:
        row = _binding_profile(c, data["binding"], origin, github_login=True)
        reading = {}
        # @full-only
        with store.contact_lock:
            observed = row["id"] in store.extension_observed
        item = monitor.view(monitor.snapshots(c), row["id"], {}, True, observed)
        reading = dict(five=item.get("short",{}).get("remaining"), week=item.get("week",{}).get("remaining"),
                       stamp=item["updatedAt"], status=item["message"])
        # @end-full
        store.contact(row["id"])
        return {**_identity(row), **reading}


def handle_health(store, data, origin):
    if not isinstance(data, dict):
        raise ValueError()
    with store.tx(write=False) as c:
        row = _binding_profile(c, data.get("binding"), origin, github_login=True)
        extension_health.report(store, row["id"], data)
    return {"ok": True}


# @full-only
def handle_web_limits(store, data, origin):
    if not isinstance(data, dict) or set(data) != {"binding", "sample"}:
        raise ValueError()
    with store.tx() as c:
        uid = _binding_profile(c, data["binding"], origin)["id"]
        monitor.observe(c, uid, "extension", data["sample"])
        store.contact(uid)
        with store.contact_lock:
            store.extension_observed.add(uid)
            store.extension_health[uid]["contentAt"] = int(time.time())
            store.refresh_requests.pop(uid, None)
    return {"ok": True}
# @end-full


def handle_chat_status(store, data, origin):
    if not isinstance(data, dict) or set(data) != {"binding", "state", "tab"}:
        raise ValueError()
    state, tab = data["state"], data["tab"]
    if state not in (*PRIORITY, "closed") or type(tab) is not int or not 0 <= tab < 2**31:
        raise ValueError()
    with store.tx(write=False) as c:
        row = _binding_profile(c, data["binding"], origin)
        if state != "closed":
            store.contact(row["id"])
        store.chats.update(row["id"], tab, state)
        # @full-only
        if state != "closed":
            with store.contact_lock:
                store.extension_health[row["id"]]["contentAt"] = int(time.time())
                if store.refresh_requests.get(row["id"],0) > time.monotonic():
                    return {"ok": True, "readNow": True}
        # @end-full
    return {"ok": True}


def handle_login_totp(store, data, origin):
    if not isinstance(data, dict) or set(data) != {"binding", "url"} or not login_page(data["url"]) or urlsplit(data["url"]).hostname == "github.com":
        raise ValueError()
    with store.tx(write=False) as c:
        profile = _binding_profile(c, data["binding"], origin)
        rows = c.execute("""SELECT totp_enc FROM credentials
                            WHERE uid=? AND site_key IN (?,?,?,?) AND length(totp_enc)>0
                            LIMIT 2""", (profile["id"], *CHATGPT_VAULT_SITES)).fetchall()
        if not rows:
            return {"status": "missing"}
        if len(rows) != 1:
            return {"status": "ambiguous"}
        code, remaining = vault.generate_totp(vault.decrypt_secret(rows[0]["totp_enc"]))
        return {"status": "ready", "code": code, "remaining": remaining}


def site_credential_url(raw):
    """Keep only the HTTPS origin and a recognized OpenAI sign-in path."""
    page = urlsplit(raw) if isinstance(raw, str) else urlsplit("")
    if (page.scheme != "https" or not page.hostname or page.port is not None
            or page.netloc not in (page.hostname, f"[{page.hostname}]")
            or any(ch in page.netloc for ch in "\\*")):
        raise ValueError()
    return f"https://{page.netloc}" + (page.path if login_page(raw) else "/")


def site_credentials(c, uid, data):
    if not isinstance(data, dict) or set(data) not in ({"url"}, {"url", "id", "field"}):
        raise ValueError()
    url = site_credential_url(data["url"])
    # Use the URL form so vault input shortcuts cannot alias a browser hostname.
    login = login_page(url)
    sites = CHATGPT_VAULT_SITES if login and urlsplit(url).hostname != "github.com" else (vault.normalize_site(url),)
    keys = ",".join("?" for _ in sites)
    params = (uid, *sites)
    if "id" not in data:
        rows = c.execute(f"""SELECT id, login, site, length(password_enc)>0 AS has_password, length(totp_enc)>0 AS has_totp
                            FROM credentials WHERE uid=? AND site_key IN ({keys})
                            ORDER BY id""", params)
        entries = []
        for row in rows:
            entry = dict(row, has_password=bool(row["has_password"]))
            if entry.pop("has_totp") and login:
                entry["has_totp"] = True
            entries.append(entry)
        return {"entries": entries}
    if type(data["id"]) is not int or not 0 < data["id"] < 2**63 or data.get("field") not in ("login", "password", "totp"):
        raise ValueError()
    row = c.execute(f"""SELECT login, password_enc, totp_enc FROM credentials
                       WHERE uid=? AND site_key IN ({keys}) AND id=?""", (*params, data["id"])).fetchone()
    if not row:
        raise ValueError()
    if data["field"] == "totp":
        if not login or not row["totp_enc"]:
            raise ValueError()
        now = int(time.time())
        code, remaining = vault.generate_totp(vault.decrypt_secret(row["totp_enc"]), when=now)
        return {"value": code, "expires": now + remaining}
    value = row["login"] if data["field"] == "login" else vault.decrypt_secret(row["password_enc"])
    if not value:
        raise ValueError()
    return {"value": value}


def handle_site_credentials(store, data, origin):
    if not isinstance(data, dict) or set(data) not in (
        {"binding", "url"}, {"binding", "url", "id", "field"}
    ):
        raise ValueError()
    with store.tx(write=False) as c:
        url = site_credential_url(data["url"])
        github = urlsplit(url).hostname == "github.com" and login_page(url)
        profile = _binding_profile(c, data["binding"], origin, github_login=github)
        scope = {key: data[key] for key in data if key != "binding"}
        return site_credentials(c, profile["id"], scope)


ROUTES = {"/profile": handle_profile, "/health": handle_health,
          # @full-only
          "/web_limits": handle_web_limits,
          "/snapshot": accept, "/chat_status": handle_chat_status,
          # @end-full
          "/login_totp": handle_login_totp, "/site_credentials": handle_site_credentials}


class ReceiverHandler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def setup(self):
        super().setup()
        self.connection.settimeout(5)

    def trusted_origin(self):
        origin = self.headers.get("Origin", "")
        if (self.path in ROUTES
                and self.headers.get_all("Host") == [f"127.0.0.1:{self.server.server_port}"]
                and self.headers.get_all("Origin") == [origin]
                and re.fullmatch("chrome-extension://[a-p]{32}", origin)):
            return origin
        return None

    def do_OPTIONS(self):
        origin = self.trusted_origin()
        if not origin or self.headers.get("Access-Control-Request-Method") != "POST":
            return self.send_error(403)
        try:
            with self.server.store.tx(write=False) as c:
                if not c.execute("""SELECT 1 FROM readings r JOIN profiles p ON r.uid=p.id
                                    WHERE r.origin=? AND r.binding IS NOT NULL AND
                                    (p.archived=0 OR (p.github_template=1 AND ?))""",
                                 (origin, self.path in ("/site_credentials", "/health", "/profile"))).fetchone():
                    return self.send_error(403)
        except sqlite3.Error:
            return self.send_error(503)
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", origin)
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "POST")
        self.send_header("Vary", "Origin")
        self.end_headers()

    def do_POST(self):
        try:
            if ("Transfer-Encoding" in self.headers or len(self.headers.get_all("Content-Length", [])) != 1
                    or len(self.headers.get_all("Content-Type", [])) != 1):
                raise ValueError()
            size = int(self.headers["Content-Length"])
            if not 0 < size < 1024:
                raise ValueError()
            # Windows can reset the connection before the client sees a 403
            # if a small POST body is still unread. Only parse trusted requests.
            raw = self.rfile.read(size)
            origin = self.trusted_origin()
            if len(raw) != size or not origin or self.headers.get_content_type() != "application/json":
                raise ValueError()
            handler = ROUTES[self.path]
            body = json.dumps(handler(self.server.store, json.loads(raw), origin), ensure_ascii=False).encode()
        except (ValueError, OSError, sqlite3.Error, RecursionError):
            self.send_error(403)
            return
        self.send_response(200)
        self.send_header("Access-Control-Allow-Origin", origin)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


class Receiver(ThreadingHTTPServer):
    allow_reuse_address = os.name != "nt"
    request_queue_size = 64

    def __init__(self, store, port=PORT):
        super().__init__(("127.0.0.1", port), ReceiverHandler)
        self.store = store
