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
if not exist "%~dp0runtime" mkdir "%~dp0runtime"
if not exist "%~dp0runtime\yt-dlp.exe" (
  echo Baixando o yt-dlp ^(usado em "Cortes do YouTube"^)... so na primeira vez.
  powershell -NoProfile -Command "try{[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -UseBasicParsing 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe' -OutFile '%~dp0runtime\yt-dlp.exe'}catch{Write-Host 'Nao consegui baixar o yt-dlp. O menu Cortes do YouTube nao vai funcionar.'}"
) else (
  "%~dp0runtime\yt-dlp.exe" -U >nul 2>&1
)
if exist "%~dp0runtime\yt-dlp.exe" set "YTDLP_PATH=%~dp0runtime\yt-dlp.exe"
if exist "%~dp0cookies.txt" set "YTDLP_COOKIES=%~dp0cookies.txt"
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
