"""Local desktop controls. All operations call the same navigation CLI."""
import os, queue, re, subprocess, sys, threading
import tkinter as tk
from tkinter import ttk
import navigation as nav

MODES = {"Вся доска с временными сеансами":"auto","Только открытые профили":"live",
         "Текст и снимок в отдельном сеансе":"research","Только проверка прокси":"probe"}
COMMANDS = (("Пауза","pause"),("Продолжить","resume"),("Стоп","stop"))
class Board:
    def __init__(self, root):
        self.root=root
        root.title("SwarmIt  ·  Исследования")
        root.geometry("1120x770")
        root.minsize(980,690)
        root.configure(bg="#eef2f6")
        root.protocol("WM_DELETE_WINDOW",self.close)
        self.events=queue.Queue()
        self.running=False
        self.rows={}
        self.paths={}
        style=ttk.Style(root)
        style.theme_use("clam")
        style.configure(".",font=("Segoe UI",10),background="#eef2f6",foreground="#183048")
        style.configure("TButton",padding=(12,7),background="#ffffff")
        style.configure("Go.TButton",background="#00685c",foreground="white")
        style.map("Go.TButton",background=[("active","#00534d")])
        style.configure("Treeview",rowheight=28,background="white",fieldbackground="white",borderwidth=0)
        style.configure("Treeview.Heading",padding=6,background="#dce5ed",font=("Segoe UI Semibold",10))
        style.map("Treeview",background=[("selected","#15548a")],foreground=[("selected","white")])
        body=ttk.Frame(root,padding=20)
        body.pack(expand=True,fill="both")
        ttk.Label(body,text="Исследования  /  SwarmIt",font=("Segoe UI Semibold",20)).pack(anchor="w")
        ttk.Label(body,text="Разрешены симуляции PhET, статьи Википедии на русском и английском и разделы науки NASA.").pack(anchor="w",pady=(3,8))
        self.url=tk.StringVar(value=nav.DEFAULT)
        ttk.Entry(body,textvariable=self.url,font=("Segoe UI",11)).pack(fill="x",ipady=4)
        options=ttk.Frame(body)
        options.pack(fill="x",pady=10)
        self.mode=ttk.Combobox(options,state="readonly",values=list(MODES),width=38)
        self.mode.current(0)
        self.mode.pack(side="left")
        ttk.Label(options,text="Одновременно").pack(side="left",padx=(16,5))
        self.limit=ttk.Combobox(options,width=3,state="readonly",values=[1,2,3,4])
        self.limit.current(1)
        self.limit.pack(side="left")
        for text,target in (("Запустить всю доску","all"),("Запустить выбранный","selected")):
            ttk.Button(options,text=text,style="Go.TButton",command=lambda t=target:self.start(t)).pack(side="right",padx=4)
        self.notice=tk.StringVar(value="Для закрытого профиля используется только его прокси. Сеансы с учётными записями не запускаются.")
        ttk.Label(body,textvariable=self.notice,foreground="#005c57").pack(anchor="w",pady=(0,8))
        self.table=ttk.Treeview(body,show="headings",columns=("num","session","lock","last"),selectmode="browse")
        for key,text,width in (("num","Профиль",95),("session","Сеанс",255),("lock","Выдача заданий",165),("last","Ход проверки",420)):
            self.table.heading(key,text=text,anchor="w")
            self.table.column(key,width=width,anchor="w")
        scroll=ttk.Scrollbar(body,orient="vertical",command=self.table.yview)
        self.table.configure(yscrollcommand=scroll.set)
        bar=ttk.Frame(body)
        bar.pack(side="bottom",fill="x",pady=(12,0))
        for scope,label in (("selected","Выбранный"),("all","Доска")):
            ttk.Label(bar,text=label).pack(side="left",padx=(10,4))
            for name,cmd in COMMANDS:
                ttk.Button(bar,text=name,command=lambda c=cmd,t=scope:self.control(t,c)).pack(side="left",padx=2)
        ttk.Button(bar,text="Результат",command=self.open_result).pack(side="right")
        scroll.pack(side="right",fill="y")
        self.table.pack(expand=True,fill="both")
        self.refresh()
        self.tick()

    def refresh(self):
        for row in nav.profiles():
            n=str(row["number"])
            if n not in self.rows:
                self.rows[n]=True
                self.table.insert("","end",iid=n,values=("№ "+n,"","", "—"))
            active=row["pid"] and nav.psutil.pid_exists(row["pid"])
            self.table.set(n,"session","Процесс обнаружен" if active else "Закрыт")
        self.flags()

    def flags(self):
        for n in self.rows:
            self.table.set(n,"lock",{"run":"Разрешена","pause":"Пауза","stop":"Остановлена"}[nav.control(n)])

    def target(self,scope):
        if scope=="all": return scope
        selected=self.table.selection()
        if selected: return selected[0]
        self.notice.set("Выберите строку профиля.")

    def launch(self,args,job=False):
        def run():
            code=1
            try:
                proc=subprocess.Popen([str(nav.Path(sys.executable).with_name("python.exe")),"-X","utf8",
                    str(nav.HERE/"navigation.py"),*args],cwd=nav.HERE,stdout=subprocess.PIPE,
                    stderr=subprocess.STDOUT,encoding="utf8",creationflags=subprocess.CREATE_NO_WINDOW)
                for line in proc.stdout: self.events.put(("line",line.strip()))
                code=proc.wait()
            finally: self.events.put(("end" if job else "flags",code))
        threading.Thread(target=run,daemon=True).start()

    def control(self,scope,cmd):
        target=self.target(scope)
        if target: self.launch([cmd,target])

    def start(self,scope):
        if self.running:
            self.notice.set("Дождитесь завершения текущего запуска или остановите доску.")
            return
        target=self.target(scope)
        if not target: return
        try: url=nav.approved(self.url.get())
        except ValueError:
            self.notice.set("Адрес вне разрешённого списка. Проверьте домен, путь и параметры.")
            return
        self.refresh()
        for n in self.rows:
            if target in ("all",n):
                self.paths.pop(n,None)
                self.table.set(n,"last","В очереди")
        self.running=True
        self.notice.set("Выполняется проверка. Пауза действует до выдачи следующего задания.")
        self.launch([MODES[self.mode.get()],target,"--limit",self.limit.get(),"--url",url],True)

    def tick(self):
        while not self.events.empty():
            kind,value=self.events.get()
            if kind=="line":
                match=re.fullmatch(r"№ (\d+)  (.*)",value)
                if match and match[1] in self.rows:
                    n,status=match.groups()
                    if status.startswith("HTTP "):
                        self.paths[n]=nav.Path(status.split("  ",1)[1])
                    elif status in (nav.LABEL["live"],nav.LABEL["probe"],nav.LABEL["research"]):
                        self.table.set(n,"session",status)
                    else: self.table.set(n,"last",status)
                else: self.notice.set(value)
            elif kind=="end":
                self.running=False
                if value and not self.notice.get().startswith("Проверка пройдена"):
                    self.notice.set("Запуск не завершён. Проверьте адрес, очередь и доступность SwarmIt.")
            self.flags()
        self.root.after(250,self.tick)

    def open_result(self):
        folder=self.paths.get(self.target("selected"))
        if folder and folder.is_dir() and folder.resolve().parent==nav.HERE/"results":
            os.startfile(str(folder))
        else: self.notice.set("Для выбранной строки нет снимка. Запустите режим «Текст и снимок в отдельном сеансе».")

    def close(self):
        if self.running: self.notice.set("Сначала остановите доску или дождитесь завершения.")
        else: self.root.destroy()


if __name__=="__main__":
    Board(tk.Tk()).root.mainloop()
