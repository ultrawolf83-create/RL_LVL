@echo off
REM Opens RL_LVL in your normal browser, guaranteed fresh.
REM
REM Serves through devserver.py, which sends no-cache headers, and appends a
REM changing query string so nothing can hand you an older copy of the app.
REM Leave this window open while you use it; closing it stops the server.

cd /d "%~dp0"

echo.
echo   RL_LVL is starting. Your browser will open on its own.
echo   Keep this window open. Close it to stop the server.
echo.

python devserver.py 8777 open
