from contextlib import closing
import json
import os
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from app_paths import persistent_store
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

    def test_profile_order_layout_and_webview_store_survive_verified_snapshot(self):
        store = Profiles(self.root, {"Chrome": "fixture"})
        for name in ("Zulu", "Alpha"):
            store.save("create", dict(name=name, engine="Chrome", proxy="socks5://other.example:1080"))
        roster = store.browser_request({"action": "roster"})["profiles"]
        order = [roster[i]["id"] for i in (2, 0, 1)]
        plan = dict(name="custom", preset="focus", targets=[dict(display="primary", desktop="current")],
                    cells=[dict(uid=uid, desk=0, role="") for uid in order])
        store.layouts.perform(dict(action="layout_save", plan=plan))
        paths = ["groups/seats.json", "groups/views/board/EBWebView/Default/Local Storage/leveldb/000003.log",
                 f"groups/views/{order[0]}/EBWebView/Default/Network/Cookies", f"profiles/{order[1]}/Local State"]
        for path in paths:
            target = self.root / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(json.dumps(order).encode())
        snapshot = recovery.backup(self.root)
        (self.root / paths[0]).write_bytes(b"changed")
        before = recovery.inventory(self.root)
        self.assertEqual(recovery.verify(self.root, snapshot), 3)
        self.assertEqual(before, recovery.inventory(self.root))
        recovery.restore(self.root, snapshot)
        restored = Profiles(self.root, store.browsers)
        self.assertEqual(restored.browser_request({"action": "roster"})["profiles"], roster)
        self.assertEqual(restored.layouts.plans()[0]["cells"], plan["cells"])
        for path in paths:
            self.assertEqual(json.loads((self.root / path).read_bytes()), order)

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
            recovery.verify(self.root, snapshot)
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
