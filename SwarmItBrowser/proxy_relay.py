"""Loopback SOCKS5 for Chromium, with authenticated SOCKS5 or HTTP(S) upstream."""
import base64
import ipaddress
import select
import socket
import socketserver
import ssl
import threading
from urllib.parse import urlsplit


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


def connect_socks(conn, username, password, destination):
    conn.sendall(b"\x05\x01\x02")
    if read_exact(conn, 2) != b"\x05\x02":
        raise OSError("Proxy refused SOCKS authentication")
    conn.sendall(b"\x01" + bytes([len(username)]) + username + bytes([len(password)]) + password)
    if read_exact(conn, 2) != b"\x01\x00":
        raise OSError("Proxy rejected credentials")
    conn.sendall(b"\x05\x01\x00" + destination)
    version, status, _, kind = read_exact(conn, 4)
    if (version, status) != (5, 0):
        raise OSError("SOCKS proxy refused the destination")
    read_address(conn, kind)
    read_exact(conn, 2)


def connect_http(conn, username, password, host, port):
    if not host or any(char not in "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-.:_" for char in host):
        raise OSError("Invalid proxy destination")
    authority = f"[{host}]:{port}" if ":" in host else f"{host}:{port}"
    auth = base64.b64encode(username + b":" + password)
    conn.sendall(f"CONNECT {authority} HTTP/1.1\r\nHost: {authority}\r\n".encode("ascii")
                 + b"Proxy-Authorization: Basic " + auth + b"\r\n\r\n")
    # Avoid consuming bytes from the tunnel beyond the CONNECT response headers.
    header = bytearray()
    while not header.endswith(b"\r\n\r\n"):
        if len(header) >= 16384:
            raise OSError("Oversized proxy response")
        header += read_exact(conn, 1)
    status = header.split(b"\r\n", 1)[0].split()
    if len(status) < 2 or not status[0].startswith(b"HTTP/") or status[1] != b"200":
        raise OSError("HTTP proxy refused the tunnel")


def transfer(client, upstream):
    peers = (client, upstream)
    while True:
        pending = isinstance(upstream, ssl.SSLSocket) and upstream.pending()
        # A pooled connection or an event stream can legitimately be quiet
        # for more than five minutes. Let either peer terminate the tunnel.
        ready, _, _ = select.select(peers, (), (), 0 if pending else None)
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
            with socket.create_connection((endpoint.hostname, endpoint.port), timeout=10) as connection:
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
        except (OSError, ValueError):
            if selected:
                try:
                    client.sendall(b"\x05\x01\x00\x01" + bytes(6))
                except OSError:
                    pass


class ProxyServer(socketserver.ThreadingTCPServer):
    daemon_threads = True
    request_queue_size = 128


class ProxyRelays:
    def __init__(self):
        self.servers = {}
        self.lock = threading.Lock()

    def route(self, address, secret, decrypt):
        key = (address, secret)
        with self.lock:
            server = self.servers.get(key)
            if server is None:
                username, password = decrypt(secret).split("\n", 1)
                server = ProxyServer(("127.0.0.1", 0), ProxyConnection)
                server.endpoint = urlsplit(address)
                server.credentials = username.encode("utf-8"), password.encode("utf-8")
                threading.Thread(target=server.serve_forever, args=(0.05,), daemon=True).start()
                self.servers[key] = server
            return f"socks5://127.0.0.1:{server.server_address[1]}"

    def close(self):
        with self.lock:
            for server in self.servers.values():
                server.shutdown()
                server.server_close()
            self.servers.clear()
