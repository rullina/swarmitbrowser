"""SwarmIt Browser 2.1. Local Chromium profile manager. Python 3.10+, standard library only."""
from __future__ import annotations

import ctypes
from app_paths import APP_DIR, profile_store, persistent_store, packaged_store, native_text
import recovery
from browser_runtime import AUTO_ENGINES, portable_cft, process_exists, start_process, stop_profile_process
from chat_state import ChatState
import identity
import extension_health
import characters
import proxy_book
import taskbar
# @full-only
from orchestrator import TaskQueue, suggest_routes, check_codex, login_codex
from handoff import handoff
import monitor
# @end-full
import usage
import rooms
from workbench import Plan
import vault
from workspaces import Workspaces
import ipaddress
import json
import os
import re
import secrets
import shutil
import sqlite3
import subprocess
import sys
import threading
import time
from contextlib import closing, contextmanager, ExitStack
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

UI = APP_DIR / "ui"
ASSETS = {"/": ("index.html", "text/html"), "/ui.js": ("ui.js", "text/javascript"),
          "/ui.css": ("ui.css", "text/css"), "/logo.svg": ("logo.svg", "image/svg+xml"),
          "/mascots.js": ("mascots.js", "text/javascript")}
for script in ("status.js", "layouts.js", "refresh.js", "vault.js"):
    ASSETS["/" + script] = (script, "text/javascript")
ASSETS["/taskbar.ico"] = ("taskbar.ico", "image/x-icon")
ASSETS["/faces-1.png"] = ("faces-1.png", "image/png")
ASSETS["/faces.js"] = ("faces.js", "text/javascript")
ASSETS["/layouts.css"] = ("layouts.css", "text/css")
for _portrait, _sizes in characters.FILES.items():
    for _size in _sizes:
        _file = f"avatars/{_size}/{_portrait}.png"
        ASSETS["/" + _file] = (_file, "image/png")
IP_PAGE = proxy_book.IP_PAGE
DEFAULT_COMPACT = False
DEFAULT_HOME = "https://chatgpt.com/"
CHATGPT_EXTENSION_ID = "hehggadaopoacecdllhhajmbjkdcmajg"
GITHUB_HOME = "https://github.com/"
CLOSED = "Сначала закройте все окна этого профиля и дождитесь остановки браузера."


class Problem(Exception):
    pass


def data_root() -> Path:
    target = packaged_store()
    if target is not None:
        return persistent_store(APP_DIR, target)
    return profile_store(APP_DIR)


def installed() -> dict[str, str]:
    result = {}
    if os.name == "nt":
        roots = [os.environ.get(k) for k in ("ProgramW6432", "ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA")]
        parts = {"Chrome": "Google/Chrome/Application/chrome.exe",
                 "Edge": "Microsoft/Edge/Application/msedge.exe",
                 "Chromium": "Chromium/Application/chrome.exe"}
        for name, tail in parts.items():
            for folder in roots:
                if folder and (Path(folder) / tail).is_file():
                    result[name] = str(Path(folder) / tail)
                    break
        chromium = APP_DIR / "chromium-win64" / "chrome.exe"
        if chromium.is_file():
            result["Chromium"] = str(chromium)
        cft = portable_cft(os.environ)
        packaged = APP_DIR / "chrome-win64" / "chrome.exe"
        if not cft and packaged.is_file():
            cft = str(packaged)
        if cft and cft not in result.values():
            result["Chrome for Testing"] = cft
    elif sys.platform == "darwin":
        for name, app in (("Chrome", "Google Chrome"), ("Edge", "Microsoft Edge"), ("Chromium", "Chromium")):
            for folder in (Path("/Applications"), Path.home() / "Applications"):
                p = folder / (app + ".app") / "Contents/MacOS" / app
                if p.is_file():
                    result[name] = str(p)
                    break
    else:
        for name, cmds in (("Chrome", ["google-chrome-stable", "google-chrome"]),
                           ("Edge", ["microsoft-edge-stable", "microsoft-edge"]),
                           ("Chromium", ["chromium", "chromium-browser"])):
            for cmd in cmds:
                path = shutil.which(cmd)
                if path:
                    result[name] = path
                    break
    return result


def field(obj, key, size, required=False):
    val = obj.get(key, "")
    if not isinstance(val, str) or len(val) > size or re.search(r"[\x00-\x1f\x7f\ud800-\udfff]", val):
        raise Problem("Проверьте длину и символы в полях формы.")
    val = val.strip()
    if required and not val:
        raise Problem("Заполните обязательные поля.")
    return val


def profile_tags(raw):
    if not isinstance(raw, list) or len(raw) > 10:
        raise Problem("Укажите до 10 тегов по 36 символов.")
    tags = {}
    for value in raw:
        tag = field({"tag": value}, "tag", 36)
        if "," in tag:
            raise Problem("Разделяйте теги запятыми.")
        if tag:
            tags.setdefault(tag.casefold(), tag)
    return json.dumps(list(tags.values()), ensure_ascii=False)


def proxy_address(value: str) -> str:
    """One explicitly selected proxy, with no direct fallback or access data."""
    error = "Введите прокси в формате хост:порт, например proxy.example.com:8080."
    if "@" in value:
        raise Problem("Укажите адрес отдельно от логина и пароля прокси.")
    m = re.fullmatch(r"(http|https|socks5)://(\[[a-fA-F0-9:.]+\]|[A-Za-z0-9.\-]+):([0-9]{1,5})/?", value, re.I)
    if not m:
        raise Problem(error)
    scheme, host, port = m.groups()
    try:
        if host.startswith("["):
            host = "[" + str(ipaddress.IPv6Address(host[1:-1])) + "]"
        elif re.fullmatch(r"[0-9.]+", host):
            host = str(ipaddress.IPv4Address(host))
        elif len(host) > 253 or any(not re.fullmatch(r"[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?", part)
                                    for part in host.split(".")):
            raise ValueError()
    except ValueError:
        raise Problem(error) from None
    if not 1 <= int(port) <= 65535:
        raise Problem("Порт должен быть от 1 до 65535.")
    return f"{scheme.lower()}://{host.lower()}:{int(port)}"


def start_page(s: str) -> str:
    if not s:
        return ""
    try:
        u = urlsplit(s)
        if (u.scheme in ("http", "https") and u.hostname and u.username is None
                and not re.search(r'[\s\\"]', s) and u.port != 0):
            return s
    except ValueError:
        pass
    raise Problem("Укажите адрес с https:// или http:// без данных для входа либо оставьте поле пустым.")


def browser_args(exe, folder, proxy, home, check=False, extension_dir=None, *,
                 chatgpt_dir=None, engine=None, compact=False):
    # No arbitrary user-supplied switches or paths. Browser handles its own HTTP auth.
    args = [str(exe), "--user-data-dir=" + str(folder), "--profile-directory=Default",
            "--no-first-run", "--no-default-browser-check", "--disable-background-mode",
            "--proxy-server=" + proxy_address(proxy)]
    if engine == "Edge":
        args.append("--disable-features=msEdgeFRE")
    # Chromium expects a single comma-separated switch. Never interpret a
    # comma inside an installation path as a second extension.
    if engine in AUTO_ENGINES:
        addons = [str(path) for path in (extension_dir, chatgpt_dir)
                  if path and "," not in str(path) and Path(path).is_dir()]
        if addons:
            args.append("--load-extension=" + ",".join(addons))
    if check:
        args.append(IP_PAGE)
    else:
        page = start_page(home or DEFAULT_HOME)
        # Standard app windows for chat pages only. Login, settings and arbitrary sites keep Chrome UI.
        parts = urlsplit(page)
        if (compact and parts.scheme == "https"
                and parts.netloc.lower() in {"chatgpt.com", "claude.ai", "gemini.google.com"}
                and re.fullmatch(r"/?(?:(?:chat|c|g|app|new)(?:/[A-Za-z0-9_-]+)*/?)?", parts.path)
                and not parts.query and not parts.fragment):
            args.append("--app=" + page)
        else:
            args.append(page)
    return args


def copy_bookmarks(src, dst):
    # Only this one file is copied. Never traverse a source profile tree.
    original = src / "Default" / "Bookmarks"
    if not original.exists():
        return False
    if not original.is_file() or original.resolve() != src.resolve() / "Default" / "Bookmarks" or any(
            p.is_symlink() for p in (src, original.parent, original)):
        raise Problem("Не удалось безопасно прочитать файл закладок.")
    target = dst / "Default"
    target.mkdir(exist_ok=True)
    with original.open("rb") as inp, (target / "Bookmarks").open("xb") as out:
        shutil.copyfileobj(inp, out)
    return True


