@echo off
cd /d "%~dp0"
if not exist "node_modules\vite\bin\vite.js" (
  echo [COC-MAP] Installing dependencies...
  call npm install
  if errorlevel 1 (
    echo [COC-MAP] npm install failed.
    pause
    exit /b 1
  )
)
echo [COC-MAP] Starting map studio...
echo [COC-MAP] Close this window to stop the editor.
node "node_modules\vite\bin\vite.js" --host 127.0.0.1 --port 5178 --open
if errorlevel 1 pause
