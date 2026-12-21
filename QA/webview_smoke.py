"""Exercise legacy groups and native profile tabs with disposable Windows browser data."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import sys

from browser_edition import BROWSER, SOURCE, stage
from tempfile import TemporaryDirectory
import threading
import time


class FixtureBroker(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send_body(self, status, body, content_type):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        # A direct loopback request has only a path and must fail the test.
        if not self.path.startswith(self.server.origin + "/"):
            self.server.direct.append(self.path)
            return self.send_body(403, b"", "text/plain")
        self.path = self.path[len(self.server.origin):]
        if self.path == "/sample.txt":
            return self.send_body(200, b"sample", "text/plain")
        if self.path == "/draft":
            return self.send_body(200, b"<!doctype html><textarea id='draft'></textarea>", "text/html")
        self.send_body(404, b"", "text/plain")

    def do_POST(self):
        if self.path != "/desk" or self.headers.get("X-SwarmIt-Desk") != self.server.key:
            return self.send_body(403, b"{}", "application/json")
        data = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        action = data["action"]
        if action == "roster":
            result = {"profiles": self.server.profiles}
        elif action == "web_limits" and not self.server.multi:
            profile = next(p for p in self.server.profiles if p["id"] == data["profile_id"])
            state = data["activity"]
            profile.update(state=None if state == "open" else state, unread=int(state == "done"))
            if data["sample"]["status"] == "current":
                short, week = data["sample"]["short"], data["sample"]["week"]
                assert short["remaining"] == 11 and week["remaining"] == 82
                assert 0 < short["resetAt"] - time.time() <= 166 * 60 and not week.get("resetAt")
                assert short["durationSeconds"] == 18000
                now = int(time.time())
                profile["limits"] = dict(data["sample"], source="webview", connected=True,
                                         reliable=True, updatedAt=now, staleAt=now+150)
                self.server.checked_limits = True
            result = {}
        elif action == "agent_mode" and not self.server.multi:
            result = {"enabled": data["enabled"]}
        elif action == "relay_check" and not self.server.multi:
            result = {"value": json.dumps(dict(message="Codex fixture ready", canLogin=False))}
        elif action == "handoff_read" and not self.server.multi and data["token"] == "":
            record = dict(stage="final", role="orchestrator", generation=2, tasks=[])
            result = {"value": json.dumps(dict(url=data["url"], record=record))}
        elif action == "jobs":
            result = {"jobs": [], "limit": 4}
        elif action == "enqueue":
            expected = [{"label": "Renamed fixture", "text": "desk-smoke.example\n# Fixture"},
                        {"label": "Second fixture", "text": "other-smoke.example\n# Other"}]
            if data.get("sources") != expected or data.get("tasks") != ["fixture task"]:
                return self.send_body(400, b"{}", "application/json")
            self.server.checked_batch = True
            result = {"jobs": [{"id": str(i), "label": s["label"], "state": "done",
                                "task": "fixture task", "result": "ok"} for i, s in enumerate(expected)], "limit": 4}
        elif action == "extensions":
            result = {"extensions": [self.server.addon] if data["profile_id"] == self.server.profiles[0]["id"] else []}
        elif action == "route":
            result = {"proxy": self.server.origin}
        elif action == "rename":
            profile = self.server.profiles[0]
            if data["profile_id"] != profile["id"] or data["revision"] != profile["revision"]:
                return self.send_body(400, b"{}", "application/json")
            profile.update(name=data["name"], revision=profile["revision"] + 1)
            if self.server.multi:
                profile["home"] = ""
            result = {key: profile[key] for key in ("name", "revision")}
        elif action == "credentials":
            first = data["profile_id"] == self.server.profiles[0]["id"]
            matched = data["url"] == "https://desk-smoke.example/index.html"
            account = {"id": 17, "login": "fixture user", "site": "desk-smoke.example", "has_password": 1}
            result = {"entries": [account] if first and matched else []}
        else:
            return self.send_body(400, b"{}", "application/json")
        self.send_body(200, json.dumps(result).encode(), "application/json")


def main():
    if os.name != "nt":
        raise SystemExit("Requires Windows x64 with .NET Framework 4.8 and WebView2 Runtime.")
    qa = Path(__file__).resolve().parent
    multi = "--browser-only" in sys.argv
    if multi:
        stage()
    src = (BROWSER if multi else SOURCE) / "Windows"
    compiler = Path(os.environ["SystemRoot"]) / "Microsoft.NET/Framework64/v4.0.30319/csc.exe"
    with TemporaryDirectory(prefix="SwarmIt-WebView2-") as folder:
        work = Path(folder) / "Windows"
        work.mkdir()
        shutil.copytree(src.parent / "desk", work.parent / "desk")
        if not multi:
            shutil.copyfile(src.parent / "extension/parse.js", work / "parse.js")
        addon = work / "addon"
        addon.mkdir()
        (addon / "manifest.json").write_text(json.dumps({
            "manifest_version": 3, "name": "Fixture addon", "version": "1.0",
            "content_scripts": [{"matches": ["http://127.0.0.1/*"], "js": ["fixture.js"]}]
        }))
        (addon / "fixture.js").write_text("document.body.dataset.extension = 'yes';")
        app = work / "PaneSmoke.exe"
        for name in ("Microsoft.Web.WebView2.Core.dll", "Microsoft.Web.WebView2.WinForms.dll",
                     "WebView2Loader.dll"):
            shutil.copyfile(src / name, work / name)
        shutil.copyfile(src / "SwarmDesk.exe.config", work / "PaneSmoke.exe.config")
        subprocess.run([
            str(compiler), "/nologo", "/codepage:65001", "/target:exe", "/platform:x64",
            *(["/define:BROWSER_ONLY"] if multi else []),
            "/main:SwarmIt.PaneSmoke", "/out:" + app.name,
            "/win32manifest:" + str(src / "SwarmDesk.exe.manifest"),
            "/r:System.Drawing.dll,System.Windows.Forms.dll,System.Web.Extensions.dll,System.Web.dll",
            "/r:Microsoft.Web.WebView2.Core.dll,Microsoft.Web.WebView2.WinForms.dll",
            str(SOURCE / "Windows/SwarmDesk.cs"), str(qa / "PaneSmoke.cs")
        ], cwd=work, timeout=60, check=True)
        with ThreadingHTTPServer(("127.0.0.1", 0), FixtureBroker) as broker:
            origin = f"http://127.0.0.1:{broker.server_port}"
            broker.origin = origin
            broker.direct = []
            broker.addon = str(addon)
            broker.multi = multi
            broker.checked_batch = False
            broker.checked_limits = False
            broker.key = secrets.token_urlsafe(32)
            broker.profiles = [
                {"id": digit * 32, "name": name, "revision": 1, "home": origin + "/draft", "character": ""}
                for digit, name in (("1", "First fixture"), ("2", "Second fixture"))
            ]
            thread = threading.Thread(target=broker.serve_forever, daemon=True)
            thread.start()
            try:
                env = {**os.environ, "SWARMIT_ATLAS_PROXY": origin, "SWARMIT_DESK_KEY": broker.key, "SWARMIT_DESK_URL": origin + "/desk"}
                subprocess.run([str(app)], cwd=work, env=env, timeout=120, check=True)
                if broker.direct:
                    raise RuntimeError("A WebView2 request bypassed the fixture proxy.")
                if broker.checked_batch == multi:
                    raise RuntimeError("Missing or mixed board excerpts.")
                if broker.checked_limits == multi:
                    raise RuntimeError("Unexpected ChatGPT WebView2 readings.")
                if broker.profiles[0]["name"] != "Renamed fixture":
                    raise RuntimeError("Native workspace did not send the profile rename to the broker.")
            finally:
                broker.shutdown()


if __name__ == "__main__":
    main()
