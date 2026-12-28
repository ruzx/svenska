@echo off
rem Records what is still missing, checks and tests everything and says if svenska is ready to push. Works in the background.
rem Double-click it again after a restart of the PC; it goes on where it stopped. See finish.py
if not exist "%~dp0.venv\Scripts\python.exe" call "%~dp0_setup.bat" || exit /b 1
"%~dp0.venv\Scripts\python.exe" "%~dp0finish.py" --start
echo.
if not defined NOPAUSE pause