def _migrate_profiles(c):
    cols = {r["name"] for r in c.execute("PRAGMA table_info(profiles)").fetchall()}
    additions = [
        ("number", "INTEGER DEFAULT 0"),
        ("character", "TEXT NOT NULL DEFAULT ''"),
        ("color", "TEXT DEFAULT ''"),
        ("mascot", "TEXT DEFAULT ''"),
        ("sub_date", "TEXT DEFAULT ''"),
        ("autofill", "INTEGER DEFAULT 1"),
        ("cooldown_until", "INTEGER DEFAULT 0"),
        ("github_template", "INTEGER NOT NULL DEFAULT 0"),
        ("github_workspace", "TEXT NOT NULL DEFAULT ''"),
        ("tags", "TEXT NOT NULL DEFAULT '[]'"),
    ]
    for col, ddl in additions:
        if col not in cols:
            c.execute(f"ALTER TABLE profiles ADD COLUMN {col} {ddl}")
    # Backfill number, color, mascot for any legacy rows
    legacy_names = not c.execute("SELECT 1 FROM sqlite_master WHERE name='unique_character_slot'").fetchone()
    if legacy_names:
        c.execute("DROP INDEX IF EXISTS unique_character_letter")
    index = c.execute("SELECT sql FROM sqlite_master WHERE name='unique_character_slot'").fetchone()
    upgrade_names = not index or "Тони" not in index["sql"]
    if upgrade_names:
        c.execute("DROP INDEX IF EXISTS unique_character_slot")
    rows = c.execute("SELECT id, number, color, mascot, character, name, namekey FROM profiles ORDER BY created, rowid").fetchall()
    seen = set()
    initials = {characters.slot(r["character"]) for r in rows if r["character"]}
    names = {r["namekey"] for r in rows}
    max_num = max((r["number"] or 0 for r in rows), default=0)
    used_colors = [r["color"] for r in rows if r["color"]]
    used_mascots = [r["mascot"] for r in rows if r["mascot"]]
    for r in rows:
        num = r["number"] or 0
        col = r["color"] or ""
        mas = r["mascot"] or ""
        changed = False
        if num <= 0 or num in seen:
            max_num += 1
            num = max_num
            changed = True
        seen.add(num)
        nick = r["character"]
        if nick in ("Файтер", "Энтони"):
            nick = "Тайлер" if nick == "Файтер" else "Тони"
            changed = True
        if not nick:
            nick, face = characters.first_free(initials, mas)
            initials.add(characters.slot(nick))
            mas = mas or face
            changed = True
        if not col or not mas:
            rc, rm = identity.pick_random(used_colors, used_mascots)
            if not col:
                col = rc
                used_colors.append(col)
                changed = True
            if not mas:
                mas = rm
                used_mascots.append(mas)
                changed = True
        if changed:
            c.execute("UPDATE profiles SET number=?, color=?, mascot=?, character=? WHERE id=?",
                      (num, col, mas, nick, r["id"]))
        old_default = (nick, r["name"]) in {("Лизок", "Резок"), ("Тони", "Энтони"), ("Тони", "Тони · инженер")}
        numbered = r["name"] == f"ChatGPT {num}" or (r["name"] == "Файтер" and nick == "Тайлер")
        if (upgrade_names and old_default) or (legacy_names and numbered):
            names.discard(r["namekey"])
            name = characters.profile_name(nick, names)
            key = name.casefold()
            c.execute("UPDATE profiles SET name=?, namekey=?, revision=revision+1 WHERE id=?", (name, key, r["id"]))
            names.add(key)
    c.execute("CREATE UNIQUE INDEX IF NOT EXISTS unique_profile_number ON profiles(number) WHERE number>0")
    c.execute("""CREATE UNIQUE INDEX IF NOT EXISTS unique_character_slot
                 ON profiles(CASE character WHEN 'Тайлер' THEN 'Ф' WHEN 'Тони' THEN 'Э' ELSE substr(character,1,1) END)
                 WHERE character!=''""")


