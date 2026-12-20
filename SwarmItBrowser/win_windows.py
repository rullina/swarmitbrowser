"""Public Win32 / IVirtualDesktopManager APIs only. Imported on Windows."""
import ctypes as C
from ctypes import wintypes as W
import threading
import time
import uuid

user = C.WinDLL("user32", use_last_error=True)
dwm = C.WinDLL("dwmapi")
ole = C.WinDLL("ole32")
P = C.POINTER
V = C.c_void_p
GUID = C.c_ubyte * 16


class Placement(C.Structure):
    _fields_ = [("length", W.UINT), ("flags", W.UINT), ("show", W.UINT),
                ("minimum", W.POINT), ("maximum", W.POINT), ("normal", W.RECT)]


class Monitor(C.Structure):
    _fields_ = [("size", W.DWORD), ("rect", W.RECT), ("work", W.RECT),
                ("flags", W.DWORD), ("device", W.WCHAR * 32)]


def bind(lib, name, result, *args):
    fn = getattr(lib, name)
    fn.restype = result
    fn.argtypes = args
    return fn


WinCallback = C.WINFUNCTYPE(W.BOOL, W.HWND, W.LPARAM)
MonitorCallback = C.WINFUNCTYPE(W.BOOL, W.HANDLE, W.HDC, P(W.RECT), W.LPARAM)
enum_windows = bind(user, "EnumWindows", W.BOOL, WinCallback, W.LPARAM)
enum_monitors = bind(user, "EnumDisplayMonitors", W.BOOL, W.HDC, P(W.RECT), MonitorCallback, W.LPARAM)
monitor_info = bind(user, "GetMonitorInfoW", W.BOOL, W.HANDLE, P(Monitor))
get_pid = bind(user, "GetWindowThreadProcessId", W.DWORD, W.HWND, P(W.DWORD))
get_class = bind(user, "GetClassNameW", C.c_int, W.HWND, W.LPWSTR, C.c_int)
visible = bind(user, "IsWindowVisible", W.BOOL, W.HWND)
hung = bind(user, "IsHungAppWindow", W.BOOL, W.HWND)
owner = bind(user, "GetWindow", W.HWND, W.HWND, W.UINT)
get_place = bind(user, "GetWindowPlacement", W.BOOL, W.HWND, P(Placement))
set_place = bind(user, "SetWindowPlacement", W.BOOL, W.HWND, P(Placement))
position = bind(user, "SetWindowPos", W.BOOL, W.HWND, W.HWND, C.c_int, C.c_int, C.c_int, C.c_int, W.UINT)
get_rect = bind(user, "GetWindowRect", W.BOOL, W.HWND, P(W.RECT))
show = bind(user, "ShowWindowAsync", W.BOOL, W.HWND, C.c_int)
iconic = bind(user, "IsIconic", W.BOOL, W.HWND)
zoomed = bind(user, "IsZoomed", W.BOOL, W.HWND)
foreground = bind(user, "SetForegroundWindow", W.BOOL, W.HWND)
attr = bind(dwm, "DwmGetWindowAttribute", C.c_long, W.HWND, W.DWORD, V, W.DWORD)
set_attr = bind(dwm, "DwmSetWindowAttribute", C.c_long, W.HWND, W.DWORD, V, W.DWORD)
dpi_context = (bind(user, "SetThreadDpiAwarenessContext", V, V)
               if hasattr(user, "SetThreadDpiAwarenessContext") else None)
co_init = bind(ole, "CoInitializeEx", C.c_long, V, W.DWORD)
co_done = bind(ole, "CoUninitialize", None)
co_new = bind(ole, "CoCreateInstance", C.c_long, V, V, W.DWORD, V, P(V))
CLSID = GUID.from_buffer_copy(uuid.UUID("aa509086-5ca9-4c25-8f95-589d3c07b48a").bytes_le)
IID = GUID.from_buffer_copy(uuid.UUID("a5cd92ff-29be-454c-8d04-d82879fb3f1b").bytes_le)


def pid_of(hwnd):
    pid = W.DWORD()
    get_pid(hwnd, C.byref(pid))
    return pid.value


def rect_tuple(r):
    return r.left, r.top, r.right, r.bottom


def capture(hwnd):
    result = Placement()
    result.length = C.sizeof(result)
    return result if get_place(hwnd, C.byref(result)) else None


def wait_restored(hwnd):
    if not iconic(hwnd) and not zoomed(hwnd):
        return True
    show(hwnd, 9)  # SW_RESTORE
    for _ in range(25):
        time.sleep(0.012)
        if not iconic(hwnd) and not zoomed(hwnd):
            return True
        if zoomed(hwnd):
            show(hwnd, 9)
    return False


def highlight(hwnd, pid):
    # DWMWA_BORDER_COLOR is supported starting with Windows 11.
    previous = W.DWORD()
    color = W.DWORD(0x001ACCFF)
    if attr(hwnd, 34, C.byref(previous), 4) or previous.value == color.value:
        return
    if set_attr(hwnd, 34, C.byref(color), 4):
        return

    def reset():
        current = W.DWORD()
        if (pid_of(hwnd) == pid and not attr(hwnd, 34, C.byref(current), 4)
                and current.value == color.value):
            set_attr(hwnd, 34, C.byref(previous), 4)
    timer = threading.Timer(1.6, reset)
    timer.daemon = True
    timer.start()


