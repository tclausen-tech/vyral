@echo off
chcp 65001 >nul
cd /d "%~dp0"
title VYRAL (deixe esta janela aberta)
set "NODE=%~dp0runtime\node.exe"
if not exist "%NODE%" set "NODE=node"
"%NODE%" -v >nul 2>&1
if errorlevel 1 (
  echo Nao encontrei o Node.js. Use o pacote completo do VYRAL ^(com a pasta "runtime"^).
  pause
  exit /b 1
)
if not exist "%~dp0dados" mkdir "%~dp0dados"
set "DATA_DIR=%~dp0dados"
if exist "%~dp0runtime\ffmpeg.exe" set "FFMPEG_PATH=%~dp0runtime\ffmpeg.exe"
"%NODE%" tools\primeiro-uso.js
echo.
echo Abrindo o VYRAL no navegador... Para encerrar, feche esta janela.
echo (O piloto automatico e os agendamentos so funcionam enquanto esta janela estiver aberta.)
echo.
start "" /min cmd /c "timeout /t 4 /nobreak >nul & start http://localhost:3000"
"%NODE%" server.js
echo.
echo O VYRAL parou. Se foi um erro, copie o texto acima e me envie.
pause
