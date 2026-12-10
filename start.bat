@echo off
rem Baton: double-click to run locally at http://localhost:3000
title Baton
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
echo  Baton is starting at http://localhost:3000
echo  Staff:  http://localhost:3000/staff
echo  Office: http://localhost:3000/office/demo
echo  Phone:  http://localhost:3000/inbox/demo
echo  Close this window to stop it.
echo.

rem Open the browser once the server has had a few seconds to boot.
start "" /b cmd /c "timeout /t 8 /nobreak >nul & start http://localhost:3000"

call npx next dev -p 3000
echo.
echo Baton stopped. If it said another dev server is running, close the other Baton window first.
pause
