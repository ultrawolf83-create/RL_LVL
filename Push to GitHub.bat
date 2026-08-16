@echo off
REM Pushes this project to GitHub.
REM
REM Has to run in a real console window: signing in needs a terminal that can
REM prompt, or Git Credential Manager cannot open its browser sign-in.
REM Double-click this file rather than running the push from a tool.

cd /d "%~dp0"

echo.
echo   Pushing RL_LVL to GitHub...
echo.
echo   A sign-in window should appear. Choose the browser option and
echo   sign in as ultrawolf83-create.
echo.

git push -u origin main

echo.
if %ERRORLEVEL%==0 (
  echo   Done. Next: on GitHub go to Settings then Pages,
  echo   set Source to "Deploy from a branch", branch main, folder / root, and Save.
  echo   About a minute later the app is live at:
  echo.
  echo       https://ultrawolf83-create.github.io/RL_LVL/
) else (
  echo   Push failed - the message above says why.
  echo   A wrong account or a cancelled sign-in are the usual causes.
)
echo.
pause
