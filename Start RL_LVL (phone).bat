@echo off
REM Serves RL_LVL to your phone over your home Wi-Fi.
REM
REM Prints the address to type into your phone's browser. Both devices must be
REM on the same network. Keep this window open while you use it.
REM
REM This binds every network interface, so anyone else on your Wi-Fi could
REM reach it too. Fine at home; close the window when you are done.

cd /d "%~dp0"

echo.
echo   Type the address below into your phone's browser.
echo   Keep this window open. Close it to stop the server.
echo.

python devserver.py 8777 lan
