"""Check migration and restart using a clean copy of the Windows package."""
from contextlib import ExitStack, closing, contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
import shutil
import sqlite3
import subprocess
import sys
from tempfile import TemporaryDirectory
from threading import Thread
import time
from unittest.mock import patch
from urllib.error import URLError
from chatgpt_extension import EXTENSION_ID
from urllib.request import urlopen

QA = Path(__file__).resolve().parent
from browser_edition import BROWSER, SOURCE
MULTI = "--browser-only" in sys.argv
sys.path.insert(0, str(BROWSER if MULTI else SOURCE))
from polka import Profiles
import usage


def check_panel(process):
    deadline = time.monotonic() + 45
    port_re = re.compile(r"TCP\s+127\.0\.0\.1:(\d+)\s+\S+\s+LISTENING\s+" + str(process.pid) + r"\s*$")
    while process.poll() is None and time.monotonic() < deadline:
        netstat = subprocess.check_output(["netstat", "-ano", "-p", "TCP"], text=True, timeout=5)
        for line in netstat.splitlines():
            listener = port_re.search(line)
            if not listener:
                continue
            try:
                with urlopen(f"http://127.0.0.1:{listener[1]}/", timeout=3) as response:
                    html = response.read()
                    assert b'id="bulkImportBtn"' in html and b'id="openBrowser"' in html
                    assert (b'id="openGroups"' in html) == (not MULTI)
                    return
            except URLError:
                continue
        time.sleep(1)
    raise RuntimeError("Packaged SwarmIt did not serve its manager page.")


@contextmanager
def smoke_directory():
    directory = TemporaryDirectory(prefix="SwarmIt EXE ")
    try:
        yield directory.name
    finally:
        # Descendants can hold Chromium cache files briefly after taskkill exits.
        deadline = time.monotonic() + 10
        while True:
            try:
                directory.cleanup()
                break
            except PermissionError:
                if time.monotonic() >= deadline:
                    raise
                time.sleep(0.25)


@contextmanager
def running(app, cwd, env, *args):
    process = subprocess.Popen([str(app), *args], cwd=cwd, env=env)
    try:
        yield process
    finally:
        if process.poll() is None:
            subprocess.run(["taskkill", "/PID", str(process.pid), "/T", "/F"], timeout=20)
            process.wait(timeout=10)


def check_groups(process, groups):
    deadline = time.monotonic() + 45
    while process.poll() is None and time.monotonic() < deadline:
        if (groups / "interface" / "EBWebView" / "Default").is_dir():
            return
        time.sleep(0.25)
    raise RuntimeError("Packaged SwarmDesk did not initialize WebView2 in the local groups folder.")


def check_bundled_extension(browser, temp, env):
    assert browser.is_file(), "The distributed package is missing portable Chromium."
    requests = []

    class FixtureReceiver(usage.ReceiverHandler):
        def log_request(self, code=None, size=None):
            requests.append((self.command, self.path, code, self.headers.get("Origin")))

    chrome_log = Path(temp) / "chromium-smoke.log"
    with ExitStack() as stack:
        def launch(args):
            return stack.enter_context(running(
                args[0], temp, env, "--headless", "--remote-debugging-port=0",
                "--enable-logging", f"--log-file={chrome_log}", *args[1:],
            ))

        with patch("polka.APP_DIR", browser.parent.parent):
            fixture = Profiles(Path(temp) / "Chromium extension fixture", {"Chromium": str(browser)}, runner=launch)
        receiver = stack.enter_context(usage.Receiver(fixture))
        receiver.RequestHandlerClass = FixtureReceiver
        Thread(target=receiver.serve_forever, daemon=True).start()
        stack.callback(receiver.shutdown)
        fixture.receiver = True
        # A local endpoint accepts the preflight but refuses all remote traffic.
        proxy = stack.enter_context(ThreadingHTTPServer(("127.0.0.1", 0), BaseHTTPRequestHandler))
        Thread(target=proxy.serve_forever, daemon=True).start()
        stack.callback(proxy.shutdown)
        fixture.save("create", dict(name="Packaged Chromium", engine="Chromium",
                                    proxy=f"http://127.0.0.1:{proxy.server_port}"))
        profile, = fixture.listing()["profiles"]
        fixture.perform(dict(profile, action="launch"))
        deadline = time.monotonic() + 30
        uid = profile["id"]
        extension = fixture.root / "usage-addon" / uid
        targets = []
        chatgpt_loaded = False
        while time.monotonic() < deadline:
            current, = fixture.listing()["profiles"]
            if not chatgpt_loaded:
                try:
                    port = int((fixture.folder(uid) / "DevToolsActivePort").read_text().splitlines()[0])
                    with urlopen(f"http://127.0.0.1:{port}/json/list", timeout=3) as response:
                        targets = [(target["type"], target["url"]) for target in json.load(response)]
                    chatgpt_loaded = ("service_worker", f"chrome-extension://{EXTENSION_ID}/background.js") in targets
                except (IndexError, OSError, ValueError):
                    pass  # Chromium is still starting its debugging endpoint.
            if current["extension_online"] and chatgpt_loaded:
                return
            if not current["running"]:
                break
            time.sleep(0.25)
        if chrome_log.is_file():
            print(chrome_log.read_text(encoding="utf8", errors="replace")[-6000:], flush=True)
        raise RuntimeError(
            f"Portable Chromium: ChatGPT loaded={chatgpt_loaded}, SwarmIt online={current['extension_online']}. "
            f"Expected extension origin {usage.extension_origin(extension)}. "
            f"Extension path {extension.resolve()!s}. Targets {targets!r}. Requests {requests!r}."
        )


