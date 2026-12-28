"""Local-only signed background navigation for SwarmIt Chromium."""
import argparse, base64, concurrent.futures, hashlib, hmac, json, os, re, secrets
import socket, shutil, sqlite3, subprocess, sys, tempfile, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE / "vendor"))
try:
    import psutil
except ModuleNotFoundError:
    psutil = None
from web_target import approved, validate_expect
from read_result import decrypt_result
from usage import extension_origin
from proxy_book import ProxyBook
from polka import proxy_address

APP = Path("D:/SwarmItBrowser")
CHROME = APP / "chromium-win64/chrome.exe"
ROOT = Path(os.environ.get("LOCALAPPDATA",str(HERE))) / "SwarmItBrowser/profiles"
STATE = ROOT.parent / "navigation"
URL = "https://phet.colorado.edu/sims/html/projectile-data-lab/latest/projectile-data-lab_all.html?locale=ru"
DEFAULT = URL
EXPECT = ""
READ = KEEP = False
SCRIPT = (HERE/"navigation.js").read_text("utf8")
LEGACY_SHA = "7fc0756616e9a92032e44a3a4d4ea0d9387f7a6325e4b5301d1a07a5cfbc5a78"


def channel(addon):
    entry = json.loads((addon/"manifest.json").read_text("utf8"))["background"]["service_worker"]
    if entry not in ("worker.js","worker-research-v1.js","worker-web-v2.js"): return "inactive"
    worker = (addon/entry).read_text("utf8")
    if SCRIPT in worker: return "current"
    if hashlib.sha256(worker.encode()).hexdigest()==LEGACY_SHA: return "legacy"
    return "inactive"

LOCK = threading.RLock()
TASKS = {}
HOSTS = ["http://*/*","https://*/*"]
PERMISSIONS = ["alarms","webNavigation","scripting","webRequest","declarativeNetRequestWithHostAccess"]
FAILURES = dict(dns="не удалось определить адрес сайта", tls="ошибка защищённого соединения",
                limited="сайт ограничил частоту запросов", login="требуется вход", captcha="нужна проверка на сайте",
                sensitive="защищённая форма, чтение отменено", missing="ожидаемая фраза не найдена",
                blocked="доступ ограничен", http="сайт вернул ошибку HTTP")
END = set(FAILURES) | {"timeout","stopped","empty","done","failed","unexpected","redirect"}
LABEL = dict(**FAILURES,empty="нет подтверждения содержимого",closed="профиль закрыт",current="новый канал на диске",legacy="прежний канал, только PhET",research="проверка страницы в отдельном сеансе",verified="получены текст и снимок",live="рабочий профиль",probe="временный сеанс через прокси профиля",inactive="нужен запуск с новым расширением",sent="уже отправлено, наблюдение прекращено",done="содержимое подтверждено",failed="ошибка загрузки",unexpected="вкладка активна",
             redirect="переадресация",waiting="ожидание расширения",opened="открыто в фоне",
             timeout="нет подтверждения",stopped="остановлено",error="ошибка профиля",
             route="маршрут не подтверждён",opening="открытие",paused="пауза",queued="в очереди")


def profiles():
    with sqlite3.connect((ROOT/"profiles.sqlite3").as_uri()+"?mode=ro",uri=True) as c:
        c.row_factory = sqlite3.Row
        rows = c.execute("""SELECT p.number,p.id,p.pid,p.engine,p.proxy,r.origin,r.binding,r.disabled
          FROM profiles p LEFT JOIN readings r ON p.id=r.uid
          WHERE p.archived=0 AND p.github_template=0 ORDER BY p.number""").fetchall()
    return rows


def install(enable):
    folder = APP/"extension"
    originals = {"worker.js":"330071DDA033FDF68FFED12DA5F0456971F0B34D274470D71EB2AB3370CC028B",
                 "manifest.json":"876C58D2D90EEB35B1FF95ADBAFB2CB2CE02AE14CA07F56AF8C20E3F9C4663C6"}
    changes = []
    for name, digest in originals.items():
        path = folder/name
        raw = (HERE/"extension"/name).read_bytes()
        if hashlib.sha256(raw).hexdigest().upper()!=digest:
            raise ValueError()
        if name=="worker.js":
            new = raw + b"\n;" + SCRIPT.encode()
        else:
            data = json.loads(raw)
            data["permissions"] += PERMISSIONS
            data["host_permissions"] += HOSTS
            new = json.dumps(data,ensure_ascii=False,indent=2).encode()
        existing = path.read_bytes()
        legacy = name=="worker.js" and hashlib.sha256(existing).hexdigest()==LEGACY_SHA
        if name=="manifest.json":
            previous = json.loads(raw)
            previous["permissions"] += ["alarms","webNavigation"]
            legacy = existing == json.dumps(previous,ensure_ascii=False,indent=2).encode()
        legacy = legacy or hashlib.sha256(existing).hexdigest() in {
            "f345d4e6063adb0717088b2435c6cbea974233774828edae28841b9e794146d7",
            "219a1fe17930e9409864796d9279e60af7b0f143f75a0b95d47d75d19c76e2ef"}
        if existing not in (raw,new) and not legacy:
            raise ValueError()
        changes.append((path,new if enable else raw))
    for path,content in (reversed(changes) if enable else changes):
        tmp = path.with_suffix(".navigation.tmp")
        tmp.write_bytes(content)
        tmp.replace(path)
    print("Шаблон обновлён. Изменения вступят в силу при следующем запуске профиля.")


