"""Named proxy settings and a single, explicit HTTPS connectivity check."""
import ipaddress
import os
from pathlib import Path
import shutil
import sqlite3
import subprocess
import threading
import time

IP_PAGE = "https://api64.ipify.org/"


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
    if b"407" in status:
        return dict(outcome, status="auth", reason="Прокси требует входа. Проверьте через IP в браузере.")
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
    for p in c.execute('SELECT DISTINCT proxy FROM profiles').fetchall():
        register(c, p["proxy"])


def entries(c):
    rows = c.execute("""SELECT b.*, count(p.id) AS uses FROM proxy_book b
         LEFT JOIN profiles p ON b.address=p.proxy GROUP BY b.id ORDER BY b.id DESC""")
    return [dict(row) for row in rows]


class ProxyBook:
    def __init__(self, store, validate, field, error):
        self.store, self.validate, self.field, self.error = store, validate, field, error
        self.lock = threading.Lock()

    def find(self, c, payload):
        if type(payload.get("id")) is not int:
            raise self.error("Выберите сохранённый прокси.")
        row = c.execute("SELECT * FROM proxy_book WHERE id=?", (payload["id"],)).fetchone()
        if not row or row["revision"] != payload.get("revision"):
            raise self.error("Список прокси изменился. Откройте его заново.")
        return row

    def perform(self, action, data):
        if action == "proxy_test":
            if not self.lock.acquire(blocking=False):
                raise self.error("Дождитесь завершения предыдущей проверки.")
            try:
                with self.store.tx() as c:
                    row = self.find(c, data)
                result = connectivity(self.validate(row['address']))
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
                if not existing:
                    item=c.execute("INSERT INTO proxy_book(label,label_key,address) VALUES(?,?,?)",
                                   (name,name.casefold(),address))
                    return {"id":item.lastrowid}
                if existing['address'] != address:
                    used=c.execute("SELECT pid FROM profiles WHERE proxy=?", (existing["address"],)).fetchall()
                    if any(self.store.alive(item["pid"]) for item in used):
                        raise self.error("Сначала закройте все профили с этим прокси.")
                    c.execute("UPDATE profiles SET proxy=?,revision=revision+1 WHERE proxy=?",(address,existing["address"]))
                    c.execute("UPDATE proxy_book SET ip='', checked=NULL, status='', ms=NULL, reason='' WHERE id=?",
                              (existing["id"],))
                c.execute("""UPDATE proxy_book SET label=?,label_key=?,address=?,revision=revision+1 WHERE id=?""",
                          (name,name.casefold(),address,existing['id']))
                return {"id":existing["id"]}
        except sqlite3.IntegrityError:
            raise self.error("Такое имя или адрес уже есть в списке.") from None
