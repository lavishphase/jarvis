@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 22.12+ first. & pause & exit /b 1)
if not exist "node_modules\vite\bin\vite.js" (
  call npm ci
  if errorlevel 1 exit /b 1
)
echo JARVIS Apps. Close this window to stop the local dashboard.
node scripts/start.mjs --services --open
if errorlevel 1 pause
