@echo off
chcp 936 >nul 2>&1
title 聚焦 安装程序
echo 正在安装「聚焦」到本机…
echo.
echo 使用说明（安装时 / 装完后都能看）：
echo https://dzm520.github.io/ths-fupangongju-fuyao-24h/manual/
echo 安装完成后：应用内「设置 → 关于与更新 → 使用说明」可离线查看完整步骤。
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1"
if errorlevel 1 (
  echo.
  echo 安装失败。日志：%LOCALAPPDATA%\FuyaoHot\install.log
  pause
  exit /b 1
)
exit /b 0
