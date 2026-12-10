@echo off
rem Starts UOJS on Windows: double-click this file, or run it in a terminal.
rem Press Ctrl+C in this window to stop UOJS: every shard saves first.
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo Node.js is not installed, or this window cannot find it.
  echo Install the current LTS from https://nodejs.org, then start UOJS again.
  echo.
  pause
  exit /b 1
)
node server\launch.mjs %*
if errorlevel 1 pause
