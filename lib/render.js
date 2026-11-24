// Exportação de vídeo SEM gravar: o navegador manda as camadas do card (PNG) e os vídeos; o ffmpeg do servidor monta o MP4
// mais rápido que o tempo real, sem buffering e sem precisar deixar a aba aberta/visível.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const store = require('./store'), media = require('./media');
const FF = process.env.FFMPEG_PATH || 'ffmpeg', FP = process.env.FFPROBE_PATH || (FF === 'ffmpeg' ? 'ffprobe' : FF.replace(/ffmpeg(\.exe)?$/i, 'ffprobe$1'));
const DIR = path.join(store.DIR, 'render'); fs.mkdirSync(DIR, { recursive: true });
const ENDCARD = path.join(__dirname, '..', 'public', 'endcard.mp4');
const MAX_SECS = 300, FPS = 30, jobs = new Map(); let running = 0;
const id12 = () => crypto.randomBytes(8).toString('hex');
const num = (v, d = 0) => { v = Number(v); return Number.isFinite(v) ? v : d; };

function run(cmd, args, { onProgress, timeoutMs = 20 * 60e3 } = {}) {
  return new Promise((ok, bad) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] }); let err = '', out = '';
    p.stderr.on('data', (d) => { err = (err + d).slice(-1500); });
    p.stdout.on('data', (d) => { out += d; if (onProgress) { const m = [...String(out).matchAll(/out_time_(?:us|ms)=(\d+)/g)].pop(); if (m) onProgress(Number(m[1]) / 1e6); out = out.slice(-400); } else out = out.slice(-4000); });
    const t = setTimeout(() => { p.kill('SIGKILL'); bad(new Error('A montagem do vídeo demorou demais.')); }, timeoutMs);
    p.on('error', (e) => { clearTimeout(t); bad(e); });
    p.on('exit', (c, sig) => { clearTimeout(t); if (c === 0) return ok(out); const msg = err.trim().split('\n').slice(-2).join(' ').slice(0, 300); bad(new Error('ffmpeg: ' + (msg || (sig ? 'o processo foi encerrado (' + sig + '), provavelmente falta de memória no servidor' : 'saiu com código ' + c)))); });
  });
}
const viaFF = (f) => new Promise((ok) => require('child_process').execFile(FF, ['-hide_banner', '-i', f], { timeout: 20000 }, (_e, _o, se) => ok(/Stream #\S+.*: Audio:/.test(String(se || '')))));
const hasAudio = (f) => run(FP, ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', f]).then((o) => /audio/.test(o), () => viaFF(f));   // sem ffprobe, pergunta ao próprio ffmpeg

// ---- valida e monta o comando ----
function check(spec, dir) {
  const H = num(spec.H); if (![1080, 1350, 1920].includes(H)) throw new Error('Altura do card inválida.');
  if (!Array.isArray(spec.layers) || !spec.layers.length || spec.layers.length > 4) throw new Error('Nenhum vídeo para montar.');
  const f = (n) => { if (!/^[a-f0-9]{16}\.(png|bin)$/.test(String(n))) throw new Error('Arquivo inválido.'); const p = path.join(DIR, n); if (!fs.existsSync(p)) throw new Error('Arquivo enviado não encontrado. Tente de novo.'); return p; };
  const layers = spec.layers.map((l) => {
    const w = Math.round(num(l.w)), h = Math.round(num(l.h)), dw = Math.max(2, Math.round(num(l.dw))), dh = Math.max(2, Math.round(num(l.dh)));
    if (w < 2 || h < 2 || w > 1080 || h > 1920 || dw > 8000 || dh > 8000) throw new Error('Medidas inválidas.');
    const dur = Math.min(MAX_SECS, Math.max(0.2, num(l.dur)));
    return { file: f(l.file), mask: f(l.mask), x: Math.round(num(l.x)), y: Math.round(num(l.y)), w, h, dw, dh, ox: Math.round(num(l.ox)), oy: Math.round(num(l.oy)), bw: !!l.bw, t0: Math.max(0, num(l.t0)), dur, full: !!l.full };
  });
  const total = Math.max(...layers.map((l) => l.dur));
  return { H, layers, total, still: f(spec.still), over: f(spec.over), overUntil: num(spec.overUntil), endcard: !!spec.endcard && fs.existsSync(ENDCARD) };
}

const DEC_T = String(Math.max(1, parseInt(process.env.FF_DEC_THREADS, 10) || 2));   // threads por vídeo de entrada (cada uma guarda quadros na memória)
const ENC_T = String(Math.max(1, parseInt(process.env.FF_ENC_THREADS, 10) || 4));
async function build(sp, out, onProgress) {
  const { H, layers, total } = sp, args = ['-y', '-nostdin', '-hide_banner', '-loglevel', 'error', '-filter_threads', '2', '-filter_complex_threads', '2', '-progress', 'pipe:1'];
  // 0 = fundo (card sem vídeos), 1 = camada de cima (textos, moldura)
  args.push('-loop', '1', '-framerate', String(FPS), '-t', String(total), '-i', sp.still, '-loop', '1', '-framerate', String(FPS), '-t', String(total), '-i', sp.over);
  const aud = [];
  // tudo em yuv420p (barato); a máscara só é aplicada dentro da área de cada vídeo (w x h), não no quadro inteiro
  const fc = ['[0:v]format=yuv420p[c0]']; let cur = 'c0';
  for (let i = 0; i < layers.length; i++) {
    const l = layers[i], vi = 2 + i * 2, mi = vi + 1, shorter = l.dur < total - 0.05;
    const loopIn = shorter && l.full;                                   // vídeo curto sem corte: repete a fonte inteira (como na gravação)
    if (loopIn) args.push('-stream_loop', '-1');
    args.push('-threads', DEC_T, '-ss', l.t0.toFixed(3), '-t', (loopIn ? total : l.dur).toFixed(3), '-i', l.file);
    args.push('-loop', '1', '-framerate', String(FPS), '-t', String(total), '-i', l.mask);
    let ch = `[${vi}:v]fps=${FPS},scale=${l.dw}:${l.dh}:flags=bilinear${l.bw ? ',hue=s=0' : ''},format=yuv420p`;
    if (shorter && !loopIn) ch += l.dur <= 8 ? `,loop=loop=-1:size=${Math.ceil(l.dur * FPS)}` : ',tpad=stop_mode=clone:stop_duration=' + Math.ceil(total);
    fc.push(`${ch}[v${i}]`);
    fc.push(`color=c=0xd9d9dc:s=${l.w}x${l.h}:r=${FPS},format=yuv420p[b${i}]`);
    fc.push(`[b${i}][v${i}]overlay=x=${l.ox}:y=${l.oy}:eof_action=pass:shortest=0:format=yuv420[p${i}]`);
    fc.push(`[${mi}:v]crop=${l.w}:${l.h}:${l.x}:${l.y},format=gray[m${i}]`);
    fc.push(`[p${i}][m${i}]alphamerge,format=yuva420p[q${i}]`);
    fc.push(`[${cur}][q${i}]overlay=x=${l.x}:y=${l.y}:eof_action=pass:shortest=0:format=yuv420[c${i + 1}]`); cur = `c${i + 1}`;
    if (await hasAudio(l.file)) aud.push(`[${vi}:a]aresample=44100,apad=whole_dur=${total.toFixed(3)}[a${i}]`), l.a = `[a${i}]`;
  }
  fc.push(`[${cur}][1:v]overlay=0:0:format=yuv420${sp.overUntil > 0 ? `:enable='lt(t,${sp.overUntil})'` : ''},fps=${FPS},setsar=1,format=yuv420p[vmain]`);
  const al = layers.filter((l) => l.a);
  if (al.length) { fc.push(...aud); fc.push(al.length === 1 ? `${al[0].a}atrim=0:${total.toFixed(3)},aformat=channel_layouts=stereo[amain]` : `${al.map((l) => l.a).join('')}amix=inputs=${al.length}:duration=longest:normalize=0,atrim=0:${total.toFixed(3)},aformat=channel_layouts=stereo[amain]`); }
  else fc.push(`anullsrc=r=44100:cl=stereo,atrim=0:${total.toFixed(3)}[amain]`);
  let vout = '[vmain]', aout = '[amain]';
  if (sp.endcard) {                                                     // final (endcard) junto, na mesma codificação: sem segunda passada
    const ei = 2 + layers.length * 2, pad = Math.round((H - 1080) / 2), hasA = await hasAudio(ENDCARD);
    args.push('-threads', DEC_T, '-i', ENDCARD);
    if (!hasA) args.push('-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo');
    fc.push(`[${ei}:v]fps=${FPS},scale=1080:1080:force_original_aspect_ratio=decrease,pad=1080:${H}:(ow-iw)/2:${pad}:black,setsar=1,format=yuv420p[ev]`);
    fc.push(hasA ? `[${ei}:a]aresample=44100,aformat=channel_layouts=stereo[ea]` : `[${ei + 1}:a]aformat=channel_layouts=stereo,atrim=0:30[ea]`);
    fc.push('[vmain][amain][ev][ea]concat=n=2:v=1:a=1[vcat][acat]'); vout = '[vcat]'; aout = '[acat]';
  }
  const dur = total + (sp.endcard ? 40 : 0);
  args.push('-filter_complex', fc.join(';'), '-map', vout, '-map', aout, '-r', String(FPS),
    '-c:v', 'libx264', '-preset', 'superfast', '-x264-params', 'rc-lookahead=0:sync-lookahead=0:lookahead-threads=1', '-threads', ENC_T, '-crf', '21', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-ar', '44100', '-ac', '2', '-movflags', '+faststart', out);
  await run(FF, args, { onProgress: (s) => onProgress(Math.min(0.97, s / (sp.endcard ? total + 5 : total))) });
}

// ---- API usada pelo server.js ----
function saveUpload(req, maxBytes, ext) {
  const name = id12() + '.' + ext, file = path.join(DIR, name); let n = 0;
  return new Promise((ok, bad) => {
    const ws = fs.createWriteStream(file);
    req.on('data', (c) => { n += c.length; if (n > maxBytes) { bad(Object.assign(new Error('Arquivo grande demais.'), { status: 413 })); req.destroy(); } });
    req.on('error', bad); ws.on('error', bad); ws.on('finish', () => ok(name)); req.pipe(ws);
  }).catch((e) => { fs.rmSync(file, { force: true }); throw e; });
}
function start(spec) {
  cleanup();
  if (running >= 1) throw Object.assign(new Error('Já existe um vídeo sendo montado. Aguarde terminar e tente de novo.'), { status: 429 });
  const sp = check(spec), id = id12(), out = path.join(DIR, id + '-out.mp4'), tmp = path.join(DIR, id + '-main.mp4');
  const job = { id, status: 'montando', progress: 0, error: null, out, t: Date.now(), inputs: [sp.still, sp.over, ...sp.layers.flatMap((l) => [l.file, l.mask])] };
  jobs.set(id, job); running++;
  (async () => {
    try {
      const prog = (p) => { job.progress = Math.max(job.progress, Math.round(p * 100) / 100); };
      await build(sp, out, prog);
      job.status = 'pronto'; job.progress = 1;
    } catch (e) { job.status = 'erro'; job.error = e.message; fs.rmSync(out, { force: true }); fs.rmSync(tmp, { force: true }); }
    finally { running--; job.inputs.forEach((f) => fs.rmSync(f, { force: true })); }
  })();
  return id;
}
const get = (id) => jobs.get(id);
function cleanup() {
  try { for (const f of fs.readdirSync(DIR)) { const p = path.join(DIR, f); if (Date.now() - fs.statSync(p).mtimeMs > 3600e3) fs.rmSync(p, { force: true }); } for (const [k, j] of jobs) if (Date.now() - j.t > 3600e3) jobs.delete(k); } catch {}
}
module.exports = { saveUpload, start, get, hasFfmpeg: media.hasFfmpeg, MAX_SECS };
