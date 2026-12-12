@echo off
cd /d "%~dp0"
node scripts/tools.mjs
if errorlevel 1 pause
