@echo off
chcp 65001 > nul
setlocal enabledelayedexpansion
title Huawei Manager Pro v2

echo ========================================================
echo          Huawei Manager Pro v2 - Desktop Server
echo ========================================================
echo.

cd /d "%~dp0"

:: 1. Verify Node.js is installed
where node > nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js is not installed or not in PATH.
    echo Please install Node.js LTS from https://nodejs.org/ and try again.
    pause
    exit /b 1
)

:: 2. Install dependencies if missing
if not exist "node_modules" (
    echo [1/3] Installing dependencies...
    call npm install
    if errorlevel 1 (
        echo [ERROR] npm install failed.
        pause
        exit /b 1
    )
)

:: 3. Build production dist/ if missing
if not exist "dist\index.html" (
    echo [2/3] Building Huawei Manager Pro frontend...
    call npm run build
    if errorlevel 1 (
        echo [ERROR] Frontend build failed.
        pause
        exit /b 1
    )
)

echo [3/3] Starting server on http://127.0.0.1:3001 ...
echo Waiting for server readiness (max 15s) before opening browser...
echo Press Ctrl+C in this window to stop the server.
echo.

:: Poll http://127.0.0.1:3001/health in background (max 15s) then open browser
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "$deadline = (Get-Date).AddSeconds(15); while ((Get-Date) -lt $deadline) { try { $r = Invoke-WebRequest -Uri 'http://127.0.0.1:3001/health' -UseBasicParsing -TimeoutSec 1; if ($r.StatusCode -eq 200) { Start-Process 'http://127.0.0.1:3001'; exit 0 } } catch {} Start-Sleep -Milliseconds 300 }"

call npx tsx server.ts
pause
