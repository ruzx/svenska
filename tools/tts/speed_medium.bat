@echo off
rem Sets how hard the recording works the PC, also while it is running. See speed.py
set P=%~dp0.venv\Scripts\python.exe
"%P%" "%~dp0speed.py" medium
if not defined NOPAUSE pause
