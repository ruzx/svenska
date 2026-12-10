@echo off
rem Step 4: regenerate the clips that 3_verify_audio.bat flagged (tries other seeds/speeds, keeps the best).
call "%~dp0_setup.bat" || exit /b 1
"%~dp0.venv\Scripts\python.exe" "%~dp0make_audio.py" --redo-flagged
pause
