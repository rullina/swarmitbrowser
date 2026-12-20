"""Non-destructive smoke checks. Run under the target Windows user in a desktop session."""
import os
import unittest


@unittest.skipUnless(os.name == "nt", "Windows desktop required")
class WindowsIntegration(unittest.TestCase):
    def test_native_dpapi(self):
        import vault
        blob = vault.encrypt_secret("локальная проверка")
        self.assertTrue(blob.startswith(b"D1:"))
        self.assertEqual(vault.decrypt_secret(blob), "локальная проверка")

    def test_inventory(self):
        import win_windows
        with win_windows.Windows() as desktop:
            screens = desktop.inventory()
            self.assertTrue(screens["displays"])
            self.assertIsNotNone(desktop.resolve(screens["displays"][0]["id"], "current"))
            self.assertTrue(desktop.api, "IVirtualDesktopManager is unavailable")

    def test_taskbar_and_handles(self):
        import ctypes
        from ctypes import wintypes
        import taskbar
        self.assertGreaterEqual(taskbar._ole32.CoInitialize(None), 0)
        try:
            tbl = taskbar._create_taskbar()
            self.assertIsNotNone(tbl)
            taskbar._release_taskbar(tbl)
            resources = taskbar._user32.GetGuiResources
            resources.argtypes = wintypes.HANDLE, wintypes.DWORD
            resources.restype = wintypes.DWORD
            def counts():
                return tuple(resources(wintypes.HANDLE(-1), kind) for kind in (0, 1))
            for _ in range(2):
                start = counts()
                for state in list(taskbar.STATE_COLORS) * 50:
                    handle = taskbar._make_dot_hicon(taskbar.STATE_COLORS[state][0])
                    self.assertTrue(handle)
                    self.assertTrue(taskbar._user32.DestroyIcon(handle))
                end = counts()
            for before, after in zip(start, end):
                self.assertLessEqual(after - before, 2)
        finally:
            taskbar._ole32.CoUninitialize()


if __name__ == "__main__":
    unittest.main()
