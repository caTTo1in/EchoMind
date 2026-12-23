@echo off
chcp 65001 >nul
title EchoMind 一键安装向导
echo ============================================================
echo   EchoMind 一键安装向导（双击自动完成，无需手动敲命令）
echo ============================================================
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup.ps1"
if errorlevel 1 (
    echo.
    echo [提示] 安装过程中遇到问题，请查看上方红色错误信息。
    pause
    exit /b 1
)
echo.
pause
