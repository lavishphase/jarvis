@echo off
setlocal
set "JARVIS_LOCAL_ONLY=1"
echo JARVIS offline text mode uses an installed local Ollama model, not cloud keys.
echo Start Ollama with its cloud features disabled before sending a prompt.
call "%~dp0Start-JARVIS.cmd" --desktop-control
