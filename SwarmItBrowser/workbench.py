"""Local board plan. Profile IDs identify chat tiles, never browser launch commands."""
import secrets, threading, time
from concurrent.futures import ThreadPoolExecutor
from web_target import approved,validate_expect

ROUTES={"direct":"Напрямую","proxy":"Прокси профиля","auto":"Авто · прокси"}
class Plan:
    def __init__(self,store):
        self.store=store
        self.selection=None
        self.tabs={}
        self.lock=threading.RLock()
        self.jobs={}
        self.pool=ThreadPoolExecutor(max_workers=3)

    def saved(self,c):
        return [r[0] for r in c.execute("SELECT id FROM board_tiles ORDER BY rowid")]

    def parse(self,data,save=False):
        ids=data.get("tiles",[])
        tabs=data.get("tabs",[])
        if (type(ids)!=list or type(tabs)!=list or len(tabs)>24 or
            any(type(i)!=str for i in ids) or len(ids)!=len(set(ids))):raise ValueError()
        with self.store.tx(write=save) as c:
            rows={r["id"]:dict(r) for r in c.execute(
                "SELECT id,number,name,home,character,mascot FROM profiles WHERE archived=0 AND github_template=0")}
            if not set(ids)<=rows.keys():raise ValueError()
            result={}
            for i,t in enumerate(tabs):
                if type(t)!=dict or t.get("route") not in ROUTES:raise ValueError()
                route=t["route"]
                ref=t.get("profile")
                if route!="direct" and ref not in rows:raise ValueError()
                url=approved(t["url"])
                key=secrets.token_hex(16)
                result[key]=dict(route=route,profile=ref if route!="direct" else None,url=url,
                    label=('Контент-завоз · ' if t.get('editor') is True else '')+f'{i+1} · {ROUTES[route]}'+(f' №{rows[ref]["number"]}' if route!="direct" else ""))
            if save:
                c.execute("DELETE FROM board_tiles")
                c.executemany("INSERT INTO board_tiles(id) VALUES(?)",[(i,) for i in ids])
        return ids,result,rows

    def roster(self,items):
        if self.selection is None:return items
        by_id={r["id"]:r for r in items}
        return [by_id[i] for i in self.selection if i in by_id]+[
            dict(id=k,name=t["label"],home=t["url"],revision=1,character="↗",mascot="",running=False,
                 state=None,unread=0,web=True,route=t["route"])
            for k,t in self.tabs.items()]

    def web_request(self,uid,action):
        if self.selection is None:return None
        if uid not in self.tabs:
            if uid not in self.selection:raise ValueError()
            return None
        if action=="extensions":return {"extensions":[]}
        if action=="web_limits":return {}
        if action!="route":raise ValueError()
        tab=self.tabs[uid]
        if tab["route"]=="direct":return {"proxy":"direct"}
        with self.store.tx(write=False) as c:
            row=c.execute("SELECT proxy FROM profiles WHERE id=? AND archived=0 AND github_template=0",(tab["profile"],)).fetchone()
            if not row or not row[0]:raise ValueError()
            return {"proxy":self.store.book.route(c,row[0])}

    def append(self,data):
        with self.store.workspace_lock:
            current=self.store.board_process
            if current is None or current.poll() is not None or self.selection is None:raise ValueError()
            _,tabs,_=self.parse({"tabs":data["tabs"]})
            if not tabs or len(self.tabs)+len(tabs)>24:raise ValueError()
            self.tabs={**self.tabs,**tabs}
            return {}

    def summary(self):
        with self.lock:
            return {"jobs":[{k:v for k,v in job.items() if k not in ("cancel","request","ref","until")}
                            for job in self.jobs.values()]}

    def submit(self,data):
        ids,tabs,rows=self.parse(data)
        phrase=validate_expect(data.get("expectedText",""))
        targets=[(rows[k]["name"],approved(data.get("url") or rows[k]["home"]),k,"proxy") for k in ids]
        targets.extend((t["label"],t["url"],t["profile"],t["route"]) for t in tabs.values())
        if not targets or len(targets)>64:raise ValueError()
        from web_task import public_url
        for _,url,_,_ in targets:public_url(url)
        with self.lock:
            if any(j["state"] in ("queued","running") for j in self.jobs.values()):raise ValueError()
            self.jobs.clear()
            for label,url,ref,route in targets:
                key=secrets.token_hex(12)
                request=dict(id=key,url=url,purpose="public-read",route=route,expectedText=phrase,
                             profileRef=str(rows[ref]["number"]) if ref else "public")
                self.jobs[key]=dict(id=key,label=label,url=url,ref=ref,state="queued",request=request,
                                    cancel=threading.Event())
                self.pool.submit(self.execute,key)
        return self.summary()

    def control(self,key,stop):
        with self.lock:
            job=self.jobs.get(key)
            if not job:raise ValueError()
            if stop:job["cancel"].set()
            else:
                if job["state"] not in ("blocked","failed","cancelled","partial") or job.get("until",0)>time.time():raise ValueError()
                job.update(state="queued",cancel=threading.Event())
                self.pool.submit(self.execute,key)
        return self.summary()

    def execute(self,key):
        with self.lock:
            job=self.jobs[key]
            job["state"]="running"
        try:
            import web_task
            with self.store.tx(write=False) as c:
                ref=job["ref"]
                if ref and not c.execute("SELECT 1 FROM profiles WHERE id=? AND number=? AND archived=0",
                                         (ref,job["request"]["profileRef"])).fetchone():raise ValueError()
            result=web_task.run(job["request"],job["cancel"].is_set,
                                lambda q,r,c:web_task.attempt(q,r,c,self.store,ref))
            delay=max((r.get("retryAfterSeconds",0) for r in result["attempts"]),default=0)
            with self.lock:
                result["attempts"]=job.get("attempts",[])+result["attempts"]
                job.update(result,until=time.time()+delay)
        except Exception:
            with self.lock:job.update(state="failed",nextAction="Проверьте адрес и маршрут.")

    def busy(self):
        with self.lock:return any(j["state"] in ("queued","running") for j in self.jobs.values())
