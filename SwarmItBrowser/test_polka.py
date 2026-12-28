"""Offline checks using disposable directories and a stand-in for the browser."""
from __future__ import annotations

import http.client
import itertools
from concurrent.futures import ThreadPoolExecutor
import workspaces
import browser_runtime
import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import threading
import unittest
import re
from unittest.mock import patch

from polka import (ASSETS, IP_PAGE, UI, Panel, Problem, Profiles, browser_args,
                   installed, process_exists, proxy_address, start_page, start_process)


class SimulatedProcesses:
    def __init__(self):
        self.running = set()
        self.calls = []

    def __call__(self, args):
        self.calls.append(args)
        pid = len(self.calls)
        self.running.add(pid)

        class Proc:
            def wait(self, timeout=None):
                if timeout is not None:
                    raise subprocess.TimeoutExpired(args[0], timeout)
        proc = Proc()
        proc.pid = pid
        return proc


class ProfileTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory(prefix="test folder ✓ ")
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.browsers = {"Chrome": "Chrome Test", "Edge": "Edge Test"}
        self.sim = SimulatedProcesses()
        self.manager = Profiles(self.root, self.browsers, self.sim, self.sim.running.__contains__)
        self.valid = dict(name="Books", proxy="http://proxy.example.org:3128", collection="Home",
                          engine="Chrome", home="https://example.org/", note="Project")

    def make(self, **kw):
        obj = dict(self.valid, **kw)
        result = self.manager.perform(dict(action="create", **obj))
        return self.get(result["id"])

    def get(self, uid):
        return next(p for p in self.manager.listing()["profiles"] if p["id"] == uid)

    def test_requested_standalone(self):
        first = self.make()
        target = self.make(name="Second",home="https://chatgpt.com/")
        self.manager.open_number(str(target["number"]))
        self.assertEqual(len(self.sim.calls),1)
        self.assertIn("--user-data-dir="+str(self.manager.folder(target["id"])),self.sim.calls[0])
        self.assertIn("https://chatgpt.com/",self.sim.calls[0])
        for value in ("0","-1","1 --flag","99999",str(target["number"])):
            with self.assertRaises(Problem):
                self.manager.open_number(value)
        self.assertEqual(len(self.sim.calls),1)

    def test_persistence_and_edit(self):
        p = self.make()
        self.manager.perform(dict(p, action="update", proxy="socks5://[::1]:8080", name="Shopping"))
        alt = Profiles(self.root, self.browsers)
        row = alt.listing()["profiles"][0]
        self.assertEqual(row["name"], "Shopping")
        self.assertEqual(row["proxy"], "socks5://[::1]:8080")
        with self.assertRaises(Problem):
            self.manager.perform(dict(p, action="update"))

    def test_required_inputs(self):
        for obj in [dict(name="  "), dict(engine="any.exe"), dict(name="a\n"), dict(proxy=""),
                    dict(proxy="HTTP://name:pass@host:234"), dict(home="--anything")]:
            with self.subTest(obj=obj), self.assertRaises(Problem):
                self.make(**obj)
        self.assertEqual(self.manager.listing()["profiles"], [])
        self.assertEqual(list(self.manager.folders.iterdir()), [])

    def test_copy_moves_only_bookmarks(self):
        p = self.make()
        src = self.manager.folder(p["id"])
        (src / "Default/Network").mkdir(parents=True)
        for name in ("Default/Network/Cookies", "Default/Login Data", "Default/History",
                     "Default/Preferences", "Local State", "Default/Bookmarks"):
            (src / name).write_bytes(b"dummy data")
        res = self.manager.perform(dict(p, action="copy", name="Other", bookmarks=True, proxy="https://p.example:443"))
        self.assertTrue(res["copied"])
        target = self.manager.folder(res["id"])
        self.assertNotEqual(src, target)
        files = [x.relative_to(target).as_posix() for x in target.rglob("*") if x.is_file()]
        self.assertEqual(files, ["Default/Bookmarks"])
        (target / files[0]).write_bytes(b"new")
        self.assertEqual((src / files[0]).read_bytes(), b"dummy data")
        new = self.get(res["id"])
        self.assertEqual(new["proxy"], "https://p.example:443")
        self.assertEqual(new["collection"], "Home")
        self.assertEqual(self.get(p["id"])["proxy"], p["proxy"])

    def test_copy_optional_bookmarks_and_missing(self):
        p = self.make()
        for n, flag in enumerate([True, False]):
            if not flag:
                dest = self.manager.folder(p["id"]) / "Default"
                dest.mkdir()
                (dest / "Bookmarks").write_text("{}")
            res = self.manager.perform(dict(p, action="copy", name=str(n), bookmarks=flag))
            self.assertFalse(res["copied"])
            self.assertFalse(list(self.manager.folder(res["id"]).iterdir()))

    def test_same_name_and_archive_restore(self):
        p = self.make()
        with self.assertRaises(Problem):
            self.make(name="  books ")
        self.manager.perform(dict(p, action="archive"))
        archived = self.get(p["id"])
        self.assertTrue(archived["archived"])
        with self.assertRaises(Problem):
            self.manager.perform(dict(archived, action="launch"))
        self.manager.perform(dict(archived, action="restore"))
        self.assertFalse(self.get(p["id"])["archived"])
        self.assertEqual(len(list(self.manager.folders.iterdir())), 1)

    def test_multiple_launches_and_close(self):
        for i in range(8):
            p = self.make(name=f"Project {i}", proxy=f"socks5://proxy.example:{1080+i}")
            self.manager.perform(dict(p, action="launch"))
            run = self.get(p["id"])
            self.assertTrue(run["running"])
            for operation in ("copy","update","archive","launch","check"):
                with self.assertRaises(Problem):
                    self.manager.perform(dict(run, action=operation, name="Name"))
        self.assertEqual(len(self.sim.calls), 8)
        self.assertEqual(len({argv[1] for argv in self.sim.calls}), 8)
        for i, argv in enumerate(self.sim.calls):
            self.assertEqual([arg for arg in argv if arg.startswith("--proxy-server=")],
                             [f"--proxy-server=socks5://proxy.example:{1080+i}"])
            self.assertFalse(any("direct://" in arg for arg in argv))
            self.assertEqual(argv[-1], "https://example.org/")
        self.sim.running.clear()
        self.assertFalse(any(p["running"] for p in self.manager.listing()["profiles"]))
        with self.assertRaises(Problem):
            self.manager.perform(dict(run, action="update", engine="Edge"))
        self.manager.perform(dict(run, action="check"))
        self.assertEqual(self.sim.calls[-1][-1], IP_PAGE)
        self.assertNotIn(run["home"], self.sim.calls[-1])

    def test_copy_failure_rolls_back(self):
        p = self.make()
        with patch("polka.copy_bookmarks", side_effect=OSError("test")):
            with self.assertRaises(OSError):
                self.manager.perform(dict(p, action="copy", bookmarks=True, name="For review"))
        self.assertEqual(len(self.manager.listing()["profiles"]), 1)
        self.assertEqual(len(list(self.manager.folders.iterdir())), 1)

    def test_proxy_formats(self):
        for sample, expected in [("HTTP://P.TEST:80/", "http://p.test:80"),
                                 ("https://192.0.2.10:443", "https://192.0.2.10:443"),
                                 ("socks5://[2001:db8::1]:1080", "socks5://[2001:db8::1]:1080")]:
            self.assertEqual(proxy_address(sample), expected)
        for bad in ["ftp://a:123", "http://one:123,direct://", "socks5://proxy:65536",
                    "https://a:b@p:443", "http://a:0", "http://a:8080/other", "http://p:-5",
                    "http://127.0.0.999:8080", "http://a:123;xx", "socks5://p:1234:x:y",
                    "http://--bad:1", "http://a:1 --anything", "http://x.test:1\n"]:
            with self.subTest(bad=bad), self.assertRaises(Problem):
                proxy_address(bad)
        with self.assertRaises(Problem):
            browser_args("app", "dir", "", "")

    def test_start_page_and_id(self):
        for bad in ("file:///usr", "javascript:void(0)", "--test", "https://a:pw@x",
                    "https://x:99999", "https://a b", "https://foo\\bar"):
            with self.subTest(bad=bad), self.assertRaises(Problem):
                start_page(bad)
        for bad in ("..", "C:/Users", "a"*31):
            with self.assertRaises(Problem):
                self.manager.folder(bad)

    def test_http_ui_and_commands(self):
        with Panel(self.manager) as srv:
            thread = threading.Thread(target=srv.serve_forever, daemon=True)
            thread.start()
            try:
                def call(path, data=None, **headers):
                    conn = http.client.HTTPConnection(srv.host, timeout=3)
                    try:
                        if data is None:
                            conn.request("GET", path)
                        else:
                            hdrs={"Content-Type": "application/json", "Origin":srv.origin, "X-Polka":srv.key}
                            hdrs.update(headers)
                            conn.request("POST", path, json.dumps(data), hdrs)
                        r=conn.getresponse()
                        return r.status, r.read()
                    finally:
                        conn.close()
                for path in ASSETS:
                    code, content = call(path)
                    self.assertEqual(code, 200)
                    self.assertGreater(len(content), 60)
                self.assertEqual(call("/profiles.sqlite3")[0],404)
                self.assertEqual(call("/local", {"action":"list"}, Origin="https://example.org")[0],403)
                self.assertEqual(call("/local", {"action":"list"}, **{"X-Polka":"invalid"})[0],403)
                self.assertEqual(call("/local", {"action":"list"}, Host="example.org")[0],403)
                self.assertEqual(call("/local", {"action":"abc"})[0],400)
                self.assertEqual(call("/local", dict(self.valid, action="create"))[0],200)
                result=json.loads(call("/local", {"action":"list"})[1])
                self.assertEqual(result["profiles"][0]["name"], self.valid["name"])
            finally:
                srv.shutdown()
                thread.join()

    def test_html_ids(self):
        ids=re.findall(r'\bid="([^"]+)"', (UI / "index.html").read_text("utf-8"))
        used=set(re.findall(r"el\('([^']+)'\)", "\n".join(f.read_text("utf8") for f in UI.glob("*.js"))))
        self.assertEqual(len(ids),len(set(ids)))
        self.assertFalse(used-set(ids))

    def test_windows_browser_discovery_simulation(self):
        exe = self.root / "Microsoft/Edge/Application/msedge.exe"
        exe.parent.mkdir(parents=True)
        exe.touch()
        bundled = self.root / "chromium-win64/chrome.exe"
        bundled.parent.mkdir()
        bundled.touch()
        fake = type("OS", (), {"name":"nt", "environ":{"ProgramFiles(x86)":str(self.root)}})
        with patch("polka.os", fake), patch("polka.APP_DIR", self.root):
            browsers = installed()
            self.assertEqual(browsers["Edge"],str(exe))
            self.assertEqual(browsers["Chromium"],str(bundled))

    def test_parallel_launch_deduplication(self):
        rows=[self.make(name=f"Window {i}") for i in range(10)]
        def launch(row):
            try:
                self.manager.perform(dict(row,action="launch"))
                return True
            except Problem:
                return False
        with ThreadPoolExecutor(max_workers=10) as pool:
            result=list(pool.map(launch,rows+rows))
        self.assertEqual(sum(result),10)
        self.assertEqual(len({cmd[1] for cmd in self.sim.calls}),10)

    def test_stop_failure_keeps_pid(self):
        p=self.make()
        self.manager.perform(dict(p,action="launch"))
        self.manager.stopper=lambda pid,folder: False
        response=self.manager.perform(dict(self.get(p["id"]),action="stop"))
        self.assertFalse(response["stopped"])
        self.assertTrue(self.get(p["id"])["running"])

    def test_stop_compare_and_set(self):
        p=self.make()
        self.manager.perform(dict(p,action="launch"))
        def stop(pid,folder):
            self.sim.running.discard(pid)
            self.manager.perform(dict(self.get(p["id"]),action="launch"))
            return True
        self.manager.stopper=stop
        self.assertFalse(self.manager.perform(dict(self.get(p["id"]),action="stop"))["stopped"])
        self.assertTrue(self.get(p["id"])["running"])

    def test_portable_browser_explicit_path_only(self):
        exe=self.root/"chrome.exe"
        exe.touch()
        self.assertEqual(browser_runtime.portable_cft({"SWARMIT_CFT":str(exe)}),str(exe.resolve()))
        self.assertIsNone(browser_runtime.portable_cft({"SWARMIT_CFT":"chrome.exe"}))
        for engine in ("Chrome","Edge"):
            args=browser_args("C:/chrome-win/chrome.exe",self.root,"http://proxy.test:80","",
                              extension_dir=self.root,engine=engine)
            self.assertFalse(any(x.startswith("--load-extension") for x in args))

    def test_chat_app_and_browser_fallback(self):
        for url in ('https://chatgpt.com/','https://chatgpt.com/c/abc-2','https://gemini.google.com/app','https://claude.ai/new'):
            args=browser_args('chrome.exe',self.root,self.valid['proxy'],url,compact=True)
            self.assertEqual(args[-1],'--app='+url)
        for url in ('https://auth.openai.com/','https://github.com/login','https://chatgpt.com/auth/login',
                    'https://chatgpt.com/codex/settings/usage','https://example.org/','http://chatgpt.com/'):
            self.assertEqual(browser_args('chrome.exe', self.root, self.valid['proxy'],url,compact=True)[-1],url)
        home='https://chatgpt.com/'
        self.assertFalse(self.manager.listing()['compact'])
        self.manager.perform(dict(action='set_compact',enabled=True))
        self.manager.perform(dict(self.make(home=home),action='launch'))
        self.assertEqual(self.sim.calls[-1][-1],'--app='+home)
        self.assertTrue(Profiles(self.root,self.browsers).listing()['compact'])

    def test_chatgpt_bundle_is_separate_from_profile_addon(self):
        addon = self.root / "chatgpt-extension"
        addon.mkdir()
        (addon / "manifest.json").write_text("{}")
        with patch("polka.APP_DIR", self.root):
            self.manager = Profiles(self.root, {"Chromium":"fixture"}, self.sim, self.sim.running.__contains__)
            self.manager.receiver = True
            self.assertTrue(self.manager.listing()["chatgpt_available"])
            profile = self.make(engine="Chromium", home="")
            self.manager.browser_request(dict(action="external", profile_id=profile["id"], revision=profile["revision"]))
            switches = [arg for arg in self.sim.calls[-1] if arg.startswith("--load-extension=")]
            own = (self.root / "usage-addon" / profile["id"]).resolve()
            self.assertEqual(switches, [f"--load-extension={own},{addon}"])
            self.assertEqual(self.sim.calls[-1][-1], "https://chatgpt.com/")
            self.manager.receiver = False
            self.manager.perform(dict(self.make(name="Second", engine="Chromium"),action="launch"))
            self.assertIn(f"--load-extension={addon}", self.sim.calls[-1])
            manual = self.make(name="Manual", engine="Chromium")
            (self.manager.folder(manual["id"]) / "Default/Extensions/hehggadaopoacecdllhhajmbjkdcmajg").mkdir(parents=True)
            self.manager.perform(dict(manual,action="launch"))
            self.assertFalse(any(arg.startswith("--load-extension=") for arg in self.sim.calls[-1]))
            self.manager.perform(dict(action="set_chatgpt",enabled=False))
            self.assertFalse(Profiles(self.root, self.browsers).listing()["chatgpt"])
            self.manager.receiver = True
            other = self.make(name="Other", engine="Chromium")
            self.manager.perform(dict(other,action="launch"))
            self.assertIn("--load-extension=" + str((self.root / "usage-addon" / other["id"]).resolve()), self.sim.calls[-1])
            self.assertNotIn(str(addon), " ".join(self.sim.calls[-1]))
        for engine in ("Chrome","Edge"):
            args = browser_args("browser", self.root, self.valid["proxy"], "", chatgpt_dir=addon, engine=engine)
            self.assertFalse(any(arg.startswith("--load-extension") for arg in args))
        unsafe = self.root / "folder,other"
        unsafe.mkdir()
        args = browser_args("browser", self.root, self.valid["proxy"], "", chatgpt_dir=unsafe, engine="Chromium")
        self.assertFalse(any(arg.startswith("--load-extension") for arg in args))

    def test_group_export_keeps_only_display_identity_and_proxy(self):
        import rooms
        first=self.make()
        archived=self.make(name='Archive')
        self.manager.perform(dict(action='archive',id=archived['id'],revision=archived['revision']))
        rows=rooms.snapshot(self.manager,proxy_address)
        self.assertEqual(len(rows),1)
        self.assertEqual(rows[0]['id'],first['id'])
        self.assertEqual(set(rows[0]),{'id','name','character','portrait','label','proxy','color','color_bg'})
        self.assertEqual(rows[0]['character'],first['character'])
        self.assertEqual(rows[0]['color'],first['color'])
        self.assertEqual(rows[0]['color_bg'],first['color_bg'])
        self.assertNotIn(self.valid['note'], json.dumps(rows,ensure_ascii=False))
        self.assertNotIn(self.valid['home'], json.dumps(rows,ensure_ascii=False))

    def test_launch_groups_dispatch(self):
        with patch("rooms.launch") as launch:
            self.assertEqual(self.manager.perform({'action':'open_groups'}),{})
            launch.assert_called_once_with(self.manager,Problem,proxy_address)

    def test_board_and_groups_can_run_together(self):
        channel = ("http://localhost/desk", "fixture")
        with patch("rooms.launch") as launch:
            process = launch.return_value
            process.poll.return_value = None
            self.manager.open_workspace(browser_channel=channel)
            self.manager.agent_enabled = True
            self.manager.perform({"action": "open_groups"})
            self.assertTrue(self.manager.agent_enabled)
            with self.assertRaisesRegex(Problem, "Доска уже открыта"):
                self.manager.open_workspace(browser_channel=channel)
            with self.assertRaisesRegex(Problem, "Группы уже открыты"):
                self.manager.perform({"action": "open_groups"})
            self.assertEqual(launch.call_count, 2)

    def test_layout_geometry(self):
        for preset, count in itertools.product(workspaces.PRESETS,[1,2,3,4,5,6,9,10,30]):
            boxes=workspaces.rectangles((-2560,-120,0,1320),count,preset)
            self.assertEqual(len(boxes),count)
            for x,y,r,b in boxes:
                self.assertTrue(-2560<=x<r<=0 and -120<=y<b<=1320)
            for a,b in itertools.combinations(boxes,2):
                self.assertTrue(a[2]<=b[0] or a[3]<=b[1] or b[2]<=a[0] or b[3]<=a[1])
        self.assertEqual(workspaces.grid(4,"four")[:2],(2,2))
        self.assertEqual(workspaces.grid(6,"six")[:2],(3,2))
        a,b,*_=workspaces.rectangles((0,0,1920,1080),4,"focus")
        self.assertGreater(a[3]-a[1],b[3]-b[1])

    def test_last_window_in_column_uses_free_height_only(self):
        screen = (0, 0, 2560, 1440)
        full = workspaces.rectangles(screen, 6, "six")
        for count in range(1, 7):
            for i, (x, y, right, bottom) in enumerate(workspaces.rectangles(screen, count, "six")):
                self.assertEqual((x, y, right), full[i][:3])
                self.assertEqual(bottom, full[i][3] if i + 3 < count else 1440 - workspaces.GAP)
        for preset in workspaces.PRESETS:
            for count in range(1, 17):
                cols, rows, cells = workspaces.grid(count, preset)
                for col in range(cols):
                    column = [(y, h) for x, y, w, h in cells if x <= col < x + w]
                    if column:
                        self.assertEqual(sum(h for _, h in column), rows, (preset, count, col))

    def test_layout_save_revision_roles(self):
        p=self.make()
        cell=dict(uid=p["id"],role="Orchestrator",desk=0)
        plan=dict(name="Release",preset="six",cells=[cell],targets=[dict(display="primary",desktop="current")])
        do=self.manager.perform
        saved=do(dict(action="layout_save",plan=plan))["plans"][0]
        self.assertEqual(saved["cells"],[cell])
        self.assertEqual(self.get(p["id"])["name"],p["name"])
        self.assertEqual(Profiles(self.root,self.browsers).layouts.plans(),[saved])
        cmd=dict(action="layout_save",plan=dict(plan,name="Release 2"),id=saved["id"],revision=1)
        self.assertEqual(do(cmd)["plans"][0]["revision"],2)
        with self.assertRaises(Problem):
            do(cmd)
        for cells in ([cell,cell],[dict(cell,desk=2)],[dict(cell,uid="0"*32)]):
            with self.assertRaises(Problem):
                do(dict(action="layout_save",plan=dict(plan,cells=cells)))
        self.assertFalse(do(dict(action="layout_delete",id=saved["id"],revision=2))["plans"])

    def test_two_monitors_partial_failure_and_undo(self):
        rows=[self.make(name="Work "+str(i)) for i in range(6)]
        for row in rows:
            self.manager.perform(dict(row,action="launch"))
        placements, restored=[],[]
        class FakeWindows:
            def __enter__(self): return self
            def __exit__(self,*args): pass
            def resolve(self,display,desktop):
                return ((-1920,0,0,1080) if display=="left" else (0,0,1920,1080)),desktop
            def place(self,pid,rect,desk):
                placements.append((pid,rect,desk))
                return (pid,None) if pid!=6 else (None,"desktop")
            def restore(self,state):
                restored.append(state)
                return True
        self.manager.layouts.native=type("Mock",(),{"Windows":FakeWindows})
        plan=dict(name="Two",preset="auto",
                  cells=[dict(uid=p["id"],role="role",desk=i//3) for i,p in enumerate(rows)],
                  targets=[dict(display="left",desktop="A"),dict(display="right",desktop="B")])
        with patch("workspaces.owns_process",return_value=True):
            result=self.manager.perform(dict(action="layout_apply",plan=plan))
            self.assertEqual(result["changed"],5)
            self.assertEqual(result["failed"],[{"number":6,"reason":"desktop"}])
            self.assertEqual(placements[0][2],"A")
            self.assertLess(placements[0][1][0],0)
            self.assertEqual(placements[5][2],"B")
            self.assertGreater(placements[5][1][0],0)
            self.assertEqual(self.manager.perform({"action":"layout_undo"})["changed"],5)
            self.assertEqual(restored,[1,2,3,4,5])
            plan["targets"][1]=plan["targets"][0]
            with self.assertRaises(Problem):
                self.manager.perform(dict(action="layout_apply",plan=plan))
            self.assertEqual(len(placements),6)

    def test_real_process_tracking(self):
        self.assertTrue(process_exists(os.getpid()))
        proc=start_process([sys.executable, "-c", "import time;time.sleep(0.15)"])
        self.assertTrue(process_exists(proc.pid))
        self.assertEqual(proc.wait(timeout=4),0)
        self.assertFalse(process_exists(proc.pid))


if __name__ == "__main__":
    unittest.main()
