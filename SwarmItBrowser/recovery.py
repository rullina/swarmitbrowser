"""Offline, same-user recovery. Never extract user-supplied archives or expose secrets via HTTP."""
from __future__ import annotations

from contextlib import closing, contextmanager
from datetime import datetime
from pathlib import Path
import hashlib
import os
import secrets
import shutil
import sqlite3
import stat
import tempfile

from app_paths import native_text
from browser_runtime import process_exists
import vault

SEAL_PREFIX = "SwarmItBackup/1:"


@contextmanager
def exclusive(parent):
    """Serialize startup, migration and recovery across packaged versions."""
    parent.mkdir(exist_ok=True, parents=True, mode=0o700)
    with (parent / ".manager.lock").open("a+b") as file:
        if os.name == "nt":
            import msvcrt
            file.seek(0)
            try:
                msvcrt.locking(file.fileno(), msvcrt.LK_NBLCK, 1)
            except OSError:
                raise OSError(native_text(
                    "Close the manager, board and profiles. Wait for SWARM IT to exit.",
                    "Закройте менеджер, доску и профили. Дождитесь завершения SWARM IT.")) from None
        yield


def check_database(root, *, offline=True):
    db = root / "profiles.sqlite3"
    if not db.is_file():
        raise OSError(native_text(
            "The profile store is missing profiles.sqlite3.",
            "В хранилище нет profiles.sqlite3."))
    reject_link(root)
    reject_link(db)
    reject_link(root / "profiles")
    with closing(sqlite3.connect(db.resolve().as_uri()+"?mode=ro", uri=True)) as c:
        if c.execute("PRAGMA quick_check").fetchall() != [("ok",)]:
            raise OSError(native_text(
                "The profile database failed its integrity check.",
                "Нарушена целостность базы профилей."))
        for uid, pid in c.execute("SELECT id,pid FROM profiles"):
            if not isinstance(uid, str) or len(uid)!=32 or any(ch not in '0123456789abcdef' for ch in uid):
                raise OSError(native_text(
                    "Invalid profile ID in the database.",
                    "Некорректный идентификатор в базе профилей."))
            profile = root / "profiles" / uid
            if not profile.is_dir():
                raise OSError(native_text(
                    "A profile folder is missing. The original store is intact.",
                    "Пропущен каталог профиля. Исходное хранилище сохранено."))
            reject_link(profile)
            if offline and process_exists(pid):
                raise OSError(native_text(
                    "Close the profile windows and wait for the browser to exit first.",
                    "Сначала закройте окна профилей и дождитесь завершения браузера."))


def reject_link(path):
    info = path.lstat()
    if path.is_symlink() or getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT:
        raise OSError(native_text(
            "Copy canceled. The store contains a link or reparse point.",
            "Ссылка или точка повторной обработки в хранилище. Копирование отменено."))


def inventory(root):
    """Hash all relative paths and file contents, including empty profile directories."""
    reject_link(root)
    digest = hashlib.sha256()
    def visit(path):
        for child in sorted(path.iterdir(), key=lambda p:p.name):
            reject_link(child)
            relative = child.relative_to(root).as_posix().encode("utf-8")
            digest.update(relative+b"\0")
            if child.is_dir():
                digest.update(b"D")
                visit(child)
            elif child.is_file():
                digest.update(b"F")
                h = hashlib.sha256()
                with child.open("rb") as source:
                    for chunk in iter(lambda:source.read(1024*1024),b""):
                        h.update(chunk)
                digest.update(h.digest())
            else:
                raise OSError(native_text(
                    "Unsupported file type in the profile store.",
                    "Неподдерживаемый тип файла в хранилище."))
    visit(root)
    return digest.hexdigest()


def copy_verified(source, target, expected=None):
    fingerprint = inventory(source)
    if expected is not None and fingerprint != expected:
        raise OSError(native_text("The backup is damaged or has changed.", "Резервная копия повреждена или изменена."))
    shutil.copytree(source, target, symlinks=True)
    if inventory(target) != fingerprint or inventory(source) != fingerprint:
        raise OSError(native_text("The copy differs from the original.", "Содержимое копии отличается от оригинала."))
    check_database(target, offline=False)
    return fingerprint


