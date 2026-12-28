"""Run the native board window against a synthetic broker and two loopback proxies."""
from contextlib import contextmanager
from ctypes import byref, create_unicode_buffer, sizeof, Structure
from ctypes import wintypes as win
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import threading

from browser_edition import BROWSER, SOURCE, stage

if os.name == "nt":
    from ctypes import WinDLL, WinError, get_last_error


PROFILE = "1" * 32
HOME = "http://profile.window.test/"
PAGE = b"""<!doctype html><textarea id="draft"></textarea>
<button id="sign-in" onclick="localStorage.signedIn = 'yes'">Sign in</button>"""


class Fixture(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def reply(self, status, body, media_type="application/json"):
        self.send_response(status)
        self.send_header("Content-Type", media_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if hasattr(self.server,"marker"):
            if self.path.endswith("/next"):
                import time
                time.sleep(.35)
                return self.reply(200,self.server.marker,"text/html")
            if self.path.endswith("/fail"):
                self.server.failures+=1
                if self.server.marker==b"proxy":
                    self.close_connection=True
                    return
            if self.path.endswith("/check"):
                self.server.visits+=1
                return self.reply(200,self.server.marker,"text/html")
            return self.reply(404,b"{}")
        # The fixture never forwards traffic or contacts an upstream.
        if self.path == HOME and getattr(self.server, "is_proxy", False):
            self.server.visits += 1
            return self.reply(200, PAGE, "text/html")
        self.reply(404, b"{}")

    def do_POST(self):
        key = getattr(self.server, "key", None)
        if self.path != "/desk" or not key or self.headers.get("X-SwarmIt-Desk") != key:
            return self.reply(403, b"{}")
        data = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        if hasattr(self.server,"store"):
            try:
                return self.reply(200,json.dumps(self.server.store.browser_request(data)).encode())
            except ValueError:
                return self.reply(400,b"{}")
        action = data["action"]
        if action == "roster":
            result = {"profiles": [{"id": PROFILE, "name": "Fixture", "home": HOME, "revision": 1}]}
        elif action == "route" and data["profile_id"] == PROFILE:
            result = {"proxy": next(self.server.routes, None)}
        elif action == "extensions":
            result = {"extensions": []}
        else:
            return self.reply(400, b"{}")
        self.reply(200, json.dumps(result).encode())


@contextmanager
def fixture(**settings):
    with ThreadingHTTPServer(("127.0.0.1", 0), Fixture) as server:
        vars(server).update(settings)
        thread = threading.Thread(target=server.serve_forever)
        thread.start()
        try:
            yield server, f"http://127.0.0.1:{server.server_port}"
        finally:
            server.shutdown()
            thread.join()


class StartupInfo(Structure):
    _fields_ = [
        ("size", win.DWORD), ("reserved", win.LPWSTR), ("desktop", win.LPWSTR), ("title", win.LPWSTR),
        *((name, win.DWORD) for name in ("x", "y", "width", "height", "cols", "rows", "fill", "flags")),
        ("show", win.WORD), ("reserved_size", win.WORD), ("reserved_bytes", win.LPVOID),
        *((name, win.HANDLE) for name in ("input", "output", "error")),
    ]


class ProcessInfo(Structure):
    _fields_ = [("process", win.HANDLE), ("thread", win.HANDLE), ("pid", win.DWORD), ("tid", win.DWORD)]


def run_on_private_desktop(app, phase, env, work):
    """Start the fixture on a desktop that never receives input."""
    user = WinDLL("user32", use_last_error=True)
    kernel = WinDLL("kernel32", use_last_error=True)
    user.CreateDesktopW.argtypes = (win.LPCWSTR, win.LPCWSTR, win.LPVOID, win.DWORD, win.DWORD, win.LPVOID)
    user.CreateDesktopW.restype = win.HANDLE
    user.CloseDesktop.argtypes = (win.HANDLE,)
    kernel.CreateProcessW.argtypes = (
        win.LPCWSTR, win.LPWSTR, win.LPVOID, win.LPVOID, win.BOOL, win.DWORD,
        win.LPVOID, win.LPCWSTR, win.LPVOID, win.LPVOID,
    )
    kernel.WaitForSingleObject.argtypes = (win.HANDLE, win.DWORD)
    kernel.GetExitCodeProcess.argtypes = (win.HANDLE, win.LPVOID)
    kernel.TerminateProcess.argtypes = (win.HANDLE, win.UINT)
    kernel.CloseHandle.argtypes = (win.HANDLE,)
    name = "SwarmItWindow-" + secrets.token_hex(8)
    desktop = user.CreateDesktopW(name, None, None, 0, 0x01ff, None)
    if not desktop:
        raise WinError(get_last_error())
    info = ProcessInfo()
    try:
        startup = StartupInfo(size=sizeof(StartupInfo), desktop=name)
        command = create_unicode_buffer(subprocess.list2cmdline([app, phase]))
        environment = create_unicode_buffer("\0".join(f"{k}={v}" for k, v in sorted(env.items())) + "\0")
        if not kernel.CreateProcessW(app, command, None, None, False, 0x400, environment,
                                     str(work), byref(startup), byref(info)):
            raise WinError(get_last_error())
        if kernel.WaitForSingleObject(info.process, 60_000) != 0:
            kernel.TerminateProcess(info.process, 1)
            kernel.WaitForSingleObject(info.process, 5000)
            raise TimeoutError(f"Window test timed out during {phase}.")
        status = win.DWORD()
        if not kernel.GetExitCodeProcess(info.process, byref(status)):
            raise WinError(get_last_error())
        if status.value:
            raise subprocess.CalledProcessError(status.value, [app, phase])
    finally:
        if info.process:
            kernel.CloseHandle(info.thread)
            kernel.CloseHandle(info.process)
        user.CloseDesktop(desktop)
        log = work / (phase + ".log")
        if log.exists():
            print(log.read_text(encoding="utf-8"), end="")


def check_visible(work,name,uid):
    import time
    from visible import send
    def wait(marker):
        for _ in range(400):
            if (work/marker).exists():return
            time.sleep(.05)
        raise TimeoutError(marker)
    wait("started")
    def call(**q):
        for _ in range(100):
            try:return send(q,name)
            except OSError:time.sleep(.025)
        raise TimeoutError(q["op"])
    tabs=call(op="list")["tabs"]
    assert len(tabs)==1 and tabs[0]["tab"]==uid
    key={k:tabs[0][k] for k in ("tab","route","grant")}
    assert call(op="snapshot",**dict(key,route="proxy"))["error"]=="not_shared"
    snap=call(op="snapshot",**key)
    assert snap["status"]=="ready" and snap["links"]==1,snap
    key["version"]=snap["version"]
    assert call(op="snapshot",**key)["unchanged"]
    assert call(op="fragment",**dict(key,version="invalid"))["error"]=="stale"
    assert "PRIVATE" not in call(op="fragment",**key)["text"]
    assert call(op="links",**key)["links"][0]["label"]=="Read"
    assert call(op="follow",index=0,**key)["state"]=="pending"
    assert call(op="follow",index=0,**key)["error"]=="not_shared"
    for _ in range(80):
        tabs=call(op="list")["tabs"]
        if tabs:
            key["grant"]=tabs[0]["grant"]
            next_page=call(op="snapshot",**key)
            assert not next_page.get("unchanged"),"Old document exposed after navigation"
            if next_page.get("error") not in ("loading","stale"):
                break
        time.sleep(.05)
    else:raise TimeoutError("New document not ready")
    assert next_page.get("links")==0,next_page
    key["version"]=next_page["version"]
    assert call(op="fragment",**key)["text"]=="direct"
    (work/"tested").touch()
    wait("stopped")
    time.sleep(.15)
    try:send({"op":"list"},name)
    except OSError:pass
    else:raise AssertionError("Agent still available")
    (work/"revoked").touch()
    print("PASS: grant, delta, fragment, links, stale route/version, follow, replay, stop")


def selected(app,env,work):
    sys.path.insert(0,str(SOURCE))
    from polka import Profiles
    root=work.parent/"profiles"
    def manager():
        return Profiles(root,{"Chrome":"test"},alive=lambda _:False)
    with fixture(marker=b"direct",visits=0) as (direct,url), fixture(marker=b"proxy",visits=0) as (proxy,endpoint), fixture(key=secrets.token_urlsafe(32)) as (broker,channel):
        env.update(SWARMIT_DESK_KEY=broker.key, SWARMIT_DESK_URL=channel+"/desk")
        store=manager()
        ids=[store.perform(dict(action="create",name=f"Fixture {i}",engine="Chrome",proxy=endpoint,
              home="http://profile.window.test/check"))["id"] for i in range(14)]
        picked=[ids[1],ids[10]]
        for phase in ("seed","restart"):
            if phase=="restart":
                store=manager()
                assert store.listing()["board_tiles"]==picked
            broker.store=store
            plan=store.plan
            plan.selection,plan.tabs,_=plan.parse(dict(tiles=picked,tabs=[
                dict(route=r,profile=ids[0],url="https://example.org/") for r in ("direct","proxy")]),save=True)
            for t in plan.tabs.values():t["url"]=url+"/check"
            env["FIXTURE_IDS"]=",".join([*picked,*plan.tabs])
            direct.failures=proxy.failures=0
            direct.visits=proxy.visits=0
            for marker in ("started","tested","stopped","revoked"):
                (work/marker).unlink(missing_ok=True)
            env["FIXTURE_PIPE"]="SwarmIt.Test."+secrets.token_hex(16)
            worker=threading.Thread(target=check_visible,args=(work,env["FIXTURE_PIPE"],next(iter(plan.tabs))),daemon=True)
            worker.start()
            run_on_private_desktop(app,phase,env,work)
            worker.join(2)
            assert (work/"revoked").exists()
            assert proxy.failures and not direct.failures
            assert (direct.visits,proxy.visits)==(1,3),(direct.visits,proxy.visits)
        assert store.open_workspace(browser_channel=("",""),plan={"tiles":[]})=={"empty":True}
        assert manager().listing()["board_tiles"]==[]


def main():
    if os.name != "nt":
        raise SystemExit("Requires Windows x64 and WebView2 Runtime.")
    multi = "--browser-only" in sys.argv
    if multi:
        stage()
    source = BROWSER if multi else SOURCE
    native = source / "Windows"
    qa = Path(__file__).resolve().parent
    compiler = Path(os.environ["SystemRoot"]) / "Microsoft.NET/Framework64/v4.0.30319/csc.exe"
    with TemporaryDirectory(prefix="window-smoke-", dir=qa) as folder:
        work = Path(folder) / "Windows"
        work.mkdir()
        shutil.copytree(source / "desk", work.parent / "desk")
        for name in ("Microsoft.Web.WebView2.Core.dll", "Microsoft.Web.WebView2.WinForms.dll", "WebView2Loader.dll"):
            shutil.copyfile(native / name, work / name)
        shutil.copyfile(native / "SwarmDesk.exe.config", work / "WindowSmoke.exe.config")
        env = {key: os.environ[key] for key in (
            "SystemRoot", "SystemDrive", "WINDIR", "ProgramFiles", "ProgramFiles(x86)", "ProgramW6432"
        ) if key in os.environ}
        env.update(TEMP=folder, TMP=folder, USERPROFILE=folder, LOCALAPPDATA=folder, APPDATA=folder,
                   WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS="--disable-background-networking")
        subprocess.run([
            str(compiler), "/nologo", "/codepage:65001", "/target:exe", "/platform:x64",
            *(["/define:BROWSER_ONLY"] if multi else []),
            "/main:SwarmIt.WindowSmoke", "/out:WindowSmoke.exe",
            "/win32manifest:" + str(native / "SwarmDesk.exe.manifest"),
            "/r:System.Drawing.dll,System.Windows.Forms.dll,System.Web.Extensions.dll,System.Web.dll",
            "/r:Microsoft.Web.WebView2.Core.dll,Microsoft.Web.WebView2.WinForms.dll",
            str(native / "SwarmDesk.cs"), str(qa / "window_smoke.cs"),
        ], cwd=work, env=env, timeout=60, check=True)
        if "--selected" in sys.argv:
            return selected(str(work/"WindowSmoke.exe"),env,work)
        with fixture(is_proxy=True, visits=0) as (first, first_url), \
                fixture(is_proxy=True, visits=0) as (second, second_url), \
                fixture(key=secrets.token_urlsafe(32), routes=iter([first_url, second_url, first_url, second_url])) as (broker, broker_url):
            env.update(SWARMIT_DESK_KEY=broker.key, SWARMIT_DESK_URL=broker_url + "/desk")
            app = str(work / "WindowSmoke.exe")
            run_on_private_desktop(app, "seed", env, work)
            if first.visits != 1 or second.visits != 0:
                raise AssertionError("Move caused a request or bypassed the first proxy.")
            run_on_private_desktop(app, "recover", env, work)
            if first.visits != 2 or second.visits != 2:
                raise AssertionError("Restart or recovery bypassed the current proxy.")


if __name__ == "__main__":
    main()
