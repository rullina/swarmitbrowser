@echo off
setlocal
cd /d "%~dp0"
if not exist "ui\index.html" goto missing
if not exist "rooms.py" goto missing
where py >nul 2>&1
if not errorlevel 1 (
  py -3 -c "import sys;sys.exit(int(sys.version_info < (3,10)))" >nul 2>&1
  if not errorlevel 1 (
    start "SwarmIt Browser" /min py -3 "%~dp0rooms.py"
    exit /b 0
  )
)
where python >nul 2>&1
if not errorlevel 1 (
  python -c "import sys;sys.exit(int(sys.version_info < (3,10)))" >nul 2>&1
  if not errorlevel 1 (
    start "SwarmIt Browser" /min python "%~dp0rooms.py"
    exit /b 0
  )
)
echo Python 3.10 or later is required.
echo Install Python from https://www.python.org/downloads/windows/
echo Then run Start-Groups.cmd again.
pause
exit /b 1
:missing
echo Please extract the entire ZIP file before starting SwarmIt Browser.
pause
exit /b 1
