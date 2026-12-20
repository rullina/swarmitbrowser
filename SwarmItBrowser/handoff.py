"""GitHub Contents API for the single reviewed SWARM IT handoff file."""
import base64
import hashlib
import http.client
import json
import re
from urllib.parse import quote

FILE = ".swarmit/handoff.json"
REPO = r"[A-Za-z0-9_-][A-Za-z0-9_.-]*/[A-Za-z0-9_.-]+"
SHA = r"[a-f0-9]{40}"
MAX_BYTES = 65536


def require(ok, message="Проверьте формат swarmit-handoff/1."):
    if not ok:
        raise ValueError(message)


def unique(pairs):
    result = dict(pairs)
    require(len(result) == len(pairs), "В JSON повторяется поле.")
    return result


def validate(raw):
    """Mirror Docs/handoff.schema.json without dependencies in the Windows package."""
    require(isinstance(raw, bytes) and len(raw) <= MAX_BYTES, "Максимальный размер записи — 64 КиБ.")
    try:
        doc = json.loads(raw.decode("utf-8-sig"), object_pairs_hook=unique)
        json.dumps(doc, ensure_ascii=False).encode("utf-8")
    except (UnicodeError, json.JSONDecodeError, RecursionError):
        raise ValueError("Нужен один файл JSON в UTF-8.") from None

    def text(value):
        return isinstance(value, str) and value.strip()

    def lines(value):
        return isinstance(value, list) and all(text(item) for item in value)

    def matches(pattern, value):
        return isinstance(value, str) and re.fullmatch(pattern, value)

    require(isinstance(doc, dict) and set(doc) == {
        "schema", "role", "stage", "generation", "goal", "constraints", "decisions",
        "tasks", "pendingReview", "lastEvent", "next"})
    require(doc["schema"] == "swarmit-handoff/1" and doc["role"] == "orchestrator")
    require(doc["stage"] in ("draft", "final") and type(doc["generation"]) is int
            and 1 <= doc["generation"] < 2**53, "Проверьте стадию и номер поколения.")
    require(all(text(doc[k]) for k in ("goal", "lastEvent", "next")))
    require(all(lines(doc[k]) for k in ("constraints", "decisions", "pendingReview")))
    require(isinstance(doc["tasks"], list))
    ids = set()
    for task in doc["tasks"]:
        require(isinstance(task, dict) and set(task) == {"id", "owner", "status", "pr", "sha", "checks", "next"})
        require(matches(r"[A-Za-z0-9_-]{1,40}", task["id"]) and task["id"] not in ids,
                "Нужны уникальные идентификаторы задач.")
        ids.add(task["id"])
        require(task["status"] in ("queued", "running", "review", "changes", "done", "blocked"))
        require(text(task["owner"]) and text(task["next"]) and lines(task["checks"]))
        require(matches(SHA, task["sha"]) and matches(
            rf"https://github[.]com/{REPO}/(pull|issues)/[1-9][0-9]*", task["pr"]),
            "Укажите полный SHA кода и ссылку на PR или Issue для каждой задачи.")
    return doc


def api(path, token, body=None, allow_missing=False):
    # Fixed origin, no redirect handling, no error bodies or credentials in diagnostics.
    conn = http.client.HTTPSConnection("api.github.com", timeout=10)
    headers = {"Accept": "application/vnd.github+json", "User-Agent": "SwarmIt-Desktop"}
    if token:
        headers["Authorization"] = "Bearer " + token
    try:
        if body is None:
            conn.request("GET", path, headers=headers)
        else:
            headers["Content-Type"] = "application/json"
            conn.request("PUT", path, json.dumps(body).encode(), headers)
        response = conn.getresponse()
        if allow_missing and response.status == 404:
            return None
        if response.status in (409, 422):
            raise ValueError("Файл или ветка изменились. Сверьте GitHub перед новой записью.")
        require(response.status in (200, 201),
                f"GitHub HTTP {response.status}. Проверьте адрес, ветку и доступ к содержимому.")
        raw = response.read(256 * 1024 + 1)
        require(len(raw) <= 256 * 1024, "Слишком большой ответ GitHub.")
        data = json.loads(raw)
        require(isinstance(data, dict))
        return data
    except (http.client.HTTPException, OSError, json.JSONDecodeError, UnicodeError):
        raise ValueError("Нет подтверждения GitHub. Сверьте файл в ветке перед повтором.") from None
    finally:
        conn.close()


