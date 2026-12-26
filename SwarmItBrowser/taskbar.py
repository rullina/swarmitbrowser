"""Fail-safe Windows taskbar overlay icon & window flasher for SwarmIt Browser (stdlib ctypes only)."""
from __future__ import annotations

import ctypes
import os
import threading
import time
import sqlite3
from app_paths import native_text
from chat_state import PRIORITY, TTL

if os.name == "nt":
    from ctypes import wintypes

    class _GUID(ctypes.Structure):
        _fields_ = [
            ("Data1", wintypes.DWORD),
            ("Data2", wintypes.WORD),
            ("Data3", wintypes.WORD),
            ("Data4", ctypes.c_ubyte * 8),
        ]

    class _BITMAPINFOHEADER(ctypes.Structure):
        _fields_ = [
            ("biSize", wintypes.DWORD),
            ("biWidth", wintypes.LONG),
            ("biHeight", wintypes.LONG),
            ("biPlanes", wintypes.WORD),
            ("biBitCount", wintypes.WORD),
            ("biCompression", wintypes.DWORD),
            ("biSizeImage", wintypes.DWORD),
            ("biXPelsPerMeter", wintypes.LONG),
            ("biYPelsPerMeter", wintypes.LONG),
            ("biClrUsed", wintypes.DWORD),
            ("biClrImportant", wintypes.DWORD),
        ]

    class _BITMAPINFO(ctypes.Structure):
        _fields_ = [("bmiHeader", _BITMAPINFOHEADER), ("bmiColors", wintypes.DWORD * 1)]

    class _ICONINFO(ctypes.Structure):
        _fields_ = [
            ("fIcon", wintypes.BOOL),
            ("xHotspot", wintypes.DWORD),
            ("yHotspot", wintypes.DWORD),
            ("hbmMask", wintypes.HBITMAP),
            ("hbmColor", wintypes.HBITMAP),
        ]

    class _FLASHWINFO(ctypes.Structure):
        _fields_ = [
            ("cbSize", wintypes.UINT),
            ("hwnd", wintypes.HWND),
            ("dwFlags", wintypes.DWORD),
            ("uCount", wintypes.UINT),
            ("dwTimeout", wintypes.DWORD),
        ]

    _CLSID_TaskbarList = _GUID(0x56FDF344, 0xFD6D, 0x11D0, (ctypes.c_ubyte * 8)(0x95, 0x8A, 0x00, 0x60, 0x97, 0xC9, 0xA0, 0x90))
    _IID_ITaskbarList3 = _GUID(0xEA1AFB91, 0x9E28, 0x4B86, (ctypes.c_ubyte * 8)(0x90, 0xE9, 0x9E, 0x9F, 0x8A, 0x5E, 0xEF, 0xAF))

    _ole32 = ctypes.WinDLL("ole32")
    _ole32.CoInitialize.argtypes = (ctypes.c_void_p,)
    _ole32.CoInitialize.restype = ctypes.c_long
    _ole32.CoUninitialize.argtypes = ()
    _ole32.CoUninitialize.restype = None
    _ole32.CoCreateInstance.argtypes = (ctypes.POINTER(_GUID), ctypes.c_void_p,
                                      wintypes.DWORD, ctypes.POINTER(_GUID), ctypes.POINTER(ctypes.c_void_p))
    _ole32.CoCreateInstance.restype = ctypes.c_long
    _user32 = ctypes.WinDLL("user32", use_last_error=True)
    _gdi32 = ctypes.WinDLL("gdi32", use_last_error=True)

    _ENUM_PROC = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
    _user32.EnumWindows.argtypes = (_ENUM_PROC, wintypes.LPARAM)
    _user32.IsWindowVisible.argtypes = (wintypes.HWND,)
    _user32.GetWindowTextLengthW.argtypes = (wintypes.HWND,)
    _user32.GetWindowTextW.argtypes = (wintypes.HWND, wintypes.LPWSTR, ctypes.c_int)
    _user32.GetDpiForWindow.argtypes = (wintypes.HWND,)
    _user32.GetDpiForWindow.restype = wintypes.UINT
    _user32.GetForegroundWindow.restype = wintypes.HWND
    _user32.FlashWindowEx.argtypes = (ctypes.POINTER(_FLASHWINFO),)
    _user32.CreateIconIndirect.argtypes = (ctypes.POINTER(_ICONINFO),)
    _user32.CreateIconIndirect.restype = wintypes.HICON
    _user32.DestroyIcon.argtypes = (wintypes.HICON,)
    _gdi32.CreateDIBSection.argtypes = (
        wintypes.HDC, ctypes.POINTER(_BITMAPINFO), wintypes.UINT,
        ctypes.POINTER(ctypes.c_void_p), wintypes.HANDLE, wintypes.DWORD,
    )
    _gdi32.CreateDIBSection.restype = wintypes.HBITMAP
    _gdi32.CreateBitmap.argtypes = (ctypes.c_int, ctypes.c_int, wintypes.UINT, wintypes.UINT, ctypes.c_void_p)
    _gdi32.CreateBitmap.restype = wintypes.HBITMAP
    _gdi32.DeleteObject.argtypes = (wintypes.HGDIOBJ,)

    _user32.GetWindowThreadProcessId.argtypes = (wintypes.HWND, ctypes.POINTER(wintypes.DWORD))

    def _find_panel_hwnd(title_substring, pid):
        found = []

        def cb(hwnd, _):
            if not _user32.IsWindowVisible(hwnd):
                return True
            owner = wintypes.DWORD()
            _user32.GetWindowThreadProcessId(hwnd, ctypes.byref(owner))
            if pid and owner.value != pid:
                return True
            ln = _user32.GetWindowTextLengthW(hwnd)
            if ln <= 0:
                return True
            buf = ctypes.create_unicode_buffer(ln + 1)
            _user32.GetWindowTextW(hwnd, buf, ln + 1)
            if title_substring in buf.value:
                found.append(hwnd)
                return False
            return True

        _user32.EnumWindows(_ENUM_PROC(cb), 0)
        return found[0] if found else None

    def _make_dot_hicon(rgb: tuple[int, int, int], size: int = 16):
        """Create a crisp circular ARGB overlay HICON with a white rim."""
        r, g, b = rgb
        bmi = _BITMAPINFO()
        bmi.bmiHeader.biSize = ctypes.sizeof(_BITMAPINFOHEADER)
        bmi.bmiHeader.biWidth = size
        bmi.bmiHeader.biHeight = -size  # top-down
        bmi.bmiHeader.biPlanes = 1
        bmi.bmiHeader.biBitCount = 32
        bmi.bmiHeader.biCompression = 0

        bits = ctypes.c_void_p()
        hbm_color = _gdi32.CreateDIBSection(None, ctypes.byref(bmi), 0, ctypes.byref(bits), None, 0)
        if not hbm_color:
            return None
        try:
            if not bits.value:
                return None
            pixels = (ctypes.c_uint32 * (size * size)).from_address(bits.value)
            cx = cy = (size - 1) / 2.0
            outer_r = size / 2.0 - 0.6
            inner_r = outer_r - size * 0.11
            for y in range(size):
                for x in range(size):
                    dist = ((x - cx) ** 2 + (y - cy) ** 2) ** 0.5
                    alpha = round(255 * max(0, min(1, outer_r + 0.5 - dist)))
                    rim = max(0, min(1, dist - inner_r + 0.5))
                    # Windows overlays expect premultiplied ARGB.
                    rr, gg, bb = (round((v + (255 - v) * rim) * alpha / 255) for v in (r, g, b))
                    pixels[y * size + x] = (alpha << 24) | (rr << 16) | (gg << 8) | bb
            mask_data = (ctypes.c_ubyte * (size * 2 * ((size + 15) // 16)))()
            hbm_mask = _gdi32.CreateBitmap(size, size, 1, 1, mask_data)
            if not hbm_mask:
                return None
            try:
                ii = _ICONINFO(True, 0, 0, hbm_mask, hbm_color)
                return _user32.CreateIconIndirect(ctypes.byref(ii))
            finally:
                _gdi32.DeleteObject(hbm_mask)
        finally:
            _gdi32.DeleteObject(hbm_color)

    def _create_taskbar():
        ptr = ctypes.c_void_p()
        hr = _ole32.CoCreateInstance(
            ctypes.byref(_CLSID_TaskbarList), None, 1,  # CLSCTX_INPROC_SERVER
            ctypes.byref(_IID_ITaskbarList3), ctypes.byref(ptr),
        )
        if hr != 0 or not ptr.value:
            return None
        vtbl = ctypes.cast(ptr.value, ctypes.POINTER(ctypes.POINTER(ctypes.c_void_p))).contents
        hr_init = ctypes.WINFUNCTYPE(ctypes.c_long, ctypes.c_void_p)(vtbl[3])
        if hr_init(ptr.value) != 0:
            release = ctypes.WINFUNCTYPE(ctypes.c_ulong, ctypes.c_void_p)(vtbl[2])
            release(ptr.value)
            return None
        return ptr, vtbl

    def _set_overlay(tbl, hwnd, hicon, desc: str):
        ptr, vtbl = tbl
        fn = ctypes.WINFUNCTYPE(ctypes.c_long, ctypes.c_void_p, wintypes.HWND, wintypes.HICON, wintypes.LPCWSTR)(vtbl[18])
        return fn(ptr.value, hwnd, hicon, desc)

    def _release_taskbar(tbl):
        ptr, vtbl = tbl
        release = ctypes.WINFUNCTYPE(ctypes.c_ulong, ctypes.c_void_p)(vtbl[2])
        release(ptr.value)

    def _flash_once(hwnd):
        if _user32.GetForegroundWindow() == hwnd:
            return
        info = _FLASHWINFO(ctypes.sizeof(_FLASHWINFO), hwnd, 0x00000002, 3, 0)  # FLASHW_TRAY
        _user32.FlashWindowEx(ctypes.byref(info))


STATE_COLORS = {
    "limit": ((217, 56, 56), native_text("Limit reached or sign-in required", "Лимит или нужен вход")),
    "login": ((217, 155, 30), native_text("Sign-in required", "Нужен вход")),
    "done": ((24, 160, 88), native_text("Chat ready!", "Чат готов!")),
    "generating": ((37, 99, 235), native_text("Generating a reply", "Чат генерирует")),
}


def pick_badge_state(chat_statuses: dict, now: float | None = None) -> str:
    """Return highest-priority live status key for the taskbar overlay icon."""
    t = time.time() if now is None else now
    # Keep "done" sticky until cleared by the user reading the chat
    active = {
        v.get("state") for v in chat_statuses.values()
        if v.get("state") == "done" or (t - v.get("ts", 0) <= TTL)
    }
    for key in PRIORITY[:-1]:
        if key in active:
            return key
    return ""


class TaskbarWatcher(threading.Thread):
    """Background watcher that paints a live status dot on the SwarmIt Browser taskbar icon."""

    def __init__(self, store, title: str = "SwarmIt Browser", interval: float = 2.0, pid=None, flash=True):
        super().__init__(daemon=True)
        self.store = store
        self.title = title
        self.pid = pid
        self.flash = flash
        self.interval = interval
        self._stopping = threading.Event()

    def stop(self):
        self._stopping.set()

    def run(self):
        if os.name != "nt":
            return
        if _ole32.CoInitialize(None) < 0:
            return
        tbl = None
        last = None
        applied = 0.0
        try:
            while not self._stopping.wait(self.interval):
                hwnd = _find_panel_hwnd(self.title, self.pid)
                if not hwnd:
                    last = None
                    continue
                try:
                    active = {v["state"] for v in self.store.live_chats().values()}
                    state = next((key for key in PRIORITY[:-1] if key in active), "")
                except (OSError, sqlite3.Error):
                    continue
                dpi = _user32.GetDpiForWindow(hwnd) or 96
                size = round(16 * dpi / 96)
                same = last == (hwnd, state, size)
                if same and (not state or time.monotonic() - applied < 60):
                    continue
                if tbl is None:
                    tbl = _create_taskbar()
                    if tbl is None:
                        continue
                icon, desc = None, ""
                if state:
                    rgb, desc = STATE_COLORS[state]
                    icon = _make_dot_hicon(rgb, size)
                    if not icon:
                        continue
                try:
                    hr = _set_overlay(tbl, hwnd, icon, desc)
                finally:
                    if icon:
                        _user32.DestroyIcon(icon)  # Shell keeps a separate copy
                if hr != 0:
                    _release_taskbar(tbl)
                    tbl = None
                    continue
                if self.flash and not same and state in ("done", "limit"):
                    _flash_once(hwnd)
                last = hwnd, state, size
                applied = time.monotonic()
        except (OSError, ValueError, ctypes.ArgumentError):
            return
        finally:
            try:
                if tbl is not None:
                    try:
                        if last and last[0] == _find_panel_hwnd(self.title, self.pid):
                            _set_overlay(tbl, last[0], None, "")
                    finally:
                        _release_taskbar(tbl)
            finally:
                _ole32.CoUninitialize()
