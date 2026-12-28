import json, shutil, tempfile, threading, time, unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
import navigation as n
import usage


class Navigation(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(dir=n.HERE)
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        scope = patch.multiple(n, STATE=self.root, APP=self.root)
        scope.start()
        self.addCleanup(scope.stop)

    def test_controls(self):
        rows = [{"number":i} for i in range(1,7)]
        (self.root/"1.pause").touch()
        (self.root/"4.stop").touch()
        seen = []
        active = peak = 0
        def fake(row,*args):
            nonlocal active,peak
            with n.LOCK:
                seen.append(row["number"])
                active += 1
                peak = max(active,peak)
            time.sleep(.3)
            with n.LOCK: active -= 1
            if row["number"]==2: raise OSError()
            if row["number"]==5: (self.root/"1.pause").unlink()
            return "done"
        with patch.object(n,"run_one",fake):
            results = n.board(rows,SimpleNamespace(limit=2,mode="test",timeout=10))
        self.assertEqual(peak,2)
        self.assertEqual(seen[-1],1)
        self.assertEqual(results,{1:"done",2:"error",3:"done",4:"stopped",5:"done",6:"done"})
        (self.root/"all.pause").touch()
        self.assertEqual(n.control(4),"stop")
        self.assertEqual(n.control(2),"pause")

    def test_template(self):
        target = self.root/"extension"
        shutil.copytree(n.HERE/"extension",target)
        old = json.loads((target/"manifest.json").read_text("utf8"))
        old["permissions"] += ["alarms","webNavigation"]
        (target/"manifest.json").write_bytes(json.dumps(old,ensure_ascii=False,indent=2).encode())
        n.install(True)
        n.install(True)
        row = dict(character="Л",name="Тест",number=2,mascot="",color="",sub_date="",
                   proxy_label="",github_template=0)
        with patch.object(usage,"TEMPLATE",target):
            for folder in ("ui","desk"):
                shutil.copytree(n.HERE/folder,self.root/folder)
            usage.write_extension_files(self.root/"addon",row,"disposable")
        addon = self.root/"addon"
        manifest = json.loads((addon/"manifest.json").read_text("utf8"))
        self.assertEqual(manifest["version"], "2.4.0")
        entry = manifest["background"]["service_worker"]
        self.assertNotEqual(entry, "worker.js")
        self.assertIn(n.SCRIPT,(addon/entry).read_text("utf8"))
        self.assertIn("alarms",json.loads((self.root/"addon/manifest.json").read_text("utf8"))["permissions"])
        n.install(False)
        for name in ("worker.js","manifest.json"):
            self.assertEqual((target/name).read_bytes(),(n.HERE/"extension"/name).read_bytes())
        (target/"worker.js").write_text("other")
        with self.assertRaises(ValueError): n.install(True)

    def test_job_scope_and_cancel(self):
        import http.client
        from contextlib import closing
        with n.ThreadingHTTPServer(("127.0.0.1",0),n.Handler) as srv:
            threading.Thread(target=srv.serve_forever,daemon=True).start()
            task=dict(key=b"fixture",number=1,state="waiting",job="test-job",timeout=60)
            def poll(job="", state="",blob=""):
                msg=json.dumps(["test","0"*36,job,state,blob])
                with closing(http.client.HTTPConnection(*srv.server_address)) as conn:
                    conn.request("POST","/navigation",json.dumps([msg,n.mac(task["key"],msg)]),{
                        "Host":"127.0.0.1:38749","Origin":"chrome-extension://test","Content-Type":"application/json"})
                    res=conn.getresponse()
                    if res.status!=200:return res.status
                    reply,tag=json.loads(res.read())
                    self.assertEqual(tag,n.mac(task["key"],"reply:"+reply))
                    return json.loads(reply)
            with patch.dict(n.TASKS,{"test":task}), patch.multiple(n,READ=False,EXPECT="fixture"):
                self.assertEqual(poll()[1:5],["test-job",n.URL,"fixture",False])
                poll("stale","done")
                self.assertEqual(task["state"],"opening")
                self.assertEqual(poll("test-job","done","unexpected payload"),403)
                (self.root/"1.stop").touch()
                self.assertEqual(poll("test-job","opened")[2],"stop")
                self.assertEqual(task["state"],"stopped")
            srv.shutdown()

    def test_bad_signature(self):
        import http.client
        with n.ThreadingHTTPServer(("127.0.0.1",0),n.Handler) as srv:
            threading.Thread(target=srv.serve_forever,daemon=True).start()
            with patch.dict(n.TASKS,{"test":dict(key=b"fixture",number=1,state="waiting",job="a")}):
                conn = http.client.HTTPConnection(*srv.server_address)
                msg = json.dumps(["test","0"*36,"","",""])
                conn.request("POST","/navigation",json.dumps([msg,"bad"]),{
                    "Host":"127.0.0.1:38749","Origin":"chrome-extension://test","Content-Type":"application/json"})
                self.assertEqual(conn.getresponse().status,403)
                self.assertEqual(n.TASKS["test"]["state"],"waiting")
                conn.close()
            srv.shutdown()
    @unittest.skipUnless(n.CHROME.is_file() and n.psutil, "Requires local SwarmIt Chromium and psutil")
    def test_full_worker(self):
        import sys
        target = self.root/"extension"
        for folder in ("extension","ui","desk"):
            shutil.copytree(n.HERE/folder,self.root/folder)
        n.install(True)
        def prepare(addon,binding):
            row = dict(character="Л",name="Тест",number=2,mascot="",color="",sub_date="",
                       proxy_label="",github_template=0)
            with patch.object(usage,"TEMPLATE",target):
                usage.write_extension_files(addon,row,binding)
            worker = addon/json.loads((addon/"manifest.json").read_text("utf8"))["background"]["service_worker"]
            worker.write_text(worker.read_text("utf8").replace(":38746",":1"),encoding="utf8")
        launch = n.sandbox
        with patch.object(n,"sandbox",lambda folder,route: launch(folder,route,prepare)),              patch.object(n,"profiles",lambda:[dict(number=2,id="a"*32,engine="Chromium")]),              patch.object(sys,"argv",["navigation.py","test","2","--timeout","15"]):
            self.assertEqual(n.main(),0)

    def test_web_urls(self):
        for url in ("https://chatgpt.com/","https://example.org/?q=test#section",n.DEFAULT, "https://ru.wikipedia.org/wiki/Физика", "https://en.wikipedia.org/wiki/Physics",
                    "https://science.nasa.gov/solar-system/mars/"):
            self.assertEqual(n.approved(n.approved(url)),n.approved(url))
        for url in ("http://127.0.0.1/", "file:///C:/", "javascript:alert(1)",
                    "https://ru.wikipedia.org/wiki/%2e%2e", "https://user@ru.wikipedia.org/wiki/Test",
                    n.DEFAULT+"\n","http://localhost/"):
            with self.subTest(url=url), self.assertRaises(ValueError): n.approved(url)

    def test_closed_and_disabled(self):
        row = dict(number=2,id="a"*32,engine="Chromium",pid=None)
        self.assertEqual(n.run_one(row,"live",10),"closed")
        for mode in ("live","auto","probe","research"):
            self.assertEqual(n.run_one(dict(row,disabled=1),mode,10),"stopped")
        (self.root/"revoked").touch()
        self.assertEqual(n.control(2),"stop")

    @unittest.skipUnless(n.os.name=="nt","Windows desktop")
    def test_panel_controls_hidden(self):
        import runpy, tkinter as tk
        root=tk.Tk()
        root.withdraw()
        self.addCleanup(root.destroy)
        with patch.object(n,"profiles",lambda:[dict(number=2,pid=None)]):
            panel=runpy.run_path(str(n.HERE/"board.pyw"))["Board"](root)
            panel.table.selection_set("2")
            with patch.object(panel,"launch") as launch:
                panel.url.set("https://localhost/")
                panel.start("all")
                launch.assert_not_called()
                panel.url.set("https://ru.wikipedia.org/wiki/Физика")
                panel.mode.current(2)
                panel.start("selected")
                self.assertEqual(launch.call_args.args[0],["research","2","--limit","2","--url",n.approved(panel.url.get())])
                panel.control("selected","pause")
                launch.assert_called_with(["pause","2"])
                panel.control("all","stop")
                launch.assert_called_with(["stop","all"])
            self.assertEqual(root.state(),"withdrawn")
