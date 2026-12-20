"""Package the Windows manager with its Python runtime and desktop assets."""
import os
from pathlib import Path
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "SwarmItBrowser"
OUTPUT = ROOT / "QA" / "output"


def main():
    if os.name != "nt" or sys.maxsize <= 2**32:
        raise SystemExit("Build using 64-bit Python on Windows.")
    native = SOURCE / "Windows"
    subprocess.run(
        [str(Path(os.environ["SystemRoot"]) / "System32" / "cmd.exe"), "/d", "/c", r".\Build.cmd"],
        cwd=native, check=True,
    )
    dist = OUTPUT / "dist"
    subprocess.run([
        sys.executable, "-m", "PyInstaller", "--noconfirm", "--onedir", "--windowed",
        "--name", "SwarmItBrowser", "--icon", str(SOURCE / "ui" / "taskbar.ico"),
        "--specpath", str(OUTPUT), "--distpath", str(dist), "--workpath", str(OUTPUT / "build"),
        str(SOURCE / "polka.py"),
    ], check=True)

    package = dist / "SwarmItBrowser"
    for folder in ("ui", "desk", "extension"):
        shutil.copytree(SOURCE / folder, package / folder)
    windows = package / "Windows"
    windows.mkdir()
    for name_in in (
        "SwarmDesk.exe", "SwarmDesk.exe.config", "WebView2Loader.dll",
        "Microsoft.Web.WebView2.Core.dll", "Microsoft.Web.WebView2.WinForms.dll",
        "LICENSE-WebView2.txt", "NOTICE-WebView2.txt",
    ):
        shutil.copy2(native / name_in, windows / name_in)

    demos = package / "Preview"
    demos.mkdir()
    for page in ("SwarmIt-Prototype.html", "SwarmIt-Grid-Demo.html", "SwarmIt-Layout.html"):
        shutil.copy2(ROOT / "Preview" / page, demos / page)
    shutil.copy2(ROOT / "README.md", package / "README.md")


if __name__ == "__main__":
    main()
