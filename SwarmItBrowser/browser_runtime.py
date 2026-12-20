"""Browser capabilities and graceful shutdown of processes started by this instance."""
from __future__ import annotations

import ctypes
import os
from pathlib import Path
import subprocess
import threading

AUTO_ENGINES = frozenset({"Chromium", "Chrome for Testing"})
_owned = {}
_lock = threading.Lock()


def portable_cft(environ):
    value = environ.get("SWARMIT_CFT", "")
    if not value:
        return None
    path = Path(value)
    if path.is_absolute() and path.name.lower() == "chrome.exe" and path.is_file():
        return str(path.resolve())
    return None


def start_process(args):
    options = {"stdin": subprocess.DEVNULL, "stdout": subprocess.DEVNULL,
               "stderr": subprocess.DEVNULL, "shell": False}
    if os.name == "nt":
        options["creationflags"] = subprocess.CREATE_NEW_PROCESS_GROUP
    else:
        options["start_new_session"] = True
    proc = subprocess.Popen(args, **options)
    folders = [arg.split("=", 1)[1] for arg in args if arg.startswith("--user-data-dir=")]
    if len(folders) == 1 and "--profile-directory=Default" in args:
        with _lock:
            for pid, (old, _) in list(_owned.items()):
                if old.poll() is not None:
                    del _owned[pid]
            _owned[proc.pid] = proc, Path(folders[0]).resolve()
    return proc


def process_exists(pid):
    if not pid:
        return False
    if os.name == "nt":
        from ctypes import wintypes
        lib = ctypes.WinDLL("kernel32", use_last_error=True)
        lib.OpenProcess.argtypes = (wintypes.DWORD, wintypes.BOOL, wintypes.DWORD)
        lib.OpenProcess.restype = wintypes.HANDLE
        lib.WaitForSingleObject.argtypes = (wintypes.HANDLE, wintypes.DWORD)
        lib.WaitForSingleObject.restype = wintypes.DWORD
        lib.CloseHandle.argtypes = (wintypes.HANDLE,)
        handle = lib.OpenProcess(0x00100000, False, pid)  # SYNCHRONIZE
        if not handle:
            return ctypes.get_last_error() == 5
        try:
            return lib.WaitForSingleObject(handle, 0) != 0
        finally:
            lib.CloseHandle(handle)
    try:
        os.kill(pid, 0)  # POSIX existence query only
        return True
    except ProcessLookupError:
        return False
    except PermissionError:
        return True


def stop_profile_process(pid: int, folder: Path) -> bool:
    """Let Chrome close its own children. Never signal unrelated or re-used PIDs."""
    with _lock:
        item = _owned.get(pid)
    if not item:
        return False
    proc, path = item
    if path != folder.resolve() or proc.poll() is not None:
        return False
    try:
        if os.name == "nt":
            from ctypes import wintypes
            user = ctypes.WinDLL("user32", use_last_error=True)
            enum_proc = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
            user.EnumWindows.argtypes = enum_proc, wintypes.LPARAM
            user.GetWindowThreadProcessId.argtypes = wintypes.HWND, ctypes.POINTER(wintypes.DWORD)
            user.IsWindowVisible.argtypes = (wintypes.HWND,)
            user.PostMessageW.argtypes = wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM

            def close(hwnd, _):
                owner = wintypes.DWORD()
                user.GetWindowThreadProcessId(hwnd, ctypes.byref(owner))
                if owner.value == pid and user.IsWindowVisible(hwnd) and proc.poll() is None:
                    user.PostMessageW(hwnd, 0x0010, 0, 0)  # WM_CLOSE, respects prompts
                return True

            user.EnumWindows(enum_proc(close), 0)
        else:
            proc.terminate()
        proc.wait(timeout=5)
        return True
    except (OSError, subprocess.TimeoutExpired):
        return False


def owns_process(pid, folder):
    with _lock:
        item = _owned.get(pid)
    return bool(item and item[1] == folder.resolve() and item[0].poll() is None)
