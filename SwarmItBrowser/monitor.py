"""ChatGPT web quota observations. One cache per browser store, never per account name."""
from __future__ import annotations

import json
import time

STATES = {
    "current": "Данные актуальны", "refreshing": "Обновление",
    "cached": "Последние известные данные", "login": "Требуется авторизация",
    "unavailable": "Источник недоступен", "missing": "Элемент не найден",
    "offline": "Расширение не подключено", "error": "Ошибка чтения",
    "switched": "Смена аккаунта", "manual": "Введено вручную",
}
OBSERVATIONS = {"current", "login", "unavailable", "missing", "error", "switched"}
MAX_AGE = 150


def initialize(c):
    c.execute("""CREATE TABLE IF NOT EXISTS web_limits(
        uid TEXT NOT NULL, channel TEXT NOT NULL, status TEXT NOT NULL,
        sample TEXT NOT NULL, updated INTEGER, seen INTEGER NOT NULL,
        PRIMARY KEY(uid,channel))""")


def clean(sample, now):
    if not isinstance(sample, dict) or set(sample) - {"status", "short", "week"}:
        raise ValueError("Invalid reading")
    status = sample.get("status")
    if not isinstance(status, str) or status not in OBSERVATIONS:
        raise ValueError("Invalid status")
    values = {}
    for key in ("short", "week"):
        item = sample.get(key)
        if item is None:
            continue
        if not isinstance(item, dict) or set(item) - {"remaining", "durationSeconds", "resetAt"}:
            raise ValueError("Invalid period")
        n, duration, reset = (item.get(k) for k in ("remaining", "durationSeconds", "resetAt"))
        if type(n) not in (int, float) or not 0 <= n <= 100 or type(duration) is not int:
            raise ValueError("Invalid percentage")
        if not (duration == 604800 if key == "week" else 3600 <= duration <= 86400 and duration % 3600 == 0):
            raise ValueError("Invalid window")
        if reset is not None and (type(reset) is not int or not now-60 <= reset <= now+duration+60):
            raise ValueError("Invalid reset time")
        values[key] = dict(remaining=round(n, 2), durationSeconds=duration, resetAt=reset,
                           label="Неделя" if key == "week" else f"{duration//3600} ч")
    if bool(values) != (status == "current"):
        raise ValueError("Inconsistent observation")
    return status, values


def observe(c, uid, channel, sample):
    now = int(time.time())
    status, values = clean(sample, now)
    # A partial reading replaces both windows. Never graft a previous account's
    # other period onto the current one. Sign-in explicitly clears this channel.
    keep = status in ("missing", "unavailable", "error")
    c.execute("""INSERT INTO web_limits VALUES(?,?,?,?,?,?)
        ON CONFLICT(uid,channel) DO UPDATE SET status=excluded.status, seen=excluded.seen,
        sample=CASE WHEN ? THEN sample ELSE excluded.sample END,
        updated=CASE WHEN ? THEN updated ELSE excluded.updated END""",
        (uid, channel, status, json.dumps(values), now if values else None, now, keep, keep))


def snapshots(c):
    return {(r["uid"], r["channel"]): r for r in c.execute("SELECT * FROM web_limits")}


def view(rows, uid, reading, external, online, pending=False, now=None):
    now = int(time.time()) if now is None else now
    channel = "extension" if external else "webview"
    record = rows.get((uid, channel))
    # Only present a disconnected alternative as history, never as a live measurement.
    historical = False
    if record is None and not external and (uid, "extension") in rows:
        historical = True
        record = rows[uid, "extension"]
    source = record["channel"] if record else channel
    values = json.loads(record["sample"]) if record else {}
    stamp = record["updated"] if record else None
    seen = record["seen"] if record else None
    connected = bool(seen and 0 <= now-seen <= MAX_AGE and not historical and (not external or online))
    reason = record["status"] if connected else ("offline" if external and not online else "unavailable")
    if (reading.get("source") == "manual" and reading.get("stamp") and
            reading["stamp"] > (seen or 0) and not values):
        source, stamp, reason = "manual", reading["stamp"], "manual"
        for key, field, duration, label in (("short","five",18000,"5 ч"),("week","week",604800,"Неделя")):
            if reading.get(field) is not None:
                values[key] = dict(remaining=reading[field], durationSeconds=duration, resetAt=None, label=label)
    expires = min([stamp + (3600 if source == "manual" else MAX_AGE)] +
                  [v["resetAt"] for v in values.values() if v.get("resetAt")]) if stamp else None
    status = reason
    if values and (reason not in ("current", "manual") or now >= expires or now < stamp):
        status, expires = "cached", min(expires, now)
    if pending:
        status = "refreshing"
    return dict(profileId=uid, kind="chatgpt_web", source=source, updatedAt=stamp, staleAt=expires,
                connected=connected, lastSeen=seen, status=status, message=STATES[status],
                reliable=status=="current", error=STATES[reason] if reason not in ("current","manual") else None,
                **values)
