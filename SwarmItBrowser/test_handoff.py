"""Offline checks against the same handoff format the board uses."""
import base64
import hashlib
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import handoff
from polka import Panel, Profiles
from test_browser_profiles import serving, post


HEAD, SAVED = "a"*40, "b"*40
REPO = "example/project"
PATH = f"/repos/{REPO}/contents/.swarmit/handoff.json"
URL = f"https://github.com/{REPO}/blob/{SAVED}/.swarmit/handoff.json"
TASK = dict(id="one", owner="team", status="review", pr=f"https://github.com/{REPO}/pull/11",
            sha=HEAD, checks=["offline"], next="accept")
RECORD = dict(schema="swarmit-handoff/1", stage="final", role="orchestrator", generation=2,
              goal="Goal ✓", constraints=[], decisions=[], tasks=[TASK], pendingReview=[],
              lastEvent="saved", next="review")


def encode(record):
    return json.dumps(record, ensure_ascii=False).encode("utf-8")


def entry(record):
    raw = encode(record)
    sha = hashlib.sha1(f"blob {len(raw)}\0".encode() + raw, usedforsecurity=False).hexdigest()
    return dict(type="file", path=handoff.FILE, encoding="base64", sha=sha,
                content=base64.encodebytes(raw).decode())


def write(expected_blob=None, **changes):
    record = dict(RECORD, **changes)
    return handoff.handoff(dict(action="handoff_write", token="fixture", branch="work/one",
                                repo=REPO, stage=record["stage"], text=encode(record).decode(),
                                expectedBlob=expected_blob))


