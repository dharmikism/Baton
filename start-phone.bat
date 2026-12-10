@echo off
rem Baton for the stage demo: makes the app reachable from a phone on the same Wi-Fi.
rem Anyone on this network can open it while it runs, so use it on a network you trust.
title Baton (phone mode)
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Install the LTS version from https://nodejs.org and run this again.
  pause
  exit /b 1
)

if not exist node_modules (
  echo Installing dependencies, first run only...
  call npm install
  if errorlevel 1 (
    echo npm install failed. See the messages above.
    pause
    exit /b 1
  )
)

echo.
echo  On this laptop:  http://localhost:3000/staff
echo  On the phone, open one of these (same Wi-Fi), then go to /inbox/demo:
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4"') do (
  for /f "tokens=* delims= " %%b in ("%%a") do echo     http://%%b:3000/inbox/demo
)
echo  If the phone can't connect, allow Node.js through Windows Firewall when asked.
echo  Close this window to stop it.
echo.

start "" /b cmd /c "timeout /t 8 /nobreak >nul & start http://localhost:3000/staff"

call npx next dev -p 3000 -H 0.0.0.0
echo.
echo Baton stopped. If it said another dev server is running, close the other Baton window first.
pause
