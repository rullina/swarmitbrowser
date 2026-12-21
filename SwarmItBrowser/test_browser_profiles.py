"""Offline checks for SWARM IT profile creation and tab/credential integration."""

from contextlib import contextmanager
import http.client
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
import threading
import unittest
from unittest.mock import patch

from polka import Panel, Problem, Profiles
import usage
import vault


@contextmanager
def serving(server):
    with server:
        thread = threading.Thread(target=server.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True)
        thread.start()
        try:
            yield server
        finally:
            server.shutdown()
            thread.join(timeout=3)


def post(server, path, data, **headers):
    conn = http.client.HTTPConnection("127.0.0.1", server.server_port, timeout=3)
    try:
        conn.request("POST", path, json.dumps(data), {"Content-Type": "application/json", **headers})
        response = conn.getresponse()
        body = response.read()
        if response.headers.get_content_type() == "application/json" and body:
            body = json.loads(body)
        return response.status, body
    finally:
        conn.close()


class BrowserProfiles(unittest.TestCase):
    proxy = "http://proxy.example:8080"
    github = "https://github.com/login"

    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.manager = Profiles(self.root, {"Chrome": "Fake browser"})
        self.addCleanup(self.manager.book.relays.close)
        self.perform = self.manager.perform
        if os.name != "nt":
            # Use opaque handles in SQLite as a stand-in for Windows DPAPI.
            values = {b"": ""}

            def encrypt(value):
                blob = f"D1:{len(values)}".encode()
                values[blob] = value
                return blob

            for name, impl in (("encrypt_secret", encrypt), ("decrypt_secret", values.__getitem__)):
                mock = patch.object(vault, name, side_effect=impl)
                mock.start()
                self.addCleanup(mock.stop)

    def create(self, **options):
        data = {"action": "create", "engine": "Chrome", "proxy": self.proxy, **options}
        return self.perform(data)["id"]

    def profiles(self):
        return {profile["id"]: profile for profile in self.manager.listing()["profiles"]}

    def credentials(self, uid, site, login, password):
        saved = self.perform({"action": "cred_save", "id": uid, "site": site,
                              "login": login, "password": password, "note": "private fixture note"})
        return saved["credentials"][-1]["id"]

    def test_automatic_names_and_existing_numbered_profiles(self):
        first = self.create(name="Мой проект")
        second = self.create(name="ChatGPT 97")
        imported = self.perform({"action": "bulk_import", "engine": "Chrome", "proxies": [self.proxy],
                                 "clone_count": 6})["ids"]
        papich, _, _, tyler, pasha, tate = imported
        before = self.profiles()
        self.assertEqual(before[first]["name"], "Мой проект")
        self.assertEqual(before[papich]["name"], "Папич")
        self.assertEqual(before[tyler]["name"], "Тайлер")
        self.assertEqual(before[tate]["name"], "Тейт")
        with self.manager.tx() as db:
            db.execute("DROP INDEX unique_style_slot")
            db.execute("ALTER TABLE profiles RENAME COLUMN style_slot TO character")
            db.execute("UPDATE profiles SET character=name WHERE name IN ('Пашок','Лизок')")
            db.execute("UPDATE profiles SET character=?, name=?, namekey=? WHERE id=?",
                       ("Файтер", "Файтер", "файтер", tyler))
            db.execute("CREATE UNIQUE INDEX unique_character_letter ON profiles(substr(character,1,1)) "
                       "WHERE character!=''")
            db.execute("UPDATE profiles SET name=?, namekey=? WHERE id=?", ("ChatGPT 7", "chatgpt 7", pasha))
        fresh = Profiles(self.root, self.manager.browsers)
        by_id = {row["id"]: row for row in fresh.listing()["profiles"]}
        self.assertEqual(by_id[first]["name"], "Мой проект")
        self.assertEqual(by_id[second]["name"], "ChatGPT 97")
        self.assertEqual(by_id[tyler]["name"], "Тайлер")
        self.assertEqual(by_id[pasha]["name"], "Пашок")
        self.assertEqual(by_id[tate]["name"], "Тейт")

    def test_missing_name_uses_next_available_character_name(self):
        self.create(name="Лизок")
        second = self.create()
        third = self.create()
        by_id = self.profiles()
        self.assertNotIn("character", by_id[second])
        self.assertEqual(by_id[second]["name"], "Лизок 2")
        self.assertEqual(by_id[third]["name"], "Папич")

    def test_proxy_auth_is_optional_and_shared_by_template_address(self):
        ordinary = self.create(proxy="http://open-proxy.example:8080")
        protected = self.create(proxy="http://private-proxy.example:8080", proxy_login="fixture-user",
                                proxy_password="fixture-password")
        template = self.create(github_template=True, proxy_login="fixture-proxy-user",
                               proxy_password="fixture-proxy-password")
        by_id = self.profiles()
        self.assertTrue(by_id[template]["archived"])
        regular_copy = self.perform({**by_id[template], "action": "copy", "name": "Отдельная копия"})["id"]
        account_copy = self.create(account_template_id=template)
        self.assertFalse(self.profiles()[regular_copy]["archived"])
        self.assertEqual(self.profiles()[account_copy]["proxy"], self.proxy)

        with self.manager.tx(write=False) as db:
            row = db.execute("SELECT auth_enc FROM proxy_book WHERE address=?", (self.proxy,)).fetchone()
        self.assertEqual(vault.decrypt_secret(row["auth_enc"]), "fixture-proxy-user\nfixture-proxy-password")
        public = self.manager.listing()
        proxies = {entry["address"]: entry for entry in public["proxies"]}
        self.assertEqual(proxies[self.proxy]["uses"], 3)
        self.assertTrue(proxies[self.proxy]["has_auth"])
        self.assertFalse(proxies[by_id[ordinary]["proxy"]]["has_auth"])
        self.assertTrue(proxies[by_id[protected]["proxy"]]["has_auth"])
        for secret in ("fixture-proxy-user", "fixture-proxy-password"):
            self.assertNotIn(secret, json.dumps(public))
            self.assertNotIn(secret.encode(), self.manager.db.read_bytes())
        with self.assertRaises(Problem):
            self.create(proxy="http://invalid.example:8080", proxy_login="login-without-password")
        self.assertEqual(self.manager.listing()["proxies"], public["proxies"])

        reopened = Profiles(self.root, self.manager.browsers)
        self.addCleanup(reopened.book.relays.close)
        with serving(Panel(reopened)) as panel:
            def route(uid):
                return post(panel, "/desk", {"action": "route", "profile_id": uid},
                            **{"X-SwarmIt-Desk": panel.desk_key})

            status, body = route(regular_copy)
            self.assertEqual(status, 200)
            self.assertRegex(body["proxy"], r"^socks5://127\.0\.0\.1:\d+$")
            self.assertEqual(route(account_copy), (status, body))

    def test_tab_roster_rename_and_route_are_shared_with_manager(self):
        first = self.create(name="Один", home=self.github)
        second = self.create(name="Два", proxy="socks5://second-proxy.example:1080")
        archived = self.create(github_template=True)
        with serving(Panel(self.manager)) as panel:
            def desk(action, **data):
                return post(panel, "/desk", {"action": action, **data}, **{"X-SwarmIt-Desk": panel.desk_key})

            def manager(action, **data):
                return post(panel, "/local", {"action": action, **data}, Origin=panel.origin,
                            **{"X-Polka": panel.key})

            status, body = desk("roster")
            self.assertEqual(status, 200)
            profiles = {profile["id"]: profile for profile in body["profiles"]}
            self.assertEqual(set(profiles), {first, second})
            self.assertEqual(profiles[first]["home"], self.github)
            self.assertEqual(desk("route", profile_id=first), (200, {"proxy": self.proxy}))
            self.assertEqual(desk("route", profile_id=second), (200, {"proxy": "socks5://second-proxy.example:1080"}))
            self.assertEqual(desk("route", profile_id=archived)[0], 400)

            revision = profiles[first]["revision"]
            status, renamed = desk("rename", profile_id=first, revision=revision, name="Из вкладки")
            self.assertEqual(status, 200)
            self.assertGreater(renamed["revision"], revision)
            self.assertEqual(self.profiles()[first]["name"], "Из вкладки")
            self.assertEqual(desk("rename", profile_id=first, revision=revision, name="Старое окно")[0], 400)
            self.assertEqual(desk("rename", profile_id=first, revision=renamed["revision"], name="Два")[0], 400)
            self.assertEqual(manager("update", **{**self.profiles()[first], "name": "Из менеджера"})[0], 200)
            roster = {row["id"]: row for row in desk("roster")[1]["profiles"]}
            self.assertEqual(roster[first]["name"], "Из менеджера")
            self.assertEqual(roster[second]["name"], "Два")
            self.assertGreater(roster[first]["revision"], renamed["revision"])

    def test_tab_limits_update_only_the_current_active_profile(self):
        first = self.create()
        second = self.create()
        self.perform({"action": "usage_save", "id": second, "five": 43, "week": 65})
        with serving(Panel(self.manager)) as panel:
            def limits(**data):
                request = {"action": "limits", "profile_id": first, "five": 0, "week": 100, **data}
                return post(panel, "/desk", request, **{"X-SwarmIt-Desk": panel.desk_key})

            self.assertEqual(limits()[0], 200)
            self.assertEqual(limits(five=None, week=81)[0], 200)
            for invalid in ({"five": -1}, {"week": 101}, {"five": True}, {"week": "81"},
                            {"five": None, "week": None}):
                with self.subTest(invalid=invalid):
                    self.assertEqual(limits(**invalid)[0], 400)
            by_id = self.profiles()
            self.assertEqual((by_id[first]["usage"]["five"], by_id[first]["usage"]["week"]), (None, 81))
            self.assertEqual((by_id[second]["usage"]["five"], by_id[second]["usage"]["week"]), (43, 65))
            self.perform({**by_id[first], "action": "archive"})
            self.assertEqual(limits()[0], 400)

    def test_grid_add_login_is_bound_to_profile_and_https_origin(self):
        uid = self.create()
        other = self.create()
        ask = self.manager.browser_request
        record = dict(action="add_login", profile_id=uid, url="https://desk.example/",
                      login="fixture", password=" fixture pass ")
        with self.assertRaises(ValueError):
            ask(dict(record, url="http://desk.example/"))
        self.assertEqual(ask(record), {})
        with self.assertRaises(Problem):
            ask(record)
        request = dict(action="credentials", profile_id=uid, url="https://desk.example/path")
        self.assertEqual(ask(dict(request, profile_id=other))["entries"], [])
        self.assertEqual(ask(dict(request, url="https://elsewhere.example/"))["entries"], [])
        entry, = ask(request)["entries"]
        self.assertEqual(entry["login"], "fixture")
        self.assertEqual(ask(dict(request, id=entry["id"], field="password"))["value"], record["password"])
        self.assertNotIn(record["password"].encode(), self.manager.db.read_bytes())
        self.perform({**self.profiles()[uid], "action": "archive"})
        with self.assertRaises(Problem):
            ask(dict(record, login="archived"))

    def test_legacy_defaults_and_tony_slot(self):
        ids = self.perform({"action": "bulk_import", "engine": "Chrome", "proxies": [self.proxy],
                            "clone_count": 15})["ids"]
        with self.manager.tx() as db:
            db.execute("DROP INDEX unique_style_slot")
            db.execute("ALTER TABLE profiles RENAME COLUMN style_slot TO character")
            db.execute("UPDATE profiles SET character=name WHERE name IN ('Пашок','Лизок')")
            db.execute("UPDATE profiles SET character='Энтони',name='Энтони',namekey='энтони' WHERE id=?", (ids[14],))
            db.execute("UPDATE profiles SET name='Резок',namekey='резок' WHERE id=?", (ids[1],))
            db.execute("CREATE UNIQUE INDEX unique_character_slot ON profiles("
                       "CASE character WHEN 'Тайлер' THEN 'Ф' ELSE substr(character,1,1) END)")
        reopened = Profiles(self.root, self.manager.browsers)
        self.addCleanup(reopened.book.relays.close)
        profiles = self.profiles()
        self.assertEqual(profiles[ids[1]]["name"], "Лизок")
        self.assertEqual(profiles[ids[14]]["name"], "Тони")
        self.assertEqual(profiles[ids[14]]["style_slot"], "Э")
        self.assertEqual(profiles[ids[7]]["name"], "Тейт")

    def test_tab_credential_requests_require_token_profile_and_site(self):
        first = self.create()
        second = self.create()
        github_id = self.credentials(first, "github.com", "first-fixture", "first-fixture-secret")
        self.credentials(second, "github.com", "other-fixture", "other-fixture-secret")
        self.credentials(first, "chatgpt.com", "chat-fixture", "chat-fixture-secret")
        self.credentials(first, "*", "unscoped-fixture", "unscoped-fixture-secret")
        with serving(Panel(self.manager)) as panel:
            request = {"action": "credentials", "profile_id": first, "url": self.github}
            token = {"X-SwarmIt-Desk": panel.desk_key}

            def desk(**data):
                return post(panel, "/desk", {**request, **data}, **token)

            self.assertEqual(post(panel, "/desk", request)[0], 403)
            self.assertEqual(post(panel, "/desk", request, **{"X-SwarmIt-Desk": panel.key})[0], 403)
            self.assertEqual(post(panel, "/desk", request, Origin=panel.origin, **token)[0], 403)
            self.assertEqual(post(panel, "/local", {"action": "list"}, Origin=panel.origin,
                                  **{"X-Polka": panel.desk_key})[0], 403)
            status, body = desk()
            self.assertEqual(status, 200)
            self.assertEqual(body, {"entries": [{"id": github_id, "login": "first-fixture", "site": "github.com",
                                                "has_password": True}]})
            self.assertEqual(desk(id=github_id, field="login"), (200, {"value": "first-fixture"}))
            self.assertEqual(desk(id=github_id, field="password"), (200, {"value": "first-fixture-secret"}))
            self.assertEqual(desk(profile_id=second, id=github_id, field="password")[0], 400)
            self.assertEqual(desk(url="https://git.example/", id=github_id, field="password")[0], 400)
            self.assertEqual(desk(url="http://github.com/login")[0], 400)
            self.assertEqual(desk(url="https://github/"), (200, {"entries": []}))
            self.assertEqual(desk(url="https://all/"), (200, {"entries": []}))
            self.assertEqual(desk(url="https://auth.openai.com/mfa-challenge")[1]["entries"][0]["login"], "chat-fixture")
            self.assertEqual(desk(url="https://auth.openai.com/logout"), (200, {"entries": []}))
            self.perform({**self.profiles()[first], "action": "archive"})
            self.assertEqual(desk()[0], 400)
            self.assertEqual(desk(id=github_id, field="password")[0], 400)

    def test_extension_site_credentials_are_bound_to_the_current_profile(self):
        self.manager.receiver = True
        first = self.create()
        second = self.create()
        credential = self.credentials(first, "github.com", "browser-fixture", "browser-fixture-secret")

        def binding(uid):
            result = self.perform({"action": "usage_setup", "id": uid, "reload": False})
            path = Path(result["path"])
            key = json.loads((path / "local.js").read_text("utf-8").split(" = ", 1)[1].strip().rstrip(";"))
            return key, usage.extension_origin(path)

        key, origin = binding(first)
        other_key, other_origin = binding(second)
        with serving(usage.Receiver(self.manager, 0)) as receiver:
            request = {"binding": key, "url": self.github}

            def extension(current_origin=origin, **data):
                return post(receiver, "/site_credentials", {**request, **data}, Origin=current_origin)

            self.assertEqual(extension()[1]["entries"][0]["id"], credential)
            self.assertEqual(extension(current_origin=other_origin, binding=other_key), (200, {"entries": []}))
            self.assertEqual(extension(current_origin=other_origin)[0], 403)
            self.assertEqual(extension(id=credential, field="password"), (200, {"value": "browser-fixture-secret"}))
            self.assertEqual(extension(id=credential, field="password", url="https://another.example/")[0], 403)
            self.perform({**self.profiles()[first], "action": "archive"})
            self.assertEqual(extension()[0], 403)


if __name__ == "__main__":
    unittest.main()
