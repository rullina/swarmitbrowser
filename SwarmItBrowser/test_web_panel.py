from pathlib import Path
import runpy
import tempfile
import unittest
from unittest.mock import Mock, patch

import navigation as nav

panel_module = runpy.run_path(str(nav.HERE / "board.pyw"))
Board = panel_module["Board"]
MODE_LABEL = {mode: label for label, mode in panel_module["MODES"].items()}


class WebPanel(unittest.TestCase):
    def setUp(self):
        self.panel = Board.__new__(Board)
        self.panel.running = False
        self.panel.rows = {"2": True, "3": True}
        self.panel.paths = {}
        self.panel.notice = Mock()
        self.panel.table = Mock()
        self.panel.table.selection.return_value = ("2",)
        self.panel.refresh = Mock()
        self.panel.launch = Mock()
        self.panel.url = Mock()
        self.panel.url.get.return_value = "https://example.test/статья"
        self.panel.expect = Mock()
        self.panel.expect.get.return_value = ""
        self.panel.read_page = Mock()
        self.panel.read_page.get.return_value = False
        self.panel.read_check = Mock()
        self.panel.mode = Mock()
        self.panel.mode.get.return_value = MODE_LABEL["auto"]
        self.panel.limit = Mock()
        self.panel.limit.get.return_value = "2"

    def test_web_options(self):
        approved_url = "https://example.test/%D1%81%D1%82"
        self.panel.expect.get.return_value = "  -- пример & текст  "
        self.panel.read_page.get.return_value = True
        with patch.object(nav, "approved", return_value=approved_url) as approved:
            for mode, scope, target in (
                ("auto", "all", "all"),
                ("live", "selected", "2"),
                ("probe", "selected", "2"),
                ("research", "all", "all"),
            ):
                with self.subTest(mode=mode):
                    self.panel.running = False
                    self.panel.mode.get.return_value = MODE_LABEL[mode]
                    self.panel.update_read_option(None)
                    self.panel.read_check.state.assert_called_with(
                        ["disabled"] if mode == "research" else ["!disabled"]
                    )
                    self.panel.start(scope)
                    approved.assert_called_with(self.panel.url.get())
                    args = [mode, target, "--limit", "2", "--url", approved_url,
                            "--expect=-- пример & текст"]
                    if mode != "research":
                        args.append("--read")
                    self.panel.launch.assert_called_with(args, True)

    def test_launch_defaults_and_preserves_other_profile_result(self):
        self.panel.paths = {"2": Path("previous-2"), "3": Path("previous-3")}
        url = self.panel.url.get()
        with patch.object(nav, "approved", return_value=url):
            self.panel.start("selected")
        self.panel.launch.assert_called_once_with(
            ["auto", "2", "--limit", "2", "--url", url], True
        )
        self.assertEqual(self.panel.paths, {"3": Path("previous-3")})
        self.panel.table.set.assert_called_once_with("2", "last", "В очереди")

    def test_rejected_address_does_not_expose_error(self):
        with patch.object(nav, "approved", side_effect=ValueError("synthetic private value")):
            self.panel.start("all")
        self.panel.launch.assert_not_called()
        self.panel.refresh.assert_not_called()
        self.assertFalse(self.panel.running)
        self.assertIn("HTTP", self.panel.notice.set.call_args.args[0])
        self.assertNotIn("synthetic private value", self.panel.notice.set.call_args.args[0])

    def test_stdout_only_displays_known_labels_and_summary(self):
        with patch.dict(nav.LABEL, {"synthetic": "синтетическая проверка завершена"}):
            self.panel.show_line(f"№ 2  {nav.LABEL['live']}")
            self.panel.table.set.assert_called_once_with("2", "session", nav.LABEL["live"])
            self.panel.show_line(f"№ 2  {nav.LABEL['synthetic']}")
            self.panel.table.set.assert_called_with("2", "last", nav.LABEL["synthetic"])
        self.panel.table.set.reset_mock()
        for line in ("synthetic private error", "№ 2  synthetic private content", "№ 3  TEXT",
                     f"№ 9  {nav.LABEL['done']}"):
            self.panel.show_line(line)
        self.panel.table.set.assert_not_called()
        self.panel.notice.set.assert_not_called()
        self.panel.show_line("Проверка пройдена для 1 из 2.")
        self.panel.notice.set.assert_called_once_with("Проверка пройдена для 1 из 2.")

    def test_opens_only_results_for_selected_profile_inside_results_root(self):
        with tempfile.TemporaryDirectory(dir=nav.HERE) as directory:
            here = Path(directory)
            text_folder = here / "results" / "2 text"
            research_folder = here / "results" / "3 research"
            outside = here / "results-copy"
            for folder in (text_folder, research_folder, outside):
                folder.mkdir(parents=True)
            file = text_folder / "page.txt"
            file.write_text("Synthetic result", encoding="utf8")

            with patch.object(nav, "HERE", here), patch("os.startfile", create=True) as open_folder:
                self.panel.show_line(f"№ 2  TEXT  {file}")
                self.panel.show_line(f"№ 3  HTTP 200  {research_folder}")
                self.panel.show_line(f"№ 2  TEXT  {outside}")
                self.panel.show_line(f"№ 2  TEXT  {here / 'results' / '..' / 'results-copy'}")
                self.panel.open_result()
                open_folder.assert_called_once_with(str(text_folder.resolve()))
                self.panel.table.selection.return_value = ("3",)
                self.panel.open_result()
                open_folder.assert_called_with(str(research_folder.resolve()))

                self.panel.table.selection.return_value = ("2",)
                file.unlink()
                open_folder.reset_mock()
                self.panel.open_result()
                open_folder.assert_not_called()
                self.panel.notice.set.assert_called_with(
                    "Для выбранного профиля нет сохранённого результата."
                )


if __name__ == "__main__":
    unittest.main()
