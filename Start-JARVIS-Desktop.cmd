@echo off
echo Desktop mode accepts direct local JARVIS commands for keyboard, mouse and screenshots.
echo It does not grant the AI remote access. Close JARVIS to turn desktop mode off.
call "%~dp0Start-JARVIS.cmd" --desktop-control
