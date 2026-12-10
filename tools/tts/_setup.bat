@echo off
rem Shared setup: private Python environment in tools\tts\.venv with Piper, Supertonic and the audio tools.
chcp 65001 >nul
cd /d "%~dp0"
set VENV=%~dp0.venv
set VPY=%VENV%\Scripts\python.exe
if exist "%VPY%" "%VPY%" -c "import piper, soundfile, numpy, imageio_ffmpeg" >nul 2>nul && exit /b 0
if exist "%VENV%" rmdir /s /q "%VENV%"
rem onnxruntime (used by Piper and Supertonic) exists only for 64-bit Python 3.10-3.13
set PY=
for %%V in (3.12 3.11 3.13 3.10) do (
  if not defined PY py -%%V -c "import struct,sys; sys.exit(struct.calcsize('P')!=8)" >nul 2>nul && set PY=py -%%V
)
if not defined PY (
  python -c "import struct,sys; sys.exit(not (struct.calcsize('P')==8 and (3,10)<=sys.version_info[:2]<=(3,13)))" >nul 2>nul && set PY=python
)
if not defined PY (
  echo.
  echo Need 64-bit Python 3.10 - 3.13. Install Python 3.12 from https://www.python.org/downloads/
  echo   ^("Windows installer 64-bit", tick "Add python.exe to PATH"^) and run this again.
  py --list 2>nul
  pause & exit /b 1
)
echo Using: %PY%
%PY% -m venv "%VENV%" || (echo Could not create the environment & pause & exit /b 1)
"%VPY%" -m pip install --quiet --upgrade pip
"%VPY%" -m pip install --upgrade piper-tts soundfile numpy imageio-ffmpeg || (echo Install failed & pause & exit /b 1)
"%VPY%" -m pip install --upgrade "supertonic>=1.3" || echo (Supertonic not installed - Piper will still work)
exit /b 0
