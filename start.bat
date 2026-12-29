@echo off
cd /d "%~dp0"
set PYTHONIOENCODING=utf-8
chcp 65001 >nul
echo Starting Gym System API... http://127.0.0.1:8765
python\python.exe -X utf8 start.py
if errorlevel 1 pause
