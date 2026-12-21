"""Offline checks for the staged SwarmIt Multi manager and extension."""
import argparse
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest

from browser_edition import BROWSER, stage


class MultiChecks(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory(prefix="SwarmIt Multi ")
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.browsers = {"Chromium": "offline-fixture"}
        self.store = polka.Profiles(self.root, self.browsers, runner=self.fail)
        self.store.receiver = True
        self.ids = [
            self.store.perform(dict(action="create", name=f"Profile {i}", engine="Chromium",
                                    proxy=f"http://127.0.0.1:800{i}", home=home))["id"]
            for i, home in enumerate(("", "https://example.test/"), 1)
        ]

    def test_browser_assets(self):
        self.assertEqual(Path(polka.__file__).resolve().parent, BROWSER)
        self.assertNotIn("orchestrator", sys.modules)
        self.assertNotIn("handoff", sys.modules)
        self.assertFalse((BROWSER / "orchestrator.py").exists())
        self.assertFalse(hasattr(self.store, "tasks"))
        self.assertEqual({p.name for p in (BROWSER / "desk").iterdir()},
                         {"board.js", "board.html", "board.css", "board.svg", "logo.svg"})
        self.assertTrue((BROWSER / "ui" / "board.ico").is_file())
        for path in BROWSER.rglob("*"):
            if path.suffix in {".js", ".css", ".html", ".json", ".py"}:
                self.assertNotRegex(path.read_text(encoding="utf-8"),
                                    r"(?i)codex|оркестратор|Водонос|relay_plan|TaskQueue|swarmit/1", str(path))

    def test_reject_automation(self):
        uid = self.ids[0]
        for action in ("agent_mode", "enqueue", "jobs", "retry", "clear", "cancel", "relay_plan", "relay_check",
                       "relay_login", "handoff_read", "handoff_write", "limits"):
            with self.subTest(action=action), self.assertRaises((ValueError, polka.Problem)):
                self.store.browser_request(dict(action=action, profile_id=uid, five=15, week=75))
        for action in ("dashboard", "open_groups", "usage_save", "other_limits"):
            with self.subTest(action=action), self.assertRaises(polka.Problem):
                self.store.perform(dict(action=action, id=uid, revision=1, five=15, week=75, gemini=50))
        self.assertTrue({"/snapshot", "/chat_status"}.isdisjoint(polka.usage.ROUTES))

    def test_restart_and_isolation(self):
        store = polka.Profiles(self.root, self.browsers, runner=self.fail)
        roster = store.browser_request({"action": "roster"})
        self.assertNotIn("outstanding", roster)
        self.assertEqual([(p["id"], p["home"]) for p in roster["profiles"]],
                         list(zip(self.ids, ("https://chatgpt.com/", "https://example.test/"))))
        self.assertFalse(store.listing()["compact"])
        for i, uid in enumerate(self.ids, 1):
            self.assertEqual(store.browser_request(dict(action="route", profile_id=uid)),
                             {"proxy": f"http://127.0.0.1:800{i}"})
        first, second = map(store.folder, self.ids)
        (first / "marker").write_text("one", encoding="utf-8")
        self.assertFalse((second / "marker").exists())

    def test_profile_extensions(self):
        bindings = set()
        for uid in self.ids:
            addon = Path(self.store.perform(dict(action="usage_setup", id=uid))["path"])
            bindings.add((addon / "local.js").read_bytes())
            manifest = json.loads((addon / "manifest.json").read_text(encoding="utf-8"))
            scripts = {js for entry in manifest["content_scripts"] for js in entry["js"]}
            self.assertIn("site_credentials.js", scripts)
            self.assertTrue({"watch.js", "parse.js", "chat_status.js", "observe.js", "prompts.js"}.isdisjoint(
                p.name for p in addon.iterdir()))
            for name in scripts | set(polka.usage.EXT_ASSETS):
                self.assertTrue((addon / name).is_file(), name)
        self.assertEqual(len(bindings), 2)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--no-stage", action="store_true", help="Check an already staged browser edition")
    if not parser.parse_args().no_stage:
        stage()
    sys.path.insert(0, str(BROWSER))
    import polka
    unittest.main(argv=[sys.argv[0]], verbosity=2)
