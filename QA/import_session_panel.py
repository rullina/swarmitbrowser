"""Run the real manager API against disposable profiles and an offline login fixture."""
import json
import os
from pathlib import Path
import sys
import threading

source = Path(__file__).resolve().parents[1] / "SwarmItBrowser"
if sys.argv[1:2] == ["--previous"]:
    sys.argv.pop(1)
    source = Path(os.environ.get("SWARMIT_PREVIOUS_SOURCE", source))
sys.path.insert(0, str(source))
from polka import DEFAULT_HOME, Panel, Profiles, start_process, vault


def main():
    if os.name != "nt":
        # Only the dummy credentials in this disposable store are encoded this way.
        vault.encrypt_secret = lambda value: value.encode()
        vault.decrypt_secret = lambda value: value.decode()

    if sys.argv[1:2] == ["--upgrade"]:
        from app_paths import persistent_store
        import recovery
        base = Path(sys.argv[2])
        root = persistent_store(base / "old", base / "installed" / "profiles")
        snapshot = recovery.backup(root)
        if recovery.verify(root, snapshot) != 3:
            raise RuntimeError("Missing profile or template in the full snapshot")
        previous = recovery.restore(root, snapshot)
        if not previous.is_dir():
            raise RuntimeError("The original store was not retained")
        return

    data_path, browser, fixture = sys.argv[1:]
    processes = []

    def launch(args):
        if args[-1] != DEFAULT_HOME:
            raise ValueError("A bulk-imported profile must launch the ChatGPT home page.")
        directory = next(Path(arg.split("=", 1)[1]) for arg in args if arg.startswith("--user-data-dir="))
        (directory / "DevToolsActivePort").unlink(missing_ok=True)
        process = start_process([*args[:-1], "--headless=new", "--remote-debugging-port=0",
                                 "--disable-background-networking", fixture])
        processes.append(process)
        return process

    with Panel(Profiles(Path(data_path), {"Chrome": browser}, runner=launch)) as panel:
        def shutdown():
            sys.stdin.read()
            panel.shutdown()

        threading.Thread(target=shutdown, daemon=True).start()
        print(json.dumps({"url": panel.origin + "/#" + panel.key}), flush=True)
        try:
            panel.serve_forever()
        finally:
            for process in processes:
                if process.poll() is None:
                    process.kill()
                    process.wait(timeout=10)


if __name__ == "__main__":
    main()
