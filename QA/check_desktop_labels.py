"""Exercise the English packaging step with local templates and no user data."""
from html.parser import HTMLParser
import json
from pathlib import Path
import shutil
import sys
from tempfile import TemporaryDirectory
import unittest

from browser_edition import BROWSER, SOURCE
from desktop_labels import CATALOG, CYRILLIC, Labels, localize

sys.path.insert(0, str(SOURCE))
from app_paths import english_labels


class Markup(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.tags = []
        self.labels = []
        self.feed(source)
        self.close()

    def handle_starttag(self, tag, attrs):
        fixed = []
        for key, value in attrs:
            if key in ("placeholder", "title", "aria-label"):
                self.labels.append(value)
            elif (tag, key) != ("html", "lang"):
                fixed.append((key, value))
        self.tags.append((tag, fixed))

    def handle_endtag(self, tag):
        self.tags.append(("/" + tag, []))

    def handle_data(self, data):
        self.labels.append(data)


class DesktopLabels(unittest.TestCase):
    def test_missing_label(self):
        sample = next(iter(CATALOG)) + " [new]"
        with self.assertRaisesRegex(ValueError, "Missing English label"):
            Labels(f"<button>{sample}</button>")

    def test_templates(self):
        for multi, source in ((False, SOURCE), (True, BROWSER)):
            with self.subTest(multi=multi), TemporaryDirectory() as tmp:
                dest = Path(tmp)
                pages = ["desk/board.html", "ui/index.html"]
                if not multi:
                    pages.append("desk/desk.html")
                manifest = "extension/manifest.json"
                self.assertFalse(english_labels(dest))
                for name in pages + [manifest]:
                    (dest / name).parent.mkdir(exist_ok=True)
                    shutil.copyfile(source / name, dest / name)
                self.assertFalse(english_labels(dest))
                used = localize(dest, multi)
                self.assertTrue(english_labels(dest))
                if not multi:
                    self.assertEqual(used, set(CATALOG))
                for name in pages:
                    original = Markup((source / name).read_text(encoding="utf-8"))
                    text = (dest / name).read_text(encoding="utf-8")
                    self.assertIn('<html lang="en">', text)
                    translated = Markup(text)
                    self.assertEqual(original.tags, translated.tags)
                    self.assertEqual(len(original.labels), len(translated.labels))
                    for old, new in zip(original.labels, translated.labels):
                        self.assertNotRegex(new, CYRILLIC)
                        self.assertEqual(new.strip(), CATALOG.get(old.strip(), old.strip()))
                    if multi:
                        self.assertNotIn("Codex", text)
                original = json.loads((source / manifest).read_text(encoding="utf-8"))
                translated = json.loads((dest / manifest).read_text(encoding="utf-8"))
                for key in ("name", "description"):
                    original[key] = translated[key]
                original["action"]["default_title"] = translated["action"]["default_title"]
                self.assertEqual(original, translated)


if __name__ == "__main__":
    unittest.main()