def mac(key, message):
    return base64.b64encode(hmac.digest(key,message.encode(),"sha256")).decode()


class NavigationServer(ThreadingHTTPServer):
    allow_reuse_address = False

    def server_bind(self):
        if os.name=="nt":
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args): pass

    def do_POST(self):
        self.connection.settimeout(3)
        try:
            n = int(self.headers["Content-Length"])
            if not (0<n<110000 and self.path=="/navigation" and self.headers["Host"]=="127.0.0.1:38749"
                    and self.headers["Content-Type"]=="application/json"):
                raise ValueError()
            msg,tag = json.loads(self.rfile.read(n))
            ext,nonce,job,state,blob = json.loads(msg)
            if self.headers["Origin"]!="chrome-extension://"+ext or not re.fullmatch("[0-9a-f-]{36}",nonce):
                raise ValueError()
            with LOCK:
                task = TASKS[ext]
                key = task["key"]
                if not hmac.compare_digest(mac(key,msg),tag):
                    raise ValueError()
                reply = [nonce,"",""]
                cmd = control(task["number"])
                if cmd=="stop" and job==task["job"]:
                    reply = [nonce,job,"stop"]
                    task["state"]="stopped"
                elif task["state"]=="waiting" and cmd=="run":
                    task["state"]="opening"
                    reply = [nonce,task["job"],URL,EXPECT,READ,KEEP,task["timeout"]]
                elif job==task["job"] and state in END|{"opened"} and task["state"] in ("opening","opened"):
                    if blob and (state!="done" or not READ): raise ValueError()
                    if state=="done" and READ:
                        if not isinstance(blob,str) or not blob: raise ValueError()
                        task["blob"]=blob
                    task["state"]=state
                payload = json.dumps(reply)
                body = json.dumps([payload,mac(key,"reply:"+payload)]).encode()
        except Exception:
            self.send_error(403)
            return
        self.send_response(200)
        self.send_header("Content-Type","application/json")
        self.send_header("Cache-Control","no-store")
        self.end_headers()
        self.wfile.write(body)


def control(number):
    if (STATE/"revoked").exists(): return "stop"
    for name in ("stop","pause"):
        if any((STATE/f"{target}.{name}").exists() for target in ("all",number)):
            return name
    return "run"


def live(row):
    uid = row["id"]
    addon = ROOT/"usage-addon"/uid
    p = psutil.Process(row["pid"])
    args = p.cmdline()
    manager = p.parent()
    if (not manager or not Path(manager.exe()).samefile(APP/"SwarmItBrowser.exe")
        or not Path(p.exe()).samefile(CHROME) or "--user-data-dir="+str(ROOT/"profiles"/uid) not in args
        or not any(str(addon) in a.removeprefix("--load-extension=").split(",") for a in args if a.startswith("--load-extension="))
        or row["disabled"] or row["origin"]!=extension_origin(addon)
        or any(a.startswith(("--proxy-bypass","--no-proxy","--proxy-pac")) for a in args)):
        raise ValueError()
    routes = [a for a in args if a.startswith("--proxy-server=")]
    if len(routes)!=1 or not any(x.status=="LISTEN" and x.laddr.ip=="127.0.0.1" and
        routes[0]==f"--proxy-server=socks5://127.0.0.1:{x.laddr.port}" for x in manager.net_connections()):
        raise ValueError()
    return addon,row["binding"]


