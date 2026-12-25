"""Named proxy settings and a single, explicit HTTPS connectivity check."""
from contextlib import closing
import ipaddress
import os
from pathlib import Path
import shutil
import sqlite3
import subprocess
import threading
import time

from proxy_relay import ProxyRelays, adapters
import vault

IP_PAGE = "https://api64.ipify.org/"


def proxy_failure(outcome, code):
    reasons = {
        "407": "Прокси требует входа (HTTP 407). Проверьте логин и пароль.",
        "403": "Прокси запретил подключение (HTTP 403). Проверьте разрешённые IP и правила доступа.",
        "socks_auth": "Прокси SOCKS5 отклонил логин или пароль.",
        "socks_method": "Прокси SOCKS5 не принимает выбранный способ входа.",
        "socks_denied": "Правила SOCKS5 запрещают подключение. Проверьте разрешённые IP.",
        "dns": "Не найден адрес прокси. Проверьте DNS.",
        "tls": "Ошибка TLS при подключении к прокси.",
        "refused": "Соединение отклонено. Проверьте адрес и порт прокси.",
        "timeout": "Прокси не ответил вовремя.",
        "connection": "Нет соединения с прокси. Проверьте сетевой адаптер и настройки VPN.",
    }
    status = "auth" if code in ("407", "socks_auth", "socks_method") else "error"
    return dict(outcome, status=status, reason=reasons[code])


