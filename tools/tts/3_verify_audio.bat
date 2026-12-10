@echo off
rem Step 3: check every clip - frame analysis (leading "uh", too short/long, clipping, long pauses)
rem and speech recognition (faster-whisper, Swedish) for all sentences. Opens tools\tts\report.html.
call "%~dp0_setup.bat" || exit /b 1
"%~dp0.venv\Scripts\python.exe" -c "import faster_whisper" >nul 2>nul || "%~dp0.venv\Scripts\python.exe" -m pip install faster-whisper
set MODEL=small
set /p MODEL=Speech-recognition model? (tiny/base/small/medium, none) [small]: 
if /i "%MODEL%"=="none" set MODEL=
"%~dp0.venv\Scripts\python.exe" "%~dp0make_audio.py" --verify --whisper "%MODEL%"
pause
