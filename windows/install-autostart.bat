@echo off
chcp 65001 >nul
cd /d "%~dp0"
schtasks /create /tn "PYTHON ARENA" /tr "\"%~dp0start-hidden.vbs\"" /sc onlogon /rl highest /f
if errorlevel 1 (
  echo 创建失败，请右键“以管理员身份运行”。
) else (
  echo 已注册开机自启：登录 Windows 后自动在后台启动。
)
pause
