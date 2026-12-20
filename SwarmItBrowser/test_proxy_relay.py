"""Verify the browser-facing SOCKS relay uses credentials only with the upstream."""
import base64
import socket
import socketserver
import threading
import unittest
from urllib.parse import urlsplit

from proxy_relay import ProxyRelays, read_exact


class RelayTests(unittest.TestCase):
    def test_authenticated_upstream_tunnels(self):
        destination = b"\x03\x0bexample.com\x01\xbb"
        credentials = b"\x01\x04demo\x06secret"
        for scheme in ("http", "socks5"):
            with self.subTest(scheme=scheme):
                received = []

                class Upstream(socketserver.BaseRequestHandler):
                    def handle(self):
                        conn = self.request
                        conn.settimeout(5)
                        if scheme == "http":
                            with conn.makefile("rb") as stream:
                                received.append(stream.readline())
                                received.append(stream.readline())
                                received.append(stream.readline())
                                stream.readline()
                        else:
                            received.append(read_exact(conn, 3))
                            conn.sendall(b"\x05\x02")
                            received.append(read_exact(conn, len(credentials)))
                            conn.sendall(b"\x01\x00")
                            received.append(read_exact(conn, 3 + len(destination)))
                        reply = (b"HTTP/1.1 200 OK\r\n\r\n" if scheme == "http"
                                 else b"\x05\x00\x00\x01" + bytes(6))
                        conn.sendall(reply)
                        conn.sendall(read_exact(conn, 4))

                with socketserver.TCPServer(("127.0.0.1", 0), Upstream) as upstream:
                    thread = threading.Thread(target=upstream.handle_request, daemon=True)
                    thread.start()
                    relays = ProxyRelays()
                    try:
                        endpoint = urlsplit(relays.route(
                            f"{scheme}://127.0.0.1:{upstream.server_address[1]}",
                            b"encrypted fixture", lambda _: "demo\nsecret",
                        ))
                        with socket.create_connection((endpoint.hostname, endpoint.port), timeout=5) as client:
                            client.sendall(b"\x05\x01\x00")
                            self.assertEqual(read_exact(client, 2), b"\x05\x00")
                            client.sendall(b"\x05\x01\x00" + destination)
                            self.assertEqual(read_exact(client, 10), b"\x05\x00\x00\x01" + bytes(6))
                            client.sendall(b"test")
                            self.assertEqual(read_exact(client, 4), b"test")
                    finally:
                        relays.close()
                        thread.join(timeout=6)
                if scheme == "http":
                    self.assertEqual(received, [
                        b"CONNECT example.com:443 HTTP/1.1\r\n",
                        b"Host: example.com:443\r\n",
                        b"Proxy-Authorization: Basic " + base64.b64encode(b"demo:secret") + b"\r\n",
                    ])
                else:
                    self.assertEqual(received, [b"\x05\x01\x02", credentials, b"\x05\x01\x00" + destination])


if __name__ == "__main__":
    unittest.main()