class Windows:
    def __enter__(self):
        self.old_dpi = dpi_context(-4) if dpi_context else None  # PER_MONITOR_AWARE_V2
        self.initialized = co_init(None, 2) >= 0
        self.ptr = V()
        self.api = self.initialized and co_new(CLSID, None, 1, IID, C.byref(self.ptr)) == 0
        try:
            if self.api:
                table = C.cast(self.ptr, P(P(V))).contents
                self.release = C.WINFUNCTYPE(W.ULONG, V)(table[2])
                method = C.WINFUNCTYPE(C.c_long, V, W.HWND, V)
                self.is_current, self.get_id, self.move = (method(table[i]) for i in (3, 4, 5))
            self.displays, self.desks, self.handles = {}, set(), {}
            self.current = None
            enum_monitors(None, None, MonitorCallback(self._monitor), 0)
            enum_windows(WinCallback(self._window), 0)
            return self
        except Exception:
            self.__exit__()
            raise

    def __exit__(self, *_):
        if self.api:
            self.release(self.ptr)
        if self.initialized:
            co_done()
        if self.old_dpi:
            dpi_context(self.old_dpi)

    def _monitor(self, handle, dc, rect, data):
        m = Monitor()
        m.size = C.sizeof(m)
        if monitor_info(handle, C.byref(m)):
            self.displays[m.device] = (rect_tuple(m.work), bool(m.flags & 1))
        return True

    def desktop(self, hwnd):
        desktop = GUID()
        if self.api and self.get_id(self.ptr, hwnd, desktop) == 0 and any(desktop):
            return bytes(desktop).hex()
        return None

    def _window(self, hwnd, data):
        if not visible(hwnd) or owner(hwnd, 4):  # GW_OWNER
            return True
        desktop = self.desktop(hwnd)
        if desktop:
            self.desks.add(desktop)
            current = W.BOOL()
            if self.is_current(self.ptr, hwnd, C.byref(current)) == 0 and current.value:
                self.current = desktop
        name = C.create_unicode_buffer(80)
        get_class(hwnd, name, len(name))
        if name.value == "Chrome_WidgetWin_1":
            saved = capture(hwnd)
            if saved:
                left, top, right, bottom = rect_tuple(saved.normal)
                area = (right - left) * (bottom - top)
                pid = pid_of(hwnd)
                if pid not in self.handles or area > self.handles[pid][0]:
                    self.handles[pid] = area, hwnd
        return True

    def inventory(self):
        items = sorted(self.displays.items(), key=lambda entry: not entry[1][1])
        displays = [dict(id=key, name=f"{'Основной' if main else 'Монитор '+str(i)} · {r-l}×{b-t}")
                    for i, (key, ((l, t, r, b), main)) in enumerate(items, 1)]
        desktops = [dict(id="current", name="Текущий стол")]
        for desk in sorted(self.desks):
            prefix = "Текущий" if desk == self.current else "Стол"
            desktops.append(dict(id=desk, name=f"{prefix} · {desk[:5].upper()}"))
        return dict(displays=displays, desktops=desktops, current=self.current)

    def resolve(self, display, desktop):
        if display == "primary":
            display = next((k for k, (_, main) in self.displays.items() if main), None)
        if display not in self.displays or (desktop != "current" and desktop not in self.desks):
            return None
        return self.displays[display][0], self.current if desktop == "current" else desktop

    def _move(self, hwnd, desk):
        before = self.desktop(hwnd)
        if not desk:
            cloaked = W.DWORD()
            return not attr(hwnd, 14, C.byref(cloaked), 4) and not cloaked.value
        if before == desk:
            return True
        if not before or self.move(self.ptr, hwnd, GUID.from_buffer_copy(bytes.fromhex(desk))) != 0:
            return False
        return self.desktop(hwnd) == desk

    def place(self, pid, rect, desk):
        hwnd = self.handles.get(pid, (0, None))[1]
        if not hwnd or pid_of(hwnd) != pid or hung(hwnd):
            return None, "window"
        saved = capture(hwnd)
        if not saved:
            return None, "window"
        backup = hwnd, pid, saved, self.desktop(hwnd)
        if not self._move(hwnd, desk):
            return None, "desktop"
        if not wait_restored(hwnd) or pid_of(hwnd) != pid:
            return backup, "window"
        left, top, right, bottom = rect
        # Compensate for invisible resize borders, including on monitors left of primary.
        for _ in range(2):
            box, frame = W.RECT(), W.RECT()
            dx = dy = dw = dh = 0
            if get_rect(hwnd, C.byref(box)) and not attr(hwnd, 9, C.byref(frame), C.sizeof(frame)):
                dx, dy = frame.left - box.left, frame.top - box.top
                dw, dh = box.right - frame.right, box.bottom - frame.bottom
            if not position(hwnd, None, left-dx, top-dy, right-left+dx+dw, bottom-top+dy+dh,
                            0x0010 | 0x0200):  # HWND_TOP, NOACTIVATE | NOOWNERZORDER
                return backup, "window"
            if attr(hwnd, 9, C.byref(frame), C.sizeof(frame)) != 0:
                return backup, None
            if all(abs(a-b) <= 3 for a, b in zip(rect, rect_tuple(frame))):
                return backup, None
        return backup, "size"

    def restore(self, state):
        hwnd, pid, saved, desk = state
        if pid_of(hwnd) != pid or hung(hwnd) or not self._move(hwnd, desk):
            return False
        return bool(set_place(hwnd, C.byref(saved)))

    def focus(self, pid):
        hwnd = self.handles.get(pid, (0, None))[1]
        if not hwnd or pid_of(hwnd) != pid or hung(hwnd):
            return False
        if iconic(hwnd):
            show(hwnd, 9)
        highlight(hwnd, pid)
        return bool(foreground(hwnd))
