# Launch EchoMind Standalone Desktop App (Liquid Glass Transparent)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$ElectronExe = Join-Path $Root "desktop\node_modules\electron\dist\electron.exe"

if (-not (Test-Path $ElectronExe)) {
    Write-Host "Installing desktop runtime..." -ForegroundColor Yellow
    Set-Location (Join-Path $Root "desktop")
    npm install
}

Start-Process -FilePath $ElectronExe -ArgumentList "." -WorkingDirectory (Join-Path $Root "desktop")
