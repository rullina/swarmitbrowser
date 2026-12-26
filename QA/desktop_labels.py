"""Apply English display text to staged desktop templates, never to profile data."""
from html import escape, unescape
from html.parser import HTMLParser
import json
from pathlib import Path
import re

CATALOG = json.loads(Path(__file__).with_name("desktop_labels.json").read_text(encoding="utf-8"))
CYRILLIC = re.compile(r"[\u0400-\u052f]")
DISPLAY = re.compile(r'(?P<key>\s(?:title|aria-label|placeholder)=")(?P<value>[^"]*)"')


class Labels(HTMLParser):
    """Edit only known display slots. Preserve markup, values, IDs and event keys."""

    def __init__(self, source):
        super().__init__()
        self.source = source
        self.starts = [0] + [m.end() for m in re.finditer("\n", source)]
        self.changes = []
        self.used = set()
        self.feed(source)
        self.close()

    def source_offset(self):
        line, column = self.getpos()
        return self.starts[line - 1] + column

    def translation(self, text):
        if text not in CATALOG:
            raise ValueError(f"Missing English label at {self.getpos()}")
        self.used.add(text)
        return CATALOG[text]

    def handle_starttag(self, tag, attrs):
        raw = self.get_starttag_text()
        if tag == "html":
            if raw != '<html lang="ru">':
                raise ValueError("Check the desktop template language")
            self.changes.append((self.source_offset(), self.source_offset() + len(raw), '<html lang="en">'))
            return
        for match in DISPLAY.finditer(raw):
            value = unescape(match["value"])
            if CYRILLIC.search(value):
                start = self.source_offset() + match.start("value")
                self.changes.append((start, start + len(match["value"]), escape(self.translation(value))))

    def handle_data(self, data):
        if not CYRILLIC.search(data):
            return
        # HTMLParser decodes entities. Count characters in the original HTML.
        start = self.source_offset()
        end = self.source.index("<", start)
        raw = self.source[start:end]
        if unescape(raw) != data:
            raise ValueError(f"Unexpected mixed content at {self.getpos()}")
        text = data.strip()
        self.changes.append((start, end, data.replace(text, escape(self.translation(text)))))

    def render(self):
        chunks = []
        offset = 0
        for start, end, value in self.changes:
            chunks.extend((self.source[offset:start], value))
            offset = end
        chunks.append(self.source[offset:])
        return "".join(chunks)


def localize(package, multi):
    pages = ["ui/index.html", "desk/board.html"]
    if not multi:
        pages.append("desk/desk.html")
    parsed = {package / page: Labels((package / page).read_text(encoding="utf-8")) for page in pages}
    manifest = package / "extension/manifest.json"
    addon = json.loads(manifest.read_text(encoding="utf-8"))
    addon["name"] = "SwarmIt · Profile" if multi else "SwarmIt · Limits"
    addon["action"]["default_title"] = "SwarmIt · Profile"
    addon["description"] = ("Profile, sign-in details for the current site and 2FA." if multi else
                            "Chat status, call sign, sign-in details for the current site and ChatGPT 2FA code.")
    for path, page in parsed.items():
        path.write_text(page.render(), encoding="utf-8")
    manifest.write_text(json.dumps(addon, indent=2, ensure_ascii=False), encoding="utf-8")
    return set().union(*(page.used for page in parsed.values()))
