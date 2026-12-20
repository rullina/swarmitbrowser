"""Persistent call signs. The picture, profile name and role may change independently."""
from __future__ import annotations

import re
import unicodedata

# Unique callsign, original portrait label and exact local asset stem.
PORTRAITS = (
    ("Серёга","Серёга","01-serega-pirat"), ("Лизок","Лизок","02-lizok-ssk"),
    ("Король Папич","Папич","03-papich"), ("Шваб","Шваб","04-klaus-schwab"),
    ("Арс","Арс","05-arsen-markaryan"), ("Файтер","Тайлер","06-tyler"),
    ("Пашок","Пашок","07-durov"), ("Тейт","Тейт","08-andrew-tate"),
    ("Босс","Босс","09-big-russian-boss"), ("Окси","Окси","10-oxxxymiron"),
    ("Вячеслав","Славик","11-slava-kpss"), ("Ярик","Ярик","12-yarik"),
    ("Инкогнито","Димас","13-dimas"), ("Никс","Никс","14-nix"),
    ("Энтони","Тони · инженер","15-tony"), ("Джарвис","Джарвис","16-jarvis"),
)
CAST = tuple((name, face) for name, _, face in PORTRAITS)
FILES = {face: (("large",) if i>=14 else ("32px","64px","256px"))
         for i, (_, _, face) in enumerate(PORTRAITS)}
RESERVE = (("Гузлик","duck"), ("Жабка","frog"), ("Мурчелло","cat"), ("Енотыч","raccoon"),
           ("Залипыч","bunny"), ("Хрустик","hamster"), ("Усач","bear"), ("Рофлик","fox"),
           ("Йети","panda"), ("Цукат","capybara"), ("Чипс","shiba"), ("Щербет","axolotl"),
           ("Юнга","octopus"), ("Ёжик","owl"), ("Ыч","penguin"), ("Ъед","alpaca"), ("Ьон","frog"))
# Keep importing older, larger collections possible even beyond the Cyrillic alphabet.
EXTRA = "DFGIJL NQRSUVWYZABCEHKMOPTX".replace(" ", "")


def first_free(used, prefer=""):
    """Reserve initials across active and archived profiles alike."""
    free = [(name, face) for name, face in CAST if name[0] not in used]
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


def choose(value, used, error):
    if not value:
        return first_free(used)
    name = unicodedata.normalize("NFC", value.strip())
    if not re.fullmatch(r"[а-яА-ЯёЁa-zA-Z][а-яА-ЯёЁa-zA-Z0-9 -]{0,23}", name):
        raise error("Начните позывной с буквы. Допустимы русские и латинские буквы, цифры, дефис и пробел.")
    name = name[0].upper() + name[1:]
    if name[0] in used:
        raise error(f"Буква «{name[0]}» уже занята. Проверьте также архив.")
    face = next((face for nick, face in CAST if nick[0] == name[0]), first_free(used)[1])
    return name, face


def code(row):
    return str(row["number"]) + row["character"][:1]
