"""Isolated public page reader. One request on stdin. Never open account tabs."""
import json, os, re, shutil, subprocess, sys, tempfile, time
from pathlib import Path
from urllib.parse import urlsplit, unquote
from web_target import approved, validate_expect

FROZEN=bool(getattr(sys,"frozen",False))
APP=Path(sys.executable).resolve().parent if FROZEN else Path("D:/SwarmItBrowser")
HERE=APP/"Research" if FROZEN else Path(__file__).resolve().parent
KEYS={"id","url","purpose","profileRef","route","expectedText"}
TRANSPORT={"dns","timeout","network"}
ACTIONS={"player":"Откройте страницу видео и проверьте доступность проигрывателя.",
         "login":"Войдите вручную на сайте. Для закрытой страницы используйте рабочий профиль.",
         "captcha":"Пройдите проверку сайта вручную в нужном профиле.",
         "limited":"Дождитесь разрешённого срока повтора.",
         "blocked":"Проверьте разрешение сайта на доступ.",
         "route":"Проверьте номер профиля и его прокси.",
         "missing":"Проверьте адрес и ожидаемую фразу.",
         "empty":"Проверьте видимый текст страницы.",
         "tls":"Проверьте сертификат сайта.",
         "redirect":"Проверьте конечный адрес.",
         "cancelled":"Возобновите только эту задачу."}


def public_url(value):
    url=approved(value)
    parts=urlsplit(url)
    if re.search(r"(?i)(?:^|[?&#;/])(?:access_token|token|api[_-]?key|password|secret|signature|code|auth|session|sid|jwt|key|bearer)=",unquote(url)):
        raise ValueError()
    if re.search(r"(?i)/(logout|signout|unsubscribe|delete|activate|reset-password)(/|$)",unquote(parts.path)):
        raise ValueError()
    return url


def validate(q):
    if not isinstance(q,dict) or set(q)!=KEYS or not all(isinstance(v,str) for v in q.values()):
        raise ValueError()
    if not re.fullmatch("[A-Za-z0-9_-]{1,64}",q["id"]) or not 1<=len(q["purpose"].strip())<=300:
        raise ValueError()
    if q["route"]=="direct":
        if q["profileRef"]!="public": raise ValueError()
    elif q["route"] not in ("proxy","auto") or not re.fullmatch("[1-9][0-9]{0,8}",q["profileRef"]):
        raise ValueError()
    return dict(q,url=public_url(q["url"]),expectedText=validate_expect(q["expectedText"]).strip())


def attempt(q,route,cancel,store=None,expected_id=None):
    book=None
    proxy="direct"
    try:
        if route=="proxy":
            import sqlite3
            from proxy_book import ProxyBook
            from polka import proxy_address
            root=store.root.parent if store else Path(os.environ["LOCALAPPDATA"])/"SwarmItBrowser"
            flags=root/"navigation"
            if any((flags/name).exists() for name in ("revoked","all.stop","all.pause",q["profileRef"]+".pause",q["profileRef"]+".stop")):return {"reason":"cancelled"}
            db=store.db if store else root/"profiles/profiles.sqlite3"
            from contextlib import closing
            with closing(sqlite3.connect(db.as_uri()+"?mode=ro",uri=True)) as c:
                c.row_factory=sqlite3.Row
                rows=c.execute("SELECT id,proxy FROM profiles WHERE number=? AND archived=0 AND github_template=0",
                               (int(q["profileRef"]),)).fetchall()
                if len(rows)!=1 or (expected_id and rows[0]["id"]!=expected_id) or not rows[0]["proxy"]:return {"reason":"route"}
                book=ProxyBook(None,proxy_address,None,ValueError)
                proxy=book.route(c,rows[0]["proxy"])
                if not proxy or proxy=="direct":return {"reason":"route"}
        with tempfile.TemporaryDirectory(dir=HERE,prefix="probe-") as tmp:
            payload=dict(exe=str(APP/"chromium-win64/chrome.exe"),proxy=proxy,url=q["url"],expected=q["expectedText"])
            env=dict(os.environ,TEMP=tmp,TMP=tmp,NODE_OPTIONS="",DEBUG="",NODE_PATH="")
            with subprocess.Popen([shutil.which("node.exe") or "node",str(HERE/"research.cjs"),"--public-read"],
                                  stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,
                                  env=env,creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0)) as proc:
                data=json.dumps(payload).encode()
                until=time.monotonic()+70
                while True:
                    try:
                        out,_=proc.communicate(data,timeout=.3)
                        return json.loads(out)
                    except subprocess.TimeoutExpired:
                        data=None
                        if cancel() or time.monotonic()>until:
                            proc.terminate()
                            proc.communicate()
                            return {"reason":"cancelled" if cancel() else "failed"}
    except Exception:
        return {"reason":"route" if route=="proxy" else "failed"}
    finally:
        if book:book.relays.close()


def run(request,cancel=lambda:False,reader=attempt):
    q=validate(request)
    result=dict(id=q["id"],state="failed",finalUrl="",actualRoute="",attempts=[],verifiedText="",nextAction="")
    for route in (["proxy","direct"] if q["route"]=="auto" else [q["route"]]):
        data={"reason":"cancelled"} if cancel() else reader(q,route,cancel)
        reason=data.get("reason","failed")
        if reason not in {*ACTIONS,*TRANSPORT,"failed","ok"}:reason="failed"
        status=data.get("status")
        if type(status)!=int or not 100<=status<=599:status=None
        if status==429:reason="limited"
        if status in (401,403,407,451):reason="login" if status==401 else "blocked"
        if cancel():reason="cancelled"
        result["actualRoute"]=route if reason not in ("cancelled","route") else ""
        try:result["finalUrl"]=public_url(data["finalUrl"]) if data.get("finalUrl") else ""
        except ValueError:reason="redirect"
        text=data.get("text","")
        if reason=="ok":
            if not (status and 200<=status<300 and result["finalUrl"] and isinstance(text,str) and len(text.strip())>=32):
                reason="empty"
            elif " ".join(q["expectedText"].split()).casefold() not in " ".join(text.split()).casefold():
                reason="missing"
            else:result.update(state="verified",verifiedText=text[:4000])
        record=dict(route=route,status=status,reason=reason)
        if status==429 and type(data.get("retryAfterSeconds"))==int:
            record["retryAfterSeconds"]=min(86400,max(0,data["retryAfterSeconds"]))
        result["attempts"].append(record)
        if reason not in TRANSPORT or status is not None or result["finalUrl"]:break
    if reason!="ok":
        result["state"]="cancelled" if reason=="cancelled" else "blocked" if reason in ACTIONS else "failed"
        if reason in ("player","empty","missing") and status and 200<=status<300:
            result["state"]="partial"
        result["nextAction"]=ACTIONS.get(reason,"Проверьте доступность страницы и повторите эту задачу.")
    return result


if __name__=="__main__":
    try:
        raw=sys.stdin.buffer.read(32769)
        if len(raw)>32768:raise ValueError()
        req=json.loads(raw.decode("utf-8-sig"))
        result=run(req)
        if result["state"]=="partial" and "--partial" not in sys.argv:
            result["state"]="blocked"
            if result["attempts"][-1]["reason"]=="player":
                result["attempts"][-1]["reason"]="missing"
        print(json.dumps(result))
    except Exception:
        sys.exit(2)
