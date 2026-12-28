"""Read one local JSON request from stdin and send it to the owner-shared board."""
import json
import os
import sys


def send(request, name="SwarmIt.Visible.1"):
    if not isinstance(request, dict) or request.get("op") not in (
            "list", "snapshot", "fragment", "links", "follow", "scroll"):
        raise ValueError()
    raw = json.dumps(request, separators=(",", ":")).encode("ascii")
    if len(raw)>2048 or os.name!="nt":
        raise ValueError()
    import ctypes
    import msvcrt
    from ctypes import wintypes
    create=ctypes.WinDLL("kernel32",use_last_error=True).CreateFileW
    create.argtypes=[wintypes.LPCWSTR,wintypes.DWORD,wintypes.DWORD,ctypes.c_void_p,
                     wintypes.DWORD,wintypes.DWORD,wintypes.HANDLE]
    create.restype=wintypes.HANDLE
    # SECURITY_SQOS_PRESENT | SECURITY_IDENTIFICATION prevents server impersonation.
    handle=create("\\\\.\\pipe\\"+name,0xc0000000,0,None,3,0x110000,None)
    if handle==wintypes.HANDLE(-1).value:
        raise ctypes.WinError(ctypes.get_last_error())
    with os.fdopen(msvcrt.open_osfhandle(handle,os.O_BINARY|os.O_RDWR),"r+b",buffering=0) as pipe:
        pipe.write(raw+b"\n")
        result = bytearray()
        while len(result)<65536:
            part = pipe.read(4096)
            if not part:
                break
            result.extend(part)
            if result.endswith(b"\n"):
                return json.loads(result)
    raise ValueError()


if __name__=="__main__":
    try:
        data=sys.stdin.buffer.read(4097)
        if len(data)>4096:raise ValueError()
        print(json.dumps(send(json.loads(data.decode("utf-8-sig")))))
    except (OSError,ValueError):
        print('{"error":"unavailable"}')
        sys.exit(2)
