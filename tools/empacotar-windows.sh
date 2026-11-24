#!/usr/bin/env bash
# Gera VYRAL-Windows.zip (programa + Node.js + ffmpeg para Windows). Precisa de internet, npm e zip.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; OUT="${1:-$ROOT/VYRAL-Windows.zip}"; W="$(mktemp -d)"; P="$W/VYRAL"
mkdir -p "$P/runtime"
# Node.js (pacote npm com o node.exe) e ffmpeg.exe para Windows x64
( cd "$W" && npm pack node-win-x64@22 --silent >/dev/null && tar xzf node-win-x64-*.tgz && cp package/bin/node.exe "$P/runtime/node.exe" )
( cd "$W" && mkdir ff && cd ff && npm_config_platform=win32 npm_config_arch=x64 npm i ffmpeg-static --no-audit --no-fund --silent && cp node_modules/ffmpeg-static/ffmpeg.exe "$P/runtime/ffmpeg.exe" )
# programa
cp -r "$ROOT/server.js" "$ROOT/app.js" "$ROOT/lib" "$ROOT/public" "$ROOT/tools" "$ROOT/package.json" "$ROOT/config.env.example" "$P/" 2>/dev/null || cp -r "$ROOT/server.js" "$ROOT/lib" "$ROOT/public" "$ROOT/tools" "$ROOT/package.json" "$ROOT/config.env.example" "$P/"
rm -f "$P/tools/empacotar-windows.sh"
cp "$ROOT/windows/Iniciar-VYRAL.bat" "$ROOT/windows/LEIA-ME.txt" "$P/"
sed -i 's/$/\r/' "$P/Iniciar-VYRAL.bat" "$P/LEIA-ME.txt"   # quebras de linha do Windows
( cd "$W" && zip -qr "$OUT" VYRAL )
echo "Pacote: $OUT ($(du -h "$OUT" | cut -f1))"
