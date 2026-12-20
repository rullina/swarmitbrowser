import json
from pathlib import Path
import tempfile
import threading
import time
import unittest
from unittest.mock import patch

from orchestrator import TaskQueue, execute
from usage import profile_extensions


class BoardJobs(unittest.TestCase):
    def test_limit_retry_and_cleanup(self):
        started = threading.Event()
        release = threading.Event()
        calls = []

        def runner(task, context):
            calls.append((task, context))
            if len(calls) == 2:
                started.set()
            release.wait(5)
            if task == "fail" and calls.count((task, context)) == 1:
                raise RuntimeError("fixture failure")
            return task.upper()

        queue = TaskQueue(runner)

        def idle():
            for _ in range(200):
                rows = queue.request(dict(action="jobs"))["jobs"]
                if all(row["state"] in ("done", "failed") for row in rows):
                    return rows
                time.sleep(0.01)
            self.fail("queue did not drain")

        request = dict(action="enqueue", limit=2, tasks=["first", "fail", "last"], context="fixture")
        with self.assertRaises(ValueError):
            queue.request(dict(request, limit=9))
        result = queue.request(request)
        self.assertTrue(started.wait(3))
        self.assertEqual(len(calls), 2)
        self.assertEqual(queue.outstanding, 3)
        self.assertNotIn("context", result["jobs"][0])
        release.set()
        jobs = idle()
        self.assertEqual(queue.outstanding, 0)
        self.assertEqual([j["state"] for j in jobs], ["done", "failed", "done"])
        queue.request(dict(action="retry", job=jobs[1]["id"]))
        self.assertEqual(idle()[1]["result"], "FAIL")
        self.assertEqual(len(calls), 4)
        self.assertEqual(queue.request(dict(action="clear"))["jobs"], [])

    def test_page_batch_is_atomic_and_context_stays_with_its_job(self):
        release = threading.Event()
        self.addCleanup(release.set)
        calls = []

        def runner(task, context):
            calls.append((task, context))
            release.wait(5)
            return "ok"

        queue = TaskQueue(runner)
        sources = [{"label": "One", "text": "A"}, {"label": "Two", "text": "B"}]
        request = dict(action="enqueue", tasks=["first", "last"], limit=1, sources=sources)
        for invalid in (dict(tasks=["task"] * 33), dict(context="mixed"), dict(sources=[]),
                        dict(sources=sources * 4), dict(sources=[sources[0], {"label": "Bad", "text": "  "}])):
            with self.assertRaises(ValueError):
                queue.request(dict(request, **invalid))
        self.assertEqual(queue.outstanding, 0)
        jobs = queue.request(request)["jobs"]
        self.assertEqual([j["label"] for j in jobs], ["One", "Two", "One", "Two"])
        self.assertTrue(all("context" not in j for j in jobs))
        with self.assertRaises(ValueError):
            queue.request(dict(action="cancel", job=jobs[0]["id"]))
        cancelled = queue.request(dict(action="cancel", job=jobs[2]["id"]))["jobs"][2]
        self.assertEqual(cancelled["state"], "cancelled")
        self.assertEqual(queue.outstanding, 3)
        self.assertEqual(queue.jobs[jobs[2]["id"]]["context"], "")
        release.set()
        for _ in range(200):
            if not queue.outstanding:
                break
            time.sleep(0.01)
        self.assertEqual(queue.outstanding, 0)
        self.assertEqual(calls, [("first", "A"), ("first", "B"), ("last", "B")])

    def test_cli_uses_stdin_and_private_work_directory(self):
        def fake(args, **opts):
            self.assertIn("read-only", args)
            self.assertNotIn("fixture", " ".join(args))
            self.assertIn(b"fixture", opts["input"])
            Path(opts["cwd"], "answer.txt").write_text("ok", encoding="utf-8")
            return type("Exit", (), {"returncode": 0})

        with patch("shutil.which", return_value="codex"), patch("subprocess.run", side_effect=fake):
            self.assertEqual(execute("fixture", "sample"), "ok")

    def test_only_enabled_installed_addons_from_current_profile(self):
        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp)
            default = folder / "Default"
            settings = {}
            for letter in "abc":
                key = letter * 32
                relative = key + "/1.0_0"
                package = default / "Extensions" / relative
                package.mkdir(parents=True)
                (package / "manifest.json").write_text('{"manifest_version":3}')
                settings[key] = {"path": relative, "location": 1}
            settings["b"*32]["disable_reasons"] = [1]
            settings["c"*32]["path"] = "../outside"
            (default / "Secure Preferences").write_text(json.dumps({"extensions":{"settings":settings}}))
            self.assertEqual(profile_extensions(folder), [str((default / "Extensions" / ("a"*32) / "1.0_0").resolve())])


class RelayPlanning(unittest.TestCase):
    def test_suggestion_is_opt_in_and_uses_only_text_and_directory(self):
        from orchestrator import suggest_routes
        def fake(args, **opts):
            self.assertIn("gpt-6.2-sol", args)
            self.assertIn("read-only", args)
            self.assertNotIn("Задание", " ".join(args))
            self.assertIn("Задание", opts["input"].decode())
            Path(opts["cwd"], "answer.txt").write_text("test plan", encoding="utf-8")
            return type("Exit", (), {"returncode": 0})

        with patch("shutil.which", return_value="codex"), patch("subprocess.run", side_effect=fake) as run:
            for invalid in [{}, {str(i): str(i) for i in range(6)}, {"one": None}]:
                with self.assertRaises(ValueError):
                    suggest_routes("Задание", invalid)
            self.assertEqual(suggest_routes("Задание", {"one": "Рабочий"}), "test plan")
            self.assertEqual(run.call_count, 1)
