"""Build the native host in an isolated folder. No profile data is needed."""
import os
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import rooms
from app_paths import APP_DIR


class HostBuild(unittest.TestCase):
    def setUp(self):
        temporary = TemporaryDirectory(prefix='build ✓ & test ')
        self.addCleanup(temporary.cleanup)
        self.folder = Path(temporary.name) / 'Windows'
        shutil.copytree(APP_DIR / 'Windows', self.folder, ignore=shutil.ignore_patterns('*.exe'))
        icons = self.folder.parent / 'ui'
        icons.mkdir()
        shutil.copyfile(APP_DIR / 'ui' / 'taskbar.ico', icons / 'taskbar.ico')
        self.app = self.folder / 'SwarmDesk.exe'

    def build(self):
        return rooms.ensure_host(self.folder, RuntimeError)

    @patch.dict(os.environ, {'SystemRoot': r'C:\Windows'})
    @patch('rooms.subprocess.run')
    def test_first_build_reuse_and_update(self, run):
        run.side_effect = lambda *args, **kw: self.app.touch()
        self.assertEqual(self.build(), self.app)
        self.assertEqual(run.call_args.args[0][1:], ['/d', '/c', r'.\Build.cmd'])
        self.assertEqual(run.call_args.kwargs['cwd'], self.folder)
        self.assertTrue(run.call_args.kwargs['check'])
        self.assertEqual(self.build(), self.app)
        self.assertEqual(run.call_count, 1)
        os.utime(self.app, (1, 1))
        self.build()
        self.assertEqual(run.call_count, 2)

    @patch.dict(os.environ, {'SystemRoot': r'C:\Windows'})
    @patch('rooms.subprocess.run')
    def test_build_failure_does_not_launch_an_old_host(self, run):
        self.app.touch()
        os.utime(self.app, (1, 1))
        run.side_effect = subprocess.CalledProcessError(1, 'Build.cmd')
        with self.assertRaisesRegex(RuntimeError, 'Build.cmd'):
            self.build()

    @patch('rooms.subprocess.run')
    def test_missing_dependency(self, run):
        (self.folder / 'WebView2Loader.dll').unlink()
        with self.assertRaisesRegex(RuntimeError, 'Windows'):
            self.build()
        run.assert_not_called()

    @unittest.skipUnless(os.name == 'nt', 'Windows .NET Framework compiler required')
    def test_real_build_from_source(self):
        self.assertEqual(self.build().read_bytes()[:2], b'MZ')
