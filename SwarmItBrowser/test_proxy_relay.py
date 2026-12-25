"""Verify the browser-facing SOCKS relay uses credentials only with the upstream."""
import base64
import ctypes
import os
import socket
import socketserver
import threading
import unittest
from unittest.mock import Mock, call, patch
from urllib.parse import urlsplit

import proxy_relay
from proxy_relay import ProxyRelays, read_exact


class RelayTests(unittest.TestCase):
    def test_adapter_applies_before_connect_on_every_address(self):
        addresses = [(socket.AF_INET6, socket.SOCK_STREAM, 6, "", ("::1", 443, 0, 0)),
                     (socket.AF_INET, socket.SOCK_STREAM, 6, "", ("127.0.0.1", 443))]
        first, second = Mock(family=socket.AF_INET6), Mock(family=socket.AF_INET)
        first.connect.side_effect = OSError("no IPv6 route")
        with patch("proxy_relay.adapter_index", return_value=7), \
                patch("socket.getaddrinfo", return_value=addresses), \
                patch("socket.socket", side_effect=[first, second]), \
                patch("socket.create_connection", side_effect=AssertionError("used default route")):
            result = proxy_relay.open_upstream(urlsplit("https://proxy.test:443"), "wifi")
        self.assertIs(result, second)
        self.assertEqual(first.method_calls[-3:], [
            call.setsockopt(socket.IPPROTO_IPV6, 31, 7), call.connect(addresses[0][-1]), call.close()])
        self.assertEqual(second.method_calls[-2:], [
            call.setsockopt(socket.IPPROTO_IP, 31, bytes([0, 0, 0, 7])), call.connect(addresses[1][-1])])

    def test_unavailable_adapter_does_not_fall_back(self):
        with patch("proxy_relay.adapter_index", side_effect=OSError("missing")), \
                patch("socket.create_connection") as default, patch("socket.socket") as sock:
            with self.assertRaises(OSError):
                proxy_relay.open_upstream(urlsplit("http://127.0.0.1:8080"), "wifi")
            default.assert_not_called()
            sock.assert_not_called()

    def test_running_relay_rechecks_pinned_adapter_after_network_change(self):
        relays = ProxyRelays()
        self.addCleanup(relays.close)
        address = "socks5://127.0.0.1:1080"
        endpoint = urlsplit(relays.route(address, b"", self.fail, "wifi"))
        self.assertNotEqual(endpoint.geturl(), relays.route(address, b"", self.fail, "ethernet"))
        with patch("proxy_relay.adapter_index", side_effect=OSError("adapter removed")) as lookup:
            with socket.create_connection((endpoint.hostname, endpoint.port), timeout=5) as client:
                client.sendall(b"\x05\x01\x00")
                self.assertEqual(read_exact(client, 2), b"\x05\x00")
                client.sendall(b"\x05\x01\x00\x03\x0bexample.com\x01\xbb")
                self.assertEqual(read_exact(client, 10), b"\x05\x01\x00\x01" + bytes(6))
            lookup.assert_called_once_with("wifi")

    def test_only_connected_ip_adapters_are_offered(self):
        names = [f"00000000-0000-0000-0000-{i:012}" for i in range(5)]
        def fill(family, flags, reserved, buffer, length):
            entries = (proxy_relay.AdapterAddress * 5).from_buffer(buffer)
            for i, item in enumerate(entries):
                item.name = ("{" + names[i] + "}").encode()
                item.alias = f"Test {i}"
                item.status = 2 if i == 1 else 1
                item.kind = 24 if i == 2 else 6
                item.unicast = None if i == 3 else 1
                if i < 4:
                    item.next = ctypes.pointer(entries[i+1])
            # Keep the mock driver strings alive while the linked list is read.
            fill.entries = entries
            return 0
        with patch("proxy_relay.os.name", "nt"), patch("proxy_relay.ctypes.windll", create=True) as win:
            win.iphlpapi.GetAdaptersAddresses.side_effect = fill
            self.assertEqual(proxy_relay.adapters(), {names[0]: "Test 0", names[4]: "Test 4"})

    @unittest.skipUnless(os.name == "nt", "Windows socket options")
    def test_windows_adapter_round_trip(self):
        choices = proxy_relay.adapters()
        ipv4 = proxy_relay.adapters(socket.AF_INET)
        ipv6 = proxy_relay.adapters(socket.AF_INET6)
        self.assertTrue(ipv4, "Expected a usable Windows IPv4 adapter")
        self.assertEqual(set(choices), set(ipv4) | set(ipv6))
        indices = {index for index, _ in socket.if_nameindex()}
        for family, adapters in ((socket.AF_INET, ipv4), (socket.AF_INET6, ipv6)):
            for adapter in adapters:
                index = proxy_relay.adapter_index(adapter)
                with self.subTest(family=family, index=index), socket.socket(family, socket.SOCK_STREAM) as conn:
                    self.assertIn(index, indices)
                    proxy_relay.select_adapter(conn, index)
                    if family == socket.AF_INET:
                        self.assertEqual(conn.getsockopt(socket.IPPROTO_IP, 31, 4), index.to_bytes(4, "big"))
                    else:
                        self.assertEqual(conn.getsockopt(socket.IPPROTO_IPV6, 31), index)

    def test_socks_login_rejection_and_access_denial_are_distinct(self):
        for response, code in ((b"\x05\xff", "socks_method"),
                               (b"\x05\x02\x01\x01", "socks_auth"),
                               (b"\x05\x02\x01\x00\x05\x02\x00\x01", "socks_denied")):
            client, proxy = socket.socketpair()
            with self.subTest(code=code), client, proxy:
                client.settimeout(2)
                proxy.sendall(response)
                with self.assertRaises(proxy_relay.ProxyRefusal) as failure:
                    proxy_relay.connect_socks(client, b"demo", b"secret", b"\x03\x0bexample.com\x01\xbb")
                self.assertEqual(proxy_relay.failure_code(failure.exception), code)

    def test_upstream_tunnels_with_and_without_credentials(self):
        destination = b"\x03\x0bexample.com\x01\xbb"
        credentials = b"\x01\x04demo\x06secret"
        for scheme, auth in (("http", True), ("socks5", True), ("http", False), ("socks5", False)):
            with self.subTest(scheme=scheme, auth=auth):
                received = []

                class Upstream(socketserver.BaseRequestHandler):
                    def handle(self):
                        conn = self.request
                        conn.settimeout(5)
                        if scheme == "http":
                            with conn.makefile("rb") as stream:
                                received.append(stream.readline())
                                received.append(stream.readline())
                                if auth:
                                    received.append(stream.readline())
                                received.append(stream.readline())
                        else:
                            received.append(read_exact(conn, 3))
                            if auth:
                                conn.sendall(b"\x05\x02")
                                received.append(read_exact(conn, len(credentials)))
                                conn.sendall(b"\x01\x00")
                            else:
                                conn.sendall(b"\x05\x00")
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
                            b"encrypted fixture" if auth else b"", lambda _: "demo\nsecret",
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
                    expected = [
                        b"CONNECT example.com:443 HTTP/1.1\r\n",
                        b"Host: example.com:443\r\n",
                    ]
                    if auth:
                        expected.append(b"Proxy-Authorization: Basic " + base64.b64encode(b"demo:secret") + b"\r\n")
                    self.assertEqual(received, expected + [b"\r\n"])
                elif not auth:
                    self.assertEqual(received, [b"\x05\x01\x00", b"\x05\x01\x00" + destination])
                else:
                    self.assertEqual(received, [b"\x05\x01\x02", credentials, b"\x05\x01\x00" + destination])


if __name__ == "__main__":
    unittest.main()
