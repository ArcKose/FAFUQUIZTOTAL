@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo.
echo   FAFU做题区之王 · 本地服务
echo   地址: http://127.0.0.1:8765/
echo   关闭这个窗口即停止服务
echo.
start "" http://127.0.0.1:8765/index.html
python -m http.server 8765
if errorlevel 1 (
  echo.
  echo 没找到 python，改为直接打开本地文件...
  start "" "%~dp0index.html"
  pause
)