def backup(root):
    check_database(root)
    copies = root.parent / "Backups"
    copies.mkdir(mode=0o700, exist_ok=True)
    reject_link(copies)
    dest = copies / (datetime.now().strftime("%Y%m%d-%H%M%S-")+secrets.token_hex(3))
    with tempfile.TemporaryDirectory(dir=copies) as temp:
        stage = Path(temp)/"complete"
        stage.mkdir()
        copy_verified(root, stage/"profiles")
        fingerprint = inventory(stage/"profiles")
        # The OS protects the seal as well as the existing vault and proxy secrets.
        (stage/"integrity.dpapi").write_bytes(vault.encrypt_secret(SEAL_PREFIX+fingerprint))
        stage.rename(dest)
    return dest


def restore(root, snapshot):
    copies = root.parent/"Backups"
    if snapshot.parent != copies or not snapshot.is_dir():
        raise OSError(native_text("Select a local backup.", "Выберите локальную резервную копию."))
    for path in (copies, snapshot, snapshot/"integrity.dpapi"):
        reject_link(path)
    seal = vault.decrypt_secret((snapshot/"integrity.dpapi").read_bytes())
    if not seal.startswith(SEAL_PREFIX):
        raise OSError(native_text("Unknown backup format.", "Неизвестный формат резервной копии."))
    if root.exists():
        reject_link(root)
        # A broken database or missing profile folder may be the reason to restore.
        # Keep the whole old tree, and refuse to proceed if any known PID is alive.
        db = root / "profiles.sqlite3"
        if db.is_file():
            reject_link(db)
            try:
                with closing(sqlite3.connect(db.resolve().as_uri()+"?mode=ro", uri=True)) as conn:
                    if any(process_exists(pid) for pid, in conn.execute("SELECT pid FROM profiles")):
                        raise OSError(native_text(
                            "Close the profile windows before restoring.",
                            "Закройте окна профилей перед восстановлением."))
            except sqlite3.DatabaseError as exc:
                if getattr(exc, "sqlite_errorname", "") not in {"SQLITE_NOTADB", "SQLITE_CORRUPT"}:
                    raise
    previous = root.parent/("before-restore-"+secrets.token_hex(6))
    with tempfile.TemporaryDirectory(dir=root.parent) as temp:
        stage = Path(temp)/"profiles"
        copy_verified(snapshot/"profiles", stage, seal.split(":",1)[1])
        # Old process IDs must not attach new windows to unrelated processes.
        with closing(sqlite3.connect(stage/"profiles.sqlite3")) as db, db:
            db.execute("UPDATE profiles SET pid=0")
        if root.exists():
            root.rename(previous)
        try:
            stage.rename(root)
        except OSError:
            if previous.exists():
                previous.rename(root)
            raise
    return previous


def before_upgrade(root):
    """Preserve a consistent SQLite image once before migrating a pre-workspace store."""
    source = root/"profiles.sqlite3"
    if not source.is_file():
        return
    with closing(sqlite3.connect(source.resolve().as_uri()+"?mode=ro", uri=True)) as c:
        cols = {r[1] for r in c.execute("PRAGMA table_info(profiles)")}
        if not cols or "github_workspace" in cols:
            return
        folder=root.parent/"Backups"
        folder.mkdir(exist_ok=True,mode=0o700)
        reject_link(folder)
        with tempfile.TemporaryDirectory(dir=folder) as temp:
            path=Path(temp)/"profiles.sqlite3"
            with closing(sqlite3.connect(path)) as dest:
                c.backup(dest)
                if dest.execute("PRAGMA quick_check").fetchall()!=[("ok",)]:
                    raise OSError(native_text(
                        "Could not verify the database backup.",
                        "Не удалось проверить резервную копию базы."))
            path.rename(folder/("before-upgrade-"+secrets.token_hex(6)+".sqlite3"))
