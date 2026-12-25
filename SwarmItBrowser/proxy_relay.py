"""Loopback SOCKS5 for Chromium, with optional authentication for SOCKS5 or HTTP(S) upstream."""
import base64
import ctypes
import ipaddress
import os
import select
import socket
import socketserver
import ssl
import threading
from urllib.parse import urlsplit
from uuid import UUID


class AdapterAddress(ctypes.Structure):
    """IP_ADAPTER_ADDRESSES through OperStatus on Windows x64."""


AdapterAddress._fields_ = [
    ("length", ctypes.c_uint32), ("index", ctypes.c_uint32),
    ("next", ctypes.POINTER(AdapterAddress)), ("name", ctypes.c_char_p),
    ("unicast", ctypes.c_void_p), ("anycast", ctypes.c_void_p),
    ("multicast", ctypes.c_void_p), ("dns", ctypes.c_void_p),
    ("suffix", ctypes.c_wchar_p), ("description", ctypes.c_wchar_p),
    ("alias", ctypes.c_wchar_p), ("physical", ctypes.c_ubyte * 8),
    ("physical_length", ctypes.c_uint32), ("flags", ctypes.c_uint32),
    ("mtu", ctypes.c_uint32), ("kind", ctypes.c_uint32), ("status", ctypes.c_uint32),
]


def adapters(family=socket.AF_UNSPEC):
    """Only offer operational IP interfaces with an address in the requested family."""
    if os.name != "nt":
        return {}
    # if_nameindex also lists filter interfaces that Winsock rejects with WSAEINVAL.
    size = ctypes.c_uint32(15 * 1024)
    for _ in range(3):
        data = ctypes.create_string_buffer(size.value)
        result = ctypes.windll.iphlpapi.GetAdaptersAddresses(family, 0, None, data, ctypes.byref(size))
        if result == 0:
            break
        if result != 111:  # ERROR_BUFFER_OVERFLOW when the adapter list grows
            return {}
    else:
        return {}

    choices = {}
    current = ctypes.cast(data, ctypes.POINTER(AdapterAddress))
    while current:
        entry = current.contents
        current = entry.next
        if entry.status != 1 or entry.kind == 24 or not entry.unicast or not entry.name or not entry.alias:
            continue  # IfOperStatusUp, excluding software loopback
        try:
            guid = str(UUID(entry.name.decode("ascii")))
        except ValueError:
            continue
        choices[guid] = entry.alias
    return choices


def adapter_index(adapter):
    if os.name != "nt":
        raise OSError("Windows adapter unavailable")
    api = ctypes.windll.iphlpapi
    luid = ctypes.c_uint64()
    index = ctypes.c_uint32()
    guid = ctypes.create_string_buffer(UUID(adapter).bytes_le, 16)
    if (api.ConvertInterfaceGuidToLuid(guid, ctypes.byref(luid))
            or api.ConvertInterfaceLuidToIndex(ctypes.byref(luid), ctypes.byref(index))
            or not index.value):
        raise OSError("Proxy adapter unavailable")
    return index.value


def select_adapter(conn, index):
    # Winsock IP_UNICAST_IF uses network order. IPV6_UNICAST_IF uses host order.
    if conn.family == socket.AF_INET:
        conn.setsockopt(socket.IPPROTO_IP, 31, index.to_bytes(4, "big"))
    else:
        conn.setsockopt(socket.IPPROTO_IPV6, 31, index)


def open_upstream(endpoint, adapter):
    if not adapter:
        return socket.create_connection((endpoint.hostname, endpoint.port), timeout=10)
    index = adapter_index(adapter)
    error = OSError("Proxy address unavailable")
    for family, kind, proto, _, addr in socket.getaddrinfo(
            endpoint.hostname, endpoint.port, type=socket.SOCK_STREAM):
        conn = socket.socket(family, kind, proto)
        try:
            conn.settimeout(10)
            select_adapter(conn, index)
            conn.connect(addr)
            return conn
        except OSError as exc:
            conn.close()
            error = exc
    raise error


def read_exact(conn, size):
    data = bytearray()
    while len(data) < size:
        block = conn.recv(size - len(data))
        if not block:
            raise OSError("Proxy closed the connection")
        data.extend(block)
    return bytes(data)


def read_address(conn, kind):
    if kind == 3:
        length = read_exact(conn, 1)
        data = read_exact(conn, length[0])
        return data.decode("ascii"), length + data
    size = {1: 4, 4: 16}.get(kind)
    if not size:
        raise OSError("Invalid SOCKS address")
    data = read_exact(conn, size)
    return str(ipaddress.ip_address(data)), data


class ProxyRefusal(OSError):
    """Report only known codes. Never expose response text or credentials."""


def failure_code(exc):
    if isinstance(exc, ProxyRefusal):
        return exc.args[0]
    if isinstance(exc, socket.gaierror):
        return "dns"
    if isinstance(exc, ssl.SSLError):
        return "tls"
    if isinstance(exc, ConnectionRefusedError):
        return "refused"
    if isinstance(exc, TimeoutError):
        return "timeout"
    return "connection"


