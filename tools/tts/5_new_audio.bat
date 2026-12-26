@echo off
rem One double-click after a change in tools\src: builds the exercises, records what is new, checks it and packs it for the site.
rem It needs no help. You may close the window at any time; the next start goes on where it stopped. See tools\ADD-CONTENT.md
call "%~dp0_setup.bat" || exit /b 1
set VPY=%~dp0.venv\Scripts\python.exe
rem sherpa-onnx must be 1.12.30: newer ones refuse this English voice. num2words without docopt, which does not build here.
"%VPY%" -c "import wordfreq, num2words, faster_whisper, supertonic, sherpa_onnx" >nul 2>nul || (
  echo Installing what is missing ^(only once^)...
  "%VPY%" -m pip install --quiet wordfreq faster-whisper "supertonic>=1.3" "sherpa-onnx==1.12.30" || (echo Install failed. Is the internet on? & pause & exit /b 1)
  "%VPY%" -m pip install --quiet --no-deps num2words || (echo Install failed. Is the internet on? & pause & exit /b 1)
)
"%VPY%" "%~dp0new_audio.py" %*
set CODE=%ERRORLEVEL%
echo.
if not defined NOPAUSE pause
exit /b %CODE%
