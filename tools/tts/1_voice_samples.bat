@echo off
rem Step 1: listen to the Swedish voices (Piper NST, Piper Lisa, Supertonic-3 M1-M5/F1-F5). Opens a page in your browser.
call "%~dp0_setup.bat" || exit /b 1
"%~dp0.venv\Scripts\python.exe" "%~dp0make_audio.py" --samples
pause
