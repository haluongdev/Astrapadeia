@echo off
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\windows\one-click-run.ps1"
set "RUN_EXIT=%ERRORLEVEL%"
pause
exit /b %RUN_EXIT%