def connect_socks(conn, username, password, destination):
    method = b"\x02" if username else b"\x00"
    conn.sendall(b"\x05\x01" + method)
    if read_exact(conn, 2) != b"\x05" + method:
        raise ProxyRefusal("socks_method")
    if username:
        conn.sendall(b"\x01" + bytes([len(username)]) + username + bytes([len(password)]) + password)
        if read_exact(conn, 2) != b"\x01\x00":
            raise ProxyRefusal("socks_auth")
    conn.sendall(b"\x05\x01\x00" + destination)
    version, status, _, kind = read_exact(conn, 4)
    if (version, status) == (5, 2):
        raise ProxyRefusal("socks_denied")
    if (version, status) != (5, 0):
        raise OSError("SOCKS proxy refused the destination")
    read_address(conn, kind)
    read_exact(conn, 2)


def connect_http(conn, username, password, host, port):
    if not host or any(char not in "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-.:_" for char in host):
        raise OSError("Invalid proxy destination")
    authority = f"[{host}]:{port}" if ":" in host else f"{host}:{port}"
    headers = f"CONNECT {authority} HTTP/1.1\r\nHost: {authority}\r\n".encode("ascii")
    if username:
        headers += b"Proxy-Authorization: Basic " + base64.b64encode(username + b":" + password) + b"\r\n"
    conn.sendall(headers + b"\r\n")
    # Avoid consuming bytes from the tunnel beyond the CONNECT response headers.
    header = bytearray()
    while not header.endswith(b"\r\n\r\n"):
        if len(header) >= 16384:
            raise OSError("Oversized proxy response")
        header += read_exact(conn, 1)
    status = header.split(b"\r\n", 1)[0].split()
    if len(status) >= 2 and status[0].startswith(b"HTTP/") and status[1] in (b"403", b"407"):
        raise ProxyRefusal(status[1].decode("ascii"))
    if len(status) < 2 or not status[0].startswith(b"HTTP/") or status[1] != b"200":
        raise OSError("HTTP proxy refused the tunnel")


def transfer(client, upstream):
    peers = (client, upstream)
    while True:
        pending = isinstance(upstream, ssl.SSLSocket) and upstream.pending()
        ready, _, _ = select.select(peers, (), (), 0 if pending else 300)
        if pending and upstream not in ready:
            ready.append(upstream)
        if not ready:
            return
        for source in ready:
            data = source.recv(65536)
            if not data:
                return
            target = upstream if source is client else client
            target.sendall(data)


class ProxyConnection(socketserver.BaseRequestHandler):
    def handle(self):
        client = self.request
        client.settimeout(10)
        selected = False
        try:
            version, count = read_exact(client, 2)
            methods = read_exact(client, count)
            if version != 5 or 0 not in methods:
                return
            client.sendall(b"\x05\x00")
            selected = True
            version, operation, reserved, kind = read_exact(client, 4)
            if (version, operation, reserved) != (5, 1, 0):
                raise OSError("Only SOCKS CONNECT is supported")
            host, addr = read_address(client, kind)
            port_bytes = read_exact(client, 2)
            endpoint = self.server.endpoint
            username, password = self.server.credentials
            with open_upstream(endpoint, self.server.adapter) as connection:
                upstream = connection
                if endpoint.scheme == "https":
                    upstream = ssl.create_default_context().wrap_socket(connection, server_hostname=endpoint.hostname)
                try:
                    if endpoint.scheme == "socks5":
                        connect_socks(upstream, username, password, bytes([kind]) + addr + port_bytes)
                    else:
                        connect_http(upstream, username, password, host, int.from_bytes(port_bytes, "big"))
                    client.sendall(b"\x05\x00\x00\x01" + bytes(6))
                    selected = False
                    transfer(client, upstream)
                finally:
                    upstream.close()
        except (OSError, ValueError) as exc:
            if selected:
                if self.server.diagnostics is not None:
                    self.server.diagnostics["code"] = failure_code(exc)
                try:
                    client.sendall(b"\x05\x01\x00\x01" + bytes(6))
                except OSError:
                    pass


class ProxyServer(socketserver.ThreadingTCPServer):
    daemon_threads = True


class ProxyRelays:
    def __init__(self, diagnostics=None):
        self.diagnostics = diagnostics
        self.servers = {}
        self.lock = threading.Lock()

    def route(self, address, secret, decrypt, adapter=""):
        key = (address, secret, adapter)
        with self.lock:
            server = self.servers.get(key)
            if server is None:
                username, password = decrypt(secret).split("\n", 1) if secret else ("", "")
                server = ProxyServer(("127.0.0.1", 0), ProxyConnection)
                server.endpoint = urlsplit(address)
                server.adapter = adapter
                server.diagnostics = self.diagnostics
                server.credentials = username.encode("utf-8"), password.encode("utf-8")
                threading.Thread(target=server.serve_forever, daemon=True).start()
                self.servers[key] = server
            return f"socks5://127.0.0.1:{server.server_address[1]}"

    def close(self):
        with self.lock:
            for server in self.servers.values():
                server.shutdown()
                server.server_close()
            self.servers.clear()
