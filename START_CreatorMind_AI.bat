@echo off
setlocal
cd /d "%~dp0"

echo ==============================================
echo          CreatorMind AI - YouTube Assistant
echo ==============================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo ERROR: Node.js is not installed or is not in PATH.
  echo Install Node.js LTS, then close and reopen this window.
  echo.
  pause
  exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
  echo ERROR: npm was not found. Reinstall Node.js LTS with npm included.
  echo.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing project packages for the first run...
  call npm install
  if errorlevel 1 (
    echo.
    echo Package installation failed. Check your internet connection and try again.
    pause
    exit /b 1
  )
)

echo Starting CreatorMind AI...
start "CreatorMind AI Server" cmd /k "cd /d ""%~dp0"" && npm run dev"
timeout /t 4 /nobreak >nul
start "" "http://localhost:5173"
echo.
echo The app should open in your browser at http://localhost:5173
echo Keep the server window open while you use CreatorMind AI.
echo.
endlocal
