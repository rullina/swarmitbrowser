"""Run the real manager API against disposable profiles and an offline login fixture."""
import json
import os
from pathlib import Path
import sys
import threading

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "SwarmItBrowser"))
from polka import CHATGPT_LOGIN, Panel, Profiles, start_process, vault


def main():
    data_path, browser, fixture = sys.argv[1:]
    if os.name != "nt":
        # Only the dummy credentials in this disposable store are encoded this way.
        vault.encrypt_secret = lambda value: value.encode()
        vault.decrypt_secret = lambda value: value.decode()

    processes = []

    def launch(args):
        if args[-1] != CHATGPT_LOGIN:
            raise ValueError("A bulk-imported profile must launch the ChatGPT sign-in page.")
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
