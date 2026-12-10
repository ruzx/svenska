@echo off
rem Rebuild data\*.json from tools\src (and tools\cache if you ran fetch_sources), then refresh the offline file list.
chcp 65001 >nul
cd /d "%~dp0.."
py -3 -m pip install --quiet wordfreq
set /p F=Download Kelly / Tatoeba / Folkets first? (y/n) [n]: 
if /i "%F%"=="y" py -3 tools\fetch_sources.py
py -3 tools\build_data.py || (pause & exit /b 1)
py -3 tools\list_files.py
type tools\build_report.txt | more
pause
