@echo off
powershell.exe -NoLogo -NoProfile -STA -ExecutionPolicy RemoteSigned -File "%~dp0scripts\windows-wake.ps1" -Action Disable
if errorlevel 1 pause