def main():
    name = "SwarmItMulti" if MULTI else "SwarmItBrowser"
    package = QA / "output" / "dist" / name
    if MULTI:
        from PyInstaller.archive.readers import CArchiveReader
        archive = CArchiveReader(str(package / (name + ".exe")))
        assert "orchestrator" not in archive.open_embedded_archive("PYZ.pyz").toc
        assert {file.name for file in (package / "desk").iterdir()} == {
            "board.html", "board.js", "board.css", "board.svg", "logo.svg"}
        assert (package / "ui" / "board.ico").is_file()
        native = (package / "Windows/SwarmDesk.exe").read_bytes()
        for symbol in (b"ProbeLimits", b"RelayResult", b"ReadPages", b"AtlasMatch", b"AgentTask"):
            assert symbol not in native, symbol
    with smoke_directory() as temp:
        app_dir = Path(temp) / "SwarmIt Browser"
        shutil.copytree(package, app_dir)
        app = app_dir / (name + ".exe")
        assert not (app_dir / "profiles").exists(), "The distributed package should start with no profile store."

        app_data = Path(temp) / "Local AppData"
        local = app_data / name / "profiles"
        legacy = app_data / "PolkaProfiles"
        fixture = Profiles(legacy, {"Chrome": "stub"})
        uid = fixture.save("create", {
            "name": "Existing Windows profile", "engine": "Chrome",
            "proxy": "http://proxy.example:8080",
        })["id"]
        cookie_store = Path("profiles") / uid / "Default" / "Network" / "Cookies"
        view_data = Path("groups") / "views" / uid / "smoke.txt"
        for marker in (cookie_store, view_data):
            (legacy / marker).parent.mkdir(parents=True)
            (legacy / marker).write_bytes(b"disposable test fixture")
        (legacy / "groups" / "profiles.json").write_text(json.dumps([{"id": uid}]), encoding="utf-8")
        legacy_db = fixture.db.read_bytes()
        env = {**os.environ, "LOCALAPPDATA": str(app_data)}

        with running(app, temp, env) as process:
            check_panel(process)
            db = (local / "profiles.sqlite3").as_uri() + "?mode=ro"
            with closing(sqlite3.connect(db, uri=True)) as copied:
                assert copied.execute("SELECT id FROM profiles").fetchall() == [(uid,)]
            for marker in (cookie_store, view_data):
                assert (local / marker).read_bytes() == b"disposable test fixture"
                assert (legacy / marker).read_bytes() == b"disposable test fixture"
            assert fixture.db.read_bytes() == legacy_db

        (local / cookie_store).write_bytes(b"local update")
        with running(app, temp, env) as process:
            check_panel(process)
            assert (local / cookie_store).read_bytes() == b"local update"
            assert (legacy / cookie_store).read_bytes() == b"disposable test fixture"

        if not MULTI:
            with running(app_dir / "Windows" / "SwarmDesk.exe", temp,
                         dict(env, SWARMIT_GROUPS_ROOT=str(local / "groups"))) as process:
                check_groups(process, local / "groups")
                assert not (legacy / "groups" / "interface").exists()
        check_bundled_extension(app_dir / "chromium-win64" / "chrome.exe", temp, env)
        print("Windows migration OK: copied the profile database and browser data once, then restarted the manager.")
        print("Portable Chromium loaded ChatGPT and its new profile's SWARM IT extension.")


if __name__ == "__main__":
    main()
