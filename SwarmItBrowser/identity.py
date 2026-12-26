"""Per-profile visual identity: colors, fun mascots, Chrome theme sync, and PNG generation."""
from __future__ import annotations

import characters
import json
from functools import lru_cache
import random
import re
import secrets
import struct
import zlib
from pathlib import Path

MASCOTS = [dict(id=face, name=label, nickname=nick, emoji="") for nick,label,face in characters.PORTRAITS] + [
    {"id": "axolotl",  "name": "Аксолотль", "emoji": "🦎"},
    {"id": "bunny",    "name": "Зайчик",    "emoji": "🐰"},
    {"id": "capybara", "name": "Капибара",  "emoji": "🦫"},
    {"id": "frog",     "name": "Лягушка",   "emoji": "🐸"},
    {"id": "duck",     "name": "Уточка",    "emoji": "🦆"},
    {"id": "penguin",  "name": "Пингвин",   "emoji": "🐧"},
    {"id": "cat",      "name": "Котик",     "emoji": "🐱"},
    {"id": "fox",      "name": "Лисёнок",   "emoji": "🦊"},
    {"id": "panda",    "name": "Панда",     "emoji": "🐼"},
    {"id": "raccoon",  "name": "Енот",      "emoji": "🦝"},
    {"id": "shiba",    "name": "Сиба",      "emoji": "🐶"},
    {"id": "owl",      "name": "Совушка",   "emoji": "🦉"},
    {"id": "bear",     "name": "Мишка",     "emoji": "🐻"},
    {"id": "octopus",  "name": "Осьминог",  "emoji": "🐙"},
    {"id": "hamster",  "name": "Хомяк",     "emoji": "🐹"},
    {"id": "alpaca",   "name": "Альпака",   "emoji": "🦙"},
]

# 12 vivid yet tasteful profile colors
PALETTE = [
    {"id": "coral",   "hex": "#e85d5d", "bg": "#fdecec", "fg": "#9c2525"},
    {"id": "tangerine","hex": "#ef7c33","bg": "#fef0e6", "fg": "#9d440d"},
    {"id": "amber",   "hex": "#d99b1e", "bg": "#fcf4e0", "fg": "#7e5606"},
    {"id": "emerald", "hex": "#1fa376", "bg": "#e6f7f1", "fg": "#0f6346"},
    {"id": "teal",    "hex": "#1698a5", "bg": "#e5f5f7", "fg": "#0b5c65"},
    {"id": "sky",     "hex": "#2e88e5", "bg": "#e8f2fd", "fg": "#18518f"},
    {"id": "indigo",  "hex": "#5c6bc0", "bg": "#eceef9", "fg": "#313d82"},
    {"id": "violet",  "hex": "#8e59d9", "bg": "#f3ecfc", "fg": "#532b8d"},
    {"id": "pink",    "hex": "#de529b", "bg": "#fcebf4", "fg": "#8f225c"},
    {"id": "rose",    "hex": "#d6456c", "bg": "#fbeaf0", "fg": "#8b1d3b"},
    {"id": "lime",    "hex": "#65a824", "bg": "#eef7e4", "fg": "#3c6811"},
    {"id": "slate",   "hex": "#4e647a", "bg": "#ecf0f3", "fg": "#2c3d4f"},
]

MASCOT_MAP = {m["id"]: m for m in MASCOTS}
PALETTE_BY_HEX = {c["hex"].lower(): c for c in PALETTE}


