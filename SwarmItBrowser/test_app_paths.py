from pathlib import Path
import shutil
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from app_paths import profile_store


class ProfileStoreTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.app = Path(temp.name) / "SwarmIt Browser"
        self.app.mkdir()
        self.local = self.app / "profiles"
        self.legacy = Path(temp.name) / "PolkaProfiles"
        legacy_path = patch("app_paths.legacy_profile_store", return_value=self.legacy)
        legacy_path.start()
        self.addCleanup(legacy_path.stop)

    def test_fresh_install_creates_store_next_to_app(self):
        self.assertEqual(profile_store(self.app), self.local)
        self.assertTrue(self.local.is_dir())
        self.assertFalse(self.legacy.exists())

    def test_copies_legacy_store_once(self):
        files = ("profiles.sqlite3", "profiles/id/Default/Network/Cookies", "groups/views/id/Preferences")
        for relative in files:
            old = self.legacy / relative
            old.parent.mkdir(parents=True, exist_ok=True)
            old.write_bytes(relative.encode())

        self.assertEqual(profile_store(self.app), self.local)
        for relative in files:
            self.assertEqual((self.local / relative).read_bytes(), relative.encode())
            self.assertEqual((self.legacy / relative).read_bytes(), relative.encode())

        (self.local / files[0]).write_bytes(b"local update")
        self.assertEqual(profile_store(self.app), self.local)
        self.assertEqual((self.local / files[0]).read_bytes(), b"local update")

    def test_failed_copy_can_be_retried(self):
        self.legacy.mkdir()
        (self.legacy / "profiles.sqlite3").write_bytes(b"fixture")

        def fail_copy(source, destination, **kwargs):
            destination.mkdir()
            (destination / "profiles.sqlite3").write_bytes(b"partially copied")
            raise OSError("Copy interrupted")

        with patch("app_paths.shutil.copytree", side_effect=fail_copy):
            with self.assertRaisesRegex(OSError, "Copy interrupted"):
                profile_store(self.app)
        self.assertEqual(list(self.app.iterdir()), [])
        self.assertEqual(profile_store(self.app), self.local)
        self.assertEqual((self.local / "profiles.sqlite3").read_bytes(), b"fixture")

    def test_concurrent_start_keeps_first_store(self):
        self.legacy.mkdir()
        (self.legacy / "profiles.sqlite3").write_bytes(b"legacy")
        copytree = shutil.copytree

        def other_start_wins(source, destination, **kwargs):
            copytree(source, destination, **kwargs)
            self.local.mkdir()
            (self.local / "profiles.sqlite3").write_bytes(b"local")

        with patch("app_paths.shutil.copytree", side_effect=other_start_wins):
            self.assertEqual(profile_store(self.app), self.local)
        self.assertEqual((self.local / "profiles.sqlite3").read_bytes(), b"local")
        self.assertEqual(list(self.app.iterdir()), [self.local])
