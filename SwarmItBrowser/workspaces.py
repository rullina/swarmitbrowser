"""Saved layouts. Window handles and undo information never leave this process."""
from __future__ import annotations

import json
import math
import os
import re
import secrets
import threading

from browser_runtime import owns_process

PRESETS = ("auto", "four", "six", "focus")
ID = re.compile("[0-9a-f]{32}")
GAP = 8


def _cells(count, cols, rows, offset=0):
    """The last window in a column takes any unused rows below it."""
    for i in range(count):
        row, col = divmod(i, cols)
        height = rows - row if i + cols >= count else 1
        yield offset + col, row, 1, height


def grid(n, preset):
    """Integer grid units, shared by the preview and Win32 placement."""
    if n < 1:
        return 1, 1, []
    if preset == "focus" and n > 1:
        small = math.ceil((n - 1) / 3)
        rows = math.ceil((n - 1) / small)
        left = max(1, small)
        return left + small, rows, [(0, 0, left, rows), *_cells(n - 1, small, rows, left)]
    cols, rows = {"four": (2, 2), "six": (3, 2)}.get(preset, (math.ceil(math.sqrt(n)), 1))
    rows = max(rows, math.ceil(n / cols))
    return cols, rows, list(_cells(n, cols, rows))


def rectangles(bounds, n, preset):
    left, top, right, bottom = bounds
    cols, rows, units = grid(n, preset)
    def edge(start, end, pos, count):
        return start + (end - start - GAP) * pos // count
    return [(edge(left, right, x, cols) + GAP, edge(top, bottom, y, rows) + GAP,
             edge(left, right, x + w, cols), edge(top, bottom, y + h, rows))
            for x, y, w, h in units]


def clean_plan(raw, field, error):
    if not isinstance(raw, dict):
        raise error("Выберите сетку.")
    name = field(raw, "name", 48, True)
    preset = field(raw, "preset", 12, True)
    targets = raw.get("targets")
    cells = raw.get("cells")
    if preset not in PRESETS or not isinstance(targets, list) or not 1 <= len(targets) <= 2:
        raise error("Проверьте шаблон и экраны.")
    if not isinstance(cells, list) or not 1 <= len(cells) <= 100:
        raise error("Выберите от 1 до 100 профилей.")
    result = dict(name=name, preset=preset, targets=[], cells=[])
    for t in targets:
        if not isinstance(t, dict):
            raise error("Выберите монитор и рабочий стол.")
        result["targets"].append(dict(display=field(t, "display", 80, True),
                                      desktop=field(t, "desktop", 48, True)))
    seen = set()
    for item in cells:
        if not isinstance(item, dict):
            raise error("Проверьте ячейки сетки.")
        uid = field(item, "uid", 32, True)
        desk = item.get("desk")
        if not ID.fullmatch(uid) or uid in seen or type(desk) is not int or not 0 <= desk < len(targets):
            raise error("Проверьте повторяющиеся профили и номер стола.")
        seen.add(uid)
        result["cells"].append(dict(uid=uid, desk=desk, role=field(item, "role", 48)))
    return result


