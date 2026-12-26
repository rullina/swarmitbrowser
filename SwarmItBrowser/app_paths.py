"""Locate app assets and the local profile store."""
import os
from pathlib import Path
import shutil
import sys
from tempfile import TemporaryDirectory

APP_DIR = (Path(sys.executable) if getattr(sys, "frozen", False) else Path(__file__)).resolve().parent


def english_labels(folder):
    """Use the manager language set by --english-labels in both Windows editions."""
    try:
        with (folder / "ui" / "index.html").open("rb") as page:
            return b'<html lang="en">' in page.read(256)
    except OSError:
        # Startup must still report missing files in the default language.
        return False


_ENGLISH = english_labels(APP_DIR)


def native_text(english, original):
    """Select native Windows text only. Keep HTTP and WebView2 messages stable."""
    return english if _ENGLISH else original


def packaged_store() -> Path | None:
    if os.name != "nt" or not getattr(sys, "frozen", False):
        return None
    local = os.environ.get("LOCALAPPDATA", "")
    if not Path(local).is_absolute():
        raise OSError(native_text("Could not determine LOCALAPPDATA.", "Не удалось определить LOCALAPPDATA."))
    edition = "SwarmItMulti" if Path(sys.executable).stem.lower()=="swarmitmulti" else "SwarmItBrowser"
    return Path(local) / edition / "profiles"


def persistent_store(app_dir, root):
    """Only the first packaged launch adopts a portable store. Never merge two identities."""
    from recovery import check_database, copy_verified, reject_link
    root.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    reject_link(root.parent)
    if root.exists():
        reject_link(root)
        return root
    if any(root.parent.glob("before-restore-*")):
        raise OSError(native_text(
            "The profile store is missing after restore. Check the before-restore folder and Restore.cmd.",
            "Хранилище отсутствует после восстановления. Проверьте папку before-restore и Restore.cmd."))
    old = app_dir / "profiles"
    if not old.exists():
        old = legacy_profile_store()
    if not old or not old.exists():
        root.mkdir(mode=0o700)
        return root
    if root.resolve().is_relative_to(old.resolve()):
        raise OSError(native_text(
            "Choose an application folder outside the data store.",
            "Выберите папку приложения вне хранилища данных."))
    reject_link(old)
    check_database(old)
    with TemporaryDirectory(prefix=".migrating-", dir=root.parent) as staging:
        copied = Path(staging) / "profiles"
        copy_verified(old, copied)
        copied.rename(root)
    return root


def legacy_profile_store() -> Path | None:
    if os.name == "nt":
        local_app_data = os.environ.get("LOCALAPPDATA")
        return Path(local_app_data) / "PolkaProfiles" if local_app_data else None
    if sys.platform == "darwin":
        return Path.home() / "Library/Application Support/PolkaProfiles"
    return Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local/share") / "polka-profiles"


def profile_store(app_dir: Path) -> Path:
    root = app_dir / "profiles"
    if root.exists():
        return root
    legacy = legacy_profile_store()
    if legacy is None or not legacy.is_dir():
        root.mkdir(mode=0o700, exist_ok=True)
        return root
    if root.resolve().is_relative_to(legacy.resolve()):
        raise OSError(native_text(
            "Extract the app to a separate folder outside the old profile store.",
            "Распакуйте программу в отдельную папку вне старого хранилища профилей."))

    # Publish the completed copy in one rename so a failed copy can be retried.
    with TemporaryDirectory(prefix=".profiles-migration-", dir=app_dir) as staging:
        copied = Path(staging) / "profiles"
        shutil.copytree(legacy, copied, symlinks=True)
        try:
            copied.rename(root)
        except OSError:
            if not root.is_dir():
                raise
    return root
