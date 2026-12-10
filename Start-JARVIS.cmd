@echo off
cd /d "%~dp0"
where node >nul 2>nul || (
  echo Node.js is required. Install a current Node.js LTS, then reopen this file.
  pause
  exit /b 1
)
if not exist "node_modules\vite\bin\vite.js" (
  call npm ci
  if errorlevel 1 (
    echo Dependency installation failed.
    pause
    exit /b 1
  )
)
if not defined JARVIS_LOCAL_ONLY if not exist ".env.local" if not defined GEMINI_API_KEY if not defined GROQ_API_KEY (
  >".env.local" echo GEMINI_API_KEY=
  >>".env.local" echo GROQ_API_KEY=
  echo Paste your existing keys into the local file in Notepad and save it.
  echo Do not post the keys in chat or GitHub.
  notepad "%CD%\.env.local"
  echo Press a key here once you have saved the file.
  pause >nul
)
if /I "%~1"=="--desktop-control" (
  call npm start -- --cloud --desktop-control --open
) else (
  call npm start -- --cloud --local-apps --open
)
pause
