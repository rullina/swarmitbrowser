"""Синтетическое обновление Full, резервная копия и откат на Windows x64."""
import argparse
from contextlib import closing
import hashlib
import json
import os
from pathlib import Path
import shutil
import sqlite3
import subprocess
import sys
from tempfile import TemporaryDirectory

from qa_private_desktop import PrivateDesktop

QA = Path(__file__).resolve().parent
sys.path.insert(0, str(QA.parent / "SwarmItBrowser"))
from polka import Profiles
import recovery
import usage

EXE = "SwarmItBrowser.exe"
BROWSERS = {"Chromium": "qa-fixture"}


def require(condition, message):
    if not condition:
        raise AssertionError(message)


def stage(package, destination):
    require(package.drive.upper() == "D:" and not (package / "profiles").exists(),
            "Укажите чистую распакованную сборку Full на D: без каталога profiles")
    destination.mkdir()
    for name in ("_internal", "ui", "desk", "extension", "chatgpt-extension", "Windows"):
        shutil.copytree(package / name, destination / name)
    for name in (EXE, "Backup.cmd", "Restore.cmd"):
        shutil.copy2(package / name, destination / name)
    require((package / "chromium-win64/chrome.exe").is_file(), "В пакете отсутствует Chromium")
    require((destination / "Windows/SwarmDesk.exe").is_file(), "В пакете отсутствует SwarmDesk.exe")
    return destination / EXE


def fixture_environment(work):
    directories = {name: work / name for name in ("LOCALAPPDATA", "APPDATA", "USERPROFILE", "TEMP", "PROGRAMFILES")}
    for folder in directories.values():
        folder.mkdir()
    system = Path(os.environ["SYSTEMROOT"])
    env = {name: str(folder) for name, folder in directories.items()}
    env.update(SYSTEMROOT=str(system), WINDIR=str(system), PATH=str(system / "System32"),
               TMP=env["TEMP"], PROGRAMW6432=env["PROGRAMFILES"],
               SWARMIT_QA_LAUNCH=str(work / "manager-browser.txt"))
    env["PROGRAMFILES(X86)"] = env["PROGRAMFILES"]
    shim = directories["PROGRAMFILES"] / "Chromium/Application/chrome.exe"
    shim.parent.mkdir(parents=True)
    source = work / "qa_browser.cs"
    source.write_text(r'''using System;
using System.IO;
using System.Net;
using System.Text;
public static class BrowserFixture {
    public static void Main(string[] args) {
        string marker = Environment.GetEnvironmentVariable("SWARMIT_QA_LAUNCH");
        foreach (string arg in args) {
            if (arg.StartsWith("--user-data-dir=", StringComparison.Ordinal)) {
                File.WriteAllText(marker, arg.Substring(16));
            }
            if (arg.StartsWith("--app=", StringComparison.Ordinal)) {
                var address = new Uri(arg.Substring(6));
                if (address.Scheme != "http" || address.Host != "127.0.0.1") return;
                string origin = address.GetLeftPart(UriPartial.Authority);
                using (var client = new WebClient()) {
                    client.Proxy = null;
                    client.Encoding = Encoding.UTF8;
                    client.Headers["Content-Type"] = "application/json";
                    client.Headers["Origin"] = origin;
                    client.Headers["X-Polka"] = address.Fragment.Substring(1);
                    File.WriteAllText(marker + ".json", client.UploadString(origin + "/local", "{\"action\":\"list\"}"));
                }
            }
        }
    }
}
''', encoding="ascii")
    compiler = system / "Microsoft.NET/Framework64/v4.0.30319/csc.exe"
    subprocess.run([str(compiler), "/nologo", "/target:winexe", f"/out:{shim}", str(source)],
                   check=True, env=env, timeout=30, creationflags=subprocess.CREATE_NO_WINDOW)
    return env


def add(store, name, port, **options):
    return store.perform(dict(action="create", name=name, engine="Chromium", tags=["qa"],
                              proxy=f"http://127.0.0.1:{port}", home="https://qa.invalid/", **options))["id"]


def database_rows(root):
    uri = (root / "profiles.sqlite3").as_uri() + "?mode=ro"
    with closing(sqlite3.connect(uri, uri=True)) as db:
        require(db.execute("PRAGMA quick_check").fetchall() == [("ok",)], "Нарушена целостность базы")
        return dict((uid, values) for uid, *values in db.execute(
            "SELECT id,name,engine,proxy,home,tags,github_workspace,pid FROM profiles"))


def manager(desktop, app, env, root, expected_ids):
    marker = Path(env["SWARMIT_QA_LAUNCH"])
    response = marker.with_suffix(".txt.json")
    marker.unlink(missing_ok=True)
    response.unlink(missing_ok=True)
    desktop.run(app, env)
    require(marker.is_file() and Path(marker.read_text(encoding="utf8")) == root / "panel",
            "Менеджер не передал тестовому браузеру ожидаемую папку панели")
    require(response.is_file(), "Менеджер не вернул список синтетических профилей")
    listing = json.loads(response.read_text(encoding="utf8"))
    require(Path(listing["location"]) == root and {profile["id"] for profile in listing["profiles"]} == expected_ids,
            "Менеджер вернул профили другого хранилища")
    require(listing["compact"] and not listing["chatgpt"], "Менеджер не применил сохранённые настройки")


