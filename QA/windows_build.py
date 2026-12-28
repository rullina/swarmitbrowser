"""Package the Windows manager, desktop assets, and portable Chromium."""
import argparse
import hashlib
import os
from pathlib import Path, PurePosixPath
import shutil
import stat
import subprocess
import sys
from tempfile import TemporaryDirectory
from urllib.request import urlopen
from zipfile import ZipFile

from browser_edition import ROOT, SOURCE, BROWSER, stage
from chatgpt_extension import bundle_chatgpt
OUTPUT = ROOT / "QA" / "output"
CHROMIUM_VERSION = "159.0.8154.58-1.1"
CHROMIUM_ARCHIVE = f"ungoogled-chromium_{CHROMIUM_VERSION}_windows_x64"
CHROMIUM_URL = ("https://github.com/ungoogled-software/ungoogled-chromium-windows/releases/download/"
                f"{CHROMIUM_VERSION}/{CHROMIUM_ARCHIVE}.zip")
CHROMIUM_SHA256 = "2d0d7967644adf1c96c668bb998fef14ff631c7cfc6ccd9af451a7dd49326d83"


def bundle_chromium(package):
    with TemporaryDirectory(prefix=".chromium-", dir=package.parent) as directory:
        staging = Path(directory)
        download = staging / "chromium.zip"
        digest = hashlib.sha256()
        with urlopen(CHROMIUM_URL, timeout=60) as response, download.open("wb") as output:
            if not response.url.startswith("https://"):
                raise ValueError("The Chromium archive must be downloaded over HTTPS.")
            for block in iter(lambda: response.read(1024 * 1024), b""):
                digest.update(block)
                output.write(block)
        if digest.hexdigest() != CHROMIUM_SHA256:
            raise ValueError("The Chromium archive does not match the pinned SHA-256 digest.")
        with ZipFile(download) as archive:
            for item in archive.infolist():
                path = PurePosixPath(item.filename)
                if (path.parts[:1] != (CHROMIUM_ARCHIVE,) or ".." in path.parts or
                        "\\" in item.filename or ":" in item.filename or stat.S_ISLNK(item.external_attr >> 16)):
                    raise ValueError("The Chromium archive contains an unexpected path.")
            archive.extractall(staging)
        browser = staging / CHROMIUM_ARCHIVE
        if not (browser / "chrome.exe").is_file():
            raise ValueError("The Chromium archive is missing chrome.exe.")
        shutil.copy2(ROOT / "QA" / "Chromium-LICENSES.txt", browser / "LICENSES.txt")
        browser.rename(package / "chromium-win64")


def main():
    if os.name != "nt" or sys.maxsize <= 2**32:
        raise SystemExit("Build using 64-bit Python on Windows.")
    parser = argparse.ArgumentParser()
    parser.add_argument("--browser-only", action="store_true")
    parser.add_argument("--english-labels", action="store_true", help="Use English desktop labels in this package")
    args = parser.parse_args()
    browser_only = args.browser_only
    if browser_only:
        stage()
    source = BROWSER if browser_only else SOURCE
    name = "SwarmItMulti" if browser_only else "SwarmItBrowser"
    native = source / "Windows"
    subprocess.run(
        [str(Path(os.environ["SystemRoot"]) / "System32" / "cmd.exe"), "/d", "/c", r".\Build.cmd",
         *(["--english-labels"] if args.english_labels else [])],
        cwd=native, check=True,
    )
    dist = OUTPUT / "dist"
    subprocess.run([
        sys.executable, "-m", "PyInstaller", "--noconfirm", "--onedir", "--windowed",
        "--name", name, "--icon", str(source / "ui" / "taskbar.ico"),
        "--specpath", str(OUTPUT), "--distpath", str(dist), "--workpath", str(OUTPUT / "build"),
        *(["--exclude-module", "orchestrator"] if browser_only else []),
        str(source / "polka.py"),
    ], check=True)

    package = dist / name
    for command in ("Backup", "Restore"):
        (package/(command+".cmd")).write_text(
            f'@echo off\n"%~dp0{name}.exe" --{command.lower()}\n', encoding="ascii")
    for folder in ("ui", "desk", "extension"):
        shutil.copytree(source / folder, package / folder)
    if args.english_labels:
        from desktop_labels import localize
        localize(package, browser_only)
    bundle_chromium(package)
    bundle_chatgpt(package)
    windows = package / "Windows"
    windows.mkdir()
    for name_in in (
        "SwarmDesk.exe", "SwarmDesk.exe.config", "WebView2Loader.dll",
        "Microsoft.Web.WebView2.Core.dll", "Microsoft.Web.WebView2.WinForms.dll",
        "LICENSE-WebView2.txt", "NOTICE-WebView2.txt",
    ):
        shutil.copy2(native / name_in, windows / name_in)

    if browser_only:
        shutil.copy2(ROOT / "Docs" / "MULTI.md", package / "README.md")
        return

    reader = package / "Research"
    reader.mkdir()
    for asset in ("research.cjs", "visible.py", "package.json", "package-lock.json"):
        shutil.copy2(source / asset, reader / asset)
    subprocess.run([shutil.which("npm.cmd") or "npm", "ci", "--ignore-scripts", "--no-audit", "--no-fund"],
                   cwd=reader, check=True)

    demos = package / "Preview"
    demos.mkdir()
    for page in ("SwarmIt-Prototype.html", "SwarmIt-Grid-Demo.html", "SwarmIt-Layout.html"):
        shutil.copy2(ROOT / "Preview" / page, demos / page)
    shutil.copy2(ROOT / "README.md", package / "README.md")


if __name__ == "__main__":
    main()
