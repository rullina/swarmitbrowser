"""Запуск тестовых EXE на отдельном рабочем столе Windows."""
import ctypes as c
from ctypes import wintypes as w
import subprocess
import time
from uuid import uuid4


class StartupInfo(c.Structure):
    _fields_ = [
        ("size", w.DWORD), ("reserved", w.LPWSTR), ("desktop", w.LPWSTR), ("title", w.LPWSTR),
        *[(name, w.DWORD) for name in ("x", "y", "width", "height", "cols", "rows", "fill", "flags")],
        ("show", w.WORD), ("reserved_size", w.WORD), ("reserved_data", c.c_void_p),
        *[(name, w.HANDLE) for name in ("stdin", "stdout", "stderr")],
    ]


class ProcessInfo(c.Structure):
    _fields_ = [("process", w.HANDLE), ("thread", w.HANDLE), ("pid", w.DWORD), ("tid", w.DWORD)]


user = c.WinDLL("user32", use_last_error=True)
kernel = c.WinDLL("kernel32", use_last_error=True)
WindowCallback = c.WINFUNCTYPE(w.BOOL, w.HWND, w.LPARAM)


def api(dll, name, result, *arguments):
    call = getattr(dll, name)
    call.restype = result
    call.argtypes = arguments
    return call


create_desktop = api(user, "CreateDesktopW", w.HANDLE, w.LPCWSTR, w.LPCWSTR, c.c_void_p,
                     w.DWORD, w.DWORD, c.c_void_p)
close_desktop = api(user, "CloseDesktop", w.BOOL, w.HANDLE)
enum_windows = api(user, "EnumDesktopWindows", w.BOOL, w.HANDLE, WindowCallback, w.LPARAM)
window_pid = api(user, "GetWindowThreadProcessId", w.DWORD, w.HWND, c.POINTER(w.DWORD))
class_name = api(user, "GetClassNameW", c.c_int, w.HWND, w.LPWSTR, c.c_int)
window_text = api(user, "GetWindowTextW", c.c_int, w.HWND, w.LPWSTR, c.c_int)
send = api(user, "SendMessageTimeoutW", w.LPARAM, w.HWND, w.UINT, w.WPARAM, w.LPARAM,
           w.UINT, w.UINT, c.POINTER(w.WPARAM))
create_process = api(kernel, "CreateProcessW", w.BOOL, w.LPCWSTR, w.LPWSTR, c.c_void_p, c.c_void_p,
                     w.BOOL, w.DWORD, c.c_void_p, w.LPCWSTR, c.POINTER(StartupInfo), c.POINTER(ProcessInfo))
wait = api(kernel, "WaitForSingleObject", w.DWORD, w.HANDLE, w.DWORD)
exit_code = api(kernel, "GetExitCodeProcess", w.BOOL, w.HANDLE, c.POINTER(w.DWORD))
terminate = api(kernel, "TerminateProcess", w.BOOL, w.HANDLE, w.UINT)
close_handle = api(kernel, "CloseHandle", w.BOOL, w.HANDLE)


class PrivateDesktop:
    def __enter__(self):
        self.name = "SwarmIt-QA-" + uuid4().hex
        self.handle = create_desktop(self.name, None, None, 0, 0x1FF, None)
        if not self.handle:
            raise c.WinError(c.get_last_error())
        return self

    def __exit__(self, *_):
        if not close_desktop(self.handle):
            raise c.WinError(c.get_last_error())

    def run(self, app, env, *args, dialogs=()):
        startup = StartupInfo(size=c.sizeof(StartupInfo), desktop=self.name)
        info = ProcessInfo()
        command = c.create_unicode_buffer(subprocess.list2cmdline([str(app), *map(str, args)]))
        pairs = [f"{key}={value}" for key, value in sorted(env.items(), key=lambda pair: pair[0].upper())]
        environment = c.create_unicode_buffer("\0".join(pairs) + "\0\0")
        flags = subprocess.CREATE_NO_WINDOW | 0x400  # CREATE_UNICODE_ENVIRONMENT
        if not create_process(str(app), command, None, None, False, flags, environment,
                              str(app.parent), c.byref(startup), c.byref(info)):
            raise c.WinError(c.get_last_error())
        close_handle(info.thread)
        pending = list(dialogs)
        observed = set()

        @WindowCallback
        def confirm(window, _):
            pid = w.DWORD()
            window_pid(window, c.byref(pid))
            if pid.value == info.pid:
                name = c.create_unicode_buffer(128)
                class_name(window, name, len(name))
                title = c.create_unicode_buffer(128)
                window_text(window, title, len(title))
                observed.add((name.value, title.value))
                if not pending or name.value != "#32770":
                    return True
                result = w.WPARAM()
                # Информационное окно закрываем, подтверждению передаём IDYES.
                message = (0x10, 0, 0) if pending[0] == 1 else (0x111, pending[0], 0)
                delivered = bool(send(window, *message, 2, 500, c.byref(result)))
                observed.add((title.value, pending[0], delivered))
                if delivered:
                    pending.pop(0)
                    return False
            return True

        try:
            deadline = time.monotonic() + 25
            while wait(info.process, 100) == 0x102 and time.monotonic() < deadline:
                enum_windows(self.handle, confirm, 0)
            if wait(info.process, 0) != 0:
                raise TimeoutError(f"{app.parent.name} {args[:1]}: превышено время ожидания EXE. "
                                   f"Ожидались диалоги {pending}, наблюдались {observed}")
            code = w.DWORD()
            if not exit_code(info.process, c.byref(code)):
                raise c.WinError(c.get_last_error())
            if code.value or pending:
                raise RuntimeError(f"{app.parent.name} {args[:1]}: код {code.value}, ожидались диалоги {pending}")
        finally:
            if wait(info.process, 0) != 0:
                terminate(info.process, 1)
                wait(info.process, 5000)
            close_handle(info.process)
