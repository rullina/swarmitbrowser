"""Synthetic board, enrollment and public reader checks."""
from pathlib import Path
from tempfile import TemporaryDirectory
import os
import unittest

import polka
import signup
import web_task


class Selection(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.store = self.restart()
        self.ids = [self.store.perform(dict(action="create",name=f"Test {i}",engine="Chrome",
                    home="https://example.org/",proxy="http://127.0.0.1:8900"))["id"] for i in range(14)]

    def restart(self):
        return polka.Profiles(self.root,{"Chrome":"test"},runner=self.fail,alive=lambda _:False)

    def test_selection(self):
        for ids in [[], self.ids[1:2], self.ids[::7], self.ids]:
            p = self.store.plan
            p.selection,p.tabs,_ = p.parse(dict(tiles=ids),save=True)
            self.assertEqual(self.restart().listing()["board_tiles"],ids)
            rows = self.store.browser_request({"action":"roster"})["profiles"]
            self.assertEqual([r["id"] for r in rows],ids)
            if len(ids)<14:
                with self.assertRaises(ValueError):
                    self.store.browser_request(dict(action="external",profile_id=self.ids[-1]))
        with self.assertRaises(ValueError):
            p.parse(dict(tiles=["unknown"]),save=True)
        self.assertEqual(self.restart().listing()["board_tiles"],self.ids)

    @unittest.skipUnless(os.name=="nt","DPAPI")
    def test_form(self):
        request=dict(site="https://example.org",dedicated="owner@example.invalid",consent=True)
        def perform(op, **params):
            return signup.perform(self.store,dict(request,op=op,**params),provider)["state"]
        used=set()
        def provider(site,email,nonce,code):
            if nonce in used or email!=request["dedicated"] or site!=request["site"] or code!="123456":
                return False
            used.add(nonce)
            return True
        self.assertEqual(perform("status"),"off")
        self.assertEqual(perform("allow"),"manual")
        self.assertNotIn(request["dedicated"].encode(),Path(self.store.db).read_bytes())
        perform("submitted")
        perform("stop")
        self.store=self.restart()
        self.assertEqual(perform("resume"),"pending")
        with self.assertRaises(ValueError):perform("allow")
        with self.assertRaises(ValueError):perform("verify",code="wrong")
        self.assertEqual(perform("verify",code="123456"),"verified")
        with self.assertRaises(ValueError):perform("verify",code="123456")
        self.assertEqual(len(used),1)
        self.assertEqual(perform("revoke"),"revoked")
        with self.assertRaises(ValueError):perform("allow")
        with self.assertRaises(ValueError):perform("submitted",site="https://other.org")


class Reader(unittest.TestCase):
    q=dict(id="test",url="https://example.org/",purpose="read",route="auto",profileRef="2",expectedText="target")
    ok=dict(reason="ok",status=200,finalUrl=q["url"],text="This synthetic page has enough text and the target phrase.")

    def test_fallback(self):
        for reason in ("dns","network","timeout"):
            result=web_task.run(self.q,reader=lambda q,r,c:self.ok if r=="direct" else dict(reason=reason))
            self.assertEqual(result["actualRoute"],"direct")
            self.assertEqual(result["state"],"verified")
            self.assertEqual(len(result["attempts"]),2)
        for reason in ("captcha","login","blocked","tls","route","limited","empty","missing","failed","redirect"):
            result=web_task.run(self.q,reader=lambda *a:dict(reason=reason))
            self.assertEqual(len(result["attempts"]),1)
            self.assertFalse(result["verifiedText"])
        result=web_task.run(dict(self.q,route="proxy"),reader=lambda *a:dict(reason="network"))
        self.assertEqual(len(result["attempts"]),1)

    def test_status(self):
        for data in (dict(self.ok,text="Placeholder"),dict(self.ok,text="unrelated text "*7),
                     dict(self.ok,status=429,retryAfterSeconds=100),dict(self.ok,status=403),
                     dict(self.ok,finalUrl=self.q["url"]+"?token=private")):
            result=web_task.run(self.q,reader=lambda *a:data)
            self.assertEqual(result["state"],"partial" if data.get("text")!=self.ok["text"] else "blocked")
            self.assertFalse(result["verifiedText"])
            self.assertNotIn("private",str(result))
            if data["status"]==429:self.assertEqual(result["attempts"][0]["retryAfterSeconds"],100)
        for q in (dict(self.q,profileRef="public"),dict(self.q,route="direct"),
                  dict(self.q,url="http://localhost"),dict(self.q,fixture=True)):
            with self.assertRaises(ValueError):web_task.validate(q)
        self.assertEqual(web_task.run(self.q,cancel=lambda:True)["state"],"cancelled")
