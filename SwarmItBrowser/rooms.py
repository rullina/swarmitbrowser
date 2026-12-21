"""Launch the Windows WebView2 workspace with isolated profile sessions."""
from __future__ import annotations

import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
import sqlite3

from app_paths import APP_DIR
from characters import FILES, PORTRAITS
from identity import character_color


def ensure_host(folder: Path, error) -> Path:
    """Build the Windows host from a source checkout, including after git pull."""
    app = folder / 'SwarmDesk.exe'
    if getattr(sys, 'frozen', False):
        if not app.is_file():
            raise error('Распакуйте архив SwarmIt целиком. Не хватает Windows\\SwarmDesk.exe.')
        return app
    inputs = [folder / name for name in (
        'Build.cmd', 'SwarmDesk.cs', 'SwarmDesk.exe.manifest',
        'Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.WinForms.dll',
    )]
    inputs.append(folder.parent / 'ui' / 'taskbar.ico')
    if not all(p.is_file() for p in [*inputs, folder / 'WebView2Loader.dll', folder / 'SwarmDesk.exe.config']):
        raise error('Распакуйте папку Windows целиком.')
    if app.is_file() and app.stat().st_mtime_ns >= max(p.stat().st_mtime_ns for p in inputs):
        return app
    try:
        # Pass the directory via cwd so that its name never becomes a shell command.
        cmd = Path(os.environ['SystemRoot']) / 'System32' / 'cmd.exe'
        subprocess.run([str(cmd), '/d', '/c', r'.\Build.cmd'], cwd=folder,
                       check=True, timeout=60, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
    except (OSError, subprocess.SubprocessError) as exc:
        raise error('Не удалось собрать SwarmDesk. Закройте группы, проверьте .NET Framework 4.8 '
                    'и права на запись. Для диагностики запустите Windows\\Build.cmd.') from exc
    if not app.is_file():
        raise error('После сборки отсутствует Windows\\SwarmDesk.exe.')
    return app


def snapshot(store, validate_proxy):
    result = []
    labels = {key: label for _, label, key in PORTRAITS}
    with store.tx(write=False) as c:
        for r in c.execute("""SELECT id,name,number,character,mascot,proxy,color FROM profiles
                              WHERE archived=0 ORDER BY number"""):
            if not re.fullmatch('[0-9a-f]{32}',r['id']):
                continue
            face = r['mascot']
            color = character_color(r['character'], r['color'])
            result.append(dict(id=r['id'], name=r['name'], character=r['character'],
                               portrait=face if face in FILES else '', label=labels.get(face,''),
                               proxy=validate_proxy(r['proxy']), color=color['hex'], color_bg=color['bg']))
    return result


def launch(store, error, validate_proxy, *, browser_channel=None):
    if os.name != 'nt':
        raise error('Доска и группы WebView2 доступны на Windows x64.')
    app = ensure_host(APP_DIR / 'Windows', error)
    folder = store.root / 'groups'
    if folder.is_symlink() or folder.resolve()!=store.root.resolve()/'groups':
        raise error('Проверьте папку групп.')
    folder.mkdir(exist_ok=True,mode=0o700)
    env = {**os.environ, 'SWARMIT_GROUPS_ROOT':str(folder.resolve())}
    if browser_channel:
        # The board shell also hosts the remote Atlas iframe. Give it a
        # fixed route for its lifetime, independent of tab focus.
        with store.tx(write=False) as c:
            first = c.execute("SELECT proxy FROM profiles WHERE archived=0 ORDER BY number LIMIT 1").fetchone()
            if not first:
                raise error('Сначала создайте хотя бы один профиль.')
            env["SWARMIT_ATLAS_PROXY"] = store.book.route(c, first["proxy"])
        url, key = browser_channel
        env.update(SWARMIT_DESK_URL=url, SWARMIT_DESK_KEY=key)
        return subprocess.Popen([str(app), '--browser'], cwd=str(app.parent), shell=False, env=env)
    profiles = snapshot(store,validate_proxy)
    if not profiles:
        raise error('Сначала создайте хотя бы один профиль.')
    with store.tx(write=False) as c:
        for profile in profiles:
            profile['proxy'] = store.book.route(c, profile['proxy'])
    env["SWARMIT_ATLAS_PROXY"] = profiles[0]["proxy"]
    temp = folder / (secrets.token_hex(8)+'.tmp')
    try:
        temp.write_text(json.dumps(profiles,ensure_ascii=False),encoding='utf-8')
        temp.replace(folder/'profiles.json')
    finally:
        temp.unlink(missing_ok=True)
    return subprocess.Popen([str(app)],cwd=str(app.parent),shell=False,env=env)


if __name__ == '__main__':
    from polka import Profiles, data_root, installed, Problem, show_error, proxy_address
    try:
        store=Profiles(data_root(), installed())
        if not snapshot(store,proxy_address):
            subprocess.Popen([sys.executable,str(APP_DIR/'polka.py')],cwd=str(APP_DIR))
        else:
            process = launch(store,Problem,proxy_address)
            if store.book.relays.servers:
                try:
                    process.wait()
                finally:
                    store.book.relays.close()
    except (Problem,OSError,sqlite3.Error) as exc:
        show_error(str(exc))
        sys.exit(1)
