@echo off
setlocal
cd /d "%~dp0"
title LAN FPS - Udpost 07
set "NODE=node"
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(+(a<22 || (a===22 && b<12)))" >nul 2>nul
if errorlevel 1 set "NODE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
"%NODE%" --version >nul 2>nul
if errorlevel 1 (
  echo Installer Node.js 22.12 eller nyere.
  pause
  exit /b 1
)
if not exist "node_modules\vite\bin\vite.js" (
  call npm.cmd ci
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
"%NODE%" -e "fetch('http://localhost:5210/',{signal:AbortSignal.timeout(1600)}).then(r=>r.text()).then(t=>process.exit(t.includes('<title>LAN FPS</title>')?0:1)).catch(()=>process.exit(1))"
if not errorlevel 1 (
  start "" "http://localhost:5210/"
  exit /b 0
)
echo Hold dette vindue aabent mens du spiller.
"%NODE%" node_modules\vite\bin\vite.js --host localhost --open
if errorlevel 1 pause
