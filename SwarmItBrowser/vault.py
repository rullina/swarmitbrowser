"""Per-profile credentials vault with Windows DPAPI encryption & RFC 6238 TOTP 2FA (stdlib only)."""
from __future__ import annotations

import base64
import ctypes
import hashlib
import json
import hmac
import os
import re
import struct
import time
from urllib.parse import parse_qs, urlsplit

if os.name == "nt":
    from ctypes import wintypes

    class _DATA_BLOB(ctypes.Structure):
        _fields_ = [("cbData", wintypes.DWORD), ("pbData", ctypes.POINTER(ctypes.c_char))]

    _crypt32 = ctypes.WinDLL("crypt32", use_last_error=True)
    _kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    _crypt32.CryptProtectData.argtypes = (
        ctypes.POINTER(_DATA_BLOB), wintypes.LPCWSTR, ctypes.POINTER(_DATA_BLOB),
        ctypes.c_void_p, ctypes.c_void_p, wintypes.DWORD, ctypes.POINTER(_DATA_BLOB),
    )
    _crypt32.CryptProtectData.restype = wintypes.BOOL
    _crypt32.CryptUnprotectData.argtypes = (
        ctypes.POINTER(_DATA_BLOB), ctypes.POINTER(wintypes.LPWSTR), ctypes.POINTER(_DATA_BLOB),
        ctypes.c_void_p, ctypes.c_void_p, wintypes.DWORD, ctypes.POINTER(_DATA_BLOB),
    )
    _crypt32.CryptUnprotectData.restype = wintypes.BOOL
    _kernel32.LocalFree.argtypes = (ctypes.c_void_p,)
    _kernel32.LocalFree.restype = ctypes.c_void_p

    def _dpapi_protect(data: bytes) -> bytes:
        buf = ctypes.create_string_buffer(data, len(data))
        inp = _DATA_BLOB(len(data), ctypes.cast(buf, ctypes.POINTER(ctypes.c_char)))
        out = _DATA_BLOB()
        if not _crypt32.CryptProtectData(ctypes.byref(inp), "SwarmItVault", None, None, None, 0x1, ctypes.byref(out)):
            raise OSError("DPAPI encrypt failed")
        try:
            return ctypes.string_at(out.pbData, out.cbData)
        finally:
            _kernel32.LocalFree(out.pbData)

    def _dpapi_unprotect(data: bytes) -> bytes:
        buf = ctypes.create_string_buffer(data, len(data))
        inp = _DATA_BLOB(len(data), ctypes.cast(buf, ctypes.POINTER(ctypes.c_char)))
        out = _DATA_BLOB()
        if not _crypt32.CryptUnprotectData(ctypes.byref(inp), None, None, None, None, 0x1, ctypes.byref(out)):
            raise OSError("DPAPI decrypt failed")
        try:
            return ctypes.string_at(out.pbData, out.cbData)
        finally:
            ctypes.memset(out.pbData, 0, out.cbData)
            _kernel32.LocalFree(out.pbData)


def encrypt_secret(text: str) -> bytes:
    raw = text.encode("utf-8")
    if os.name == "nt":
        return b"D1:" + _dpapi_protect(raw)
    raise OSError("Для работы с сейфом нужна Windows DPAPI.")


def decrypt_secret(blob: bytes) -> str:
    if not blob:
        return ""
    if blob.startswith(b"D1:") and os.name == "nt":
        return _dpapi_unprotect(blob[3:]).decode("utf-8")
    raise OSError("Не удалось расшифровать секрет (возможно, создан под другим пользователем Windows).")


