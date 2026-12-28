"""Local desktop controls. All operations call the same navigation CLI."""
import os, queue, re, subprocess, sys, threading
import tkinter as tk
from tkinter import ttk
import navigation as nav

MODES = {"Открытые и временные сеансы":"auto","Только открытые профили":"live",
         "Текст и снимок в отдельном сеансе":"research","Временные сеансы через прокси":"probe"}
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
        ttk.Label(body,text="Введите адрес общедоступной страницы HTTP или HTTPS для фоновой проверки.").pack(anchor="w",pady=(3,8))
        self.url=tk.StringVar(value=nav.DEFAULT)
        ttk.Entry(body,textvariable=self.url,font=("Segoe UI",11)).pack(fill="x",ipady=4)
        content = ttk.Frame(body)
        content.pack(fill="x", pady=(8, 0))
        ttk.Label(content, text="Ожидаемый текст (необязательно)").pack(side="left", padx=(0, 8))
        self.expect = tk.StringVar()
        ttk.Entry(content, textvariable=self.expect).pack(side="left", fill="x", expand=True)
        self.read_page = tk.BooleanVar(value=False)
        self.read_check = ttk.Checkbutton(content, text="Сохранить текст на этом компьютере", variable=self.read_page)
        self.read_check.pack(side="left", padx=(12, 0))
        options=ttk.Frame(body)
        options.pack(fill="x",pady=10)
        self.mode=ttk.Combobox(options,state="readonly",values=list(MODES),width=38)
        self.mode.current(0)
        self.mode.bind("<<ComboboxSelected>>", self.update_read_option)
        self.mode.pack(side="left")
        ttk.Label(options,text="Одновременно").pack(side="left",padx=(16,5))
        self.limit=ttk.Combobox(options,width=3,state="readonly",values=[1,2,3,4])
        self.limit.current(1)
        self.limit.pack(side="left")
        for text,target in (("Запустить всю доску","all"),("Запустить выбранный","selected")):
            ttk.Button(options,text=text,style="Go.TButton",command=lambda t=target:self.start(t)).pack(side="right",padx=4)
        self.notice=tk.StringVar(value="Временный сеанс использует прокси профиля и открывает страницу без входа в аккаунт.")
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

    def update_read_option(self, _event):
        research = MODES[self.mode.get()] == "research"
        self.read_check.state(["disabled"] if research else ["!disabled"])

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
                    stderr=subprocess.STDOUT,encoding="utf8",errors="replace",creationflags=subprocess.CREATE_NO_WINDOW)
                with proc.stdout:
                    for line in proc.stdout:
                        self.events.put(("line", line.rstrip("\r\n")))
                code=proc.wait()
            except OSError:
                pass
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
            self.notice.set("Введите корректный HTTP- или HTTPS-адрес общедоступной страницы.")
            return
        mode = MODES[self.mode.get()]
        args = [mode, target, "--limit", self.limit.get(), "--url", url]
        expected = self.expect.get().strip()
        if len(expected)>200 or any(ord(ch)<32 for ch in expected):
            self.notice.set("Введите фразу длиной до 200 символов в одну строку.")
            return
        if expected:
            args.append(f"--expect={expected}")
        if mode != "research" and self.read_page.get():
            args.append("--read")
        self.refresh()
        for n in self.rows:
            if target in ("all",n):
                self.paths.pop(n,None)
                self.table.set(n,"last","В очереди")
        self.running=True
        self.notice.set("Выполняется проверка. Пауза действует до выдачи следующего задания.")
        self.launch(args, True)

    def tick(self):
        while not self.events.empty():
            kind,value=self.events.get()
            if kind=="line":
                self.show_line(value)
            elif kind=="end":
                self.running=False
                if value and not self.notice.get().startswith("Проверка пройдена"):
                    self.notice.set("Запуск не завершён. Проверьте адрес, очередь и доступность SwarmIt.")
            self.flags()
        self.root.after(250,self.tick)

    def show_line(self, line):
        if re.fullmatch(r"Проверка пройдена для [0-9]+ из [0-9]+\.", line):
            self.notice.set(line)
            return
        match = re.fullmatch(r"№ ([0-9]+)  (.*)", line)
        if not match or match[1] not in self.rows:
            return
        number, status = match.groups()
        result = re.fullmatch(r"(?:TEXT|HTTP [0-9]{3})  (.+)", status)
        if result:
            path = nav.Path(result[1])
            if result_folder(path):
                self.paths[number] = path
        elif status in (nav.LABEL["live"], nav.LABEL["probe"], nav.LABEL["research"]):
            self.table.set(number, "session", status)
        elif status in nav.LABEL.values():
            self.table.set(number, "last", status)

    def open_result(self):
        target = self.target("selected")
        if not target:
            return
        folder = result_folder(self.paths.get(target))
        if folder is None:
            self.notice.set("Для выбранного профиля нет сохранённого результата.")
            return
        try:
            os.startfile(str(folder))
        except OSError:
            self.notice.set("Не удалось открыть папку результата.")

    def close(self):
        if self.running: self.notice.set("Сначала остановите доску или дождитесь завершения.")
        else: self.root.destroy()


def result_folder(path):
    root = nav.HERE / "results"
    if path is None or not path.is_relative_to(root) or ".." in path.parts:
        return None
    try:
        resolved = path.resolve(strict=True)
        if not resolved.is_relative_to(root) or resolved == root:
            return None
        if resolved.is_dir():
            return resolved
        if resolved.is_file():
            return resolved.parent
    except (OSError, RuntimeError, ValueError):
        return None


if __name__=="__main__":
    Board(tk.Tk()).root.mainloop()
