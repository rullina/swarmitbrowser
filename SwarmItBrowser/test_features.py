"""Offline tests for proxy profiles, automatic snapshots and isolated login."""
import http.client
import json
import os
from pathlib import Path
import shutil
import subprocess
import threading
from tempfile import TemporaryDirectory
from http.server import BaseHTTPRequestHandler, HTTPServer
import unittest
from unittest.mock import patch

from polka import Profiles, Problem
import proxy_book
import usage
from test_polka import SimulatedProcesses


class AddedFeatures(unittest.TestCase):
    def setUp(self):
        directory=TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root=Path(directory.name)/"profiles"
        self.sim=SimulatedProcesses()
        self.manager=Profiles(self.root, {"Chrome":"FakeBrowser"}, self.sim,self.sim.running.__contains__)
        self.manager.receiver=True
        self.do=self.manager.perform
        # A test-only object table emulates the OS boundary on non-Windows runners.
        if os.name!="nt":
            objects={}
            def protect(text):
                key=b"D1:"+str(len(objects)).encode()
                objects[key]=text
                return key
            def read(blob):
                if blob not in objects:
                    raise OSError("test object not found")
                return objects[blob]
            for name,impl in (("encrypt_secret",protect),("decrypt_secret",read)):
                mock=patch("vault."+name,side_effect=impl)
                mock.start()
                self.addCleanup(mock.stop)

    def origin(self, uid):
        return usage.extension_origin(self.root/"usage-addon"/uid)

    def create(self,name="Личный"):
        return self.do(dict(action='create',name=name,engine="Chrome",proxy="http://proxy.example:80"))['id']

    def get(self,uid):
        return next(p for p in self.manager.listing()['profiles'] if p['id']==uid)

    def entry(self):
        return self.manager.listing()['proxies'][0]

    def setup_usage(self,uid):
        result=self.do(dict(id=uid,action="usage_setup",reload=True))
        folder=Path(result['path'])
        files={f.name for f in folder.iterdir()}
        self.assertTrue({'manifest.json','local.js','identity.js','worker.js','watch.js','parse.js',
                         'badge.js','name_answer.js','name_answer_start.js','panel.js','popup.html','sidepanel.html','newtab.html','newtab.js',
                         'ext.css','faces.js','prompts.js','observe.js','chat_status.js','site_credentials.js',
                         'icon16.png','icon48.png','icon128.png'}.issubset(files))
        binding=json.loads((folder/'local.js').read_text().split(' = ')[1].strip().rstrip(';'))
        manifest=json.loads((folder/'manifest.json').read_text('utf8'))
        self.assertEqual(manifest['permissions'],['storage','sidePanel','clipboardWrite'])
        self.assertEqual(manifest['host_permissions'],['http://127.0.0.1/*'])
        self.assertNotIn(binding,json.dumps(self.manager.listing()))
        self.assertTrue((folder/'icon128.png').read_bytes().startswith(b'\x89PNG\r\n\x1a\n'))
        return binding

    def test_starter_pack_and_reserve(self):
        import characters
        self.manager.receiver=False
        clean=dict(action="bulk_import",base_name="SwarmIt",character_names=True,
                   engine="Chrome",proxies=["http://proxy.test:80"])
        r=self.do(dict(clean,clone_count=15))
        self.assertEqual((r["created"],r["addons_ready"]),(15,0))
        profiles=sorted(self.manager.listing()["profiles"],key=lambda p:p["number"])
        self.assertEqual([(p["name"],p["mascot"]) for p in profiles],
                         list(characters.CAST[:15]))
        self.assertEqual([p["name"] for p in profiles[:4]],["Серёга","Лизок","Папич","Шваб"])
        self.assertEqual(len({p["mascot"] for p in profiles}),15)
        self.assertEqual([p["name"] for p in profiles[6:8]],["Пашок","Тейт"])
        self.assertEqual([p["badge"] for p in profiles[:2]],["1С","2Л"])
        self.assertTrue(all(not p["creds_count"] and not p["running"] for p in profiles))
        self.do(dict(clean,clone_count=15))
        self.do(dict(clean,clone_count=20))
        profiles=Profiles(self.root, {"Chrome":"fake"}).listing()["profiles"]
        self.assertEqual(len({p["number"] for p in profiles}),50)
        self.assertEqual(len({p["style_slot"] for p in profiles}),50)

    def test_one_name_across_create_copy_rename_and_extension(self):
        uid=self.do(dict(action="create",name="Работа", engine="Chrome",
                         proxy="http://proxy.example:80", character="Тигр"))["id"]
        self.assertNotIn("character",self.get(uid))
        other=self.create("Свой проект")
        self.do(dict(self.get(other), action="archive"))
        copy=self.do(dict(self.get(uid),action="copy",name="Копия",character="Тигр"))["id"]
        self.assertEqual(self.get(copy)["name"],"Копия")
        binding=self.setup_usage(uid)
        self.do(dict(self.get(uid),action="update",name="Рабочий",character="тигр",mascot="cat"))
        target=self.root/"usage-addon"/uid
        tags=json.loads((target/"identity.js").read_text("utf8").split(" = ")[1].strip().rstrip(";"))
        self.assertNotIn("character",tags)
        self.assertEqual((tags["badge"],tags["name"]),("1Р","Рабочий"))
        self.assertEqual(self.setup_usage(uid),binding)
        self.do(dict(self.get(uid),action="randomize"))
        self.assertEqual(self.get(uid)["badge"],"1Р")
        self.do(dict(self.get(other),action="restore"))
        self.assertEqual(self.get(other)["badge"],"2С")

    def test_upgrade_two_names_preserves_sessions_archive_and_palette(self):
        import recovery
        import rooms
        profiles = [self.create(name) for name in ("Анна", "Андрей", "Архив", "Без имени")]
        first, second, archived, blank = profiles
        self.do(dict(self.get(archived), action="archive"))
        marker = self.manager.folder(first) / "session-marker"
        marker.write_text("keep")
        colors = {uid: self.get(uid)["color"] for uid in profiles}
        with self.manager.tx() as db:
            db.execute("DROP INDEX unique_style_slot")
            db.execute("ALTER TABLE profiles RENAME COLUMN style_slot TO character")
            db.executemany("UPDATE profiles SET character=? WHERE id=?",
                           zip(("Серёга", "Лизок", "Король Папич", "Шваб"), profiles))
            db.execute("UPDATE profiles SET name='',namekey='' WHERE id=?", (blank,))
            db.execute("""CREATE UNIQUE INDEX unique_character_slot ON profiles(
                CASE character WHEN 'Тайлер' THEN 'Ф' WHEN 'Тони' THEN 'Э' ELSE substr(character,1,1) END)
                WHERE character!=''""")
        recovery.before_upgrade(self.root)
        self.assertTrue(any((self.root.parent / "Backups").glob("before-upgrade-*.sqlite3")))
        for _ in range(2):
            store = Profiles(self.root, self.manager.browsers)
            current = {row["id"]: row for row in store.listing()["profiles"]}
            self.assertEqual([current[u]["name"] for u in profiles], ["Анна","Андрей","Архив","Шваб"])
            self.assertEqual(colors, {uid: current[uid]["color"] for uid in profiles})
            self.assertTrue(current[archived]["archived"])
            self.assertEqual(marker.read_text(), "keep")
            self.assertTrue(all("character" not in p for p in store.export_backup()["profiles"]))
            with store.tx(write=False) as db:
                self.assertNotIn("character", {row["name"] for row in db.execute("PRAGMA table_info(profiles)")})
                self.assertEqual(db.execute("PRAGMA integrity_check").fetchone()[0], "ok")
        self.assertEqual([p["name"] for p in rooms.snapshot(store, str)], ["Анна","Андрей","Шваб"])
        self.assertEqual(self.get(self.create("Антон"))["badge"],"5А")
        self.do(dict(self.get(archived),action="restore"))
        self.assertEqual(self.get(archived)["name"], "Архив")

    def test_name_answer_reads_current_profile_and_opt_in(self):
        import rooms
        uid = self.create("Север")
        binding = self.setup_usage(uid)
        def read():
            return usage.handle_profile(self.manager, {"binding":binding}, self.origin(uid))
        self.assertFalse(read()["nameAnswer"])
        with self.assertRaises(Problem):
            self.do(dict(action="set_name_answer",enabled="false"))
        self.do(dict(action="set_name_answer",enabled=True))
        self.assertTrue(Profiles(self.root,self.manager.browsers).listing()["name_answer"])
        self.manager.browser_request(dict(action="rename",profile_id=uid,revision=self.get(uid)["revision"],
                                          name="Инкогнито"))
        roster = self.manager.browser_request({"action":"roster"})
        self.assertTrue(roster["nameAnswer"])
        self.assertTrue(read()["nameAnswer"])
        self.assertTrue(rooms.snapshot(self.manager,str)[0]["nameAnswer"])
        for row in [read(),roster["profiles"][0],rooms.snapshot(self.manager,str)[0]]:
            self.assertEqual(row["name"], "Инкогнито")
            self.assertNotIn("character",row)
        self.do(dict(action="set_name_answer",enabled=False))
        self.assertFalse(read()["nameAnswer"])
        self.do(dict(self.get(uid), action="archive"))
        with self.assertRaises(ValueError):
            read()

    def test_legacy_import(self):
        first=self.create()
        self.create('Второй')
        with self.manager.tx() as db:
            db.execute("DROP TABLE proxy_book")
            db.execute("DROP TABLE readings")
        fresh=Profiles(self.root,{"Chrome":"fake"})
        self.assertEqual(len(fresh.listing()['proxies']),1)
        self.assertEqual(self.entry()['uses'],2)
        self.assertEqual(self.get(first)['proxy'],self.entry()['address'])

    def test_change_shared_proxy(self):
        self.create()
        self.create("Другой")
        q=self.entry()
        self.do(dict(q,action='proxy_update',address='socks5://proxy.example:1080',label='Основной'))
        self.assertEqual(self.entry()['label'],'Основной')
        self.assertTrue(all(p['proxy']=='socks5://proxy.example:1080' for p in self.manager.listing()['profiles']))
        with self.assertRaises(Problem):
            self.do(dict(self.entry(),action='proxy_remove'))
        with self.assertRaises(Problem):
            self.do(dict(q,action='proxy_update'))

    def test_new_and_remove(self):
        self.do(dict(action='proxy_new',label='Другой',address='http://proxy.example:3128'))
        with self.assertRaises(Problem):
            self.do(dict(action='proxy_new',label='Другая метка',address='http://proxy.example:3128'))
        self.do(dict(self.entry(),action='proxy_remove'))
        self.assertEqual(self.manager.listing()['proxies'],[])

    def test_website_buttons_and_live_edit_block(self):
        p=self.create()
        self.do(dict(self.get(p),action='github'))
        self.assertEqual(self.sim.calls[0][-1], 'https://github.com/')
        self.do(dict(self.get(p),action='dashboard'))
        self.assertEqual(self.sim.calls[1][-1],usage.USAGE_PAGE)
        self.assertEqual(self.sim.calls[0][1],self.sim.calls[1][1])
        with self.assertRaises(Problem):
            self.do(dict(self.entry(),action='proxy_update',address='http://proxy.example:82'))

    def test_check_and_invalidation(self):
        self.create()
        q=self.entry()
        response=subprocess.CompletedProcess([],0,stdout=b"192.0.2.12\n200 200")
        with patch('proxy_book.subprocess.run',return_value=response) as mock,patch('proxy_book.shutil.which',return_value="curl"):
            answer=self.do(dict(q,action="proxy_test"))
            cmd=mock.call_args.args[0]
            self.assertEqual(cmd[-1],proxy_book.IP_PAGE)
            self.assertEqual(cmd[cmd.index('--proxy')+1],q['address'])
            self.assertEqual(cmd[cmd.index('--noproxy')+1],'')
            self.assertFalse(mock.call_args.kwargs['shell'])
            self.assertEqual(answer['status'],'ok')
        self.assertEqual(self.entry()['ip'],'192.0.2.12')
        self.do(dict(q,action='proxy_update',address='https://else.example:80'))
        self.assertEqual(self.entry()['ip'],'')

    def test_bad_response(self):
        for code,body,status in ((56,b'\n000 407','auth'),(0,b'<html>\n200 200','error'),
                                 (28,b'\n000 000','error'),(0,b'192.0.2.1\n503 200','error'),
                                 (0,b'2001:db8::1\n200 000','ok')):
            with patch('proxy_book.subprocess.run',return_value=subprocess.CompletedProcess([],code,stdout=body)) as run,patch('proxy_book.shutil.which',return_value='curl'):
                self.assertEqual(proxy_book.connectivity("socks5://test.example:1080")['status'],status)
                self.assertIn('socks5h://test.example:1080',run.call_args.args[0])

    @unittest.skipUnless(shutil.which('curl'), 'curl is optional')
    def test_local_auth_prompt_real_curl(self):
        # Controlled loopback endpoint. CONNECT ends here. It never connects onwards.
        hits=[]
        class Endpoint(BaseHTTPRequestHandler):
            def log_message(self,*args):
                pass
            def do_CONNECT(self):
                hits.append(self.path)
                self.send_response(407)
                self.send_header("Proxy-Authenticate",'Basic realm="example"')
                self.end_headers()
        with HTTPServer(('127.0.0.1',0),Endpoint) as server:
            th=threading.Thread(target=server.serve_forever,daemon=True)
            th.start()
            try:
                result=proxy_book.connectivity("http://127.0.0.1:"+str(server.server_port))
                self.assertEqual(hits,["api64.ipify.org:443"])
                self.assertEqual(result['status'],'auth')
            finally:
                server.shutdown()
                th.join()

    def test_manual_percentages(self):
        uid=self.create()
        self.do(dict(action='usage_save',id=uid,five=0,week=None))
        data=self.get(uid)['usage']
        self.assertEqual(data['five'],0)
        self.assertEqual(data['source'],'manual')
        self.assertIsNone(data['week'])
        for x in ('73',True,101,-1,0.4):
            with self.assertRaises(Problem):
                self.do(dict(action='usage_save',id=uid,week=x))
        self.do(dict(action='usage_save',id=uid,five=None,week=None))
        self.assertIsNone(self.get(uid)['usage']['stamp'])

    def test_bind_data_and_copy_isolation(self):
        uid=self.create()
        binding=self.setup_usage(uid)
        obj=dict(binding=binding,five=30,week=70)
        self.assertTrue(usage.accept(self.manager,obj,self.origin(uid))['reload'])
        self.assertEqual(self.get(uid)['usage']['five'],30)
        other=self.do(dict(self.get(uid),name="Второй",action="copy"))['id']
        self.assertFalse(self.get(other)['usage'])
        self.assertNotEqual(binding,self.setup_usage(other))
        self.do(dict(action="usage_off",id=uid))
        with self.assertRaises(ValueError):
            usage.accept(self.manager,obj,self.origin(uid))
        self.assertNotEqual(binding,self.setup_usage(uid))

    def test_template_is_clean_and_identity_read_failure(self):
        uid = self.create("Template")
        src = self.manager.folder(uid)
        (src / "Default").mkdir()
        (src / "Default/Preferences").write_text('{"extra":42}')
        (src / "Default/Bookmarks").write_text('{}')
        (src / "Local State").write_text('invalid data')
        with self.assertRaises(Problem):
            self.do(dict(self.get(uid), action="launch"))
        self.assertEqual((src / "Default/Preferences").read_text(), '{"extra":42}')
        self.assertEqual((src / "Local State").read_text(), 'invalid data')
        with self.assertRaises(Problem):
            self.do(dict(self.get(uid), action="copy", name="Copy", session=True))
        copied = self.do(dict(self.get(uid), action="copy", name="Copy", bookmarks=True))
        dst = self.manager.folder(copied["id"])
        self.assertTrue((dst / "Default/Bookmarks").is_file())
        self.assertFalse((dst / "Local State").exists())
        self.assertFalse((dst / "Default/Preferences").exists())
        self.do(dict(self.get(copied["id"]), action="launch"))
        self.assertEqual(json.loads((dst / "Default/Preferences").read_text("utf8"))["profile"]["name"][:8], "Copy")

    def test_profile_only_receives_view_data(self):
        uid=self.create("Main")
        token=self.setup_usage(uid)
        self.do(dict(action="cred_save",id=uid,site="chatgpt.com",login="demo",password="sample"))
        profile=usage.handle_profile(self.manager, {"binding":token}, self.origin(uid))
        self.assertEqual(profile["name"],"Main")
        self.assertTrue({"login","password","creds","note","binding"}.isdisjoint(profile))
        self.assertEqual(set(usage.ROUTES),{"/profile","/health","/web_limits","/chat_status","/snapshot","/login_totp","/site_credentials"})
        self.assertEqual(self.do(dict(action="cred_list",id=uid))["credentials"][0]["login"], "demo")

    def test_login_code_is_limited_to_bound_chatgpt_sign_in(self):
        uid = self.create("With authenticator")
        other = self.create("Other profile")
        token = self.setup_usage(uid)
        origin = self.origin(uid)
        self.setup_usage(other)
        request = {"binding": token, "url": "https://auth.openai.com/mfa-challenge"}
        self.assertEqual(usage.handle_login_totp(self.manager, request, origin), {"status": "missing"})
        secret = "JBSWY3DPEHPK3PXP"
        self.do(dict(action="cred_save", id=uid, site="github.com", login="github",
                     password="fixture", totp=secret))
        self.assertEqual(usage.handle_login_totp(self.manager, request, origin), {"status": "missing"})
        self.do(dict(action="cred_save", id=uid, site="chatgpt.com", login="first",
                     password="fixture", totp=secret))
        reply = usage.handle_login_totp(self.manager, request, origin)
        self.assertEqual(set(reply), {"status", "code", "remaining"})
        self.assertEqual(reply["status"], "ready")
        self.assertRegex(reply["code"], r"^\d{6}$")
        for url in ("http://auth.openai.com/mfa", "https://auth.openai.com/logout",
                    "https://chatgpt.com/c/anything", "https://chatgpt.com/auth/loginfoo",
                    "https://auth.openai.com.example/mfa", "https://github.com/login"):
            with self.subTest(url=url), self.assertRaises(ValueError):
                usage.handle_login_totp(self.manager, dict(request, url=url), origin)
        with self.assertRaises(ValueError):
            usage.handle_login_totp(self.manager, request, self.origin(other))
        self.do(dict(action="cred_save", id=uid, site="auth.openai.com", login="second",
                     password="fixture", totp=secret))
        self.assertEqual(usage.handle_login_totp(self.manager, request, origin), {"status": "ambiguous"})
        self.do(dict(action="usage_off", id=uid))
        with self.assertRaises(ValueError):
            usage.handle_login_totp(self.manager, request, origin)

    def test_vault_backup_roundtrip_and_conflict(self):
        first,other = self.create("A"),self.create("B")
        self.do(dict(action="cred_save", id=first, site="chatgpt.com", login="sample", password="dummy"))
        archive=self.do(dict(action="cred_backup",id=first))["archive"]
        self.assertNotIn("sample",archive)
        for target in (first,other):
            with self.assertRaises(Problem):
                self.do(dict(action="cred_restore",id=target,archive=archive))
        cid=self.do(dict(action="cred_list",id=first))["credentials"][0]["id"]
        self.do(dict(action="cred_delete",id=first,cred_id=cid))
        with self.assertRaises(Problem):
            self.do(dict(action="cred_restore",id=first,archive="bad data"))
        self.assertEqual(self.do(dict(action="cred_restore",id=first,archive=archive))["count"],1)
        self.assertEqual(self.do(dict(action="cred_list",id=first))["credentials"][0]["login"],"sample")

    def test_proxy_secret_stays_out_of_listing_and_browser_arguments(self):
        self.addCleanup(self.manager.book.relays.close)
        address = "socks5://proxy.example:1080"
        saved = self.do(dict(action="proxy_new", label="Test upstream", address=address,
                             proxy_login="upstream-user", proxy_password="upstream-secret"))
        entry = self.manager.listing()["proxies"][0]
        self.assertEqual((entry["id"], entry["has_auth"]), (saved["id"], 1))
        self.assertNotIn("upstream-secret", json.dumps(entry))
        self.assertNotIn("upstream-user", json.dumps(self.manager.export_backup()))
        uid = self.do(dict(action="create", name="Proxied", engine="Chrome", proxy=address))["id"]
        self.do(dict(self.get(uid), action="launch"))
        args = self.sim.calls[-1]
        self.assertTrue(any(arg.startswith("--proxy-server=socks5://127.0.0.1:") for arg in args))
        self.assertFalse(any("upstream-secret" in arg or "upstream-user" in arg for arg in args))

    def test_apply_account_template_in_bulk_and_single_creation(self):
        proxy = "http://proxy.example:8080"
        template = self.do(dict(action="create", name="GitHub seed", engine="Chrome",
                                proxy=proxy, github_template=True, init_site="github.com",
                                init_login="seed-user", init_password="fixture-pass"))["id"]
        self.do(dict(action="cred_save", id=template, site="chatgpt.com",
                     login="template-chat", password="fixture-chat"))
        default = self.manager.folder(template) / "Default"
        default.mkdir()
        (default / "Cookies").write_bytes(b"template session fixture")

        single = self.do(dict(action="create", name="Single", engine="Chrome",
                              proxy=proxy, account_template_id=template))["id"]
        result = self.do(dict(action="bulk_import", engine="Chrome", proxies=[proxy], base_name="Chat",
                              site="chatgpt.com", account_template_id=template,
                              text="new-chat-one:pass-one\nnew-chat-two:pass-two"))
        for uid, chat_login in zip([single, *result["ids"]], ["template-chat", "new-chat-one", "new-chat-two"]):
            self.assertEqual(self.get(uid)["home"], "https://chatgpt.com/")
            creds = self.do(dict(action="cred_list", id=uid))["credentials"]
            self.assertEqual({c["login"] for c in creds}, set() if uid == single else {chat_login})
            self.assertEqual(self.get(uid)["github_workspace"], template)
            self.assertFalse((self.manager.folder(uid) / "Default" / "Cookies").exists())
        self.assertTrue(self.get(template)["archived"])
        self.do(dict(self.get(single), action="launch"))
        self.assertEqual(self.sim.calls[-1][-1], "https://chatgpt.com/")

    def test_copy_archived_github_template(self):
        seed = self.do(dict(action="create", name="GitHub template", engine="Chrome",
                            proxy="http://proxy.example:8080", github_template=True))
        archived = self.get(seed["id"])
        self.assertTrue(archived["archived"])
        self.assertEqual(archived["home"], "https://github.com/")
        template_folder = self.manager.folder(seed["id"]) / "Default"
        template_folder.mkdir()
        (template_folder / "Cookies").write_bytes(b"fixture session")
        res = self.do(dict(archived, action="copy", name="GitHub work"))
        profile = self.get(res["id"])
        self.assertFalse(profile["archived"])
        self.assertEqual(profile["home"], archived["home"])
        self.assertTrue(self.get(seed["id"])["archived"])
        self.assertFalse((self.manager.folder(res["id"]) / "Default" / "Cookies").exists())

    def test_github_template_launch_and_tag_defaults(self):
        self.manager.browsers["Chromium"] = "Fake Chromium"
        proxy = "http://proxy.example:8080"
        template = self.do(dict(action="create", name="GitHub seed", engine="Chromium",
                                github_template=True, proxy=proxy))["id"]
        self.assertEqual(self.get(template)["tags"], [])
        self.assertTrue(self.get(template)["github_template"])
        self.do(dict(self.get(template), action="update", tags=[" Бизнес ", "бизнес", "OSS"]))
        self.assertEqual(self.get(template)["tags"], ["Бизнес", "OSS"])

        self.do(dict(self.get(template), action="github"))
        self.assertEqual(self.sim.calls[-1][-1], usage.GITHUB_PAGE)
        self.assertIn("--user-data-dir=" + str(self.manager.folder(template)), self.sim.calls[-1])
        self.assertIn("--proxy-server=" + proxy, self.sim.calls[-1])
        create = dict(action="create", name="Single", engine="Chromium", account_template_id=template)
        with self.assertRaises(Problem):
            self.do(create)
        self.sim.running.clear()

        single = self.get(self.do(create)["id"])
        self.assertEqual((single["proxy"], single["tags"], single["github_template"]), (proxy, ["Бизнес", "OSS"], 0))
        batch = self.do(dict(action="bulk_import", engine="Chromium", base_name="SwarmIt",
                             clone_count=2, account_template_id=template))
        self.assertEqual([(self.get(uid)["proxy"], self.get(uid)["tags"]) for uid in batch["ids"]],
                         [(proxy, ["Бизнес", "OSS"])] * 2)
        self.do(dict(single, action="update", tags=[]))
        self.assertEqual(self.get(single["id"])["tags"], [])
        self.assertEqual(self.get(template)["tags"], ["Бизнес", "OSS"])
        self.assertEqual(next(p for p in self.manager.export_backup()["profiles"] if p["name"] == "GitHub seed")["tags"],
                         ["Бизнес", "OSS"])

        legacy = self.do(dict(action="create", name="Legacy GitHub", engine="Chromium",
                              proxy=proxy, home="https://github.com/"))["id"]
        self.do(dict(self.get(legacy), action="archive"))
        with self.assertRaises(Problem):
            self.do(dict(self.get(legacy), action="github"))
        self.do(dict(self.get(legacy), action="mark_github_template"))
        self.assertTrue(self.get(legacy)["github_template"])

    def test_character_color_keeps_existing_profile_data(self):
        uid = self.create()
        folder = self.manager.folder(uid)
        cookies = folder / "Default" / "Network" / "Cookies"
        cookies.parent.mkdir(parents=True)
        cookies.write_bytes(b"test session")
        state = folder / "Local State"
        state.write_text(json.dumps({"os_crypt": {"test_marker": "keep"}}), encoding="utf-8")
        with self.manager.tx() as c:
            c.execute("UPDATE profiles SET color='#abcdef' WHERE id=?", (uid,))

        reopened = Profiles(self.root, self.manager.browsers, self.sim, self.sim.running.__contains__)
        p = reopened.listing()["profiles"][0]
        self.assertEqual((p["id"], p["name"], p["color"]), (uid, "Личный", "#8153c6"))
        reopened.perform(dict(p, action="randomize"))
        revised = reopened.listing()["profiles"][0]
        self.assertEqual(revised["color"], p["color"])
        reopened.perform(dict(revised, action="launch"))
        self.assertEqual(cookies.read_bytes(), b"test session")
        self.assertEqual(json.loads(state.read_text("utf-8"))["os_crypt"], {"test_marker": "keep"})

    def test_randomize_stop_and_delete(self):
        uid = self.create("Demo")
        before = self.get(uid)
        r = self.do(dict(before, action="randomize"))
        after = self.get(uid)
        self.assertTrue(after["color"] != before["color"] or after["mascot"] != before["mascot"])

        # Cannot delete unarchived profile
        with self.assertRaises(Problem):
            self.do(dict(after, action="delete"))
        self.do(dict(after, action="archive"))
        self.do(dict(self.get(uid), action="delete"))
        self.assertEqual(self.manager.listing()["profiles"], [])

        # Legacy v1.1 schema migration
        with self.manager.tx() as db:
            db.execute("DROP TABLE profiles")
            db.execute("""CREATE TABLE profiles (
                id TEXT PRIMARY KEY, name TEXT NOT NULL, namekey TEXT UNIQUE NOT NULL,
                engine TEXT NOT NULL, proxy TEXT NOT NULL, home TEXT NOT NULL,
                collection TEXT NOT NULL, note TEXT NOT NULL, archived INTEGER DEFAULT 0,
                created INTEGER NOT NULL, launched INTEGER DEFAULT 0, pid INTEGER DEFAULT 0,
                revision INTEGER DEFAULT 1)""")
            db.execute("""INSERT INTO profiles VALUES('0123456789abcdef0123456789abcdef','Old','old',
                'Chrome','http://proxy.example:80','','','',0,1000,0,0,1)""")
        migrated = Profiles(self.root, {"Chrome": "fake"}).listing()["profiles"][0]
        self.assertEqual(migrated["number"], 1)
        self.assertTrue(migrated["color"].startswith("#"))
        self.assertTrue(migrated["mascot"])
        self.assertEqual((migrated["name"],migrated["badge"]), ("Old","1O"))
        self.assertEqual((migrated["tags"], migrated["github_template"]), ([], 0))

    def test_totp_bulk_import_cooldown_and_backup(self):
        import vault
        # RFC 6238 official SHA-1 test vector ("12345678901234567890" base32)
        secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"
        code, rem = vault.generate_totp(secret, when=59)
        self.assertEqual(code, "287082")
        self.assertEqual(rem, 1)
        self.assertEqual(vault.normalize_totp_secret(f"otpauth://totp/Test?secret={secret}&issuer=GPT"), secret)

        # TOTP stays in the local panel.
        tpl_id = self.create("Template")
        src = self.manager.folder(tpl_id)
        (src / "Default/Network").mkdir(parents=True)
        (src / "Default/Network/Cookies").write_bytes(b"gh-session")
        token = self.setup_usage(tpl_id)
        self.do(dict(action="cred_save", id=tpl_id, site="chatgpt.com", login="t@mail.com", password="pw", totp=secret))
        cred_id = self.do(dict(action="cred_list", id=tpl_id))["credentials"][0]["id"]
        t_res = self.do(dict(action="cred_totp", id=tpl_id, cred_id=cred_id))
        self.assertEqual(len(t_res["code"]), 6)
        self.assertTrue(1 <= t_res["remaining"] <= 30)

        # Separate profile folders and independent usage settings
        text = "\n".join([
            "acc1@mail.com:pass1:" + secret,
            "acc2@mail.com:pass2|25 дек",
            "# comment ignored",
            "acc3@mail.com;pass3",
        ])
        imp = self.do(dict(
            action="bulk_import",
            base_name="GPT",
            engine="Chrome",
            proxies=["http://p1.example:8080", "http://p2.example:8080"],
            site="chatgpt.com",
            text=text,
            template_id=tpl_id,
            copy_session=False,
        ))
        self.assertEqual(imp["created"], 3)
        p1, p2, p3 = [self.get(i) for i in imp["ids"]]
        self.assertEqual(p1["proxy"], "http://p1.example:8080")
        self.assertEqual(p2["proxy"], "http://p2.example:8080")
        self.assertEqual(p3["proxy"], "http://p1.example:8080")
        self.assertEqual(p1["totp_count"], 1)
        self.assertEqual(p1["home"], "https://chatgpt.com/")
        self.assertEqual(imp["addons_ready"], 3)
        self.assertEqual(p2["sub_date"], "25 дек")
        self.assertFalse((self.manager.folder(p1["id"]) / "Default/Network/Cookies").exists())

        # Cooldown & bulk actions
        self.do(dict(p1, action="cooldown", hours=5))
        self.assertGreater(self.get(p1["id"])["cooldown_until"], 0)
        self.do(dict(action="bulk_action", op="cooldown", ids=imp["ids"], hours=0))
        self.assertEqual(self.get(p1["id"])["cooldown_until"], 0)
        self.do(dict(action="bulk_action", op="set_sub", ids=imp["ids"], sub_date="31 дек"))
        self.assertEqual(self.get(p3["id"])["sub_date"], "31 дек")

        # Export backup has no plaintext passwords
        bak = self.do(dict(action="export_backup"))
        self.assertEqual(bak["app"], "SwarmIt Browser")
        self.assertEqual(len(bak["profiles"]), 4)
        self.assertNotIn("pass1", json.dumps(bak))

        self.assertNotIn("note",bak["profiles"][0])
        usage.handle_chat_status(self.manager,dict(binding=token,state="generating",tab=1),self.origin(tpl_id))
        self.assertEqual(self.get(tpl_id)["chat_status"]["state"],"generating")

    def test_panel_totp_preview_and_taskbar_priority(self):
        import taskbar
        from polka import browser_args
        p1 = self.create("One")
        with self.assertRaises(Problem):
            self.do(dict(action="cred_broadcast", id=p1))
        # Standalone local 2FA preview
        tp = self.do(dict(action="totp_preview", secret="GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"))
        self.assertEqual(len(tp["code"]), 6)
        self.assertTrue(1 <= tp["remaining"] <= 30)

        # Taskbar badge state priority & sticky unread "done"
        now = 1000
        self.assertEqual(taskbar.pick_badge_state({"a": {"state": "generating", "ts": now},
                                                   "b": {"state": "done", "ts": now}}, now=now), "done")
        self.assertEqual(taskbar.pick_badge_state({"a": {"state": "done", "ts": now},
                                                   "b": {"state": "limit", "ts": now}}, now=now), "limit")
        self.assertEqual(taskbar.pick_badge_state({"a": {"state": "limit", "ts": now - 200}}, now=now), "")
        self.assertEqual(taskbar.pick_badge_state({"a": {"state": "done", "ts": now - 900}}, now=now), "done")

        # Sticky "done" survives >95s in listing() while profile is running
        self.manager.perform(dict(self.get(p1), action="launch"))
        with patch("chat_state.time.time",return_value=1):
            self.manager.chats.update(p1, 1, "done")
        self.assertEqual(self.get(p1)["chat_status"]["state"], "done")
        self.sim.running.clear()

        # --load-extension added for Chromium / Chrome for Testing, omitted for branded Chrome
        ext_dir = self.root / "ext_demo"
        ext_dir.mkdir()
        args_chr = browser_args("C:/Chromium/chrome.exe", self.root, "http://p:80", "", extension_dir=ext_dir, engine="Chromium")
        args_goo = browser_args("C:/Program Files/Google/Chrome/Application/chrome.exe", self.root, "http://p:80", "", extension_dir=ext_dir)
        self.assertTrue(any(a.startswith("--load-extension=") for a in args_chr))
        self.assertFalse(any(a.startswith("--load-extension=") for a in args_goo))

        watcher=taskbar.TaskbarWatcher(self.manager)
        watcher.start()
        watcher.stop()
        watcher.join(3)
        self.assertFalse(watcher.is_alive())

    def test_tab_independence_and_expiry(self):
        uid=self.create()
        p=self.get(uid)
        self.do(dict(p, action="launch"))
        binding=self.setup_usage(uid)
        def report(tab,state):
            usage.handle_chat_status(self.manager,dict(binding=binding,state=state,tab=tab),self.origin(uid))
        report(3,"done")
        report(4,"idle")
        self.assertEqual(self.get(uid)["chat_status"]["state"],"done")
        report(5,"done")
        self.assertEqual(self.get(uid)["chat_status"]["unread"],2)
        report(3,"closed")
        self.assertEqual(self.get(uid)["chat_status"]["unread"],1)
        report(5,"idle")
        self.assertEqual(self.get(uid)["chat_status"]["unread"],0)
        with patch("chat_state.time.time",return_value=1):
            report(5,"done")
        self.assertEqual(self.get(uid)["chat_status"]["state"],"done")
        self.sim.running.clear()
        self.assertEqual(self.get(uid)["chat_status"]["state"],"idle")
        self.do(dict(action="usage_off",id=uid))
        self.assertIsNone(self.get(uid)["chat_status"])

    def test_template_login_extension_and_account_code(self):
        self.manager.browsers["Chromium"] = "fixture-browser"
        uid = self.do(dict(action="create", engine="Chromium", proxy="http://proxy.test:80",
                           github_template=True, init_login="fixture", init_password="fixture-password"))["id"]
        self.do(dict(self.get(uid), action="github"))
        self.assertEqual(self.sim.calls[-1][-1], "https://github.com/")
        self.assertTrue(any(arg.startswith("--load-extension=") for arg in self.sim.calls[-1]))
        with self.manager.tx() as db:
            key = db.execute("SELECT binding FROM readings WHERE uid=?", (uid,)).fetchone()[0]
        request = dict(binding=key, url="https://github.com/login")
        def read(**fields):
            return usage.handle_site_credentials(self.manager, {**request, **fields}, self.origin(uid))
        entry = read()["entries"][0]
        self.assertEqual(read(id=entry["id"], field="password")["value"], "fixture-password")
        for url in ("https://github.com/", "https://auth.openai.com/log-in", "https://github.com.evil.test/login"):
            with self.assertRaises(ValueError):
                read(url=url)
        self.do(dict(action="cred_save", id=uid, cred_id=entry["id"], site="github.com", login="fixture",
                     password="fixture-password", totp="GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"))
        challenge = "https://github.com/sessions/two-factor/app"
        self.assertTrue(read(url=challenge)["entries"][0]["has_totp"])
        with patch("usage.time.time", return_value=59):
            first = read(url=challenge, id=entry["id"], field="totp")
        with patch("usage.time.time", return_value=60):
            second = read(url=challenge, id=entry["id"], field="totp")
        self.assertEqual((first["expires"], second["expires"]), (60, 90))
        self.assertNotEqual(first["value"], second["value"])
        active = self.create("Board")
        saved = self.do(dict(action="cred_save", id=active, site="chatgpt.com", login="board",
                             password="fixture", totp="GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"))
        cred_id = saved["credentials"][0]["id"]
        def board(url, **fields):
            return self.manager.browser_request(dict(action="credentials", profile_id=active, url=url, **fields))
        url = "https://auth.openai.com/mfa-challenge"
        self.assertTrue(board(url)["entries"][0]["has_totp"])
        self.assertRegex(board(url, id=cred_id, field="totp")["value"], r"^\d{6}$")
        for denied, account in [("https://chatgpt.com/",cred_id), ("https://github.com/login",cred_id),
                                (url,entry["id"])]:
            with self.assertRaises(ValueError):
                board(denied, id=account, field="totp")

    def test_auto_load_and_revoke(self):
        self.manager.browsers.update({"Chrome for Testing": "portable/chrome.exe"})
        uid=self.do(dict(action="create",name="A",engine="Chrome for Testing",proxy="http://proxy.test:80"))["id"]
        self.do(dict(self.get(uid),action="launch"))
        self.assertTrue(any(x.startswith("--load-extension=") for x in self.sim.calls[0]))
        self.sim.running.clear()
        self.do(dict(action="usage_off",id=uid))
        self.do(dict(self.get(uid),action="launch"))
        self.assertFalse(any(x.startswith("--load-extension=") for x in self.sim.calls[1]))

    def test_invalid_import_rollback(self):
        for txt in ("demo:password:bad", "demo:password|not-a-date", "demo:password\nbadrow"):
            with self.assertRaises(Problem):
                self.do(dict(action="bulk_import",base_name="A",engine="Chrome",text=txt,
                             proxies=["http://proxy.test:80"]))
            self.assertFalse(self.manager.listing()["profiles"])

    def test_postcommit_addon_failure_keeps_profiles(self):
        import sqlite3
        with patch("usage.apply",side_effect=sqlite3.OperationalError("busy")):
            result=self.do(dict(action="bulk_import",base_name="A",engine="Chrome",text="demo:password",
                                proxies=["http://proxy.test:80"]))
        self.assertEqual(result["addon_failures"],result["ids"])
        self.assertTrue(self.manager.folder(result["ids"][0]).is_dir())
        self.assertEqual(len(self.manager.listing()["profiles"]),1)

    def test_settings_and_optional_limits(self):
        uid=self.create()
        self.do(dict(action="set_rofl",enabled=True))
        self.do(dict(self.get(uid),action="other_limits",gemini=0,claude=86))
        fresh=Profiles(self.root, self.manager.browsers).listing()
        self.assertTrue(fresh["rofl"])
        self.assertEqual(fresh["profiles"][0]["other_limits"]["gemini"]["remaining"],0)
        self.assertFalse(fresh["profiles"][0]["usage"])
        self.do(dict(self.get(uid),action="other_limits",gemini=None))
        self.assertNotIn("gemini",self.get(uid)["other_limits"])
        self.assertEqual(self.get(uid)["other_limits"]["claude"]["remaining"],86)

    def test_receiver(self):
        uid=self.create()
        token=self.setup_usage(uid)
        valid=dict(binding=token,five=55,week=0)
        with usage.Receiver(self.manager,0) as receiver:
            t=threading.Thread(target=receiver.serve_forever,daemon=True)
            t.start()
            def push(data,origin=self.origin(uid)):
                conn=http.client.HTTPConnection('127.0.0.1',receiver.server_port,timeout=2)
                try:
                    conn.request('POST','/snapshot',json.dumps(data),{'Origin':origin,'Content-Type':'application/json'})
                    response=conn.getresponse()
                    response.read()
                    return response.status
                finally:
                    conn.close()
            try:
                self.assertEqual(push(valid),200)
                self.assertEqual(self.get(uid)['usage']['week'],0)
                self.assertEqual(push(valid,origin='https://example.org'),403)
                for invalid in (dict(valid,other='unexpected'),dict(valid,binding='0'*64),dict(valid,week=104),
                                dict(valid,five=None,week=None),dict(valid,five='5')):
                    self.assertEqual(push(invalid),403)
                self.do(dict(self.get(uid),action='archive'))
                self.assertEqual(push(valid),403)
            finally:
                receiver.shutdown()
                t.join()


if __name__=="__main__":
    unittest.main()
