@echo off
chcp 65001 >nul
set "PORT=8787"
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":%PORT%" ^| findstr LISTENING') do (
  taskkill /pid %%a /f >nul 2>nul
)
echo 已停止 PYTHON ARENA。
timeout /t 2 >nul