def normalize_totp_secret(raw: str) -> str:
    """Accept bare Base32 secret (with spaces/dashes) or full otpauth:// URL."""
    s = (raw or "").strip()
    if not s:
        return ""
    if s.lower().startswith("otpauth://"):
        parsed = urlsplit(s)
        opts = parse_qs(parsed.query, keep_blank_values=True)
        if (parsed.netloc.lower() != "totp" or len(opts.get("secret", [])) != 1
                or opts.get("period", ["30"]) != ["30"] or opts.get("digits", ["6"]) != ["6"]
                or [x.upper() for x in opts.get("algorithm", ["SHA1"])] != ["SHA1"]):
            raise ValueError("Поддерживается TOTP SHA1 с 6 цифрами и периодом 30 секунд.")
        s = opts["secret"][0]
    cleaned = re.sub(r"[\s\-]", "", s).upper().rstrip("=")
    if not cleaned or not re.fullmatch(r"[A-Z2-7]{8,128}", cleaned):
        raise ValueError("Неверный формат 2FA-ключа (нужен Base32, например JBSWY3DPEHPK3PXP).")
    try:
        base64.b32decode(cleaned + "=" * (-len(cleaned) % 8))
    except ValueError:
        raise ValueError("Некорректная длина Base32.") from None
    return cleaned


