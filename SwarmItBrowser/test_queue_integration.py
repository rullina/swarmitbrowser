"""Offline board-to-process check with a real manager and a local CLI fixture."""
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import threading
import time
import unittest
from unittest.mock import patch

from polka import Panel, Profiles, Problem
from test_browser_profiles import post, serving


FAKE_CLI = r'''
import json
from pathlib import Path
import re
import sys

args = sys.argv[1:]
if args[0] != "exec" or args[-1] != "-" or args[args.index("--sandbox") + 1] != "read-only":
    sys.exit(2)
prompt = sys.stdin.buffer.read().decode("utf-8")
if any(marker in " ".join(args) for marker in ("question-", "excerpt-", "profile-")):
    sys.exit(3)
# Return only marker numbers, never the excerpt or the instruction itself.
result = [re.findall(prefix + r"-(\d+)", prompt) for prefix in ("question", "excerpt", "profile")]
output = Path(args[args.index("--output-last-message") + 1])
output.write_text(json.dumps(result), encoding="utf-8")
'''


class BoardQueueIntegration(unittest.TestCase):
    def test_browser_mode_rejects_agent_commands(self):
        with TemporaryDirectory() as root:
            manager = Profiles(Path(root), {"Chrome": "Fake"})
            self.addCleanup(manager.book.relays.close)
            ask = manager.browser_request
            self.assertIsNone(manager.tasks)
            with self.assertRaises(ValueError):
                ask(dict(action="agent_mode", enabled="false"))
            for cycle in range(2):
                self.assertNotIn("outstanding", ask(dict(action="roster")))
                for action in ("relay_check", "relay_login", "relay_plan", "handoff_write", "handoff_read",
                               "jobs", "retry", "enqueue", "cancel", "clear"):
                    with self.subTest(action=action), self.assertRaisesRegex(Problem, "включите режим"):
                        ask(dict(action=action))
                self.assertTrue(ask(dict(action="agent_mode", enabled=True))["enabled"])
                self.assertEqual(ask(dict(action="jobs"))["jobs"], [])
                self.assertFalse(ask(dict(action="agent_mode", enabled=False))["enabled"])

    def test_isolated_page_inputs_and_cancel_over_http(self):
        with TemporaryDirectory() as root:
            script = Path(root, "fixture cli.py")
            script.write_text(FAKE_CLI, encoding="utf-8")
            manager = Profiles(Path(root), {"Chrome": "Fake browser"})
            self.addCleanup(manager.book.relays.close)
            release = threading.Event()
            run_process = subprocess.run

            def run_fixture(args, **kwargs):
                # Hold the first two jobs until the last queued job is cancelled.
                if not release.wait(10):
                    raise TimeoutError("Fixture gate did not open")
                kwargs["timeout"] = 10
                return run_process([sys.executable, "-I", str(script), *args[1:]], **kwargs)

            sources = [dict(label=f"profile-{i}", text=f"Page ✓\nexcerpt-{i}") for i in (1, 2)]

            def desk(action, **data):
                status, body = post(panel, "/desk", dict(action=action, **data),
                                    **{"X-SwarmIt-Desk": panel.desk_key})
                self.assertEqual(status, 200)
                self.assertNotIn("excerpt-", json.dumps(body, ensure_ascii=False))
                for job in body.get("jobs", []):
                    self.assertNotIn("context", job)
                return body

            with serving(Panel(manager)) as panel, \
                    patch("orchestrator.shutil.which", return_value=str(script)), \
                    patch("orchestrator.subprocess.run", side_effect=run_fixture) as runs:
                try:
                    self.assertTrue(desk("agent_mode", enabled=True)["enabled"])
                    jobs = desk("enqueue", tasks=["question-1", "question-2"], sources=sources, limit=2)["jobs"]
                    self.assertEqual([j["state"] for j in jobs], ["running", "running", "queued", "queued"])
                    with self.assertRaisesRegex(Problem, "завершения"):
                        manager.browser_request(dict(action="agent_mode", enabled=False))
                    cancelled = desk("cancel", job=jobs[-1]["id"])
                    self.assertEqual(cancelled["jobs"][-1]["state"], "cancelled")
                    self.assertEqual(desk("roster")["outstanding"], 3)
                finally:
                    release.set()
                    deadline = time.monotonic() + 20
                    while manager.tasks.outstanding:
                        if time.monotonic() >= deadline:
                            self.fail("Fixture queue did not drain")
                        time.sleep(0.02)

                finished = desk("jobs")["jobs"]
                self.assertEqual([j["state"] for j in finished], ["done", "done", "done", "cancelled"])
                for job in finished[:3]:
                    task = job["task"].split("-")[-1]
                    page = job["label"].split("-")[-1]
                    self.assertEqual(json.loads(job["result"]), [[task], [page], []])
                self.assertEqual(len({call.kwargs["cwd"] for call in runs.call_args_list}), 3)
                self.assertEqual(runs.call_count, 3)
                self.assertEqual(desk("roster")["outstanding"], 0)
                self.assertEqual(desk("clear")["jobs"], [])