# A profile's callsign initial is unique, including archived profiles.
# Use it to keep the character's color through portrait edits and group moves.
_CHARACTER_HEX = {
    "С": "#8153c6",  # Seryoga · violet
    "Л": "#d0579b",  # Lizok · pink
    "К": "#bd8a25",  # King Papich · gold
    "Ш": "#53687e",  # Schwab · steel
    "А": "#40816b",  # Ars · eucalyptus
    "Ф": "#bb4652",  # Tyler · carmine
    "П": "#327fc1",  # Pashok · blue
    "Т": "#9a723e",  # Tate · bronze
    "Б": "#6364b4",  # Boss · indigo
    "О": "#4a918e",  # Oxy · smoky turquoise
    "В": "#858e39",  # Vyacheslav · olive
    "Я": "#d86b3e",  # Yarik · tangerine
    "И": "#647484",  # Incognito · slate
    "Н": "#369a78",  # Nix · emerald
    "Э": "#c14430",  # Tony · scarlet
    "Д": "#259dad",  # Jarvis · light turquoise
    "Г": "#c6a32c",  # Guzlik
    "Ж": "#689e47",  # Zhabka
    "М": "#aa7794",  # Murchello
    "Е": "#806952",  # Yenotych
    "З": "#a586cd",  # Zalipych
    "Х": "#b77b52",  # Khrustik
    "У": "#81593c",  # Usach
    "Р": "#ce8346",  # Roflik
    "Й": "#7294ad",  # Yeti
    "Ц": "#a39563",  # Tsukat
    "Ч": "#bc645c",  # Chips
    "Щ": "#c86e86",  # Shcherbet
    "Ю": "#24778c",  # Yunga
    "Ё": "#826b9f",  # Yozhik
    "Ы": "#49679e",  # Ych
    "Ъ": "#a78878",  # Hard Sign + ed
    "Ь": "#537d3d",  # Soft Sign + on
}


def _mix(color: str, base: int, weight: int) -> str:
    rgb = (int(color[i:i + 2], 16) for i in (1, 3, 5))
    return "#" + "".join(f"{(channel * weight + base * (100 - weight)) // 100:02x}" for channel in rgb)


CHARACTER_COLORS = {
    initial: {"hex": color, "bg": _mix(color, 255, 18), "fg": _mix(color, 0, 58)}
    for initial, color in _CHARACTER_HEX.items()
}


def character_color(character: str, fallback: str = "") -> dict:
    return CHARACTER_COLORS.get(characters.slot(character).upper()) or color_info(fallback)


def mascot_info(mascot_id: str) -> dict:
    return MASCOT_MAP.get(mascot_id) or MASCOTS[0]


def color_info(color_hex: str) -> dict:
    if not color_hex:
        return PALETTE[0]
    found = PALETTE_BY_HEX.get(color_hex.lower())
    if found:
        return found
    if re.fullmatch(r"#[0-9a-fA-F]{6}", color_hex):
        return {"id": "custom", "hex": color_hex.lower(), "bg": "#f3f4f6", "fg": color_hex.lower()}
    return PALETTE[0]


def pick_random(used_colors=None, used_mascots=None, rng=None) -> tuple[str, str]:
    rng = rng or random.SystemRandom()
    used_colors = set(c.lower() for c in (used_colors or ()))
    used_mascots = set(used_mascots or ())
    free_colors = [c["hex"] for c in PALETTE if c["hex"].lower() not in used_colors]
    free_mascots = [m["id"] for m in MASCOTS if m["id"] not in used_mascots]
    color = rng.choice(free_colors or [c["hex"] for c in PALETTE])
    mascot = rng.choice(free_mascots or [m["id"] for m in MASCOTS])
    return color, mascot


def hex_to_chrome_argb(color_hex: str) -> int:
    """Convert #RRGGBB to signed 32-bit ARGB int used by Chromium Preferences/Local State."""
    c = color_info(color_hex)["hex"].lstrip("#")
    val = (0xFF << 24) | int(c, 16)
    return val - 0x100000000 if val >= 0x80000000 else val


def _read_json(path: Path) -> dict:
    if path.is_symlink() or path.parent.is_symlink():
        raise OSError("Проверьте папку профиля.")
    try:
        data = json.loads(path.read_text("utf-8-sig"))
    except FileNotFoundError:
        return {}
    except (ValueError, RecursionError) as exc:
        raise OSError(f"Не удалось прочитать {path.name}.") from exc
    if not isinstance(data, dict):
        raise OSError(f"Некорректный формат {path.name}.")
    return data