def sandbox(folder,route,prepare=None):
    addon = folder/"addon"
    addon.mkdir()
    binding = secrets.token_hex(32)
    manifest = dict(name="SwarmIt · Проверка",version="1.0",manifest_version=3,
                    permissions=PERMISSIONS,host_permissions=["http://127.0.0.1/*",*HOSTS],
                    background=dict(service_worker="worker.js"))
    (addon/"manifest.json").write_text(json.dumps(manifest))
    (addon/"worker.js").write_text("const LOCAL_BINDING="+json.dumps(binding)+";\n"+SCRIPT,"utf8")
    if prepare: prepare(addon,binding)
    proc = subprocess.Popen([str(CHROME),"--user-data-dir="+str(folder/"data"),"--headless=new",
        "--no-first-run","--no-default-browser-check","--disable-background-networking",
        "--disable-sync","--disable-component-update","--disable-gpu","--disable-background-mode",
        "--load-extension="+str(addon),"--proxy-server="+route,"about:blank"],
        stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,creationflags=subprocess.CREATE_NO_WINDOW)
    return addon,binding,proc


def report(number,state):
    print(f"№ {number}  {LABEL[state]}",flush=True)


def run_one(row,mode,timeout):
    number = row["number"]
    proc = folder = ext = book = None
    try:
        if not re.fullmatch("[a-f0-9]{32}",row["id"]):
            return "error"
        if "disabled" in row.keys() and row["disabled"]: return "stopped"
        if mode=="live" and not (row["pid"] and psutil.pid_exists(row["pid"])): return "closed"
        if mode=="auto":
            mode = "live" if row["pid"] and psutil.pid_exists(row["pid"]) else "probe"
            report(number,mode)
        if mode=="live":
            try:
                if row["engine"]!="Chromium": return "inactive"
                addon,binding = live(row)
                version = channel(addon)
                if version!="current":
                    return "inactive"
            except Exception: return "route"
        else:
            if mode=="test":
                route="socks5://127.0.0.1:1"
            else:
                book = ProxyBook(None,proxy_address,None,ValueError)
                with sqlite3.connect((ROOT/"profiles.sqlite3").as_uri()+"?mode=ro",uri=True) as c:
                    c.row_factory = sqlite3.Row
                    route = book.route(c,row["proxy"])
            folder = Path(tempfile.mkdtemp(dir=HERE,prefix="probe-"))
            if mode=="research":
                report(number,"research")
                cmd = control(number)
                if cmd!="run": return "paused" if cmd=="pause" else "stopped"
                node = shutil.which("node.exe")
                proc = subprocess.Popen([node,str(HERE/"research.cjs"),str(CHROME),route,URL,str(folder),EXPECT],
                    cwd=HERE,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,
                    env={**os.environ,"TEMP":str(folder),"TMP":str(folder),"NODE_OPTIONS":"","DEBUG":""},
                    creationflags=subprocess.CREATE_NO_WINDOW)
                deadline = time.monotonic()+timeout
                while proc.poll() is None:
                    if control(number)=="stop": return "stopped"
                    if time.monotonic()>deadline: return "timeout"
                    time.sleep(.2)
                if proc.returncode:
                    err = folder/"error.txt"
                    code = err.read_text("utf8").strip() if err.is_file() else "failed"
                    return code if code in END-{"done"} else "failed"
                data = json.loads((folder/"page.json").read_text("utf8"))
                if not approved(data["url"]) or not data["text"].strip() or not 200<=data["http"]<300: return "failed"
                output = HERE/"results"/(str(number)+"-"+secrets.token_hex(5))
                output.mkdir(parents=True)
                for name in ("page.json","page.png"):
                    shutil.copyfile(folder/name,output/name)
                print(f"№ {number}  HTTP {data['http']}  {output}",flush=True)
                return "verified"
            addon,binding,proc = sandbox(folder,route)
        ext = extension_origin(addon).split("//")[1]
        task = dict(number=number,timeout=timeout,state="waiting",job=secrets.token_hex(16),
                    key=hmac.digest(binding.encode(),b"SwarmIt navigation v1","sha256"))
        with LOCK: TASKS[ext] = task
        last = ""
        stopping = None
        deadline = time.monotonic()+timeout
        while time.monotonic()<deadline:
            with LOCK:
                state = task["state"]
                cmd = control(number)
                if cmd=="stop":
                    if mode!="live" or state in END or state=="waiting": return "stopped"
                    if stopping is None: stopping=time.monotonic()
                    if time.monotonic()-stopping>4: return "sent"
                if state in END:
                    if state!="done" or not READ: return state
                    break
                if state=="waiting" and cmd=="pause": return "paused"
            if proc and proc.poll() is not None: return "error"
            if state!=last:
                report(number,state)
                last=state
            time.sleep(.2)
        else:
            return "timeout"
        result = decrypt_result(task["key"],task["job"],task["blob"])
        if control(number)=="stop": return "stopped"
        output = HERE/"results"/(str(number)+"-"+secrets.token_hex(8))
        output.mkdir(mode=0o700,parents=True)
        (output/"page.json").write_text(json.dumps(result,ensure_ascii=False),encoding="utf8")
        print(f"№ {number}  TEXT  {output}",flush=True)
        return "done"
    except Exception:
        return "error"
    finally:
        if ext:
            with LOCK: TASKS.pop(ext,None)
        if proc and proc.poll() is None:
            children = psutil.Process(proc.pid).children(recursive=True)
            proc.terminate()
            proc.wait(5)
            for child in children:
                try: child.kill()
                except psutil.NoSuchProcess: pass
            psutil.wait_procs(children,timeout=3)
        if book: book.relays.close()
        if folder: shutil.rmtree(folder,ignore_errors=True)


