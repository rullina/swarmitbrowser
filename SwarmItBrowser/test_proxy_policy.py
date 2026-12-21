"""Offline fail-closed routing tests. Only loopback sockets and synthetic stores."""
from pathlib import Path
import socket
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, patch

from polka import Profiles, Problem, browser_args, proxy_address
from test_polka import SimulatedProcesses


class ProxyPolicyTests(unittest.TestCase):
    def setUp(self):
        home = TemporaryDirectory()
        self.addCleanup(home.cleanup)
        self.processes = SimulatedProcesses()
        self.store = Profiles(Path(home.name), {"Chrome": "fixture"}, self.processes,
                              self.processes.running.__contains__)
        self.addCleanup(self.store.book.relays.close)
        # Hold a local port without listening so no unrelated service can accept.
        self.port = socket.socket()
        self.addCleanup(self.port.close)
        self.port.bind(("127.0.0.1", 0))
        self.proxy = f"http://127.0.0.1:{self.port.getsockname()[1]}"
        self.store.save("create", dict(name="fixture", engine="Chrome", proxy=self.proxy))
        self.profile, = self.store.listing()["profiles"]

    def test_no_process_or_profile_write_when_unreachable(self):
        for action in ("launch", "check", "github", "dashboard"):
            with self.subTest(action=action), self.assertRaisesRegex(Problem, "Прокси недоступен"):
                self.store.perform(dict(self.profile, action=action))
        self.assertEqual(self.processes.calls, [])
        self.assertFalse((self.store.folder(self.profile["id"]) / "Local State").exists())
        self.port.listen()
        self.store.perform(dict(self.profile, action="launch"))
        self.assertIn("--proxy-server=" + self.proxy, self.processes.calls[0])

    def test_injected_proxy_or_missing_book_does_not_launch(self):
        for value in ("http://p:80;direct://", "http://p:80 --no-proxy-server",
                      "http://p.123:80", "http://0x7f.1:80", None):
            with self.subTest(address=value), self.assertRaises(Problem):
                proxy_address(value)
        self.port.listen()
        with self.store.tx() as c:
            c.execute("DELETE FROM proxy_book")
        with self.assertRaises(Problem):
            self.store.run(self.profile, False)
        with self.assertRaises(Problem):
            self.store.browser_request(dict(action="route", profile_id=self.profile["id"]))
        self.assertFalse(self.processes.calls)

    def test_no_retarget_while_a_webview_can_hold_the_old_route(self):
        new = "socks5://127.0.0.1:1080"
        book, = self.store.listing()["proxies"]
        for workspace in ("board_process", "groups_process"):
            proc = Mock()
            proc.poll.return_value = None
            with patch.object(self.store, workspace, proc):
                with self.assertRaises(Problem):
                    self.store.save("update", dict(self.profile, proxy=new))
                with self.assertRaises(Problem):
                    self.store.bulk_action(dict(op="set_proxy", ids=[self.profile["id"]], proxy=new))
                with self.assertRaises(Problem):
                    self.store.perform(dict(book, action="proxy_update", address=new))
                self.assertEqual(self.store.listing()["profiles"][0]["proxy"], self.proxy)

    def test_probe_race_rechecks_revision(self):
        def change(address):
            self.store.save("update", dict(self.profile, proxy="http://other.example:8080"))
        with patch("proxy_book.check_endpoint", side_effect=change), self.assertRaises(Problem):
            self.store.run(self.profile, False)
        self.assertFalse(self.processes.calls)

    def test_single_route_for_every_engine_and_scheme(self):
        for engine in ("Chromium", "Chrome", "Chrome for Testing", "Edge"):
            for proxy in ("http://p.example:80", "https://p.example:443", "socks5://[::1]:1080"):
                args = browser_args("test", "folder", proxy, "", engine=engine)
                self.assertEqual([a for a in args if a.startswith("--proxy-")], [
                    "--proxy-server=" + proxy, "--proxy-bypass-list=<-loopback>;http://127.0.0.1:38746"])
                self.assertIn("--disable-quic", args)
                self.assertIn("--webrtc-ip-handling-policy=disable_non_proxied_udp", args)
                self.assertTrue(any(a.startswith("--host-resolver-rules=MAP * ~NOTFOUND") for a in args))
