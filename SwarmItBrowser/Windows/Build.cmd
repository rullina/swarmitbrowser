@echo off
setlocal
set "labels="
if /i "%~1"=="--english-labels" set "labels=/define:ENGLISH_LABELS"
cd /d "%~dp0"
"%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo %labels% /target:winexe /codepage:65001 /platform:x64 /win32manifest:SwarmDesk.exe.manifest /win32icon:..\ui\taskbar.ico /optimize+ /out:SwarmDesk.exe /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.Web.Extensions.dll /r:System.Web.dll /r:Microsoft.Web.WebView2.Core.dll /r:Microsoft.Web.WebView2.WinForms.dll SwarmDesk.cs
exit /b %errorlevel%
