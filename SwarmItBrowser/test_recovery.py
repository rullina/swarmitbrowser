from contextlib import closing
import os
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from app_paths import persistent_store
import polka
from polka import Profiles
import recovery


class OfflineRecoveryTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.app = Path(temp.name) / "old build"
        self.portable = self.app / "profiles"
        self.root = Path(temp.name) / "LocalAppData" / "SwarmItBrowser" / "profiles"
        store = Profiles(self.portable, {"Chrome": "fixture"})
        uid = store.save("create", {"name": "fixture", "engine": "Chrome",
                                     "proxy": "http://proxy.example:8080"})["id"]
        self.marker = Path("profiles") / uid / "marker"
        (self.portable / self.marker).write_text("original")
        persistent_store(self.app, self.root)
        if os.name != "nt":
            # Only Windows tests use the real DPAPI provider.
            for name, function in (("encrypt_secret", str.encode), ("decrypt_secret", bytes.decode)):
                stub = patch.object(recovery.vault, name, function)
                stub.start()
                self.addCleanup(stub.stop)

    def test_english_restore_confirmation_and_cancel(self):
        snapshot = self.root.parent / "Backups" / "copy {1}"
        snapshot.mkdir(parents=True)
        (snapshot / "integrity.dpapi").touch()
        with patch("app_paths._ENGLISH", True), patch("polka.packaged_store", return_value=self.root), \
                patch("sys.argv", ["SwarmIt", "--restore"]), patch("recovery.restore") as restore, \
                patch("ctypes.windll", create=True) as windows:
            box = windows.user32.MessageBoxW
            box.return_value = 7
            polka.startup()
            box.assert_called_once_with(None, "Restore backup copy {1}?\nCurrent data will be saved separately.",
                                        "SWARM IT", 0x124)
            restore.assert_not_called()
            box.return_value = 6
            restore.return_value = self.portable
            polka.startup()
            restore.assert_called_once_with(self.root, snapshot)
            box.assert_called_with(None, "Previous store saved in " + str(self.portable),
                                   "SWARM IT · Data restored", 0x40)

    def test_english_recovery_error(self):
        with patch("app_paths._ENGLISH", True), self.assertRaisesRegex(OSError, "missing profiles.sqlite3"):
            recovery.check_database(self.app)

    def test_new_location_and_rollback(self):
        snapshot = recovery.backup(self.root)
        (self.root / self.marker).write_text("edited")
        self.assertEqual(persistent_store(self.app.parent / "next build", self.root), self.root)
        self.assertEqual((self.root / self.marker).read_text(), "edited")
        self.assertEqual((self.portable / self.marker).read_text(), "original")
        previous = recovery.restore(self.root, snapshot)
        self.assertEqual((previous / self.marker).read_text(), "edited")
        self.assertEqual((self.root / self.marker).read_text(), "original")
        recovery.check_database(self.root)

    def test_damaged_copy_does_not_replace_current(self):
        snapshot = recovery.backup(self.root)
        (snapshot / "profiles" / self.marker).write_text("changed")
        with self.assertRaises(OSError):
            recovery.restore(self.root, snapshot)
        self.assertEqual((self.root / self.marker).read_text(), "original")
        self.assertFalse(list(self.root.parent.glob("before-restore-*")))

    def test_offline_only_and_recover_bad_db(self):
        snapshot = recovery.backup(self.root)
        db = self.root / "profiles.sqlite3"
        with closing(sqlite3.connect(db)) as conn, conn:
            conn.execute("UPDATE profiles SET pid=?", (os.getpid(),))
        with self.assertRaises(OSError):
            recovery.backup(self.root)
        with self.assertRaises(OSError):
            recovery.restore(self.root, snapshot)
        db.write_bytes(b"broken database")
        previous = recovery.restore(self.root, snapshot)
        self.assertEqual((previous / db.name).read_bytes(), b"broken database")
        recovery.check_database(self.root)

    def test_failed_publish_rolls_back(self):
        snapshot = recovery.backup(self.root)
        (self.root / self.marker).write_text("before")
        rename = Path.rename

        def fail_publish(source, destination):
            if destination == self.root and source.name == "profiles":
                raise OSError("publish interrupted")
            return rename(source, destination)

        with patch.object(Path, "rename", fail_publish), self.assertRaisesRegex(OSError, "interrupted"):
            recovery.restore(self.root, snapshot)
        self.assertEqual((self.root / self.marker).read_text(), "before")

    def test_pre_migration_sqlite_copy(self):
        with closing(sqlite3.connect(self.root / "profiles.sqlite3")) as db, db:
            db.execute("ALTER TABLE profiles DROP COLUMN github_workspace")
        recovery.before_upgrade(self.root)
        backup, = (self.root.parent / "Backups").glob("before-upgrade-*.sqlite3")
        with closing(sqlite3.connect(backup)) as db:
            self.assertEqual(db.execute("SELECT name FROM profiles").fetchall(), [("fixture",)])
