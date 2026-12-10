@echo off
rem Step 2: generate all clips (about 4,000: sentences, text sentences, words, sound pairs). Existing files are kept.
call "%~dp0_setup.bat" || exit /b 1
set ENGINE=piper
set /p ENGINE=Engine? (piper / supertonic) [piper]: 
set VOICE=
if /i "%ENGINE%"=="piper" set VOICE=sv_SE-nst-medium
if /i "%ENGINE%"=="supertonic" set VOICE=F1
set /p VOICE=Voice? (piper: sv_SE-nst-medium / sv_SE-lisa-medium; supertonic: M1-M5, F1-F5) [%VOICE%]: 
set SPEED=1.0
set /p SPEED=Speed? (0.9 = a little slower) [1.0]: 
set FORCE=
set /p F=Replace clips that already exist? (y/n) [n]: 
if /i "%F%"=="y" set FORCE=--force
"%~dp0.venv\Scripts\python.exe" "%~dp0make_audio.py" --engine %ENGINE% --voice %VOICE% --speed %SPEED% %FORCE%
echo.
echo Next: 3_verify_audio.bat checks every clip. Then commit audio\ and data\ and push.
pause
