// Conversão opcional com ffmpeg: deixa o vídeo em MP4 H.264 + AAC com "faststart",
// que é o formato que Instagram e TikTok aceitam com mais segurança.
const { spawn } = require('child_process');
const fs = require('fs');
const FF = process.env.FFMPEG_PATH || 'ffmpeg';
let has = null;

function hasFfmpeg() {
  return new Promise((ok) => {
    if (has !== null) return ok(has);
    const p = spawn(FF, ['-version'], { stdio: 'ignore' });
    p.on('error', () => { has = false; ok(false); });
    p.on('exit', (c) => { has = c === 0; ok(has); });
  });
}

function toMp4(inFile) {
  const out = inFile.replace(/\.[a-z0-9]+$/i, '') + '-n.mp4';
  const args = ['-y', '-i', inFile, '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-r', '30',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-movflags', '+faststart', out];
  return new Promise((ok, bad) => {
    const p = spawn(FF, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => { err = (err + d).slice(-600); });
    const t = setTimeout(() => { p.kill('SIGKILL'); bad(new Error('A conversão do vídeo demorou demais.')); }, 15 * 60 * 1000);
    p.on('error', (e) => { clearTimeout(t); bad(e); });
    p.on('exit', (c) => {
      clearTimeout(t);
      if (c === 0) ok(out); else { fs.rmSync(out, { force: true }); bad(new Error('ffmpeg falhou: ' + err.trim().split('\n').pop())); }
    });
  });
}
// Baixa um stream (HLS) e grava em MP4 sem recodificar
function fromStream(url, out) {
  return new Promise((ok, bad) => {
    const p = spawn(FF, ['-y', '-i', url, '-c', 'copy', '-bsf:a', 'aac_adtstoasc', out], { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => { err = (err + d).slice(-500); });
    const t = setTimeout(() => { p.kill('SIGKILL'); bad(new Error('o download do stream demorou demais')); }, 10 * 60 * 1000);
    p.on('error', (e) => { clearTimeout(t); bad(e); });
    p.on('exit', (c) => { clearTimeout(t); if (c === 0) ok(out); else { fs.rmSync(out, { force: true }); bad(new Error('ffmpeg falhou: ' + err.trim().split('\n').pop())); } });
  });
}
module.exports = { hasFfmpeg, toMp4, fromStream };