def board(rows,args):
    pending = list(rows)
    running = {}
    results = {}
    with concurrent.futures.ThreadPoolExecutor(args.limit) as pool:
        while pending or running:
            for future,row in list(running.items()):
                if future.done():
                    del running[future]
                    try: state = future.result()
                    except Exception: state="error"
                    if state=="paused": pending.append(row)
                    else: results[row["number"]]=state
                    report(row["number"],state)
            for row in pending.copy():
                number = row["number"]
                cmd = control(number)
                if cmd=="stop":
                    pending.remove(row)
                    results[number]="stopped"
                    report(number,"stopped")
                elif cmd=="run" and len(running)<args.limit:
                    pending.remove(row)
                    running[pool.submit(run_one,row,args.mode,args.timeout)] = row
            time.sleep(.2)
    return results


def main():
    global URL, EXPECT, READ, KEEP
    cli = argparse.ArgumentParser(description="Фоновая навигация SwarmIt",add_help=False)
    cli.add_argument("mode",choices=["enable","disable","research","live","auto","probe","test","pause","resume","stop","check"])
    cli.add_argument("target",nargs="?",default="")
    cli.add_argument("--limit",type=int,default=2,choices=range(1,5))
    cli.add_argument("--timeout",type=int,default=65,choices=range(10,181))
    choice = cli.add_mutually_exclusive_group()
    choice.add_argument("--sim",default="projectile-data-lab")
    choice.add_argument("--url")
    cli.add_argument("--expect",default="")
    cli.add_argument("--read",action="store_true")
    cli.add_argument("--keep",action="store_true")
    args = cli.parse_args()
    EXPECT,READ,KEEP=validate_expect(args.expect),args.read,args.keep
    if not re.fullmatch("[a-z0-9-]{1,80}",args.sim): raise ValueError()
    URL = approved(args.url if args.url is not None else DEFAULT.replace("projectile-data-lab",args.sim))
    if os.name!="nt" or not os.environ.get("LOCALAPPDATA") or not psutil:
        sys.exit("Нужны Windows, LOCALAPPDATA и psutil из navigation-requirements.txt.")
    if args.mode in ("enable","disable"):
        STATE.mkdir(exist_ok=True,parents=True)
        revoked = STATE/"revoked"
        if args.mode=="disable": revoked.touch()
        install(args.mode=="enable")
        if args.mode=="enable": revoked.unlink(missing_ok=True)
        return
    if not re.fullmatch("all|[1-9][0-9]*",args.target): raise ValueError()
    STATE.mkdir(exist_ok=True,parents=True)
    if args.mode in ("pause","resume","stop"):
        for name in ("pause","stop"):
            flag = STATE/f"{args.target}.{name}"
            if args.mode=="resume": flag.unlink(missing_ok=True)
            elif args.mode==name: flag.touch()
        return
    rows = profiles()
    if args.target!="all": rows = [r for r in rows if str(r["number"])==args.target]
    if not rows or len({r["number"] for r in rows})!=len(rows): raise ValueError()
    if args.mode=="check":
        for row in rows:
            try:
                if not row["pid"] or not psutil.pid_exists(row["pid"]):
                    report(row["number"],"closed")
                    continue
                addon,_ = live(row)
                print(row["number"],"Прокси SwarmIt подтверждён.",LABEL[channel(addon)])
            except Exception: report(row["number"],"route")
        return
    with NavigationServer(("127.0.0.1",38749),Handler) as server:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try: results = board(rows,args)
        finally: server.shutdown()
    ok = sum(v==("failed" if args.mode=="test" else "verified" if args.mode=="research" else "done") for v in results.values())
    print(f"Проверка пройдена для {ok} из {len(rows)}.")
    return int(ok!=len(rows))


if __name__=="__main__":
    try: sys.exit(main())
    except Exception: sys.exit("Проверьте версию SwarmIt, параметры, доступность порта и профиля.")