def generate_totp(secret: str, when: float | None = None, period: int = 30, digits: int = 6) -> tuple[str, int]:
    """Return (6-digit code, seconds remaining) per RFC 6238."""
    clean = normalize_totp_secret(secret)
    if not clean:
        raise ValueError("Введите 2FA-ключ.")
    pad = "=" * ((8 - len(clean) % 8) % 8)
    key = base64.b32decode(clean + pad, casefold=True)
    now = time.time() if when is None else when
    counter = int(now // period)
    remaining = period - int(now % period)
    digest = hmac.new(key, struct.pack(">Q", counter), hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    code_int = (struct.unpack(">I", digest[offset:offset + 4])[0] & 0x7FFFFFFF) % (10 ** digits)
    return str(code_int).zfill(digits), remaining


def initialize(c) -> None:
    c.execute("""CREATE TABLE IF NOT EXISTS credentials (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        uid TEXT NOT NULL,
        site TEXT NOT NULL,
        site_key TEXT NOT NULL,
        login TEXT NOT NULL,
        password_enc BLOB NOT NULL,
        totp_enc BLOB DEFAULT X'',
        note TEXT DEFAULT '',
        created INTEGER NOT NULL)""")
    cols = {r["name"] for r in c.execute("PRAGMA table_info(credentials)").fetchall()}
    if "totp_enc" not in cols:
        c.execute("ALTER TABLE credentials ADD COLUMN totp_enc BLOB DEFAULT X''")
    c.execute("CREATE INDEX IF NOT EXISTS idx_credentials_uid ON credentials(uid)")


def normalize_site(raw: str) -> str:
    s = (raw or "").strip()
    if not s:
        return "*"
    if "://" in s:
        try:
            host = urlsplit(s).hostname
            if host:
                return host.lower().removeprefix("www.")
        except ValueError:
            pass
    s = s.lower()
    if s in ("*", "все", "all", "все сайты"):
        return "*"
    aliases = {
        "github": "github.com",
        "гитхаб": "github.com",
        "chatgpt": "chatgpt.com",
        "gpt": "chatgpt.com",
        "чатгпт": "chatgpt.com",
        "openai": "openai.com",
        "google": "google.com",
        "гугл": "google.com",
    }
    if s in aliases:
        return aliases[s]
    return s.split("/", 1)[0].split("?", 1)[0].removeprefix("www.")


def counts_by_profile(c) -> dict[str, int]:
    return {r["uid"]: r["cnt"] for r in c.execute("SELECT uid, COUNT(*) AS cnt FROM credentials GROUP BY uid")}


def totp_counts_by_profile(c) -> dict[str, int]:
    return {
        r["uid"]: r["cnt"]
        for r in c.execute("SELECT uid, COUNT(*) AS cnt FROM credentials WHERE length(totp_enc)>0 GROUP BY uid")
    }


def list_public(c, uid: str) -> list[dict]:
    rows = c.execute(
        "SELECT id, uid, site, site_key, login, length(password_enc) AS plen, "
        "length(totp_enc) AS tlen, note, created "
        "FROM credentials WHERE uid=? ORDER BY id ASC",
        (uid,),
    ).fetchall()
    return [
        {
            "id": r["id"],
            "site": r["site"],
            "site_key": r["site_key"],
            "login": r["login"],
            "has_password": bool(r["plen"]),
            "has_totp": bool(r["tlen"]),
            "note": r["note"] or "",
            "created": r["created"],
        }
        for r in rows
    ]


# The envelope is also DPAPI-protected so logins, sites and notes stay private.
# Only the same profile can restore it, and only into an empty vault.
def backup(c, uid):
    items = []
    for row in c.execute("SELECT * FROM credentials WHERE uid=? ORDER BY id", (uid,)):
        item = {key: row[key] for key in ("site", "login", "note", "created")}
        for key in ("password_enc", "totp_enc"):
            raw = row[key] or b""
            if raw and not raw.startswith(b"D1:"):
                raise ValueError("Запись не защищена DPAPI.")
            item[key] = base64.b64encode(raw).decode("ascii")
        items.append(item)
    if not items:
        raise ValueError("Сейф пуст.")
    body = json.dumps(dict(format="swarmit-v1", uid=uid, items=items), ensure_ascii=False)
    encoded = base64.b64encode(encrypt_secret(body)).decode("ascii")
    if len(encoded) > 240000:
        raise ValueError("Слишком большой сейф для этого формата.")
    return {"archive": encoded}


def restore(c, uid, archive):
    if not isinstance(archive, str) or not 1 <= len(archive) <= 240000:
        raise ValueError()
    if c.execute("SELECT 1 FROM credentials WHERE uid=?", (uid,)).fetchone():
        raise ValueError()
    envelope = base64.b64decode(archive, validate=True)
    data = json.loads(decrypt_secret(envelope))
    if (not isinstance(data, dict) or data.get("format") != "swarmit-v1" or data.get("uid") != uid
            or not isinstance(data.get("items"), list) or not data["items"]):
        raise ValueError()
    for item in data["items"]:
        if not isinstance(item, dict) or type(item.get("created")) is not int:
            raise ValueError()
        for key, limit in (("site", 200), ("login", 254), ("note", 160)):
            if not isinstance(item.get(key), str) or len(item[key]) > limit:
                raise ValueError()
        pw, otp = [base64.b64decode(item[k], validate=True) for k in ("password_enc", "totp_enc")]
        if not pw.startswith(b"D1:") or (otp and not otp.startswith(b"D1:")):
            raise ValueError()
        c.execute("""INSERT INTO credentials(uid,site,site_key,login,password_enc,totp_enc,note,created)
                     VALUES(?,?,?,?,?,?,?,?)""",
                  (uid, item["site"], normalize_site(item["site"]), item["login"],
                   pw, otp, item["note"], item["created"]))
    return {"count": len(data["items"])}


def add_login(c, uid, site, login, password, totp=b"", note=""):
    c.execute(
        "INSERT INTO credentials(uid, site, site_key, login, password_enc, totp_enc, note, created) VALUES(?,?,?,?,?,?,?,?)",
        (uid, site, normalize_site(site), login, encrypt_secret(password), totp, note, int(time.time())),
    )


def apply(store, data: dict, field, error_cls) -> dict:
    action = data.get("action")
    uid = field(data, "id", 32, True)
    if not re.fullmatch("[0-9a-f]{32}", uid):
        raise error_cls("Профиль не выбран.")

    with store.tx() as c:
        if not c.execute("SELECT 1 FROM profiles WHERE id=?", (uid,)).fetchone():
            raise error_cls("Профиль не найден.")

        if action == "cred_backup":
            try:
                return backup(c, uid)
            except ValueError as exc:
                raise error_cls(str(exc)) from None
        if action == "cred_restore":
            try:
                return restore(c, uid, data.get("archive"))
            except (OSError, ValueError, RecursionError, KeyError, TypeError, OverflowError):
                raise error_cls("Нужна корректная копия исходного профиля, тот же пользователь Windows и пустой сейф.") from None

        if action == "cred_list":
            return {"credentials": list_public(c, uid)}

        if action == "cred_reveal":
            cid = data.get("cred_id")
            if type(cid) is not int:
                raise error_cls("Запись не выбрана.")
            row = c.execute(
                "SELECT id, site, login, password_enc, totp_enc, note FROM credentials WHERE id=? AND uid=?",
                (cid, uid),
            ).fetchone()
            if not row:
                raise error_cls("Запись не найдена.")
            try:
                pw = decrypt_secret(row["password_enc"])
            except OSError as exc:
                raise error_cls(str(exc)) from None
            return {"id": row["id"], "site": row["site"], "login": row["login"], "password": pw, "note": row["note"] or ""}

        if action == "cred_totp":
            cid = data.get("cred_id")
            if type(cid) is not int:
                raise error_cls("Запись не выбрана.")
            row = c.execute("SELECT totp_enc FROM credentials WHERE id=? AND uid=?", (cid, uid)).fetchone()
            if not row or not row["totp_enc"]:
                raise error_cls("2FA-ключ не задан для этой записи.")
            try:
                secret = decrypt_secret(row["totp_enc"])
                code, remaining = generate_totp(secret)
            except (OSError, ValueError) as exc:
                raise error_cls(str(exc)) from None
            return {"code": code, "remaining": remaining}

        if action == "cred_delete":
            cid = data.get("cred_id")
            if type(cid) is not int:
                raise error_cls("Запись не выбрана.")
            c.execute("DELETE FROM credentials WHERE id=? AND uid=?", (cid, uid))
            return {"credentials": list_public(c, uid)}

        if action == "cred_save":
            site = field(data, "site", 200, True)
            login = field(data, "login", 254, True)
            note = field(data, "note", 160)
            pw = data.get("password")
            totp_raw = data.get("totp")
            if pw is not None and (not isinstance(pw, str) or len(pw) > 512):
                raise error_cls("Проверьте длину пароля.")
            if totp_raw is not None and (not isinstance(totp_raw, str) or len(totp_raw) > 512):
                raise error_cls("Проверьте длину 2FA-ключа.")
            totp_enc_new = None
            if totp_raw is not None and totp_raw.strip():
                try:
                    totp_enc_new = encrypt_secret(normalize_totp_secret(totp_raw))
                except ValueError as exc:
                    raise error_cls(str(exc)) from None
            site_key = normalize_site(site)
            cid = data.get("cred_id")
            if cid is not None:
                if type(cid) is not int:
                    raise error_cls("Неверная запись.")
                existing = c.execute(
                    "SELECT id, password_enc, totp_enc FROM credentials WHERE id=? AND uid=?", (cid, uid)
                ).fetchone()
                if not existing:
                    raise error_cls("Запись не найдена.")
                enc = encrypt_secret(pw) if (pw is not None and pw != "") else existing["password_enc"]
                tenc = totp_enc_new if totp_enc_new is not None else (
                    b"" if data.get("clear_totp") is True else (existing["totp_enc"] or b"")
                )
                c.execute(
                    "UPDATE credentials SET site=?, site_key=?, login=?, password_enc=?, totp_enc=?, note=? WHERE id=? AND uid=?",
                    (site, site_key, login, enc, tenc, note, cid, uid),
                )
            else:
                if not pw:
                    raise error_cls("Введите пароль.")
                add_login(c, uid, site, login, pw, totp_enc_new or b"", note)
            return {"credentials": list_public(c, uid)}

    raise error_cls("Неизвестная команда.")