def _write_json_atomic(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.parent / (f".{path.name}.{secrets.token_hex(6)}.tmp")
    try:
        tmp.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        tmp.replace(path)
    finally:
        if tmp.exists():
            try:
                tmp.unlink()
            except OSError:
                pass


def apply_chrome_identity(folder: Path, number: int, name: str, color_hex: str, mascot_id: str, initial: str = "") -> None:
    """Write native Chrome profile color & label into Local State and Default/Preferences."""
    if not folder.is_dir():
        return
    m = mascot_info(mascot_id)
    argb = hex_to_chrome_argb(color_hex)
    short_label = name
    full_label = f"{short_label} {m['emoji']}".rstrip()
    if len(full_label) > 64:
        full_label = full_label[:64]

    # 1. Default/Preferences — controls tab strip/frame theme color and in-profile name
    prefs_path = folder / "Default" / "Preferences"
    state_path = folder / "Local State"
    # Check both before modifying either. A failed read is never an empty profile.
    if any((folder / lock).exists() or (folder / lock).is_symlink()
           for lock in ("SingletonLock", "SingletonSocket")):
        raise OSError("Папка профиля занята.")
    state = _read_json(state_path)
    prefs = _read_json(prefs_path)
    prof = prefs.setdefault("profile", {})
    if isinstance(prof, dict):
        prof["name"] = full_label
        prof["using_default_name"] = False
    browser = prefs.setdefault("browser", {})
    if isinstance(browser, dict):
        theme = browser.setdefault("theme", {})
        if isinstance(theme, dict):
            theme["user_color2"] = argb
            theme["color_variant2"] = 1  # TONAL_SPOT
            theme["color_scheme2"] = 1   # LIGHT
    autogen = prefs.setdefault("autogenerated", {})
    if isinstance(autogen, dict):
        theme = autogen.setdefault("theme", {})
        if isinstance(theme, dict):
            theme["color"] = argb

    # 2. Local State — controls profile chip name and avatar ring color
    s_prof = state.setdefault("profile", {})
    if isinstance(s_prof, dict):
        cache = s_prof.setdefault("info_cache", {})
        if isinstance(cache, dict):
            default = cache.setdefault("Default", {})
            if isinstance(default, dict):
                default["name"] = full_label
                default["shortcut_name"] = short_label[:64]
                default["is_using_default_name"] = False
                default["default_avatar_fill_color"] = argb
                default["profile_highlight_color"] = argb
                default["profile_color_seed"] = argb
                default["profile_color_seed_set"] = True
    _write_json_atomic(prefs_path, prefs)
    _write_json_atomic(state_path, state)


@lru_cache(maxsize=64)
def make_badge_png(color_hex: str, size: int = 128) -> bytes:
    """Generate a crisp rounded-square colored badge PNG using Python stdlib only."""
    hx = color_info(color_hex)["hex"].lstrip("#")
    r, g, b = int(hx[0:2], 16), int(hx[2:4], 16), int(hx[4:6], 16)
    rad = size * 0.24
    cx = cy = (size - 1) / 2.0
    half = size / 2.0
    inner_r = size * 0.19

    raw = bytearray()
    for y in range(size):
        raw.append(0)  # filter type 0
        for x in range(size):
            # Signed distance to rounded box
            dx = max(abs(x - cx) - (half - rad - 1), 0.0)
            dy = max(abs(y - cy) - (half - rad - 1), 0.0)
            dist = (dx * dx + dy * dy) ** 0.5 - rad
            if dist > 0.7:
                raw.extend((0, 0, 0, 0))
                continue
            alpha = 255 if dist < -0.7 else int(max(0.0, min(1.0, (0.7 - dist) / 1.4)) * 255)
            # Subtle white center dot (gives instant visual contrast on Chrome toolbar)
            cd = ((x - cx) ** 2 + (y - cy) ** 2) ** 0.5
            if cd < inner_r - 0.6:
                raw.extend((255, 255, 255, alpha))
            elif cd < inner_r + 0.6:
                t = (cd - (inner_r - 0.6)) / 1.2
                raw.extend((
                    int(255 * (1 - t) + r * t),
                    int(255 * (1 - t) + g * t),
                    int(255 * (1 - t) + b * t),
                    alpha,
                ))
            else:
                raw.extend((r, g, b, alpha))

    def chunk(ctype: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + ctype + data + struct.pack(">I", zlib.crc32(ctype + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 6)) + chunk(b"IEND", b"")