def connectivity(address):
    # Only called with a canonical URI from the local proxy book. The destination is fixed.
    curl = (str(Path(os.environ['SystemRoot']) / 'System32' / 'curl.exe')
            if os.name == 'nt' else shutil.which('curl'))
    outcome = dict(status="error", ip="", ms=None, reason="", checked=int(time.time()))
    if not curl:
        return dict(outcome, reason="Не найден curl")
    proxy = address.replace("socks5://", "socks5h://", 1)
    cmd = [curl, "--disable", "--silent", "--proxy", proxy, "--noproxy", "",
           "--connect-timeout", "5", "--max-time", "9", "--max-filesize", "256",
           "--proto", "=https", "--write-out", "\n%{http_code} %{http_connect}", IP_PAGE]
    start = time.monotonic()
    try:
        proc = subprocess.run(cmd, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                              timeout=12, shell=False, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
    except subprocess.TimeoutExpired:
        return dict(outcome, reason="Нет ответа за 12 секунд")
    except OSError:
        return dict(outcome, reason="Не удалось запустить curl")
    body, _, codes = proc.stdout.rpartition(b'\n')
    status = codes.split()
    if len(status) == 2 and status[1] in (b"403", b"407"):
        return proxy_failure(outcome, status[1].decode("ascii"))
    if proc.returncode:
        issues = {5:"Не найден адрес прокси", 7:"Нет соединения", 28:"Время ожидания истекло",
                  35:"Ошибка TLS", 60:"Ошибка проверки сертификата", 97:"Ошибка подключения SOCKS"}
        return dict(outcome, reason=issues.get(proc.returncode, "Запрос не прошёл через прокси"))
    if not status or status[0] != b"200":
        return dict(outcome, reason="Сервис проверки не вернул IP")
    try:
        address = str(ipaddress.ip_address(body.decode("ascii").strip()))
    except ValueError:
        return dict(outcome, reason="Неожиданный ответ сервиса")
    return dict(outcome, status="ok", ip=address, ms=round((time.monotonic()-start)*1000))


def register(c, address):
    if c.execute('SELECT 1 FROM proxy_book WHERE address=?', (address,)).fetchone():
        return
    number = c.execute('SELECT COALESCE(MAX(id),0)+1 FROM proxy_book').fetchone()[0]
    while True:
        label = f"Прокси {number}"
        if not c.execute('SELECT 1 FROM proxy_book WHERE label_key=?', (label.casefold(),)).fetchone():
            break
        number += 1
    c.execute('INSERT INTO proxy_book(label, label_key, address) VALUES(?,?,?)', (label, label.casefold(), address))


def initialize(c):
    c.execute("""CREATE TABLE IF NOT EXISTS proxy_book(
        id INTEGER PRIMARY KEY AUTOINCREMENT, label TEXT NOT NULL, label_key TEXT UNIQUE NOT NULL,
        address TEXT UNIQUE NOT NULL, revision INTEGER DEFAULT 1, status TEXT DEFAULT '',
        ip TEXT DEFAULT '', ms INTEGER, checked INTEGER, reason TEXT DEFAULT '')""")
    cols = {row["name"] for row in c.execute("PRAGMA table_info(proxy_book)")}
    if "auth_enc" not in cols:
        c.execute("ALTER TABLE proxy_book ADD COLUMN auth_enc BLOB NOT NULL DEFAULT X''")
    if "adapter" not in cols:
        c.execute("ALTER TABLE proxy_book ADD COLUMN adapter TEXT NOT NULL DEFAULT ''")
    for p in c.execute('SELECT DISTINCT proxy FROM profiles').fetchall():
        register(c, p["proxy"])


def entries(c):
    rows = c.execute("""SELECT b.id,b.label,b.address,b.adapter,b.revision,b.status,b.ip,b.ms,b.checked,b.reason,
         length(b.auth_enc)>0 AS has_auth,count(p.id) AS uses FROM proxy_book b
         LEFT JOIN profiles p ON b.address=p.proxy GROUP BY b.id ORDER BY b.id DESC""")
    return [dict(row) for row in rows]


class ProxyBook:
    def __init__(self, store, validate, field, error):
        self.store, self.validate, self.field, self.error = store, validate, field, error
        self.lock = threading.Lock()
        self.relays = ProxyRelays()

    def route(self, c, address, relays=None):
        address = self.validate(address)
        row = c.execute("SELECT auth_enc,adapter FROM proxy_book WHERE address=?", (address,)).fetchone()
        if not row or not (row["auth_enc"] or row["adapter"]):
            return address
        if row["adapter"] and row["adapter"] not in adapters():
            raise self.error("Сетевой адаптер прокси недоступен. Проверьте подключение или выберите другой адаптер.")
        try:
            return (relays or self.relays).route(address, row["auth_enc"], vault.decrypt_secret, row["adapter"])
        except (OSError, ValueError) as exc:
            raise self.error("Не удалось открыть сохранённую авторизацию прокси.") from exc

    def credentials(self, address, data, existing):
        login = self.field(data, "proxy_login", 254)
        password = data.get("proxy_password", "")
        remove = data.get("proxy_clear") is True
        if not isinstance(password, str) or any(ord(ch) < 32 or 127 <= ord(ch) <= 159 or
                0xD800 <= ord(ch) <= 0xDFFF for ch in password):
            raise self.error("Проверьте пароль прокси.")
        if remove and (login or password):
            raise self.error("Введите новые данные либо удалите сохранённые.")
        if remove:
            return b""
        if not login and not password:
            if existing and address != existing["address"] and existing["auth_enc"]:
                raise self.error("Для нового адреса введите данные заново или удалите сохранённые.")
            return existing["auth_enc"] if existing else b""
        if not login or not password or len(login.encode("utf-8")) > 255 or len(password.encode("utf-8")) > 255:
            raise self.error("Введите логин и пароль прокси. До 255 байт на поле.")
        if not address.startswith("socks5://") and ":" in login:
            raise self.error("Логин HTTP-прокси не может содержать двоеточие.")
        try:
            return vault.encrypt_secret(login + "\n" + password)
        except OSError as exc:
            raise self.error("Для хранения пароля прокси нужна защита Windows DPAPI.") from exc

    def find(self, c, payload):
        if type(payload.get("id")) is not int:
            raise self.error("Выберите сохранённый прокси.")
        row = c.execute("SELECT * FROM proxy_book WHERE id=?", (payload["id"],)).fetchone()
        if not row or row["revision"] != payload.get("revision"):
            raise self.error("Список прокси изменился. Откройте его заново.")
        return row

    def require_closed_profiles(self, c, address):
        used = c.execute("SELECT pid FROM profiles WHERE proxy=?", (address,)).fetchall()
        if any(self.store.alive(item["pid"]) for item in used):
            raise self.error("Сначала закройте все профили с этим прокси.")

    def add_profile_auth(self, c, address, data):
        if data.get("proxy_login", "") == data.get("proxy_password", "") == "":
            return
        row = c.execute("SELECT auth_enc,address FROM proxy_book WHERE address=?", (address,)).fetchone()
        if row["auth_enc"]:
            raise self.error("Для этого адреса авторизация уже сохранена. Изменить её можно во вкладке «Прокси».")
        self.require_closed_profiles(c, address)
        auth = self.credentials(address, {**data, "proxy_clear": False}, row)
        if auth:
            c.execute("""UPDATE proxy_book SET auth_enc=?,revision=revision+1,
                         status='',ip='',ms=NULL,checked=NULL,reason='' WHERE address=?""", (auth, address))

    def perform(self, action, data):
        if action == "proxy_test":
            if not self.lock.acquire(blocking=False):
                raise self.error("Дождитесь завершения предыдущей проверки.")
            try:
                # A browser request on a shared relay must not overwrite this check's error.
                diagnostics = {}
                with closing(ProxyRelays(diagnostics)) as probe:
                    with self.store.tx() as c:
                        row = self.find(c, data)
                        route = self.route(c, row["address"], probe)
                    result = connectivity(route)
                    if result["status"] == "error" and diagnostics:
                        result = proxy_failure(result, diagnostics["code"])
                with self.store.tx() as c:
                    self.find(c, data)
                    c.execute("""UPDATE proxy_book SET status=:status, ip=:ip, ms=:ms,
                          checked=:checked, reason=:reason WHERE id=:id""",dict(result, id=row['id']))
                return result
            finally:
                self.lock.release()
        try:
            with self.store.tx() as c:
                existing = self.find(c,data) if action != "proxy_new" else None
                if action == "proxy_remove":
                    if c.execute("SELECT 1 FROM profiles WHERE proxy=?", (existing["address"],)).fetchone():
                        raise self.error("Прокси используется. Сначала измените привязанные профили, включая архив.")
                    c.execute("DELETE FROM proxy_book WHERE id=?", (existing["id"],))
                    return {}
                name = self.field(data, 'label', 55, True)
                address = self.validate(self.field(data, 'address', 300, True))
                auth = self.credentials(address, data, existing)
                previous = existing["adapter"] if existing else ""
                adapter = self.field(data, "adapter", 36) if "adapter" in data else previous
                if adapter and adapter != previous and adapter not in adapters():
                    raise self.error("Сетевой адаптер недоступен. Откройте настройки прокси заново.")
                if not existing:
                    item=c.execute("INSERT INTO proxy_book(label,label_key,address,auth_enc,adapter) VALUES(?,?,?,?,?)",
                                   (name,name.casefold(),address,auth,adapter))
                    return {"id":item.lastrowid}
                if adapter != previous and any(proc and proc.poll() is None for proc in
                                               (self.store.board_process, self.store.groups_process)):
                    raise self.error("Закройте доску и группы перед сменой сетевого адаптера.")
                if existing['address'] != address or existing['auth_enc'] != auth or adapter != previous:
                    self.require_closed_profiles(c, existing["address"])
                    c.execute("UPDATE profiles SET proxy=?,revision=revision+1 WHERE proxy=?",(address,existing["address"]))
                    c.execute("UPDATE proxy_book SET ip='', checked=NULL, status='', ms=NULL, reason='' WHERE id=?",
                              (existing["id"],))
                c.execute("""UPDATE proxy_book SET label=?,label_key=?,address=?,auth_enc=?,adapter=?,revision=revision+1 WHERE id=?""",
                          (name,name.casefold(),address,auth,adapter,existing['id']))
                return {"id":existing["id"]}
        except sqlite3.IntegrityError:
            raise self.error("Такое имя или адрес уже есть в списке.") from None