class GitHubHandoff(unittest.TestCase):
    def test_schema_and_unique_ids(self):
        project = Path(__file__).resolve().parents[1] / ".swarmit" / "handoff.json"
        self.assertEqual(handoff.validate(project.read_bytes())["role"], "orchestrator")
        self.assertEqual(handoff.validate(encode(RECORD)), RECORD)
        for changes in (dict(stage="unknown"), dict(generation=True), dict(generation=0), dict(role="worker"),
                        dict(next="  "), dict(constraints=[1]), dict(tasks=[TASK, TASK]), dict(password="x"),
                        dict(tasks=[dict(TASK, status="???")]), dict(tasks=[dict(TASK, sha="123")]),
                        dict(tasks=[dict(TASK, pr="https://other.test/pull/1")])):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                handoff.validate(encode(dict(RECORD, **changes)))
        for raw in (b'{"stage":"final",'+encode(RECORD)[1:], b' '*65537, b'\xff'):
            with self.assertRaises(ValueError):
                handoff.validate(raw)

    @patch("handoff.api")
    def test_untrusted_urls_cannot_choose_host_or_file(self, api):
        for url in (URL.replace("github.com", "github.com@other.test"), URL.replace(SAVED, "main"),
                    URL.replace(REPO, "owner/.."), URL+"?ref=main", URL.replace("handoff.json", "secrets")):
            with self.assertRaises(ValueError):
                handoff.handoff(dict(action="handoff_read", url=url))
        with self.assertRaises(ValueError):
            handoff.handoff(dict(action="handoff_read", url=URL, token="bad\r\nheader"))
        api.assert_not_called()
        for changes in (dict(sha="0"*40), dict(type="symlink"), dict(path="other"), dict(content="!!!")):
            api.return_value = dict(entry(RECORD), **changes)
            with self.assertRaises(ValueError):
                handoff.handoff(dict(action="handoff_read", url=URL))

    @patch("handoff.api")
    def test_existing_file_requires_review_even_within_one_generation(self, api):
        old = dict(RECORD, stage="draft", next="old")
        current = dict(old, next="new")
        with self.assertRaises(ValueError):
            write(expected_blob="bad")
        api.assert_not_called()
        api.side_effect = [{"commit": {"sha": HEAD}}, entry(old)]
        review = json.loads(write())
        self.assertEqual(review, dict(review=old, blob=entry(old)["sha"]))
        self.assertEqual(api.call_count, 2)
        for file in (entry(current), None):
            api.reset_mock()
            api.side_effect = [{"commit": {"sha": SAVED}}, file]
            with self.assertRaisesRegex(ValueError, "изменилась"):
                write(expected_blob=review["blob"])
            self.assertEqual(api.call_count, 2)

    @patch("handoff.api")
    def test_update_only_the_previous_blob_and_read_back_by_commit(self, api):
        for previous, stage, generation in ((None, "draft", 1), (dict(RECORD, stage="draft"), "draft", 2),
                                            (dict(RECORD, stage="draft"), "final", 2), (RECORD, "final", 3)):
            expected = dict(RECORD, generation=generation, stage=stage)
            api.reset_mock()
            api.side_effect = [{"commit": {"sha": HEAD}}, entry(previous) if previous else None,
                               {"commit": {"sha": SAVED}}, entry(expected)]
            result = json.loads(write(expected_blob=entry(previous)["sha"] if previous else None,
                                      generation=generation, stage=stage))
            self.assertEqual(result, dict(url=URL, record=expected))
            self.assertEqual([call.args[0] for call in api.call_args_list], [
                f"/repos/{REPO}/branches/work%2Fone", PATH+"?ref="+HEAD, PATH, PATH+"?ref="+SAVED])
            body = api.call_args_list[2].args[2]
            self.assertEqual(body.get("sha"), entry(previous)["sha"] if previous else None)
            self.assertEqual(body["branch"], "work/one")
            self.assertEqual(base64.b64decode(body["content"]), encode(expected))

    @patch("handoff.api")
    def test_stale_generation_conflict_and_missing_confirmation(self, api):
        for previous, generation in ((None, 2), (RECORD, 2), (dict(RECORD, stage="draft"), 3)):
            api.reset_mock()
            api.side_effect = [{"commit": {"sha": HEAD}}, entry(previous) if previous else None]
            with self.assertRaisesRegex(ValueError, "поколение"):
                write(generation=generation)
            self.assertEqual(api.call_count, 2)
        for replies in ([ValueError("conflict")], [{"commit": {"sha": SAVED}}, entry(RECORD)],
                        [{"commit": {"sha": SAVED}}, ValueError("offline")]):
            api.reset_mock()
            api.side_effect = [{"commit": {"sha": HEAD}}, entry(RECORD), *replies]
            with self.assertRaises(ValueError):
                write(expected_blob=entry(RECORD)["sha"], generation=3)
            self.assertEqual([c.args[0] for c in api.call_args_list].count(PATH), 1)

    @patch("handoff.http.client.HTTPSConnection")
    def test_private_request_only_via_authenticated_desk(self, connection):
        response = connection.return_value.getresponse.return_value
        response.status = 200
        response.read.return_value = encode(entry(RECORD))
        with TemporaryDirectory() as folder:
            store = Profiles(Path(folder), {"Chrome": "mock"})
            self.addCleanup(store.book.relays.close)
            with serving(Panel(store)) as server:
                payload = dict(action="handoff_read", token="fixture_token", url=URL)
                self.assertEqual(post(server, "/desk", payload)[0], 403)
                connection.assert_not_called()
                store.browser_request(dict(action="agent_mode", enabled=True))
                headers = {"X-SwarmIt-Desk": server.desk_key}
                status, result = post(server, "/desk", payload, **headers)
                self.assertEqual(status, 200)
                self.assertEqual(json.loads(result["value"]), dict(url=URL, record=RECORD))
                connection.assert_called_once_with("api.github.com", timeout=10)
                request = connection.return_value.request.call_args
                self.assertEqual(request.args, ("GET", PATH+"?ref="+SAVED))
                self.assertEqual(request.kwargs["headers"]["Authorization"], "Bearer fixture_token")
                response.status = 302
                status, result = post(server, "/desk", payload, **headers)
                self.assertEqual(status, 400)
                self.assertNotIn("fixture_token", str(result))
                self.assertIn("Не синхронизировано", result["error"])
                self.assertEqual(connection.call_count, 2)