class Profiles:
    def __init__(self, root, browsers, runner=start_process, alive=process_exists, stopper=stop_profile_process):
        self.root, self.browsers = Path(root), browsers
        self.runner, self.alive, self.stopper = runner, alive, stopper
        self.folders = self.root / "profiles"
        self.folders.mkdir(parents=True, exist_ok=True, mode=0o700)
        self.db = self.root / "profiles.sqlite3"
        addon = APP_DIR / "chatgpt-extension"
        self.chatgpt_dir = addon if (addon / "manifest.json").is_file() and "," not in str(addon) else None
        self.receiver = False
        self.last_contact = {}
        self.extension_health = {}
        self.contact_lock = threading.Lock()
        self.chats = ChatState()
        self.board_chats = ChatState()
        self.layouts = Workspaces(self, field, Problem)
        self.book = proxy_book.ProxyBook(self, proxy_address, field, Problem)
        # @full-only
        self.agent_lock = threading.Lock()
        self.agent_enabled = False
        self.agent_calls = 0
        self.tasks = None
        self.refresh_requests = {}
        # A recent timestamp on disk does not establish a live connection.
        self.board_observed = set()
        self.extension_observed = set()
        # @end-full
        self.board_process = None
        self.groups_process = None
        self.workspace_lock = threading.Lock()
        self.plan = Plan(self)
        with self.tx() as c:
            c.execute("""CREATE TABLE IF NOT EXISTS profiles (
                id TEXT PRIMARY KEY, name TEXT NOT NULL, namekey TEXT UNIQUE NOT NULL,
                engine TEXT NOT NULL, proxy TEXT NOT NULL, home TEXT NOT NULL,
                collection TEXT NOT NULL, note TEXT NOT NULL, archived INTEGER DEFAULT 0,
                created INTEGER NOT NULL, launched INTEGER DEFAULT 0, pid INTEGER DEFAULT 0,
                revision INTEGER DEFAULT 1, number INTEGER DEFAULT 0, color TEXT DEFAULT '',
                mascot TEXT DEFAULT '', sub_date TEXT DEFAULT '', autofill INTEGER DEFAULT 1,
                cooldown_until INTEGER DEFAULT 0)""")
            _migrate_profiles(c)
            c.execute("CREATE TABLE IF NOT EXISTS board_tiles(id TEXT PRIMARY KEY)")
            proxy_book.initialize(c)
            usage.initialize(c)
            # @full-only
            monitor.initialize(c)
            # @end-full
            self.layouts.initialize(c)
            c.execute("""CREATE TABLE IF NOT EXISTS other_limits (
                      uid TEXT, service TEXT, remaining INTEGER, stamp INTEGER,
                      PRIMARY KEY(uid,service))""")
            vault.initialize(c)
            c.execute("CREATE TABLE IF NOT EXISTS ui_settings(key TEXT PRIMARY KEY, value INTEGER NOT NULL)")
            if c.execute("INSERT OR IGNORE INTO ui_settings VALUES('chatgpt_home_v1', 1)").rowcount:
                c.execute("""UPDATE profiles SET home=?, revision=revision+1 WHERE github_template=0
                             AND home IN ('', 'https://chatgpt.com/auth/login')""", (DEFAULT_HOME,))

    @contextmanager
    def tx(self, *, write=True):
        with closing(sqlite3.connect(self.db, timeout=6)) as c, c:
            c.row_factory = sqlite3.Row
            c.execute("BEGIN IMMEDIATE" if write else "BEGIN")
            yield c

    def folder(self, uid):
        if not re.fullmatch("[0-9a-f]{32}", uid):
            raise Problem("Неверный номер профиля.")
        folder = self.folders / uid
        if folder.resolve().parent != self.folders.resolve() or folder.is_symlink():
            raise Problem("Папка профиля недоступна.")
        return folder

    def resolve(self, c, payload, allow_running=False):
        uid = field(payload, "id", 32, True)
        row = c.execute("SELECT * FROM profiles WHERE id=?", (uid,)).fetchone()
        if not row:
            raise Problem("Такого профиля нет. Обновите список.")
        if row["revision"] != payload.get("revision"):
            raise Problem("Профиль был изменён. Закройте форму и обновите список.")
        if not allow_running and self.alive(row["pid"]):
            raise Problem(CLOSED)
        return row

    def contact(self, uid):
        with self.contact_lock:
            self.last_contact[uid] = time.monotonic()
            self.extension_health.setdefault(uid, {})["lastMessage"] = int(time.time())

    # @full-only
    def limits(self, rows, item, reading):
        uid = item["id"]
        with self.contact_lock:
            pending = self.refresh_requests.get(uid, 0) > time.monotonic()
            if item["running"]:
                online = uid in self.extension_observed and time.monotonic() - self.last_contact.get(uid, -1000) <= 95
            else:
                process = self.board_process
                online = uid in self.board_observed and process is not None and process.poll() is None
        return monitor.view(rows, uid, reading, item["running"], online, pending)
    # @end-full

    def live_chats(self):
        with self.tx(write=False) as c:
            rows = c.execute("SELECT id,pid FROM profiles WHERE archived=0").fetchall()
        alive = {p["id"] for p in rows if self.alive(p["pid"])}
        return self.chat_snapshot(alive)

    def chat_snapshot(self, alive):
        result = self.chats.snapshot(alive)
        if self.board_process and self.board_process.poll() is None:
            for uid, state in self.board_chats.snapshot(set()).items():
                if uid not in alive:
                    result[uid] = state
        return result

    def listing(self):
        profiles = []
        with self.tx(write=False) as c:
            board_tiles=self.plan.saved(c)
            prefs = dict(c.execute("SELECT key,value FROM ui_settings").fetchall())
            entries = proxy_book.entries(c)
            readings = usage.readings(c)
            # @full-only
            limits = monitor.snapshots(c)
            # @end-full
            other = {}
            for r in c.execute("SELECT * FROM other_limits"):
                other.setdefault(r["uid"], {})[r["service"]] = dict(remaining=r["remaining"], stamp=r["stamp"])
            cred_counts = vault.counts_by_profile(c)
            totp_counts = vault.totp_counts_by_profile(c)
            now = int(time.time())
            rows_raw = c.execute("SELECT * FROM profiles ORDER BY created DESC").fetchall()
            alive_ids = set()
            for p in rows_raw:
                if self.alive(p["pid"]):
                    alive_ids.add(p["id"])
            live_chats = self.chat_snapshot(alive_ids)
            for p in rows_raw:
                item = dict(p)
                item.pop("namekey")
                item.pop("pid")
                item["tags"] = json.loads(item["tags"])
                item["badge"] = characters.code(p)
                item["running"] = p["id"] in alive_ids
                item["usage"] = readings.get(p["id"], {})
                item["other_limits"] = other.get(p["id"], {})
                item["creds_count"] = cred_counts.get(p["id"], 0)
                item["totp_count"] = totp_counts.get(p["id"], 0)
                cd = item.get("cooldown_until") or 0
                item["cooldown_until"] = cd if cd > now else 0
                cs = live_chats.get(p["id"])
                item["chat_status"] = cs if cs else None
                m = identity.mascot_info(item.get("mascot", ""))
                col = identity.character_color(p["character"], p["color"])
                item["mascot"] = m["id"]
                item["mascot_name"] = m["name"]
                item["emoji"] = m["emoji"]
                item["color"] = col["hex"]
                item["color_bg"] = col["bg"]
                item["color_fg"] = col["fg"]
                item.pop("autofill", None)
                item["auto_extension"] = item["engine"] in AUTO_ENGINES
                with self.contact_lock:
                    item["extension_online"] = bool(item["usage"].get("linked") and
                                                    time.monotonic() - self.last_contact.get(p["id"], -1000) <= 95)
                item["extension"] = extension_health.describe(self, item)
                # @full-only
                item["limits"] = self.limits(limits, item, item["usage"])
                # @end-full
                profiles.append(item)
        nick, face = characters.first_free({characters.slot(r["character"]) for r in rows_raw if r["character"]})
        number = max((p["number"] for p in rows_raw), default=0) + 1
        label = characters.profile_name(nick, {p["namekey"] for p in rows_raw})
        return dict(board_tiles=board_tiles,next_character=dict(name=nick, label=label, mascot=face, number=number),
                    profiles=profiles, browsers=list(self.browsers), location=str(self.root), window_control=bool(self.layouts.native),
                    proxies=entries, receiver=self.receiver, rofl=bool(prefs.get("rofl")),
                    compact=bool(prefs.get("compact", DEFAULT_COMPACT)),
                    chatgpt_available=self.chatgpt_dir is not None, chatgpt=bool(prefs.get("chatgpt", 1)),
                    mascots=identity.MASCOTS, palette=identity.PALETTE, character_colors=identity.CHARACTER_COLORS)

    def _valid_color(self, raw: str) -> str:
        raw = (raw or "").strip()
        if re.fullmatch(r"#[0-9a-fA-F]{6}", raw):
            return raw.lower()
        return ""

    def _valid_mascot(self, raw: str) -> str:
        raw = (raw or "").strip()
        return raw if raw in identity.MASCOT_MAP else ""

    def account_template(self, c, uid):
        if not isinstance(uid, str) or not re.fullmatch("[0-9a-f]{32}", uid):
            raise Problem("Выберите шаблон заново.")
        row = c.execute("SELECT * FROM profiles WHERE id=?", (uid,)).fetchone()
        if not row or self.alive(row["pid"]):
            raise Problem("Шаблон недоступен. Закройте его окна и выберите заново.")
        return row

    def copy_template_credentials(self, c, source, target, site, has_own_login):
        # GitHub templates own a persistent browser, not a set of secrets to distribute.
        if c.execute("SELECT github_template FROM profiles WHERE id=?", (source,)).fetchone()[0]:
            c.execute("UPDATE profiles SET github_workspace=? WHERE id=?", (source, target))
            return
        excluded = vault.normalize_site(site) if has_own_login else ""
        c.execute("""INSERT INTO credentials(uid,site,site_key,login,password_enc,totp_enc,note,created)
                     SELECT ?,site,site_key,login,password_enc,totp_enc,note,created
                     FROM credentials WHERE uid=? AND (?='' OR site_key!=?)""",
                  (target, source, excluded, excluded))

    def save(self, action, data):
        name = field(data, "name", 64, action == "update" or "name" in data)
        engine = field(data, "engine", 32, True)
        if engine not in self.browsers:
            raise Problem("Выбранный браузер не установлен.")
        sub_date = field(data, "sub_date", 32)
        if action == "copy" and (data.get("session") or data.get("copy_creds")):
            raise Problem("Можно скопировать настройки и закладки. Войдите в сайты отдельно.")
        template = action == "create" and data.get("github_template") is True
        template_id = data.get("account_template_id") or ""
        if template_id and (template or action != "create"):
            raise Problem("Шаблон можно применить к новому профилю.")
        autofill = 0
        collection = field(data, "collection", 36)
        note = field(data, "note", 160)
        proxy = field(data, "proxy", 300)
        tags = profile_tags(data["tags"]) if "tags" in data else None
        req_color = self._valid_color(data.get("color", "") if isinstance(data.get("color", ""), str) else "")
        req_mascot = self._valid_mascot(data.get("mascot", "") if isinstance(data.get("mascot", ""), str) else "")
        created = None
        copied = False
        try:
            with self.tx() as c:
                src = None if action == "create" else self.resolve(c, data)
                if src and src["archived"] and not src["github_template"] and action != "copy":
                    raise Problem("Сначала верните профиль из архива.")
                selected_template = self.account_template(c, template_id) if template_id else None
                defaults = selected_template or src
                if tags is None:
                    tags = defaults["tags"] if defaults else "[]"
                if selected_template and not proxy:
                    proxy = selected_template["proxy"]
                if not proxy:
                    raise Problem("Заполните обязательные поля.")
                proxy = proxy_address(proxy)
                if template or (action == "update" and src["github_template"]):
                    home = GITHUB_HOME
                elif selected_template:
                    home = DEFAULT_HOME
                else:
                    home = start_page(field(data, "home", 2048)) or DEFAULT_HOME
                fields = (name, name.casefold(), engine, proxy, home, collection, note, tags)
                proxy_book.register(c, proxy)
                self.book.add_profile_auth(c, proxy, data)
                if action == "update":
                    if src["launched"] and engine != src["engine"]:
                        raise Problem("Для смены браузера создайте копию профиля.")
                    if "github_workspace" in data and not src["github_template"]:
                        workspace = field(data, "github_workspace", 32)
                        if workspace and not c.execute("""SELECT 1 FROM profiles
                                WHERE id=? AND github_template=1 AND archived=1""", (workspace,)).fetchone():
                            raise Problem("Шаблон GitHub изменился. Выберите его заново.")
                        c.execute("UPDATE profiles SET github_workspace=? WHERE id=?", (workspace, src["id"]))
                    color = req_color or src["color"] or identity.PALETTE[0]["hex"]
                    mascot = req_mascot or src["mascot"] or identity.MASCOTS[0]["id"]
                    c.execute("""UPDATE profiles SET name=?,namekey=?,engine=?,proxy=?,home=?,collection=?,
                        note=?,tags=?,sub_date=?,color=?,mascot=?,autofill=?,revision=revision+1 WHERE id=?""",
                              fields + (sub_date, color, mascot, autofill, src["id"]))
                    uid = src["id"]
                else:
                    existing = c.execute("SELECT number, color, mascot, character, namekey FROM profiles").fetchall()
                    num = max((r["number"] or 0 for r in existing), default=0) + 1
                    used_colors = [r["color"] for r in existing if r["color"]]
                    used_mascots = [r["mascot"] for r in existing if r["mascot"]]
                    used = {characters.slot(r["character"]) for r in existing}
                    nick, face = characters.first_free(used)
                    if not name:
                        name = characters.profile_name(nick, {r["namekey"] for r in existing})
                        fields = (name, name.casefold(), *fields[2:])
                    color = req_color or identity.pick_random(used_colors, used_mascots)[0]
                    mascot = req_mascot or face
                    uid = secrets.token_hex(16)
                    if src and not sub_date and data.get("copy_sub") is True:
                        sub_date = src["sub_date"] or ""
                    c.execute("""INSERT INTO profiles(id,name,namekey,engine,proxy,home,collection,note,tags,created,
                                 number,color,mascot,sub_date,autofill,character,archived,github_template)
                                 VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                              (uid,) + fields + (time.time_ns() // 1_000_000, num, color, mascot, sub_date, autofill,
                                                 nick, int(template), int(template)))
                    target = self.folder(uid)
                    target.mkdir(mode=0o700)
                    created = target
                    if src and (src["github_template"] or src["github_workspace"]):
                        workspace = src["id"] if src["github_template"] else src["github_workspace"]
                        c.execute("UPDATE profiles SET github_workspace=? WHERE id=?", (workspace, uid))
                    if src and data.get("bookmarks") is True:
                        copied = copy_bookmarks(self.folder(src["id"]), target)
                    # Optional inline initial credential when creating a new profile
                    init_login = field(data, "init_login", 254) if action == "create" else ""
                    init_pass = data.get("init_password", "") if action == "create" else ""
                    if not isinstance(init_pass, str) or len(init_pass) > 512 or bool(init_login) != bool(init_pass):
                        raise Problem("Заполните логин и пароль вместе или оставьте оба поля пустыми.")
                    init_site = field(data, "init_site", 200) or ("github.com" if template else "chatgpt.com")
                    if selected_template:
                        copy_bookmarks(self.folder(selected_template["id"]), target)
                        self.copy_template_credentials(c, selected_template["id"], uid, init_site, bool(init_login))
                    if init_login:
                        c.execute(
                            "INSERT INTO credentials(uid,site,site_key,login,password_enc,note,created) VALUES(?,?,?,?,?,?,?)",
                            (uid, init_site, vault.normalize_site(init_site), init_login,
                             vault.encrypt_secret(init_pass), "", int(time.time())),
                        )
        except Exception as e:
            if created is not None:
                shutil.rmtree(created, ignore_errors=True)
            if isinstance(e, sqlite3.IntegrityError):
                raise Problem("Такое имя уже есть. Проверьте также архив.") from None
            raise

        # No compensating deletes after the database commit. Apply native identity
        # on cold launch only, while holding the same transaction as the PID update.
        synced = action != "update" or usage.sync_extension_if_exists(self, uid)
        return dict(id=uid, copied=copied, synced=synced)

    # @full-only
    def open_number(self, number):
        with self.tx(write=False) as c:
            matches = c.execute("""SELECT id, revision FROM profiles
                WHERE archived=0 AND github_template=0 AND number=?""",
                (int(number) if re.fullmatch("[1-9][0-9]{0,8}",number) else -1,)).fetchall()
        if len(matches)!=1:
            raise Problem(native_text("Check the profile number.", "Проверьте номер профиля."))
        self.run(dict(matches[0]), False, standalone=True)
    # @end-full

    def run(self, payload, check, link=None, *, standalone=False, shared=False):
        with self.tx() as c:
            p = self.resolve(c, payload, allow_running=bool(link))
            if shared:
                if p["archived"] or not p["github_workspace"] or p["github_workspace"] != payload.get("workspace"):
                    raise Problem("Связь с шаблоном изменилась. Проверьте настройки профиля.")
                p = c.execute("""SELECT * FROM profiles WHERE id=? AND archived=1
                                 AND github_template=1 AND revision=?""",
                              (p["github_workspace"], payload.get("workspace_revision"))).fetchone()
                if not p:
                    raise Problem("Шаблон GitHub изменился. Обновите список и выберите его заново.")
            if p["archived"] and not (p["github_template"] and link == usage.GITHUB_PAGE):
                raise Problem("Сначала верните профиль из архива.")
            exe = self.browsers.get(p["engine"])
            if not exe:
                raise Problem("Этот браузер не найден. Установите его или сделайте копию для другого браузера.")
            folder = self.folder(p["id"])
            if not folder.is_dir():
                raise Problem("Папка профиля отсутствует. Проверьте локальные данные.")
            route = self.book.route(c, p["proxy"])
            already_running = self.alive(p["pid"])
            addon_dir = None
            if not already_running:
                try:
                    color = identity.character_color(p["character"], p["color"])
                    identity.apply_chrome_identity(folder, p["number"] or 0, p["name"], color["hex"],
                                                   p["mascot"], p["character"][:1])
                except OSError:
                    raise Problem("Не удалось обновить настройки Chrome. Проверьте блокировку, Preferences и Local State.") from None
                if self.receiver and p["engine"] in AUTO_ENGINES:
                    link_info = c.execute("SELECT disabled,reload FROM readings WHERE uid=?", (p["id"],)).fetchone()
                    if not link_info or not link_info["disabled"]:
                        addon_dir = usage.prepare(self, c, p["id"], bool(link_info and link_info["reload"]))
            prefs = dict(c.execute("SELECT key,value FROM ui_settings"))
            chatgpt_dir = None
            # Keep the user's own Web Store installation (including disabled
            # copies) in charge. Neither extension depends on the other.
            if (not already_running and self.chatgpt_dir and prefs.get("chatgpt", 1)
                    and p["engine"] in AUTO_ENGINES
                    and not (folder / "Default" / "Extensions" / CHATGPT_EXTENSION_ID).exists()):
                chatgpt_dir = self.chatgpt_dir
            args = browser_args(exe, folder, route, link or p["home"], check,
                                extension_dir=addon_dir, chatgpt_dir=chatgpt_dir, engine=p["engine"],
                                compact=not standalone and not link and bool(prefs.get("compact", DEFAULT_COMPACT)))
            proc = self.runner(args)
            if link and already_running:
                threading.Thread(target=proc.wait, daemon=True).start()
                return {}
            self.chats.forget(p["id"])
            # @full-only
            with self.contact_lock:
                self.extension_observed.discard(p["id"])
            # @end-full
            c.execute("UPDATE profiles SET pid=?, launched=?, revision=revision+1 WHERE id=?",
                      (proc.pid, int(time.time() * 1000), p["id"]))
        try:
            proc.wait(timeout=0.65)
        except subprocess.TimeoutExpired:
            threading.Thread(target=proc.wait, daemon=True).start()
            return {}
        raise Problem("Браузер сразу завершил работу. Закройте его фоновые процессы и проверьте установку.")

    def _parse_bulk_line(self, raw_line: str):
        line = raw_line.strip()
        if not line or line.startswith("#"):
            return None
        # Never interpret an unknown suffix as a public profile note.
        head, sep, sub_date = line.partition("|")
        sub_date = sub_date.strip()
        if sep and not (re.fullmatch(r"\d{4}-\d{2}-\d{2}", sub_date)
                        or re.fullmatch(r"\d{1,2}\s+[а-яА-ЯёЁ]{3,15}", sub_date)):
            raise ValueError()
        separator = "\t" if "\t" in head else (";" if ";" in head and ":" not in head else ":")
        parts = head.split(separator, 2)
        if len(parts) < 2:
            raise ValueError()
        login, password = parts[0].strip(), parts[1]
        if not (1 <= len(login) <= 254 and 1 <= len(password) <= 512):
            raise ValueError()
        totp = vault.normalize_totp_secret(parts[2]) if len(parts) == 3 else ""
        if len(parts) == 3 and not totp:
            raise ValueError()
        return dict(login=login, password=password, totp=totp, note="", sub_date=sub_date)

    def bulk_import(self, data):
        engine = field(data, "engine", 32, True)
        if engine not in self.browsers:
            raise Problem("Выбранный браузер не установлен.")
        account_template_id = data.get("account_template_id") or ""
        raw_proxies = data.get("proxies") or []
        if not isinstance(raw_proxies, list) or (not raw_proxies and not account_template_id):
            raise Problem("Выберите хотя бы один прокси для завоза.")
        proxies = [proxy_address(str(px).strip()) for px in raw_proxies[:50]]
        site = field(data, "site", 200) or "chatgpt.com"
        sub_default = field(data, "sub_date", 32)
        collection = field(data, "collection", 36)
        template_id = data.get("template_id") or ""
        tags = profile_tags(data["tags"]) if "tags" in data else None
        if account_template_id and template_id:
            raise Problem("Выберите один шаблон.")
        home = DEFAULT_HOME if account_template_id else start_page(field(data, "home", 2048))
        home = home or DEFAULT_HOME
        if data.get("copy_session"):
            raise Problem("Шаблон передаёт только закладки.")

        raw_text = data.get("text", "")
        if not isinstance(raw_text, str):
            raise Problem("Неверный текст списка.")
        entries = []
        for number, ln in enumerate(raw_text.splitlines(), 1):
            try:
                parsed = self._parse_bulk_line(ln)
            except ValueError:
                raise Problem(f"Строка {number} не распознана. Проверьте разделители, дату и формат 2FA.") from None
            if parsed:
                entries.append(parsed)
        clone_count = data.get("clone_count", 0)
        if not entries:
            if not (type(clone_count) is int and 1 <= clone_count <= 50):
                raise Problem("Укажите число чистых профилей от 1 до 50 или заполните список.")
            entries = [{"login": "", "password": "", "totp": "", "note": "", "sub_date": ""} for _ in range(clone_count)]
        if len(entries) > 50:
            raise Problem("За один раз можно добавить до 50 профилей.")

        created_ids = []
        created_folders = []
        skipped = 0
        try:
            with self.tx() as c:
                tpl_folder = None
                tpl = None
                if account_template_id:
                    tpl = self.account_template(c, account_template_id)
                    tpl_folder = self.folder(tpl["id"])
                    if not proxies:
                        proxies = [tpl["proxy"]]
                elif template_id:
                    if not re.fullmatch("[0-9a-f]{32}", str(template_id)):
                        raise Problem("Неверный шаблон профиля.")
                    tpl = c.execute("SELECT * FROM profiles WHERE id=?", (template_id,)).fetchone()
                    if not tpl:
                        raise Problem("Шаблон профиля не найден.")
                    if tpl["archived"] or self.alive(tpl["pid"]):
                        raise Problem("Сначала закройте профиль-шаблон и убедитесь, что он не в архиве.")
                    tpl_folder = self.folder(tpl["id"])
                if tags is None:
                    tags = tpl["tags"] if tpl else "[]"
                for px in proxies:
                    proxy_book.register(c, px)

                existing = c.execute("SELECT number, color, mascot, namekey, character FROM profiles").fetchall()
                num = max((r["number"] or 0 for r in existing), default=0)
                used_c = [r["color"] for r in existing if r["color"]]
                used_m = [r["mascot"] for r in existing if r["mascot"]]
                taken_keys = {r["namekey"] for r in existing}
                used = {characters.slot(r["character"]) for r in existing}

                for idx, entry in enumerate(entries):
                    num += 1
                    nick, mas = characters.first_free(used)
                    used.add(characters.slot(nick))
                    candidate = characters.profile_name(nick, taken_keys)
                    taken_keys.add(candidate.casefold())

                    col, _ = identity.pick_random(used_c, used_m)
                    used_c.append(col)
                    used_m.append(mas)
                    px = proxies[idx % len(proxies)]
                    uid = secrets.token_hex(16)
                    sd = entry["sub_date"] or sub_default
                    note = ""
                    c.execute(
                        """INSERT INTO profiles(id,name,namekey,engine,proxy,home,collection,note,tags,created,
                           number,color,mascot,sub_date,autofill,character)
                           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,?)""",
                        (uid, candidate[:64], candidate[:64].casefold(), engine, px, home, collection,
                         note[:160], tags, time.time_ns() // 1_000_000, num, col, mas, sd, nick),
                    )
                    target = self.folder(uid)
                    target.mkdir(mode=0o700)
                    created_folders.append(target)
                    if tpl_folder:
                        copy_bookmarks(tpl_folder, target)
                    if account_template_id:
                        self.copy_template_credentials(c, account_template_id, uid, site, bool(entry["login"]))
                    if entry["login"] and entry["password"]:
                        tenc = b""
                        if entry["totp"]:
                            tenc = vault.encrypt_secret(entry["totp"])
                        c.execute(
                            "INSERT INTO credentials(uid,site,site_key,login,password_enc,totp_enc,note,created) VALUES(?,?,?,?,?,?,?,?)",
                            (uid, site, vault.normalize_site(site), entry["login"],
                             vault.encrypt_secret(entry["password"]), tenc, entry["note"], int(time.time())),
                        )
                    created_ids.append(uid)
        except Exception:
            for target in created_folders:
                shutil.rmtree(target, ignore_errors=True)
            raise
        failed = []
        if self.receiver:
            for uid in created_ids:
                try:
                    usage.apply(self, {"action": "usage_setup", "id": uid, "reload": False}, Problem)
                except (Problem, OSError, sqlite3.Error, ValueError):
                    failed.append(uid)
        return {"created": len(created_ids), "ids": created_ids, "skipped": skipped,
                "addons_ready": len(created_ids) - len(failed) if self.receiver else 0,
                "addon_failures": failed}

    def stop(self, row):
        pid, uid = row["pid"], row["id"]
        if not pid:
            return True
        if self.alive(pid) and (not self.stopper(pid, self.folder(uid)) or self.alive(pid)):
            return False
        with self.tx() as c:
            updated = c.execute("UPDATE profiles SET pid=0, revision=revision+1 WHERE id=? AND pid=?",
                                (uid, pid)).rowcount
            if updated:
                self.chats.forget(uid)
        return bool(updated)

    def bulk_action(self, data):
        op = field(data, "op", 24, True)
        ids = data.get("ids")
        if not isinstance(ids, list) or not ids or len(ids) > 100:
            raise Problem("Выберите хотя бы один профиль.")
        clean_ids = [uid for uid in ids if isinstance(uid, str) and re.fullmatch("[0-9a-f]{32}", uid)]
        clean_ids = list(dict.fromkeys(clean_ids))
        if not clean_ids:
            raise Problem("Неверные номера профилей.")

        changed = 0
        archived = []
        skipped = 0
        if op == "stop":
            for uid in clean_ids:
                with self.tx() as c:
                    row = c.execute("SELECT id, pid FROM profiles WHERE id=?", (uid,)).fetchone()
                if row and row["pid"] and self.stop(row):
                    changed += 1
                else:
                    skipped += 1
            return {"changed": changed, "skipped": skipped}

        with self.tx() as c:
            existing = {row["id"] for row in c.execute("SELECT id FROM profiles WHERE archived=?",
                                                        (int(op == "restore"),))}
            skipped = len(set(clean_ids) - existing)
            clean_ids = [uid for uid in clean_ids if uid in existing]
            if op == "set_proxy":
                px = proxy_address(field(data, "proxy", 300, True))
                proxy_book.register(c, px)
                for uid in clean_ids:
                    row = c.execute("SELECT id, pid FROM profiles WHERE id=?", (uid,)).fetchone()
                    if not row:
                        continue
                    if self.alive(row["pid"]):
                        skipped += 1
                        continue
                    c.execute("UPDATE profiles SET proxy=?, revision=revision+1 WHERE id=?", (px, uid))
                    changed += 1
            elif op == "set_sub":
                sd = field(data, "sub_date", 32)
                for uid in clean_ids:
                    c.execute("UPDATE profiles SET sub_date=?, revision=revision+1 WHERE id=?", (sd, uid))
                    changed += 1
            elif op == "cooldown":
                hours = data.get("hours", 5)
                if not isinstance(hours, (int, float)) or hours < 0 or hours > 168:
                    raise Problem("Неверное время паузы.")
                until = int(time.time() + hours * 3600) if hours > 0 else 0
                for uid in clean_ids:
                    c.execute("UPDATE profiles SET cooldown_until=?, revision=revision+1 WHERE id=?", (until, uid))
                    changed += 1
            elif op == "randomize":
                for uid in clean_ids:
                    col, mas = identity.pick_random()
                    c.execute("UPDATE profiles SET color=?, mascot=?, revision=revision+1 WHERE id=?", (col, mas, uid))
                    changed += 1
            elif op in ("archive", "restore"):
                flag = int(op == "archive")
                for uid in clean_ids:
                    row = c.execute("SELECT id, pid FROM profiles WHERE id=?", (uid,)).fetchone()
                    if not row:
                        continue
                    if self.alive(row["pid"]) or (not flag and c.execute(
                            "SELECT 1 FROM profiles WHERE id=? AND github_template=1", (uid,)).fetchone()):
                        skipped += 1
                        continue
                    c.execute("UPDATE profiles SET archived=?, revision=revision+1 WHERE id=?", (flag, uid))
                    if flag:
                        archived.append(uid)
                    changed += 1
            else:
                raise Problem("Неизвестная групповая команда.")
        failures = []
        if op in ("randomize", "set_sub", "set_proxy", "restore"):
            failures = [uid for uid in clean_ids if not usage.sync_extension_if_exists(self, uid)]
        for uid in archived:
            self.chats.forget(uid)
        return {"changed": changed, "skipped": skipped, "sync_failed": len(failures)}

    def export_backup(self):
        """Export non-secret profile metadata & proxy book as JSON for safe backup."""
        data = self.listing()
        return {
            "exported": int(time.time()),
            "app": "SwarmIt Browser",
            "proxies": [{"label": q["label"], "address": q["address"]} for q in data["proxies"]],
            "profiles": [
                {
                    "number": p["number"],
                    "character": p["character"],
                    "name": p["name"],
                    "engine": p["engine"],
                    "proxy": p["proxy"],
                    "sub_date": p["sub_date"],
                    "collection": p["collection"],
                    "tags": p["tags"],
                    "mascot": p["mascot"],
                    "color": p["color"],
                    "five": p["usage"].get("five"),
                    "week": p["usage"].get("week"),
                }
                for p in data["profiles"]
            ],
        }

    def _wait_for_board(self, process):
        # The board has its own Windows AppUserModelID and can outlive the manager window.
        watcher = taskbar.TaskbarWatcher(self, title=native_text(
            "SWARM IT  ·  Board",
            "SWARM IT  ·  Доска"), pid=process.pid, flash=False)
        watcher.start()
        try:
            process.wait()
        finally:
            watcher.stop()
            watcher.join(3)

    def open_workspace(self, *, browser_channel=None, plan=None):
        board = browser_channel is not None
        with self.workspace_lock:
            current = self.board_process if board else self.groups_process
            if current is not None and current.poll() is None:
                raise Problem("Доска уже открыта." if board else "Группы уже открыты.")
            if board:
                if plan is not None:
                    ids,tabs,_=self.plan.parse(plan,save=True)
                    self.plan.selection,self.plan.tabs=ids,tabs
                    if not ids and not tabs:return {"empty":True}
                # @full-only
                # Each new board starts in browser mode. Explicitly submitted jobs
                # can finish in the manager even after the old window has closed.
                with self.agent_lock:
                    self.agent_enabled = False
                with self.contact_lock:
                    self.board_observed.clear()
                # @end-full
                self.board_chats = ChatState()
                process = rooms.launch(self, Problem, proxy_address, browser_channel=browser_channel)
                self.board_process = process
            else:
                process = rooms.launch(self, Problem, proxy_address)
                self.groups_process = process
            if board:
                threading.Thread(target=self._wait_for_board, args=(process,), daemon=True).start()
            else:
                threading.Thread(target=process.wait, daemon=True).start()
        return {}

    # @full-only
    def _agent_request(self, action, data):
        if action in ("handoff_read", "handoff_write"):
            try:
                return {"value": handoff(data)}
            except ValueError as exc:
                raise Problem("Не синхронизировано. " + str(exc)) from None
        if action in ("relay_plan", "relay_check", "relay_login"):
            try:
                if action == "relay_check":
                    return {"value": check_codex()}
                if action == "relay_login":
                    return {"value": login_codex()}
                return {"value": suggest_routes(data.get("text"), data.get("team"))}
            except RuntimeError as exc:
                raise Problem(str(exc)) from None
        if action in ("enqueue", "jobs", "retry", "clear", "cancel"):
            try:
                return self.tasks.request(data)
            except ValueError as exc:
                raise Problem(str(exc) or "Проверьте задачи и число агентов.") from None
    # @end-full

    def browser_request(self, data):
        if not isinstance(data, dict):
            raise ValueError()
        action = data.get("action")
        # @full-only
        if action == "agent_mode":
            enabled = data.get("enabled")
            if type(enabled) is not bool:
                raise ValueError()
            with self.agent_lock:
                if not enabled and (self.agent_calls or (self.tasks and self.tasks.outstanding)):
                    raise Problem("Дождитесь завершения операций Codex. Ожидающие задачи можно отменить в очереди.")
                if enabled and self.tasks is None:
                    self.tasks = TaskQueue()
                self.agent_enabled = enabled
                return {"enabled": enabled}
        if action in ("handoff_read", "handoff_write", "relay_plan", "relay_check", "relay_login",
                      "enqueue", "jobs", "retry", "clear", "cancel"):
            with self.agent_lock:
                if not self.agent_enabled:
                    raise Problem("Сначала включите режим Codex на доске.")
                self.agent_calls += 1
            try:
                return self._agent_request(action, data)
            finally:
                with self.agent_lock:
                    self.agent_calls -= 1
        # @end-full
        if action == "roster":
            with self.tx(write=False) as c:
                rows = c.execute("""SELECT id,name,revision,home,character,mascot,pid FROM profiles
                                    WHERE archived=0 ORDER BY number""").fetchall()
                # @full-only
                readings = usage.readings(c)
                limits = monitor.snapshots(c)
                # @end-full
            running = {r["id"] for r in rows if self.alive(r["pid"])}
            # @full-only
            answers = self.chats.answer_counts()
            board_answers = self.board_chats.answer_counts()
            # @end-full
            status = self.chat_snapshot(running)
            profiles = []
            for row in rows:
                item = dict(row)
                del item["pid"]
                item["running"] = row["id"] in running
                chat = status.get(row["id"], {})
                item["state"] = chat.get("state")
                item["unread"] = chat.get("unread", 0)
                # @full-only
                item["answers"] = answers.get(row["id"], 0) + board_answers.get(row["id"], 0)
                item["limits"] = self.limits(limits, item, readings.get(row["id"], {}))
                # @end-full
                profiles.append(item)
            result = {"profiles": self.plan.roster(profiles)}
            # @full-only
            if self.agent_enabled:
                result["outstanding"] = self.tasks.outstanding
            # @end-full
            return result
        uid = field(data, "profile_id", 32, True)
        if not re.fullmatch("[a-f0-9]{32}", uid):
            raise ValueError()
        custom=self.plan.web_request(uid,action)
        if custom is not None:return custom
        if action == "external":
            with self.tx(write=False) as c:
                profile = self.resolve(c, {"id": uid, "revision": data.get("revision")}, allow_running=True)
            if self.alive(profile["pid"]):
                return self.layouts.perform({"action": "layout_focus", "id": uid})
            return self.run({"id": uid, "revision": profile["revision"]}, False, standalone=True)
        with self.tx(write=action in ("rename", "limits", "web_limits", "add_login")) as c:
            profile = c.execute("SELECT * FROM profiles WHERE id=? AND archived=0", (uid,)).fetchone()
            if not profile:
                raise Problem("Профиль недоступен. Обновите доску.")
            if action == "extensions":
                return {"extensions": usage.profile_extensions(self.folder(uid))}
            if action == "route":
                return {"proxy": self.book.route(c, profile["proxy"])}
            # @full-only
            if action == "web_limits":
                activity = data.get("activity", "open")
                if activity not in ("open","generating","done","idle","login","limit"):
                    raise ValueError()
                monitor.observe(c, uid, "webview", data.get("sample"))
                self.board_chats.update(uid, 0, "closed" if activity == "open" else activity)
                external = self.alive(profile["pid"])
                with self.contact_lock:
                    self.board_observed.add(uid)
                    if not external:
                        self.refresh_requests.pop(uid, None)
                return {}
            if action == "limits":
                five, week = usage.validate(data)
                if five is None and week is None:
                    raise ValueError()
                c.execute("""INSERT INTO readings(uid,five,week,stamp,source) VALUES(?,?,?,?,'webview')
                             ON CONFLICT(uid) DO UPDATE SET five=excluded.five,week=excluded.week,
                             stamp=excluded.stamp,source=excluded.source""", (uid, five, week, int(time.time())))
                return {}
            # @end-full
            if action == "add_login":
                if set(data) != {"action", "profile_id", "url", "login", "password"}:
                    raise ValueError()
                url = usage.site_credential_url(data["url"])
                site = "https://" + urlsplit(url).netloc
                if len(site) > 200:
                    raise ValueError()
                login = field(data, "login", 254, True)
                password = data["password"]
                if not isinstance(password, str) or not 1 <= len(password) <= 512:
                    raise Problem("Введите пароль длиной до 512 символов.")
                if c.execute("SELECT 1 FROM credentials WHERE uid=? AND site_key=? AND login=?",
                             (uid, vault.normalize_site(site), login)).fetchone():
                    raise Problem("Логин уже сохранён. Измените пароль в менеджере профилей.")
                vault.add_login(c, uid, site, login, password)
                return {}
            if action == "credentials":
                if ("id" in data) != ("field" in data):
                    raise ValueError()
                try:
                    payload = {key: value for key, value in data.items() if key not in ("action", "profile_id")}
                    return usage.site_credentials(c, uid, payload)
                except OSError as exc:
                    raise Problem(str(exc)) from None
            if action != "rename":
                raise ValueError()
            if type(data.get("revision")) is not int or data["revision"] != profile["revision"]:
                raise Problem("Профиль уже изменился. Повторите переименование.")
            name = field(data, "name", 64, True)
            if name == profile["name"]:
                return {"name": name, "revision": profile["revision"]}
            if c.execute("SELECT 1 FROM profiles WHERE id<>? AND namekey=?", (uid, name.casefold())).fetchone():
                raise Problem("Такое имя уже есть. Проверьте также архив.")
            revision = profile["revision"] + 1
            c.execute("UPDATE profiles SET name=?,namekey=?,revision=? WHERE id=?",
                      (name, name.casefold(), revision, uid))
        usage.sync_extension_if_exists(self, uid)
        return {"name": name, "revision": revision}

    def perform(self, data):
        if not isinstance(data, dict):
            raise Problem("Неверная команда.")
        action = data.get("action")
        if action=="web_append":return self.plan.append(data)
        # @full-only
        if action=="enrollment":
            import signup
            return signup.perform(self,data)
        if action=="web_submit":return self.plan.submit(data)
        if action=="web_jobs":return self.plan.summary()
        if action in ("web_retry","web_stop"):return self.plan.control(data.get("id"),action=="web_stop")
        if action == "open_groups":
            return self.open_workspace()
        # @end-full
        if action in ("proxy_new", "proxy_update", "proxy_remove", "proxy_test"):
            return self.book.perform(action, data)
        if action in ("usage_setup", "usage_off"):
            return usage.apply(self, data, Problem)
        if isinstance(action, str) and action.startswith("layout_"):
            return self.layouts.perform(data)
        # @full-only
        if action == "usage_save":
            return usage.apply(self, data, Problem)
        if action == "refresh_limits":
            with self.tx(write=False) as c:
                row = self.resolve(c, data, allow_running=True)
                if row["archived"]:
                    raise Problem("Профиль недоступен.")
                connected = self.alive(row["pid"])
                if not connected and (not self.board_process or self.board_process.poll() is not None):
                    raise Problem("Откройте ChatGPT на доске или в окне профиля.")
                with self.contact_lock:
                    self.refresh_requests[row["id"]] = time.monotonic() + (40 if connected else 10)
            return {}
        if action == "other_limits":
            with self.tx() as c:
                row = self.resolve(c, data, allow_running=True)
                for service in ("claude", "gemini"):
                    if service not in data:
                        continue
                    val = data[service]
                    if val is None:
                        c.execute("DELETE FROM other_limits WHERE uid=? AND service=?", (row["id"], service))
                    elif type(val) is int and 0 <= val <= 100:
                        c.execute("INSERT OR REPLACE INTO other_limits VALUES(?,?,?,?)",
                                  (row["id"], service, val, int(time.time())))
                    else:
                        raise Problem("Введите целый остаток от 0 до 100%.")
            return {}
        # @end-full
        if action in ("set_rofl", "set_compact", "set_chatgpt"):
            key = action[4:]
            if type(data.get("enabled")) is not bool:
                raise Problem("Выберите режим.")
            with self.tx() as c:
                c.execute("INSERT OR REPLACE INTO ui_settings VALUES(?,?)", (key,int(data["enabled"])))
            return {key: data["enabled"]}
        if action in ("cred_list", "cred_save", "cred_reveal", "cred_delete", "cred_totp",
                      "cred_backup", "cred_restore"):
            return vault.apply(self, data, field, Problem)
        if action == "totp_preview":
            secret = field(data, "secret", 512, True)
            try:
                code, remaining = vault.generate_totp(secret)
            except ValueError as exc:
                raise Problem(str(exc)) from None
            return {"code": code, "remaining": remaining}
        if action == "cooldown":
            hours = data.get("hours", 0)
            if not isinstance(hours, (int, float)) or hours < 0 or hours > 168:
                raise Problem("Неверное время паузы.")
            until = int(time.time() + hours * 3600) if hours > 0 else 0
            with self.tx() as c:
                row = self.resolve(c, data, allow_running=True)
                c.execute("UPDATE profiles SET cooldown_until=?, revision=revision+1 WHERE id=?", (until, row["id"]))
            return {"cooldown_until": until}
        if action == "bulk_import":
            return self.bulk_import(data)
        if action == "bulk_action":
            return self.bulk_action(data)
        if action == "export_backup":
            return self.export_backup()
        # @full-only
        if action == "dashboard":
            return self.run(data, False, usage.USAGE_PAGE)
        # @end-full
        if action == "github":
            return self.run(data, False, usage.GITHUB_PAGE)
        if action == "github_workspace":
            return self.run(data, False, usage.GITHUB_PAGE, shared=True)
        if action == "list":
            return self.listing()
        if action in ("create", "copy", "update"):
            return self.save(action, data)
        if action == "sub_update":
            sub_date = field(data, "sub_date", 32)
            with self.tx() as c:
                row = self.resolve(c, data, allow_running=True)
                c.execute("UPDATE profiles SET sub_date=?, revision=revision+1 WHERE id=?", (sub_date, row["id"]))
            usage.sync_extension_if_exists(self, row["id"])
            return {"sub_date": sub_date}
        if action == "randomize":
            with self.tx() as c:
                row = self.resolve(c, data, allow_running=True)
                others = c.execute("SELECT color, mascot FROM profiles WHERE id!=?", (row["id"],)).fetchall()
                used_c = [r["color"] for r in others if r["color"]]
                used_m = [r["mascot"] for r in others if r["mascot"]]
                # Ensure we actually change at least mascot or color
                new_c, new_m = identity.pick_random(used_c + [row["color"]], used_m + [row["mascot"]])
                c.execute("UPDATE profiles SET color=?, mascot=?, revision=revision+1 WHERE id=?",
                          (new_c, new_m, row["id"]))
            usage.sync_extension_if_exists(self, row["id"])
            m = identity.mascot_info(new_m)
            return {"color": identity.character_color(row["character"], new_c)["hex"],
                    "mascot": new_m, "mascot_name": m["name"], "emoji": m["emoji"]}
        if action == "stop":
            with self.tx() as c:
                row = self.resolve(c, data, allow_running=True)
            return {"stopped": self.stop(row)}
        if action == "open_ext_folder":
            uid = field(data, "id", 32, True)
            if not re.fullmatch("[0-9a-f]{32}", uid):
                raise Problem("Профиль не выбран.")
            target = usage._target(self, uid)
            with self.tx(write=False) as c:
                if not target.is_dir() or not c.execute(
                    "SELECT 1 FROM readings WHERE uid=? AND origin=? AND binding IS NOT NULL",
                    (uid, usage.extension_origin(target))).fetchone():
                    raise Problem("Сначала подготовьте расширение этого профиля.")
            if os.name == "nt":
                os.startfile(str(target))
            return {"path": str(target)}
        if action in ("archive", "restore"):
            with self.tx() as c:
                row = self.resolve(c, data)
                archived = int(action == "archive")
                if row["github_template"] and not archived:
                    c.execute("UPDATE profiles SET github_workspace='',revision=revision+1 WHERE github_workspace=?",
                              (row["id"],))
                c.execute("UPDATE profiles SET archived=?,github_template=?,revision=revision+1 WHERE id=?",
                          (archived, archived and row["github_template"], row["id"]))
            self.chats.forget(row["id"])
            return {}
        if action == "mark_github_template":
            with self.tx() as c:
                row = self.resolve(c, data)
                if not row["archived"] or row["home"] != GITHUB_HOME:
                    raise Problem("Выберите архивный профиль со стартовой страницей GitHub.")
                c.execute("UPDATE profiles SET github_template=1,revision=revision+1 WHERE id=?", (row["id"],))
            return {}
        if action == "delete":
            with self.tx() as c:
                row = self.resolve(c, data)
                if not row["archived"]:
                    raise Problem("Сначала перенесите профиль в архив.")
                folder = self.folder(row["id"])
                addon = usage._target(self, row["id"])
                c.execute("UPDATE profiles SET github_workspace='',revision=revision+1 WHERE github_workspace=?",
                          (row["id"],))
                c.execute("DELETE FROM credentials WHERE uid=?", (row["id"],))
                c.execute("DELETE FROM readings WHERE uid=?", (row["id"],))
                # @full-only
                c.execute("DELETE FROM web_limits WHERE uid=?", (row["id"],))
                # @end-full
                c.execute("DELETE FROM other_limits WHERE uid=?", (row["id"],))
                c.execute("DELETE FROM profiles WHERE id=?", (row["id"],))
            self.chats.forget(row["id"])
            leftovers = []
            for target in (folder, addon):
                try:
                    if target.is_dir():
                        shutil.rmtree(target)
                except OSError:
                    leftovers.append(str(target))
            return {"leftovers": leftovers}
        if action in ("launch", "check"):
            return self.run(data, action == "check")
        raise Problem("Неизвестная команда.")


class Handler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(8)

    def log_message(self, *args):
        pass

    def reply(self, status, content=b"", kind="application/json"):
        if not isinstance(content, bytes):
            content = json.dumps(content, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", kind if kind == "image/png" else kind + "; charset=utf-8")
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "private, max-age=86400, immutable" if kind == "image/png" else "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy", "default-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; "
                         "frame-ancestors 'none'; object-src 'none'; frame-src 'none'")
        self.end_headers()
        self.wfile.write(content)

    def do_GET(self):
        if self.headers.get("Host") != self.server.host or self.path not in ASSETS:
            return self.reply(404)
        file, mime = ASSETS[self.path]
        self.reply(200, (UI / file).read_bytes(), mime)

    def do_POST(self):
        if self.path == "/desk":
            return self.do_desk()
        if (self.path != "/local" or self.headers.get_all("Host") != [self.server.host]
                or self.headers.get_all("Origin") != [self.server.origin]
                or "Transfer-Encoding" in self.headers
                or any(len(self.headers.get_all(h,[])) != 1
                       for h in ("Content-Type", "Content-Length", "X-Polka"))
                or self.headers.get_content_type() != "application/json"
                or not secrets.compare_digest(self.headers.get("X-Polka", "").encode(), self.server.key.encode())):
            return self.reply(403)
        try:
            size = int(self.headers.get("Content-Length", -1))
            if not 0 < size <= 262144:
                return self.reply(413)
            payload = json.loads(self.rfile.read(size).decode("utf-8"))
            self.server.last = time.monotonic()
            if isinstance(payload, dict) and payload.get("action") == "open_browser":
                result = self.server.store.open_workspace(
                    browser_channel=(self.server.origin + "/desk", self.server.desk_key),plan=payload)
            else:
                result = self.server.store.perform(payload)
        except Problem as e:
            return self.reply(400, {"error": str(e)})
        except (ValueError, RecursionError):
            return self.reply(400, {"error": "Не удалось прочитать данные."})
        except (OSError, sqlite3.Error):
            return self.reply(500, {"error": "Не удалось выполнить действие. Проверьте браузер, доступ к папке и место на диске."})
        self.reply(200, result)

    def do_desk(self):
        if (self.headers.get_all("Host") != [self.server.host]
                or "Origin" in self.headers or "Transfer-Encoding" in self.headers
                or any(len(self.headers.get_all(key, [])) != 1
                       for key in ("Content-Type", "Content-Length", "X-SwarmIt-Desk"))
                or self.headers.get_content_type() != "application/json"
                or not secrets.compare_digest(self.headers["X-SwarmIt-Desk"].encode(), self.server.desk_key.encode())):
            return self.reply(403)
        try:
            size = int(self.headers["Content-Length"])
            if not 0 < size <= 262144:
                return self.reply(413)
            payload = json.loads(self.rfile.read(size).decode("utf-8"))
            result = self.server.store.browser_request(payload)
        except Problem as exc:
            return self.reply(400, {"error": str(exc)})
        except (ValueError, RecursionError):
            return self.reply(400, {"error": "Действие недоступно для этой вкладки."})
        except (OSError, sqlite3.Error):
            return self.reply(500, {"error": "Нет доступа к данным профиля."})
        self.reply(200, result)


class Panel(ThreadingHTTPServer):
    request_queue_size = 64

    def __init__(self, store):
        super().__init__(("127.0.0.1", 0), Handler)
        self.store = store
        self.host = "127.0.0.1:" + str(self.server_port)
        self.origin = "http://" + self.host
        self.key = secrets.token_urlsafe(32)
        self.desk_key = secrets.token_urlsafe(32)
        self.last = time.monotonic()
        self.timeout = 1


def main():
    browsers = installed()
    if not browsers:
        raise Problem(native_text(
            "Install Chrome, Edge or Chromium in its default folder and restart SwarmIt Browser.",
            "Установите Chrome, Edge или Chromium в стандартную папку и запустите SwarmIt Browser заново."))
    for name in ("manifest.json", *usage.EXT_ASSETS):
        if not (usage.TEMPLATE / name).is_file():
            raise Problem(native_text(
                "Extract the entire archive. The extension folder is missing.",
                "Распакуйте архив целиком. Не хватает папки extension."))
    for filename, _ in ASSETS.values():
        if not (UI / filename).is_file():
            raise Problem(native_text(
                "Extract the entire archive. Interface files are missing from the ui folder.",
                "Распакуйте архив целиком. Не хватает файлов интерфейса в папке ui."))
    root = data_root()
    if packaged_store() is not None:
        recovery.before_upgrade(root)
    with Panel(Profiles(root, browsers)) as panel, ExitStack() as stack:
        stack.callback(panel.store.book.relays.close)
        try:
            receiver = stack.enter_context(usage.Receiver(panel.store))
        except OSError:
            pass
        else:
            panel.store.receiver = True
            threading.Thread(target=receiver.serve_forever, daemon=True).start()
            stack.callback(receiver.shutdown)
        # @full-only
        if len(sys.argv)==3 and sys.argv[1]=="--open-profile":
            panel.store.open_number(sys.argv[2])
        # @end-full
        url = panel.origin + "/#" + panel.key
        # This separate window is for managing profiles only. It opens no remote site.
        engine, executable = next(iter(browsers.items()))
        args = [executable, "--user-data-dir=" + str(root / "panel"),
                "--no-first-run", "--no-default-browser-check", "--disable-background-mode",
                "--app=" + url, "--window-size=1280,820"]
        if engine == "Edge":
            args.append("--disable-features=msEdgeFRE")
        proc = start_process(args)
        threading.Thread(target=proc.wait, daemon=True).start()
        # Start fail-safe Windows taskbar live-status overlay watcher
        watcher = taskbar.TaskbarWatcher(panel.store, pid=proc.pid)
        watcher.start()
        stack.callback(watcher.join, 3)
        stack.callback(watcher.stop)
        # No resident service: stop after the panel stops sending authenticated heartbeats.
        grace = 8 if packaged_store() is not None else 150
        while True:
            if proc.poll() is not None and time.monotonic() - panel.last >= grace:
                with panel.store.tx(write=False) as c:
                    rows = c.execute("""SELECT p.pid FROM profiles p JOIN proxy_book b ON b.address=p.proxy
                                        WHERE p.pid>0 AND length(b.auth_enc)>0""").fetchall()
                workspace_open = any(process is not None and process.poll() is None for process in
                                     (panel.store.board_process, panel.store.groups_process))
                uses_relay = panel.store.book.relays.servers and any(
                    panel.store.alive(row["pid"]) for row in rows)
                # @full-only
                if panel.store.tasks and panel.store.tasks.outstanding:
                    workspace_open = True
                # @end-full
                if not workspace_open and not uses_relay and not panel.store.plan.busy():
                    break
            panel.handle_request()


def show_error(msg):
    if os.name == "nt":
        ctypes.windll.user32.MessageBoxW(None, msg, "SwarmIt Browser", 0x10)
    elif sys.stderr:
        print(msg, file=sys.stderr)


def startup():
    root = packaged_store()
    if root is None:
        return main()
    with recovery.exclusive(root.parent):
        if sys.argv[1:] == ["--backup"]:
            destination = recovery.backup(root)
            ctypes.windll.user32.MessageBoxW(None, str(destination), native_text(
                "SWARM IT · Backup created",
                "SWARM IT · Копия создана"), 0x40)
        elif sys.argv[1:2] == ["--restore"]:
            snapshots = sorted(p for p in (root.parent/"Backups").glob("*") if (p/"integrity.dpapi").is_file())
            if not snapshots:
                raise Problem(native_text("No local backups found.", "Нет локальных резервных копий."))
            selected = Path(sys.argv[2]).resolve() if len(sys.argv)>2 else snapshots[-1]
            if selected not in snapshots:
                raise Problem(native_text(
                    "Select a backup folder inside Backups.",
                    "Укажите папку копии внутри Backups."))
            prompt = native_text(
                "Restore backup {name}?\nCurrent data will be saved separately.",
                "Восстановить копию {name}?\nТекущие данные сохранятся отдельно.").format(name=selected.name)
            if ctypes.windll.user32.MessageBoxW(None, prompt, "SWARM IT", 0x124)==6:
                previous = recovery.restore(root, selected)
                note = native_text(
                    "Previous store saved in ",
                    "Предыдущее хранилище сохранено в ") + str(previous) if previous.exists() else str(root)
                ctypes.windll.user32.MessageBoxW(None, note, native_text(
                    "SWARM IT · Data restored",
                    "SWARM IT · Данные восстановлены"), 0x40)
        else:
            main()


if __name__ == "__main__":
    if os.name == "nt" and getattr(sys, "frozen", False):
        # Let external Chrome and WebView2 processes load their own DLLs.
        ctypes.windll.kernel32.SetDllDirectoryW(None)
    try:
        startup()
    except Problem as exc:
        show_error(str(exc))
        sys.exit(1)
    except (OSError, sqlite3.Error) as exc:
        show_error(native_text(
            "Could not open the manager. Check the browser installation and local folder permissions.\n",
            "Не удалось открыть менеджер. Проверьте установку браузера и права на локальную папку.\n") + str(exc))
        sys.exit(1)
