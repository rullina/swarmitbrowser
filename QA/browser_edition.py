"""Stage the browser-only build without changing the full checkout or copying user data."""
import json
from pathlib import Path
import shutil

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "SwarmItBrowser"
BROWSER = ROOT / "QA/output/browser-source"
# Only product files go into staging. In particular, never copy a developer's profiles.
FILES = (
    "app_paths.py", "browser_runtime.py", "characters.py", "chat_state.py", "identity.py", "extension_health.py",
    "polka.py", "proxy_book.py", "proxy_relay.py", "rooms.py", "taskbar.py", "usage.py",
    "vault.py", "win_windows.py", "workspaces.py", "recovery.py",
    "ui/*.html", "ui/*.css", "ui/*.js", "ui/*.svg", "ui/*.ico", "ui/*.png", "ui/avatars/*/*.png",
    "desk/board.html", "desk/board.css", "desk/board.js", "desk/board.svg", "desk/logo.svg",
    "extension/manifest.json", "extension/*.html", "extension/ext.css", "extension/badge.js",
    "extension/panel.js", "extension/worker.js", "extension/newtab.js",
    "extension/site_credentials.js", "extension/name_answer.js", "extension/name_answer_start.js",
    "Windows/*.dll", "Windows/*.txt", "Windows/*.manifest", "Windows/*.config",
    "Windows/SwarmDesk.cs", "Windows/Build.cmd",
)


def browser_text(path):
    """Omit explicitly marked blocks, keeping normal source files runnable as-is."""
    start, end = {
        ".py": ("# @full-only", "# @end-full"),
        ".js": ("// @full-only", "// @end-full"),
        ".css": ("/* @full-only */", "/* @end-full */"),
        ".html": ("<!-- @full-only -->", "<!-- @end-full -->"),
    }[path.suffix]
    full = False
    output = []
    for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(True), 1):
        marker = line.strip()
        if marker in (start, end):
            if full == (marker == start):
                raise ValueError(f"{path}:{number}: unexpected {marker}")
            full = not full
        elif not full:
            output.append(line)
    if full:
        raise ValueError(f"{path}: missing {end}")
    return "".join(output)


def stage():
    if BROWSER.exists():
        shutil.rmtree(BROWSER)
    for pattern in FILES:
        for path in SOURCE.glob(pattern):
            dest = BROWSER / path.relative_to(SOURCE)
            dest.parent.mkdir(parents=True, exist_ok=True)
            if path.suffix == ".cs":
                dest.write_text("#define BROWSER_ONLY\n" + path.read_text(encoding="utf-8"), encoding="utf-8")
            elif path.suffix in {".py", ".js", ".css", ".html"}:
                dest.write_text(browser_text(path), encoding="utf-8")
            else:
                shutil.copy2(path, dest)
    manifest_path = BROWSER / "extension/manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    manifest.update(name="SwarmIt · Профиль", description="Профиль, данные входа для текущего сайта и 2FA.")
    manifest["content_scripts"] = [
        item for item in manifest["content_scripts"]
        if not {"watch.js", "chat_status.js"}.intersection(item["js"])
    ]
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    stage()
