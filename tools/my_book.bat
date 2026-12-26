@echo off
rem Your own books for the audiobook page: drag book.mp3 or a text onto this file, or put files into my-books and double-click. See tools\BOOK.md
call "%~dp0tts\_setup.bat" || exit /b 1
set VPY=%~dp0tts\.venv\Scripts\python.exe
"%VPY%" -c "import wordfreq, num2words, faster_whisper, supertonic, sherpa_onnx" >nul 2>nul || (
  echo Installing what is missing ^(only once^)...
  "%VPY%" -m pip install --quiet wordfreq faster-whisper "supertonic>=1.3" "sherpa-onnx==1.12.30" || (echo Install failed. Is the internet on? & pause & exit /b 1)
  "%VPY%" -m pip install --quiet --no-deps num2words || (echo Install failed. Is the internet on? & pause & exit /b 1)
)
"%VPY%" "%~dp0my_book.py" %*
echo.
echo The report is in my-books\report.txt
if not defined NOPAUSE pause
