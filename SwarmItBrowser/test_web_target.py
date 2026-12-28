import unittest
from unittest.mock import patch
from web_target import approved, validate_expect


class WebTarget(unittest.TestCase):
    def test_canonical_no_dns(self):
        cases = {
            "HTTPS://Example.COM:443": "https://example.com/",
            "http://8.8.8.8:8080/a?x=1#tab": "http://8.8.8.8:8080/a?x=1#tab",
            "https://[2606:4700:4700::1111]/": "https://[2606:4700:4700::1111]/",
            "https://пример.рф/я?x=а б&v=%2F#с": "https://xn--e1afmkfd.xn--p1ai/%D1%8F?x=%D0%B0%20%D0%B1&v=%2F#%D1%81",
            "https://faß.de": "https://xn--fa-hia.de/",
            "https://ru.wikipedia.org/wiki/Физика": "https://ru.wikipedia.org/wiki/%D0%A4%D0%B8%D0%B7%D0%B8%D0%BA%D0%B0",
            "https://phet.colorado.edu/sims/html/a/latest/a_all.html?locale=ru": None,
            "https://example.org/a+b?tag=%23&tag=a+b&blank=#/page?x=3": None,
            "https://example.org/?#": None,
        }
        with patch("socket.getaddrinfo", side_effect=AssertionError):
            for value, expected in cases.items():
                with self.subTest(value=value):
                    result = approved(value)
                    self.assertEqual(result, expected or value)
                    self.assertEqual(approved(result), result)

    def test_not_public(self):
        for host in ("localhost", "sub.LOCALHOST.", "x.local", "home.arpa", "intranet",
                     "0", "0.0.0.0", "127.1", "0177.0.0.1", "0x7f.0.0.1", "0x7F000001",
                     "2130706433", "127。0。0。1", "１２７.０.０.１", "%31%32%37.0.0.1",
                     "10.0.0.1", "172.31.0.4", "192.168.0.1", "169.254.169.254",
                     "100.64.0.1", "224.0.0.1", "[::1]", "[::]", "[fc00::1]",
                     "[::ffff:127.0.0.1]", "[fe80::1%25eth0]", "[ff02::1]"):
            with self.subTest(host=host), self.assertRaises(ValueError):
                approved("https://" + host + "/")

    def test_malformed(self):
        for url in (None, "", "file:///C:/", "data:text/plain,hi", "javascript:alert(1)",
                    "https://", "https:///host", "https://u:p@example.org/", "http://@a.b",
                    "https://good.com\\@evil.org", "https://a.b:0", "http://a.b:70000",
                    "https://a.b:", "https://a.b/%", "https://a.b/%2e.", "http://a.b/\n",
                    "http://a.b.\t/", "http://[::1]evil.org", "https://a.b/" + "я"*2000):
            with self.subTest(url=str(url)[:48]), self.assertRaises(ValueError):
                approved(url)

    def test_expect(self):
        for text in ("", "Русский язык", "x"*200):
            self.assertEqual(validate_expect(text), text)
        for text in (None, "x"*201, "\t", "\n", "\x85", "\x00", "\ud800"):
            with self.assertRaises(ValueError):
                validate_expect(text)
