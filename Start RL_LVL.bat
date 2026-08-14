@echo off
REM Fallback launcher. Use this only if double-clicking index.html does not
REM keep your progress between sessions.
cd /d "%~dp0"
start "" http://localhost:8777/
python -m http.server 8777