class Workspaces:
    def __init__(self, store, field, error):
        self.store, self.field, self.error = store, field, error
        self.lock = threading.Lock()
        self.undo = []
        self.native = None
        if os.name == "nt":
            import win_windows
            self.native = win_windows

    @staticmethod
    def initialize(c):
        c.execute("""CREATE TABLE IF NOT EXISTS layouts (
                   id TEXT PRIMARY KEY, body TEXT NOT NULL, revision INTEGER DEFAULT 1)""")

    def plans(self):
        with self.store.tx(write=False) as c:
            return [dict(json.loads(row["body"]), id=row["id"], revision=row["revision"])
                    for row in c.execute("SELECT * FROM layouts ORDER BY rowid DESC")]

    def _profiles(self, c, plan):
        by_id = {r["id"]: r for r in c.execute("SELECT id,pid,number FROM profiles WHERE archived=0")}
        if any(cell["uid"] not in by_id for cell in plan["cells"]):
            raise self.error("Уберите отсутствующие или архивные профили из сетки.")
        return by_id

    def _save(self, plan, data):
        uid = self.field(data, "id", 32)
        body = json.dumps(plan, ensure_ascii=False)
        with self.store.tx() as c:
            self._profiles(c, plan)
            if uid:
                if not c.execute("UPDATE layouts SET body=?, revision=revision+1 WHERE id=? AND revision=?",
                                 (body, uid, data.get("revision"))).rowcount:
                    raise self.error("Сетка изменилась. Откройте её заново.")
            else:
                uid = secrets.token_hex(16)
                c.execute("INSERT INTO layouts(id,body) VALUES(?,?)", (uid, body))
        return {"id": uid, "plans": self.plans()}

    def perform(self, data):
        action = data["action"]
        if action == "layout_info":
            info = dict(plans=self.plans(), available=bool(self.native), undo=bool(self.undo),
                        displays=[dict(id="primary", name="Основной")],
                        desktops=[dict(id="current", name="Текущий")])
            if self.native:
                with self.native.Windows() as win:
                    info.update(win.inventory())
            return info
        if action == "layout_delete":
            uid = self.field(data, "id", 32, True)
            with self.store.tx() as c:
                if not c.execute("DELETE FROM layouts WHERE id=? AND revision=?",
                                 (uid, data.get("revision"))).rowcount:
                    raise self.error("Сетка изменилась. Откройте её заново.")
            return {"plans": self.plans()}
        if action in ("layout_apply", "layout_save"):
            plan = clean_plan(data.get("plan"), self.field, self.error)
            if action == "layout_save":
                return self._save(plan, data)
        if not self.native:
            raise self.error("Для управления окнами запустите SwarmIt на Windows 10 или 11.")
        with self.lock, self.native.Windows() as win:
            if action == "layout_undo":
                pending = [state for state in self.undo if not win.restore(state)]
                count = len(self.undo) - len(pending)
                self.undo = pending
                return dict(changed=count, failed=len(pending), undo=bool(pending))
            if action == "layout_focus":
                uid = self.field(data, "id", 32, True)
                with self.store.tx(write=False) as c:
                    row = c.execute("SELECT pid FROM profiles WHERE id=? AND archived=0", (uid,)).fetchone()
                if not row or not owns_process(row["pid"], self.store.folder(uid)) or not win.focus(row["pid"]):
                    raise self.error("Окно недоступно. Проверьте стол и запустите профиль из этой панели.")
                return {}
            if action == "layout_apply":
                return self._apply(plan, win)
        raise self.error("Неизвестная команда сетки.")

    def _apply(self, plan, win):
        with self.store.tx(write=False) as c:
            profiles = self._profiles(c, plan)
        zones = []
        jobs = []
        for i, t in enumerate(plan["targets"]):
            zone = win.resolve(t["display"], t["desktop"])
            if not zone or zone in zones:
                raise self.error("Выберите разные доступные мониторы или столы. Для второго стола откройте там окно через Win+Tab.")
            zones.append(zone)
            cells = [v for v in plan["cells"] if v["desk"] == i]
            for cell, rect in zip(cells, rectangles(zone[0], len(cells), plan["preset"])):
                if rect[2] - rect[0] < 360 or rect[3] - rect[1] < 240:
                    raise self.error("Ячейки слишком малы. Уменьшите число окон или выберите второй экран.")
                jobs.append((profiles[cell["uid"]], rect, zone[1]))
        undo, failed = [], []
        for row, rect, desk in jobs:
            pid = row["pid"]
            if not pid or not owns_process(pid, self.store.folder(row["id"])):
                failed.append(dict(number=row["number"], reason="closed"))
                continue
            snapshot, reason = win.place(pid, rect, desk)
            if snapshot:
                undo.append(snapshot)
            if reason:
                failed.append(dict(number=row["number"], reason=reason))
        if undo:
            self.undo = undo
        return dict(changed=len(jobs)-len(failed), failed=failed, undo=bool(self.undo))
