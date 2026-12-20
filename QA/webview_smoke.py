"""Build a separate test executable and open two Windows forms with disposable data."""
import os
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory


def main():
    if os.name != "nt":
        raise SystemExit("Requires Windows x64 with .NET Framework 4.8 and WebView2 Runtime.")
    qa = Path(__file__).resolve().parent
    src = qa.parent / "SwarmItBrowser" / "Windows"
    compiler = Path(os.environ["SystemRoot"]) / "Microsoft.NET/Framework64/v4.0.30319/csc.exe"
    with TemporaryDirectory(prefix="SwarmIt-WebView2-") as folder:
        work = Path(folder)
        app = work / "PaneSmoke.exe"
        for name in ("Microsoft.Web.WebView2.Core.dll", "Microsoft.Web.WebView2.WinForms.dll",
                     "WebView2Loader.dll"):
            shutil.copyfile(src / name, work / name)
        shutil.copyfile(src / "SwarmDesk.exe.config", work / "PaneSmoke.exe.config")
        subprocess.run([
            str(compiler), "/nologo", "/codepage:65001", "/target:exe", "/platform:x64",
            "/main:SwarmIt.PaneSmoke", "/out:" + app.name,
            "/win32manifest:" + str(src / "SwarmDesk.exe.manifest"),
            "/r:System.Drawing.dll,System.Windows.Forms.dll,System.Web.Extensions.dll,System.Web.dll",
            "/r:Microsoft.Web.WebView2.Core.dll,Microsoft.Web.WebView2.WinForms.dll",
            str(src / "SwarmDesk.cs"), str(qa / "PaneSmoke.cs")
        ], cwd=work, timeout=60, check=True)
        subprocess.run([str(app)], cwd=work, timeout=90, check=True)


if __name__ == "__main__":
    main()
