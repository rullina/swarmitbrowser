"""Local store contracts and regression checks. No account or network required."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import Mock, patch

import monitor
import usage
from polka import Profiles, Problem
from test_polka import SimulatedProcesses


class ProfileSessions(TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.sim = SimulatedProcesses()
        self.restart()
        self.params = dict(engine="Chromium", proxy="http://127.0.0.1:12345")
        self.seed = self.store.save("create", dict(self.params, github_template=True))["id"]
        self.uid = self.store.save("create", dict(self.params, proxy="http://127.0.0.1:54321",
                                                  account_template_id=self.seed))["id"]

    def restart(self):
        self.store = Profiles(self.root, {"Chromium":"fixture"}, self.sim, self.sim.running.__contains__)
        self.store.receiver = True
        self.store.board_process = Mock()
        self.store.board_process.poll.return_value = None

    def get(self, uid):
        return next(p for p in self.store.listing()["profiles"] if p["id"] == uid)

    def test_link_restart_isolation_and_revocation(self):
        duplicate = self.store.save("copy", dict(self.get(self.uid), name="duplicate"))["id"]
        marker = self.store.folder(self.seed) / "fixture.txt"
        marker.write_text("original")
        for uid in (self.uid, duplicate):
            self.restart()
            row = self.get(uid)
            self.assertEqual(row["github_workspace"], self.seed)
            request = dict(row, action="github_workspace", workspace=self.seed,
                           workspace_revision=self.get(self.seed)["revision"])
            with self.assertRaises(Problem):
                self.store.perform(dict(request, workspace=duplicate))
            self.store.perform(request)
            args = self.sim.calls[-1]
            self.assertEqual(args[-1], "https://github.com/")
            self.assertIn("--user-data-dir="+str(self.store.folder(self.seed)), args)
            self.assertIn("--proxy-server="+self.params["proxy"], args)
            self.assertFalse((self.store.folder(uid)/marker.name).exists())
            self.assertEqual(marker.read_text(), "original")
            self.assertFalse(self.get(uid)["running"])
            self.sim.running.clear()
            with self.assertRaises(Problem):
                self.store.perform(request)
        self.store.perform(dict(self.get(self.seed), action="restore"))
        self.assertFalse(self.get(duplicate)["github_workspace"])
        self.assertFalse(self.get(self.uid)["github_workspace"])

    def test_board_and_manager_share_status_and_unread_count(self):
        def check(state, unread):
            rows = self.store.browser_request({"action": "roster"})["profiles"]
            row = next(p for p in rows if p["id"] == self.uid)
            chat = self.get(self.uid)["chat_status"] or {}
            self.assertEqual((row["state"], row["unread"]), (state, unread))
            self.assertEqual((chat.get("state"), chat.get("unread", 0)), (state, unread))

        check(None, 0)
        for activity in ("generating", "done", "idle", "login", "limit", "open"):
            self.store.browser_request(dict(action="web_limits", profile_id=self.uid,
                                            activity=activity, sample=dict(status="missing")))
            check(None if activity == "open" else activity, int(activity == "done"))
        self.store.chats.update(self.uid, 1, "done")
        self.store.chats.update(self.uid, 2, "done")
        check("done", 2)
        self.store.chats.update(self.uid, 3, "limit")
        check("limit", 2)
        self.store.chats.forget(self.uid)
        check(None, 0)

    def test_board_overlay_lifetime_is_bound_to_its_process(self):
        process = Mock(pid=773)
        with patch("taskbar.TaskbarWatcher") as watcher:
            self.store._wait_for_board(process)
        watcher.assert_called_once_with(self.store, title="SWARM IT  ·  Доска", pid=773, flash=False)
        watcher.return_value.start.assert_called_once()
        process.wait.assert_called_once()
        watcher.return_value.stop.assert_called_once()
        watcher.return_value.join.assert_called_once()

    def test_english_overlay_matches_the_native_window_title(self):
        process = Mock(pid=773)
        with patch("app_paths._ENGLISH", True), patch("taskbar.TaskbarWatcher") as watcher:
            self.store._wait_for_board(process)
        watcher.assert_called_once_with(self.store, title="SWARM IT  ·  Board", pid=773, flash=False)

    def test_board_requires_fresh_evidence_after_close_and_restart(self):
        reading = dict(action="web_limits", profile_id=self.uid,
                       sample=dict(status="current", week=dict(remaining=35, durationSeconds=604800)))
        def check(live):
            view = self.get(self.uid)["limits"]
            self.assertEqual(view["week"]["remaining"], 35)
            self.assertEqual(view["status"], "current" if live else "cached")
            self.assertEqual(view["connected"], live)
            self.assertEqual(view["reliable"], live)
        self.store.browser_request(reading)
        check(True)
        self.store.board_process.poll.return_value = 0
        check(False)
        with patch("rooms.launch", return_value=Mock()) as launch:
            launch.return_value.poll.return_value = None
            self.store.open_workspace(browser_channel=("http://localhost/desk", "fixture"))
        check(False)
        self.store.browser_request(reading)
        check(True)
        self.restart()
        check(False)
        self.store.browser_request(reading)
        check(True)

    def test_extension_heartbeat_cannot_revalidate_previous_reading(self):
        self.store.perform(dict(self.get(self.uid), action="launch"))
        origin = usage.extension_origin(self.root/"usage-addon"/self.uid)
        with self.store.tx(write=False) as c:
            code = c.execute("SELECT binding FROM readings WHERE uid=?", (self.uid,)).fetchone()[0]
        sample = dict(status="current", week=dict(remaining=18, durationSeconds=604800))
        usage.handle_web_limits(self.store, dict(binding=code, sample=sample), origin)
        self.restart()
        usage.handle_health(self.store, dict(binding=code, content=True, permissions=True, error=""), origin)
        self.assertTrue(self.get(self.uid)["extension"]["connected"])
        self.assertEqual(self.get(self.uid)["limits"]["status"], "cached")
        profile = usage.handle_profile(self.store, dict(binding=code), origin)
        self.assertEqual(profile["status"], monitor.STATES["cached"])
        usage.handle_web_limits(self.store, dict(binding=code, sample=sample), origin)
        self.assertTrue(self.get(self.uid)["limits"]["reliable"])

    def test_partial_cache_validation_and_auth_boundary(self):
        sample = dict(status="current", short=dict(remaining=0,durationSeconds=10800),
                      week=dict(remaining=43.5,durationSeconds=604800))
        def post(value):
            return self.store.browser_request(dict(action="web_limits", profile_id=self.uid, sample=value))
        def current():
            return self.store.browser_request({"action":"roster"})["profiles"][0]["limits"]
        post(sample)
        self.assertEqual(current()["short"]["remaining"], 0)
        self.assertTrue(current()["reliable"])
        self.assertEqual(current()["week"]["remaining"], 43.5)
        with patch("monitor.time.time", return_value=current()["updatedAt"]+200):
            self.assertEqual(current()["status"], "cached")
        self.restart()
        post(dict(status="missing"))
        self.assertEqual(current()["status"], "cached")
        self.assertFalse(current()["reliable"])
        self.assertEqual(current()["short"]["label"], "3 ч")
        for data in (dict(sample,text="content"), dict(sample,status="login"),
                     dict(status="current"), dict(status="untrusted"),
                     dict(sample,short=dict(remaining=True,durationSeconds=3600)),
                     dict(sample,week=dict(remaining=42,durationSeconds=100))):
            with self.assertRaises(ValueError):
                post(data)
        post(dict(status="current",week=sample["week"]))
        self.assertNotIn("short",current())
        post(dict(status="login"))
        self.assertNotIn("week",current())
        self.assertEqual(current()["status"],"login")

    def test_bound_worker_refresh_and_separate_stores(self):
        self.store.perform(dict(self.get(self.uid),action="launch"))
        path = self.root/"usage-addon"/self.uid
        origin = usage.extension_origin(path)
        with self.store.tx(write=False) as c:
            code = c.execute("SELECT binding FROM readings WHERE uid=?", (self.uid,)).fetchone()[0]
        usage.handle_health(self.store,dict(binding=code,content=True,permissions=True,error=""),origin)
        self.assertTrue(self.get(self.uid)["extension"]["permissions"])
        self.store.perform(dict(self.get(self.uid),action="refresh_limits"))
        self.assertTrue(usage.handle_chat_status(self.store,dict(binding=code,tab=1,state="idle"),origin)["readNow"])
        msg = dict(binding=code,sample=dict(status="current",short=dict(remaining=62,durationSeconds=18000)))
        with self.assertRaises(ValueError):
            usage.handle_web_limits(self.store,msg,"chrome-extension://"+"p"*32)
        usage.handle_web_limits(self.store,msg,origin)
        usage.accept(self.store,dict(binding=code,five=1,week=2),origin)
        self.store.browser_request(dict(action="web_limits",profile_id=self.uid,sample=dict(status="login")))
        item=self.get(self.uid)
        self.assertEqual(item["limits"]["short"]["remaining"],62)
        self.assertTrue(item["limits"]["reliable"])
        self.assertNotIn("week",item["limits"])
        self.assertNotIn(code,json.dumps(item))
        self.sim.running.clear()
        self.assertEqual(self.get(self.uid)["limits"]["status"],"login")
        self.store.perform(dict(action="usage_off",id=self.uid))
        with self.assertRaises(ValueError):
            usage.handle_web_limits(self.store,msg,origin)
