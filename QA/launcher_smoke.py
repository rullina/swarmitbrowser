"""Start the packaged manager against a disposable Windows profile store."""
from contextlib import contextmanager
import os
from pathlib import Path
import re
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


def main():
    app = QA / "output" / "dist" / "SwarmItBrowser" / "SwarmItBrowser.exe"
    with smoke_directory() as temp:
        root = Path(temp) / "PolkaProfiles"
        fixture = Profiles(root, {"Chrome": "stub"})
        uid = fixture.save("create", {
            "name": "Existing Windows profile", "engine": "Chrome",
            "proxy": "http://proxy.example:8080", "character": "Лизок",
        })["id"]
        cookie_store = fixture.folder(uid) / "Default" / "Network" / "Cookies"
        cookie_store.parent.mkdir(parents=True)
        cookie_store.write_bytes(b"disposable test fixture")
        process = subprocess.Popen([str(app)], cwd=temp, env={**os.environ, "LOCALAPPDATA": temp})
        try:
            check_panel(process)
            assert fixture.listing()["profiles"][0]["id"] == uid
            assert cookie_store.read_bytes() == b"disposable test fixture"
        finally:
            if process.poll() is None:
                subprocess.run(["taskkill", "/PID", str(process.pid), "/T", "/F"], timeout=20)
                process.wait(timeout=10)


if __name__ == "__main__":
    main()
