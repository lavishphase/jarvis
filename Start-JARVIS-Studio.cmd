@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 22.12+ first. & pause & exit /b 1)
if not exist "%USERPROFILE%\JARVIS-Studio\Input\" node scripts\studio.mjs setup
echo 1. Export final video and any store drafts
echo 2. Build store drafts only
echo 3. Try a sample product and video
echo 4. Open input folder
choice /c 1234 /n /m "Choose 1-4 "
if errorlevel 4 goto setup
if errorlevel 3 goto demo
if errorlevel 2 goto store
node scripts\studio.mjs render
goto done
:demo
node scripts\studio.mjs demo
goto done
:store
node scripts\studio.mjs store
goto done
:setup
node scripts\studio.mjs setup
:done
pause