def fetch(repo, ref, token, allow_missing=False):
    entry = api(f"/repos/{repo}/contents/{FILE}?ref={quote(ref, safe='')}", token, allow_missing=allow_missing)
    if entry is None:
        return None, None
    require(entry.get("type") == "file" and entry.get("path") == FILE and entry.get("encoding") == "base64"
            and isinstance(entry.get("content"), str) and not entry.get("target"))
    raw = base64.b64decode("".join(entry["content"].split()), validate=True)
    blob = hashlib.sha1(f"blob {len(raw)}\0".encode() + raw, usedforsecurity=False).hexdigest()
    require(entry.get("sha") == blob, "GitHub вернул другое содержимое файла.")
    return validate(raw), blob


def handoff(data):
    token = data.get("token") or ""
    require(isinstance(token, str) and re.fullmatch(r"[A-Za-z0-9_]{0,512}", token), "Проверьте токен GitHub.")
    require(data.get("action") in ("handoff_read", "handoff_write"))
    write = data["action"] == "handoff_write"
    if write:
        repo, branch, text = data.get("repo"), data.get("branch"), data.get("text")
        require(isinstance(repo, str) and re.fullmatch(REPO, repo) and isinstance(text, str) and token,
                "Укажите OWNER/REPO, JSON и токен с правом записи Contents.")
        require(isinstance(branch, str) and re.fullmatch(r"[a-zA-Z0-9_][a-zA-Z0-9_./-]{0,199}", branch)
                and ".." not in branch and not any(not p or p.startswith(".") or p.endswith((".", ".lock"))
                                                  for p in branch.split("/")), "Проверьте имя рабочей ветки.")
    else:
        url = data.get("url")
        match = isinstance(url, str) and re.fullmatch(
            rf"https://github[.]com/({REPO})/blob/({SHA})/\.swarmit/handoff\.json", url)
        require(match, "Нужна ссылка на GitHub с полным SHA файла передачи.")
        repo, commit = match.groups()
    require(repo.split("/")[1] not in (".", ".."))
    if write:
        raw = text.encode("utf-8")
        doc = validate(raw)
        require(doc["stage"] == data.get("stage"), "Стадия в JSON не совпадает с выбранной.")
        expected = data.get("expectedBlob")
        require(expected is None or isinstance(expected, str) and re.fullmatch(SHA, expected),
                "Сверьте предыдущую запись в GitHub.")
        # Resolve the branch first. An unknown branch must never look like a new project.
        head = api(f"/repos/{repo}/branches/{quote(branch, safe='')}", token).get("commit")
        require(isinstance(head, dict) and isinstance(head.get("sha"), str) and re.fullmatch(SHA, head["sha"]))
        previous, blob = fetch(repo, head["sha"], token, allow_missing=True)
        require(expected is None or expected == blob,
                "Запись в GitHub изменилась. Ничего не записано. Сверьте её заново.")
        generation = previous["generation"] + (previous["stage"] == "final") if previous else 1
        require(doc["generation"] == generation, f"Для этой ветки ожидается поколение {generation}.")
        if blob and expected is None:
            # A draft can change without advancing its generation. Review the exact version first.
            return json.dumps(dict(review=previous, blob=blob), ensure_ascii=False)
        body = dict(branch=branch, message=f"SWARM IT handoff {generation} ({doc['stage']})",
                    content=base64.b64encode(raw).decode())
        if expected:
            body["sha"] = expected  # Contents API also guards against changes after the last GET.
        result = api(f"/repos/{repo}/contents/{FILE}", token, body)
        commit = result.get("commit")
        commit = commit.get("sha") if isinstance(commit, dict) else None
        require(isinstance(commit, str) and re.fullmatch(SHA, commit), "Сверьте последний коммит в GitHub.")
        url = f"https://github.com/{repo}/blob/{commit}/{FILE}"
    try:
        saved, _ = fetch(repo, commit, token)
        if write:
            require(saved == doc)
    except ValueError:
        if write:
            raise ValueError(f"Коммит создан. Не повторяйте запись. Проверьте {commit} в GitHub.") from None
        raise
    return json.dumps(dict(url=url, record=saved), ensure_ascii=False)
