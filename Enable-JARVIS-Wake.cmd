@echo off
powershell.exe -NoLogo -NoProfile -STA -ExecutionPolicy RemoteSigned -File "%~dp0scripts\windows-wake.ps1" -Action Enable
if errorlevel 1 pause
