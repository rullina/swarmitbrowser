"""Locate app assets and the local profile store."""
import os
from pathlib import Path
import shutil
import sys
from tempfile import TemporaryDirectory

APP_DIR = (Path(sys.executable) if getattr(sys, "frozen", False) else Path(__file__)).resolve().parent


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
        raise OSError("Распакуйте программу в отдельную папку вне старого хранилища профилей.")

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
