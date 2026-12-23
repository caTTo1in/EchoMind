# =====================================================================
# EchoMind One-Click Setup Script (Windows PowerShell)
# - Auto-checks Python & Node.js (auto-installs via winget if missing)
# - Uses China-friendly mirrors (Tsinghua PyPI, npmmirror, Electron mirror)
# - Downloads free local SenseVoice ASR + Silero neural VAD
# - Builds frontend & Electron desktop shell
# - Creates Desktop & root shortcuts and launches EchoMind
# =====================================================================
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "=====================================================" -ForegroundColor Cyan
Write-Host "  EchoMind 一键环境配置向导 (Windows)" -ForegroundColor Cyan
Write-Host "=====================================================" -ForegroundColor Cyan

function Refresh-SessionPath {
    $machine = [System.Environment]::GetEnvironmentVariable("Path", "Machine")
    $user = [System.Environment]::GetEnvironmentVariable("Path", "User")
    $env:Path = "$machine;$user"
}

function Ensure-Command($CmdName, $WingetId, $FriendlyName, $DownloadUrl) {
    if (Get-Command $CmdName -ErrorAction SilentlyContinue) {
        return
    }
    Write-Host "`n[检测] 未找到 $FriendlyName，尝试通过 Windows winget 自动安装..." -ForegroundColor Yellow
    if (Get-Command winget -ErrorAction SilentlyContinue) {
        winget install --id $WingetId -e --silent --accept-package-agreements --accept-source-agreements
        Refresh-SessionPath
        if (Get-Command $CmdName -ErrorAction SilentlyContinue) {
            Write-Host "[OK] $FriendlyName 已自动安装就绪！" -ForegroundColor Green
            return
        }
    }
    Write-Host "`n[需要手动安装] 未能自动安装 $FriendlyName。" -ForegroundColor Red
    Write-Host "请前往下载并安装（安装时勾选 Add to PATH），然后重新双击「一键安装EchoMind.bat」：" -ForegroundColor Yellow
    Write-Host "  $DownloadUrl" -ForegroundColor Cyan
    exit 1
}

# 0. Pre-flight check Python & Node.js (auto-install via winget when missing)
Ensure-Command "python" "Python.Python.3.11" "Python 3.11" "https://www.python.org/downloads/windows/"
Ensure-Command "npm" "OpenJS.NodeJS.LTS" "Node.js LTS" "https://nodejs.org/"

# Enable China-friendly mirrors for faster & more reliable downloads
$PipIndexArgs = @("-i", "https://pypi.tuna.tsinghua.edu.cn/simple", "--trusted-host", "pypi.tuna.tsinghua.edu.cn")
$env:npm_config_registry = "https://registry.npmmirror.com"
$env:ELECTRON_MIRROR = "https://npmmirror.com/mirrors/electron/"
$env:ELECTRON_BUILDER_BINARIES_MIRROR = "https://npmmirror.com/mirrors/electron-builder-binaries/"

# 1. Python Virtual Environment & Backend Dependencies
Write-Host "`n[1/5] 初始化 Python 虚拟环境并安装后端依赖（清华镜像加速）..." -ForegroundColor Green
Set-Location (Join-Path $Root "backend")
if (-not (Test-Path ".venv\Scripts\python.exe")) {
    python -m venv .venv
}
.\.venv\Scripts\python.exe -m pip install --upgrade pip @PipIndexArgs
.\.venv\Scripts\pip.exe install -r requirements.txt @PipIndexArgs

Write-Host "`n[2/5] 安装免费本地语音识别 (sherpa-onnx) 与 Windows 双轨内录 (PyAudioWPatch)..." -ForegroundColor Green
.\.venv\Scripts\pip.exe install sherpa-onnx PyAudioWPatch @PipIndexArgs

# 2. Download Free Local SenseVoice ASR Model (~228 MB) & Silero VAD
$ModelDir = Join-Path $Root "models\sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17"
$VadFile = Join-Path $Root "models\silero_vad.onnx"
if ((-not (Test-Path (Join-Path $ModelDir "model.int8.onnx"))) -or (-not (Test-Path $VadFile))) {
    Write-Host "`n[3/5] 正在下载免费离线 SenseVoice 语音模型 (~228 MB) 与 Silero VAD..." -ForegroundColor Green
    .\.venv\Scripts\python.exe scripts\download_local_asr.py
} else {
    Write-Host "`n[3/5] 本地 SenseVoice 与 Silero VAD 模型已存在，跳过下载。" -ForegroundColor DarkGray
}

# 3. Frontend Dependencies & Production Build
Write-Host "`n[4/5] 安装前端依赖并构建桌面端静态资源（淘宝镜像加速）..." -ForegroundColor Green
Set-Location (Join-Path $Root "frontend")
npm install
npm run build

# 4. Electron Desktop Shell & Shortcuts (Root + Windows Desktop)
Write-Host "`n[5/5] 安装 Electron 桌面外壳并创建快捷方式..." -ForegroundColor Green
Set-Location (Join-Path $Root "desktop")
npm install

Set-Location $Root
$ws = New-Object -ComObject WScript.Shell
$ElectronExe = Join-Path $Root "desktop\node_modules\electron\dist\electron.exe"
$IconPath = Join-Path $Root "desktop\assets\icon.ico"

foreach ($LinkPath in @(
    (Join-Path $Root "EchoMind.lnk"),
    (Join-Path ([Environment]::GetFolderPath("Desktop")) "EchoMind.lnk")
)) {
    try {
        $sc = $ws.CreateShortcut($LinkPath)
        $sc.TargetPath = $ElectronExe
        $sc.Arguments = "."
        $sc.WorkingDirectory = Join-Path $Root "desktop"
        $sc.IconLocation = $IconPath
        $sc.Description = "EchoMind - 实时听写总结与智能应答桌面助手"
        $sc.Save()
    } catch {
        # ignore if desktop folder is restricted
    }
}

Write-Host "`n=====================================================" -ForegroundColor Cyan
Write-Host "  安装完成！已在「桌面」和项目目录生成 EchoMind 快捷方式。" -ForegroundColor Yellow
Write-Host "  首次打开后请点击右上角设置图标填入你的 DeepSeek / OpenAI API Key。" -ForegroundColor Yellow
Write-Host "=====================================================" -ForegroundColor Cyan

Start-Process -FilePath $ElectronExe -ArgumentList "." -WorkingDirectory (Join-Path $Root "desktop")
