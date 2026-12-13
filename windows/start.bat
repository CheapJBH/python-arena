@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
cd /d "%~dp0"

set "APP_ROOT=%~dp0app"
set "PGLITE_DIR=%~dp0data"
set "WEB_DIST=%~dp0app\web"
set "WORKER_SCRIPT=%~dp0app\worker\runner.py"
if "%PORT%"=="" set "PORT=8787"

if not exist "data" mkdir "data"

set "NODE_EXE=%~dp0node\node.exe"
if not exist "%NODE_EXE%" set "NODE_EXE=node"

set "PYTHON_BIN=%~dp0python\python.exe"
if not exist "%PYTHON_BIN%" set "PYTHON_BIN=python"

set "WORKER_MODE=local"
where docker >nul 2>nul && docker image inspect arena-worker:1 >nul 2>nul && set "WORKER_MODE=docker"

echo.
echo   PYTHON ARENA
echo   worker mode : %WORKER_MODE%
echo   address     : http://localhost:%PORT%
echo.

if not exist "data\.ready" (
  echo   首次启动，正在初始化数据库...
  "%NODE_EXE%" "app\migrate.mjs"
  if errorlevel 1 goto fail
  "%NODE_EXE%" "app\seed.mjs"
  if errorlevel 1 goto fail
  echo ok> "data\.ready"
  echo   初始化完成。
  echo.
)

start "" cmd /c "timeout /t 3 >nul & start http://localhost:%PORT%"
"%NODE_EXE%" "app\server.mjs"
goto :eof

:fail
echo.
echo   初始化失败，请检查上面的错误信息。
pause
