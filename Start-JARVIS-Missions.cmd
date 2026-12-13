@echo off
setlocal
cd /d "%~dp0"
set "VITE_JARVIS_MISSIONS=1"
set "JARVIS_LOCAL_ONLY=1"
set "OLLAMA_NO_CLOUD=1"
call "%~dp0Start-JARVIS-Apps.cmd"
