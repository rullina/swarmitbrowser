"""Default profile names and independent portrait and palette choices."""
from __future__ import annotations

import unicodedata

# Default profile name and exact local asset stem.
CAST = (
    ("Серёга","01-serega-pirat"), ("Лизок","02-lizok-ssk"),
    ("Папич","03-papich"), ("Шваб","04-klaus-schwab"),
    ("Арс","05-arsen-markaryan"), ("Тайлер","06-tyler"),
    ("Пашок","07-durov"), ("Тейт","08-andrew-tate"),
    ("Босс","09-big-russian-boss"), ("Окси","10-oxxxymiron"),
    ("Вячеслав","11-slava-kpss"), ("Ярик","12-yarik"),
    ("Инкогнито","13-dimas"), ("Никс","14-nix"),
    ("Тони","15-tony"), ("Джарвис","16-jarvis"),
)
FILES = {face: (("large",) if i>=14 else ("32px","64px","256px"))
         for i, (_, face) in enumerate(CAST)}
RESERVE = (("Гузлик","duck"), ("Жабка","frog"), ("Мурчелло","cat"), ("Енотыч","raccoon"),
           ("Залипыч","bunny"), ("Хрустик","hamster"), ("Усач","bear"), ("Рофлик","fox"),
           ("Йети","panda"), ("Цукат","capybara"), ("Чипс","shiba"), ("Щербет","axolotl"),
           ("Юнга","octopus"), ("Ёжик","owl"), ("Ыч","penguin"), ("Ъед","alpaca"), ("Ьон","frog"))
# Keep importing older, larger collections possible even beyond the Cyrillic alphabet.
EXTRA = "DFGIJL NQRSUVWYZABCEHKMOPTX".replace(" ", "")


def first_free(used, prefer=""):
    """Reserve palette slots across active and archived profiles alike."""
    free = [(name, face) for name, face in CAST if slot(name) not in used]
    if free:
        return next((pair for pair in free if pair[1] == prefer), free[0])
    for name, face in RESERVE:
        if name[0] not in used:
            return name, face
    for letter in EXTRA:
        if letter not in used:
            return letter + "-бот", "alpaca"
    for i in range(0x410, 0x3000):
        letter = chr(i)
        if unicodedata.category(letter) == "Lu" and letter not in used:
            return letter + "-бот", "alpaca"
    raise ValueError("Нет свободных букв.")


def slot(name):
    # Stable palette slots for presets with shared initials.
    return {"Папич": "К", "Тайлер": "Ф", "Тони": "Э"}.get(name, name[:1])


def profile_name(name, taken):
    base = name[:64]
    candidate = base
    suffix = 1
    while candidate.casefold() in taken:
        suffix += 1
        ending = f" {suffix}"
        candidate = base[:64-len(ending)] + ending
    return candidate


def code(row):
    return str(row["number"]) + row["name"][:1]
