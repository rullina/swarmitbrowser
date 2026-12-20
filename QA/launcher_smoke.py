"""Check migration and restart using a clean copy of the Windows package."""
from contextlib import closing, contextmanager
import json
import os
from pathlib import Path
import re
import shutil
import sqlite3
import subprocess
import sys
from tempfile import TemporaryDirectory
import time
from urllib.error import URLError
from urllib.request import urlopen

QA = Path(__file__).resolve().parent
sys.path.insert(0, str(QA.parent / "SwarmItBrowser"))
from polka import Profiles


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
                    assert b'id="bulkImportBtn"' in response.read()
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
def running(app, cwd, env):
    process = subprocess.Popen([str(app)], cwd=cwd, env=env)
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


def main():
    package = QA / "output" / "dist" / "SwarmItBrowser"
    with smoke_directory() as temp:
        app_dir = Path(temp) / "SwarmIt Browser"
        shutil.copytree(package, app_dir)
        app = app_dir / "SwarmItBrowser.exe"
        local = app_dir / "profiles"
        assert not local.exists(), "The distributed package should start with no profile store."

        app_data = Path(temp) / "Local AppData"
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

        with running(app_dir / "Windows" / "SwarmDesk.exe", temp, env) as process:
            check_groups(process, local / "groups")
            assert not (legacy / "groups" / "interface").exists()
        print("Windows migration OK: copied the profile database and browser data once, then opened local WebView2 groups.")


if __name__ == "__main__":
    main()
