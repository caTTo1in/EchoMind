# EchoMind One-Click Startup Script (Windows PowerShell)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  EchoMind - Real-Time Copilot Agent" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

# Start Backend (FastAPI on 127.0.0.1:8000)
Write-Host "[1/2] Starting FastAPI Backend (http://127.0.0.1:8000)..." -ForegroundColor Green
$BackendCmd = "Set-Location '$Root\backend'; .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload"
Start-Process powershell -ArgumentList "-NoExit", "-Command", $BackendCmd

# Start Frontend (Vite on http://127.0.0.1:5173)
Write-Host "[2/2] Starting React Frontend (http://127.0.0.1:5173)..." -ForegroundColor Green
$FrontendCmd = "Set-Location '$Root\frontend'; npm run dev"
Start-Process powershell -ArgumentList "-NoExit", "-Command", $FrontendCmd

Write-Host ""
Write-Host "Open http://127.0.0.1:5173 in your browser!" -ForegroundColor Yellow
Write-Host "Tip: To run Interview Mode as a desktop translucent HUD overlay, run: cd desktop; npm install; npm start" -ForegroundColor DarkGray