def state(store, uid):
    with store.tx(write=False) as db:
        return tuple(db.execute("SELECT binding,origin FROM readings WHERE uid=?", (uid,)).fetchone())


def verify(root, rows, pair, bindings, markers):
    require(database_rows(root) == rows, "Изменились ID, настройки или связь с шаблоном")
    store = Profiles(root, BROWSERS)
    settings = store.listing()
    require(settings["compact"] and not settings["chatgpt"], "Изменились переключатели менеджера")
    for uid, (code, origin) in zip(pair, bindings):
        require(state(store, uid) == (code, origin), "Изменилась привязка расширения")
        require(usage.handle_profile(store, {"binding": code}, origin)["name"] == rows[uid][0],
                "Расширение определило другой профиль")
    for index, (code, _) in enumerate(bindings):
        try:
            usage.handle_profile(store, {"binding": code}, bindings[1-index][1])
        except ValueError:
            continue
        raise AssertionError("Привязка принята от расширения соседнего профиля")
    for path, contents in markers.items():
        require((root / path).read_text(encoding="utf8") == contents, f"Изменился тестовый файл {path}")


def check(work, previous, candidate):
    old = stage(previous, work / "previous")
    new = stage(candidate, work / "candidate")
    for app in (old, new):
        with app.open("rb") as stream:
            print(f"{app.parent.name} EXE SHA-256 {hashlib.file_digest(stream, 'sha256').hexdigest()}", flush=True)
    env = fixture_environment(work)
    root = Path(env["LOCALAPPDATA"]) / "SwarmItBrowser/profiles"
    portable = old.parent / "profiles"
    seed = Profiles(portable, BROWSERS)
    template = add(seed, "QA GitHub", 18080, github_template=True)
    first = add(seed, "QA Alpha", 18081, account_template_id=template)
    second = add(seed, "QA Beta", 18082)
    expected_ids = {template, first, second}
    seed.perform({"action": "set_compact", "enabled": True})
    seed.perform({"action": "set_chatgpt", "enabled": False})
    markers = {
        Path("profiles") / first / "qa-state.txt": "alpha",
        Path("profiles") / second / "qa-state.txt": "beta",
        Path("groups/views") / first / "qa-state.txt": "webview-alpha",
        Path("groups/views") / second / "qa-state.txt": "webview-beta",
    }
    for path, contents in markers.items():
        target = portable / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(contents, encoding="utf8")
    original = recovery.inventory(portable)
    conflicting = new.parent / "profiles"
    unrelated = add(Profiles(conflicting, BROWSERS), "QA Unrelated", 18083)
    conflict_hash = recovery.inventory(conflicting)

    with PrivateDesktop() as desktop:
        manager(desktop, old, env, root, expected_ids)
        require(recovery.inventory(portable) == original, "Перенос изменил переносимое хранилище")
        store = Profiles(root, BROWSERS)
        pair = (first, second)
        with store.tx() as db:
            for uid in pair:
                usage.prepare(store, db, uid)
        bindings = tuple(state(store, uid) for uid in pair)
        require(bindings[0][0] != bindings[1][0] and bindings[0][1] != bindings[1][1],
                "Привязки двух профилей совпали")
        rows = database_rows(root)
        require(rows[first][-2] == template and rows[second][-2] == "", "Связь с шаблоном потеряна при переносе")
        verify(root, rows, pair, bindings, markers)
        desktop.run(old, env, "--backup", dialogs=(1,))
        snapshot, = (root.parent / "Backups").iterdir()
        require((snapshot / "integrity.dpapi").is_file(), "Сборка не записала контрольную печать копии")
        print("Перенос из портативной папки и штатная резервная копия прошли", flush=True)

        manager(desktop, new, env, root, expected_ids)
        verify(root, rows, pair, bindings, markers)
        require(unrelated not in database_rows(root) and recovery.inventory(conflicting) == conflict_hash,
                "Обновление объединило хранилища или изменило проигнорированную папку")
        store.perform({"action": "set_compact", "enabled": False})
        added = add(store, "QA After upgrade", 18084)
        marker = next(iter(markers))
        (root / marker).write_text("after upgrade", encoding="utf8")
        print("Новая сборка открыла прежние данные и сохранила раздельные привязки", flush=True)

        desktop.run(new, env, "--restore", snapshot, dialogs=(6, 1))
        overwritten, = root.parent.glob("before-restore-*")
        require(added in database_rows(overwritten) and (overwritten / marker).read_text(encoding="utf8") == "after upgrade",
                "Состояние до восстановления не сохранено")
        manager(desktop, old, env, root, expected_ids)
        verify(root, rows, pair, bindings, markers)
        require(recovery.inventory(portable) == original, "Откат изменил исходное переносимое хранилище")
        print("Штатное восстановление и повторный запуск прежней сборки прошли", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--previous", required=True, type=Path)
    parser.add_argument("--candidate", required=True, type=Path)
    args = parser.parse_args()
    output = QA / "output"
    require(output.drive.upper() == "D:", "Запускайте QA из worktree на D:")
    previous, candidate = args.previous.resolve(), args.candidate.resolve()
    require(previous != candidate, "Укажите разные каталоги прежней и новой сборок")
    output.mkdir(exist_ok=True)
    require(output.resolve().drive.upper() == "D:", "Временное хранилище QA должно быть на D:")
    with TemporaryDirectory(prefix="qa-release-", dir=output) as temp:
        check(Path(temp), previous, candidate)


if __name__ == "__main__":
    main()
