"""Run the real host matcher with simulated observations and optional Chromium shells (--browser)."""
import os
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory


def main():
    qa = Path(__file__).resolve().parent
    src = qa.parent / 'SwarmItBrowser' / 'Windows'
    compiler = (str(Path(os.environ['SystemRoot']) / 'Microsoft.NET/Framework64/v4.0.30319/csc.exe')
                if os.name == 'nt' else 'mcs')
    with TemporaryDirectory(prefix='SwarmIt-Atlas-') as work:
        libs = ['Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.WinForms.dll']
        for name in libs:
            shutil.copyfile(src / name, Path(work) / name)
        subprocess.run([
            compiler, '/nologo', '/codepage:65001', '/target:exe', '/platform:x64',
            '/main:SwarmIt.AtlasChecks', '/out:AtlasChecks.exe',
            '/r:System.Drawing.dll,System.Windows.Forms.dll,System.Web.Extensions.dll,System.Web.dll',
            '/r:' + ','.join(libs), str(src / 'SwarmDesk.cs'), str(qa / 'atlas_match.cs')
        ], cwd=work, check=True, timeout=60)
        command = [str(Path(work) / 'AtlasChecks.exe')]
        if os.name != 'nt':
            command.insert(0, 'mono')
        subprocess.run(command, cwd=work, check=True, timeout=30)
        if '--browser' in sys.argv:
            subprocess.run(['node', str(qa / 'atlas_match.cjs'), *command, '--bridge'],
                           cwd=qa, check=True, timeout=90)


if __name__ == '__main__':
    main()
