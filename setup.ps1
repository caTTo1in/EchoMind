# =====================================================================
# EchoMind One-Click Setup Script (Windows PowerShell)
# Installs backend, free local SenseVoice ASR, frontend build,
# Electron desktop runtime, and creates a local click-to-launch shortcut.
# =====================================================================
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "=====================================================" -ForegroundColor Cyan
Write-Host "  EchoMind 一键环境配置向导 (Windows)" -ForegroundColor Cyan
Write-Host "=====================================================" -ForegroundColor Cyan

# 1. Python Virtual Environment & Backend Dependencies
Write-Host "`n[1/5] 初始化 Python 虚拟环境并安装后端依赖..." -ForegroundColor Green
Set-Location (Join-Path $Root "backend")
if (-not (Test-Path ".venv\Scripts\python.exe")) {
    python -m venv .venv
}
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\pip.exe install -r requirements.txt

Write-Host "`n[2/5] 安装免费本地语音识别 (sherpa-onnx) 与 Windows 双轨内录 (PyAudioWPatch)..." -ForegroundColor Green
.\.venv\Scripts\pip.exe install sherpa-onnx PyAudioWPatch

# 2. Download Free Local SenseVoice ASR Model (~228 MB)
$ModelDir = Join-Path $Root "models\sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17"
if (-not (Test-Path (Join-Path $ModelDir "model.int8.onnx"))) {
    Write-Host "`n[3/5] 正在下载免费离线 SenseVoice 语音模型 (~228 MB)..." -ForegroundColor Green
    .\.venv\Scripts\python.exe scripts\download_local_asr.py
} else {
    Write-Host "`n[3/5] 本地 SenseVoice 语音模型已存在，跳过下载。" -ForegroundColor DarkGray
}

# 3. Frontend Dependencies & Production Build
Write-Host "`n[4/5] 安装前端依赖并构建桌面端静态资源..." -ForegroundColor Green
Set-Location (Join-Path $Root "frontend")
npm install
npm run build

# 4. Electron Desktop Shell & Local Click-to-Launch Shortcut
Write-Host "`n[5/5] 安装 Electron 桌面外壳并生成一键启动快捷方式..." -ForegroundColor Green
Set-Location (Join-Path $Root "desktop")
npm install

Set-Location $Root
$ws = New-Object -ComObject WScript.Shell
$sc = $ws.CreateShortcut((Join-Path $Root "EchoMind.lnk"))
$sc.TargetPath = Join-Path $Root "desktop\node_modules\electron\dist\electron.exe"
$sc.Arguments = "."
$sc.WorkingDirectory = Join-Path $Root "desktop"
$sc.IconLocation = Join-Path $Root "desktop\assets\icon.ico"
$sc.Description = "EchoMind - 实时听写总结与智能应答桌面助手"
$sc.Save()

Write-Host "`n=====================================================" -ForegroundColor Cyan
Write-Host "  安装完成！现在直接双击项目根目录的 EchoMind.lnk 即可启动。" -ForegroundColor Yellow
Write-Host "  首次打开后请点击右上角设置图标填入你的 DeepSeek / OpenAI API Key。" -ForegroundColor Yellow
Write-Host "=====================================================" -ForegroundColor Cyan
