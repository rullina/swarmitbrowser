"""Ephemeral per-tab status. No chat text, URLs, titles or account identifiers."""
from __future__ import annotations

import threading
import time

PRIORITY = ("limit", "done", "login", "generating", "idle")
TTL = 95


class ChatState:
    def __init__(self):
        self._tabs = {}
        # @full-only
        self._answers = {}
        # @end-full
        self._lock = threading.Lock()

    def update(self, uid, tab, state):
        with self._lock:
            key = uid, tab
            if state == "closed":
                self._tabs.pop(key, None)
                return
            now = int(time.time())
            old = self._tabs.get(key)
            since = old[2] if old and old[0] == state else now
            # @full-only
            if state == "done" and (not old or old[0] != "done"):
                self._answers[uid] = self._answers.get(uid, 0) + 1
            # @end-full
            self._tabs[key] = state, now, since

    # @full-only
    def answer_counts(self):
        # Pollers can miss a short-lived "done" before the user reads the answer.
        with self._lock:
            return self._answers.copy()
    # @end-full

    def forget(self, uid):
        with self._lock:
            for key in list(self._tabs):
                if key[0] == uid:
                    del self._tabs[key]

    def snapshot(self, alive, now=None):
        """Heartbeat refreshes the TTL, but doesn't change the displayed timestamp."""
        now = int(time.time()) if now is None else now
        result = {}
        with self._lock:
            for key, (state, seen, since) in list(self._tabs.items()):
                uid, _ = key
                if now - seen > TTL and not (state == "done" and uid in alive):
                    # @full-only
                    # Hide an expired status, but recognize its heartbeat after sleep.
                    if state == "done":
                        continue
                    # @end-full
                    del self._tabs[key]
                    continue
                cur = result.setdefault(uid, dict(state=state, ts=since, unread=0))
                cur["unread"] += int(state == "done")
                if PRIORITY.index(state) < PRIORITY.index(cur["state"]):
                    cur.update(state=state, ts=since)
                elif cur["state"] == state:
                    cur["ts"] = max(cur["ts"], since)
        return result
