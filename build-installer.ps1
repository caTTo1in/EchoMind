# =====================================================================
# EchoMind Standalone Windows Installer Builder (.exe + Portable .zip)
# Builds:
#   1. Frontend production bundle (frontend/dist)
#   2. Standalone PyInstaller backend (backend/dist/echomind-backend/)
#   3. Silero neural VAD model (models/silero_vad.onnx)
#   4. Electron NSIS Setup .exe + Portable .zip (desktop/release/)
# =====================================================================
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "=== [1/4] Building Frontend ===" -ForegroundColor Cyan
Set-Location (Join-Path $Root "frontend")
npm ci
npm run build

Write-Host "=== [2/4] Ensuring Silero VAD Model ===" -ForegroundColor Cyan
Set-Location (Join-Path $Root "backend")
$Python = if (Test-Path ".venv\Scripts\python.exe") { ".\.venv\Scripts\python.exe" } else { "python" }
& $Python -c "from pathlib import Path; import sys; sys.path.insert(0, 'scripts'); from download_local_asr import download_silero_vad; p = Path('../models'); p.mkdir(exist_ok=True); download_silero_vad(p)"

Write-Host "=== [3/4] Packaging Standalone Backend via PyInstaller ===" -ForegroundColor Cyan
& $Python -m pip install pyinstaller
& $Python -m PyInstaller --noconfirm --clean echomind_backend.spec

Write-Host "=== [4/4] Packaging Windows Installer (.exe + .zip) via Electron Builder ===" -ForegroundColor Cyan
Set-Location (Join-Path $Root "desktop")
npm install
npm run dist:win

Write-Host "`n=== DONE! Installers generated in desktop\release\ ===" -ForegroundColor Green
Get-ChildItem -Path (Join-Path $Root "desktop\release") -Include *.exe,*.zip -Recurse | Select-Object Name, Length
