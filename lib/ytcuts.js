// Cortes a partir de um link do YouTube: lê a legenda (transcrição) pelo yt-dlp, pede à IA os tópicos e os melhores
// trechos de 30 a 120 s e, quando você pede, baixa só aquele trecho do vídeo. Nada é guardado além de um cache.
//   Precisa de: yt-dlp (variável YTDLP_PATH ou "yt-dlp" no PATH) e ffmpeg. Para IA usa lib/ai.js (Gemini/Groq...).
//   Opcional: YTDLP_COOKIES (arquivo cookies.txt) quando o YouTube pede "confirme que não é um robô" (comum em nuvem).
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ai = require('./ai');
const media = require('./media');

const DIR = path.join(path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data')), 'yt');
const CLIPS = path.join(DIR, 'clips');
const BIN = () => process.env.YTDLP_PATH || 'yt-dlp';
const MIN = 30, MAX = 180;                          // duração dos cortes (segundos)
const jobs = new Map();                              // id -> { kind, status, step, result, error, exp }
const gem = require('./ytgemini');
const cache = new Map();                             // videoId -> { at, data }

/* ---- cache em disco: o que já foi analisado volta na hora (por 90 dias) ---- */
const CACHE_DIR = path.join(DIR, 'cache'), CACHE_TTL = 90 * 86400e3, CID = /^[A-Za-z0-9_-]{6,40}$/;
function cget(id) {
  const m = cache.get(id); if (m && Date.now() - m.at < CACHE_TTL) return m.data;
  if (!CID.test(id)) return null;
  try {
    const f = path.join(CACHE_DIR, id + '.json'); if (Date.now() - fs.statSync(f).mtimeMs > CACHE_TTL) return null;
    const d = JSON.parse(fs.readFileSync(f, 'utf8')); if (!d || !d.clips || !d.meta) return null;
    cache.set(id, { at: Date.now(), data: d }); return d;
  } catch { return null; }
}
function cset(id, data) {
  cache.set(id, { at: Date.now(), data });
  if (!CID.test(id) || !data || !data.clips || !data.clips.length) return;
  try { fs.mkdirSync(CACHE_DIR, { recursive: true }); fs.writeFileSync(path.join(CACHE_DIR, id + '.json'), JSON.stringify(data)); } catch { /* cache é opcional */ }
}
/* mensagens para o cliente: sem nome de fornecedor (IA, transcrição, yt-dlp...) nem detalhe de configuração */
function neutral(s) {
  return String(s || '').replace(/\s*\((Groq|OpenAI|Gemini)\)/g, '').replace(/\bO Gemini\b/g, 'A IA').replace(/\b([Oo]) (Gemini|Groq|OpenAI)\b/g, (m, a) => (a === 'O' ? 'A' : 'a') + ' IA')
    .replace(/\b(do|ao) (Gemini|Groq|OpenAI)\b/g, (m, a) => (a === 'do' ? 'da' : 'à') + ' IA').replace(/\b(Gemini|Groq|OpenAI|Whisper)\b/g, 'IA').replace(/yt-dlp:?\s*/gi, '');
}
/* mensagem que o CLIENTE pode ver: só avisos sobre o vídeo/arquivo/uso; qualquer outra coisa (cota, chave, servidor, IA, proxy, erro técnico…) vira um aviso genérico */
const GENERICA = 'Não foi possível concluir agora. Tente novamente em alguns minutos.';
const OK_CLIENTE = /^(Seu acesso não inclui|Entre com o seu|Cole um link|Cole o link|Vídeo inválido|Link inválido|Essa live|Esse vídeo não tem|O YouTube disse que o vídeo não está disponível|O vídeo não está disponível|Arquivo não encontrado|O arquivo enviado expirou|Formato não suportado|Arquivo vazio|O arquivo passa de|O corte precisa ter|Tarefa não encontrada|Escreva|Informe|Digite|Preencha|Selecione|Escolha|Envie|Adicione|Nenhum|Sem )/;
const TECNICA = /(chave|API|cota|quota|faturamento|Gemini|Groq|OpenAI|Whisper|yt-dlp|proxy|cookie|Railway|servidor|ffmpeg|HTTP|\b[45]\d\d\b|Detalhe|variáve|configur|token|limite|limitando|plano|modelo|JSON|erro interno|undefined|null|ENOENT|timeout|fetch)/i;
function clientSafe(msg) {
  const raw = neutral(String(msg || '')).trim();
  if (!raw) return '';
  return OK_CLIENTE.test(raw) && !TECNICA.test(raw) ? raw : GENERICA;
}

const mkdir = () => { fs.mkdirSync(CLIPS, { recursive: true }); };
const fmt = (s) => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };

/* ---------- link → ID ---------- */
function videoId(url) {
  let u; try { u = new URL(String(url || '').trim()); } catch { return null; }
  const host = u.hostname.replace(/^(www|m|music)\./, '');
  let id = null;
  if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (u.pathname === '/watch') id = u.searchParams.get('v');
    else { const m = /^\/(?:live|shorts|embed|v)\/([^/?]+)/.exec(u.pathname); if (m) id = m[1]; }
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

/* ---------- yt-dlp ---------- */
let has = null;
function hasYtdlp() {
  return new Promise((ok) => {
    if (has === true) return ok(true);
    const p = spawn(BIN(), ['--version'], { stdio: ['ignore', 'pipe', 'ignore'] });
    p.on('error', () => ok(false));
    p.on('exit', (c) => { has = c === 0; ok(has); });
  });
}
// Cookies: YTDLP_COOKIES_B64 (conteúdo do cookies.txt em base64, ideal para Railway), YTDLP_COOKIES_TXT (conteúdo puro) ou YTDLP_COOKIES (caminho).
// Sempre usa uma cópia gravável, porque o yt-dlp atualiza o arquivo.
function cookiesFile() {
  const e = process.env; let txt = '';
  if (e.YTDLP_COOKIES_B64) txt = Buffer.from(e.YTDLP_COOKIES_B64.trim(), 'base64').toString('utf8');
  else if (e.YTDLP_COOKIES_TXT) txt = e.YTDLP_COOKIES_TXT.replace(/\\n/g, '\n');
  else if (e.YTDLP_COOKIES) { try { txt = fs.readFileSync(e.YTDLP_COOKIES, 'utf8'); } catch (_) { return e.YTDLP_COOKIES; } }
  if (!txt.trim()) return null;
  try { fs.mkdirSync(DIR, { recursive: true }); const f = path.join(DIR, 'cookies.txt'); if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== txt) fs.writeFileSync(f, txt, { mode: 0o600 }); return f; } catch (_) { return null; }
}
// Diagnóstico dos cookies configurados (sem expor nada sensível): ajuda a ver por que o YouTube ainda recusa.
function cookiesInfo() {
  const e = process.env;
  const src = e.YTDLP_COOKIES_B64 ? 'YTDLP_COOKIES_B64' : e.YTDLP_COOKIES_TXT ? 'YTDLP_COOKIES_TXT' : e.YTDLP_COOKIES ? 'YTDLP_COOKIES' : '';
  if (!src) return { set: false };
  const f = cookiesFile(); let txt = ''; try { txt = f ? fs.readFileSync(f, 'utf8') : ''; } catch (_) {}
  const lines = txt.split('\n').filter((l) => l && !l.startsWith('#') && l.split('\t').length >= 7);
  const yt = lines.filter((l) => /(^|\.)(youtube|google)\.com\t/.test(l.split('\t')[0] + '\t'));
  const now = Date.now() / 1000, expired = yt.filter((l) => { const x = Number(l.split('\t')[4]); return x > 0 && x < now; }).length;
  return { set: true, src, lines: lines.length, youtube: yt.length, expired, login: yt.some((l) => /\t(SAPISID|__Secure-3PSID|LOGIN_INFO)\t/.test(l)) };
}
async function run(args, timeoutMs = 120e3) {
  const viaProxy = !!String(process.env.YTDLP_PROXY || '').trim();
  for (let t = 0; ; t++) {
    try { return await runOnce(args, timeoutMs); }
    catch (e) { if (!viaProxy || t >= (/bloqueou/.test(e.message) ? 5 : 3) || !/\b403\b|Forbidden|bloqueou/i.test(e.message)) throw e; await new Promise((r) => setTimeout(r, 1500)); }   // novo IP/sessão a cada tentativa
  }
}
function runOnce(args, timeoutMs = 120e3) {
  return new Promise((ok, bad) => {
    const a = [...args];
    // O YouTube hoje exige um runtime JS (o Node que já roda o VYRAL) para liberar os formatos de vídeo.
    // {SESSAO} no valor de YTDLP_PROXY vira um código novo a cada execução: o yt-dlp usa o MESMO IP para pegar o link e baixar o vídeo
    // (o YouTube amarra o link do vídeo ao IP; com IP rotativo puro dá 403).
    const px = String(process.env.YTDLP_PROXY || '').replace(/\s+/g, '').replace(/^["']|["']$/g, '').replace(/\{SESSAO\}/g, () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4));
    if (px) a.unshift('--proxy', px);
    if (!process.env.YTDLP_NO_JS) a.unshift('--js-runtimes', 'node');
    const ck = cookiesFile(); if (ck) a.unshift('--cookies', ck);
    const p = spawn(BIN(), a, { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    p.stdout.on('data', (d) => { out += d; if (out.length > 5e6) out = out.slice(-5e6); });
    p.stderr.on('data', (d) => { err = (err + d).slice(-4000); });
    const t = setTimeout(() => { p.kill('SIGKILL'); bad(new Error('O YouTube demorou demais para responder.')); }, timeoutMs);
    p.on('error', (e) => { clearTimeout(t); bad(new Error(e.code === 'ENOENT' ? 'O yt-dlp não está instalado no servidor.' : e.message)); });
    p.on('exit', (c) => { clearTimeout(t); c === 0 ? ok({ out, err }) : bad(new Error(friendly(err))); });
  });
}
function friendly(err) {
  const e = String(err || '');
  if (/confirm you.?re not a bot|Sign in to confirm/i.test(e)) {
    const c = cookiesInfo();
    if (!c.set && String(process.env.YTDLP_PROXY || '').trim()) return 'O YouTube bloqueou o IP do proxy nesta tentativa. Tente de novo (cada tentativa usa outro IP).';
    if (!c.set) return 'O YouTube bloqueou este servidor (comum em hospedagem na nuvem). Rode o VYRAL no seu PC ou configure YTDLP_COOKIES_B64 (cookies.txt em base64) nas variáveis do Railway.';
    if (!c.youtube) return 'Os cookies configurados (' + c.src + ') não têm nenhum cookie do youtube.com. Exporte de novo o cookies.txt (formato Netscape) com você logado no YouTube.';
    if (!c.login) return 'Os cookies configurados não mostram uma conta logada no YouTube. Exporte de novo o cookies.txt com você logado.';
    return 'O YouTube recusou mesmo com cookies (' + c.youtube + ' do youtube.com' + (c.expired ? ', ' + c.expired + ' vencidos' : '') + '). Isso acontece quando os cookies foram invalidados (o YouTube os renova no navegador) ou o IP do Railway está barrado. Exporte um cookies.txt novo (janela anônima, logada, aba em youtube.com/robots.txt, exportar e fechar a janela), use um proxy residencial em YTDLP_PROXY ou rode o VYRAL no seu PC.';
  }
  const raw = (e.trim().split('\n').filter((l) => /ERROR/.test(l)).pop() || '').replace(/^ERROR:\s*/, '').slice(0, 200);
  if (/Requested format is not available/i.test(e)) return 'Não achei um formato de vídeo para baixar (o YouTube pode estar limitando este servidor). Detalhe: ' + raw;
  if (/Private video|has been removed|Video unavailable|This video is not available|not made this video available in your country/i.test(e)) return 'O YouTube disse que o vídeo não está disponível (privado, removido, bloqueado na região ou recusado para este servidor). Detalhe: ' + raw;
  if (/live event will begin|Premieres in/i.test(e)) return 'Essa live/estreia ainda não começou.';
  if (/HTTP Error 429|Too Many Requests/i.test(e)) return 'O YouTube limitou os pedidos agora. Tente de novo em alguns minutos.';
  const last = e.trim().split('\n').filter((l) => /ERROR/.test(l)).pop() || e.trim().split('\n').pop() || 'erro desconhecido';
  return 'yt-dlp: ' + last.replace(/^ERROR:\s*/, '').slice(0, 220);
}

/* ---------- legenda json3 → trechos [{s,e,t}] ---------- */
function parseJson3(j) {
  const ev = (j && j.events || []).filter((e) => Array.isArray(e.segs));
  const out = [];
  for (const e of ev) {
    const t = e.segs.map((x) => x.utf8 || '').join('').replace(/\s*\n\s*/g, ' ').replace(/\s+/g, ' ').trim();
    if (!t) continue;
    const s = (e.tStartMs || 0) / 1000, d = (e.dDurationMs || 2000) / 1000;
    if (out.length && out[out.length - 1].t === t) continue;
    out.push({ s, e: s + d, t });
  }
  for (let i = 0; i < out.length - 1; i++) if (out[i].e > out[i + 1].s) out[i].e = Math.max(out[i].s + 0.4, out[i + 1].s);   // legenda automática se sobrepõe
  return out;
}
const LANG_ORDER = [/\.pt-orig\./, /\.pt\./, /\.pt-BR\./, /\.pt[-_]/, /\.en-orig\./, /\.en\./, /\.en[-_]/];
function pickSub(dir, id) {
  const files = fs.readdirSync(dir).filter((f) => f.startsWith(id + '.') && f.endsWith('.json3'));
  for (const re of LANG_ORDER) { const f = files.find((x) => re.test(x)); if (f) return { file: path.join(dir, f), lang: /\.([a-zA-Z-]+)\.json3$/.exec(f)[1] }; }
  return files[0] ? { file: path.join(dir, files[0]), lang: /\.([a-zA-Z-]+)\.json3$/.exec(files[0])[1] } : null;
}

/* ---------- 1) metadados + transcrição ---------- */
async function fetchInfo(id, step, fast) {
  mkdir();
  const dir = fs.mkdtempSync(path.join(DIR, 'a-'));
  try {
    step('Buscando o vídeo e a legenda no YouTube…');
    const VURL = 'https://www.youtube.com/watch?v=' + id;
    // 1) só os dados do vídeo (leve, quase nunca leva 429)
    const { out } = await run(['--no-playlist', '--ignore-no-formats-error', '--skip-download', '--no-warnings', '--extractor-retries', fast ? '1' : '3', '--retry-sleep', 'extractor:exp=2:30',
      '--print', '%(.{id,title,duration,uploader,channel,thumbnail,live_status,chapters})j', VURL], 150e3);
    let meta; try { meta = JSON.parse(out.trim().split('\n').filter(Boolean).pop()); } catch { throw new Error('Não consegui ler os dados do vídeo.'); }
    if (meta.live_status === 'is_live' || meta.live_status === 'is_upcoming') throw new Error('Essa live ainda está no ar (ou não começou). Volte quando ela terminar.');
    // 2) a legenda em separado: é ela que o YouTube mais limita (429). Cada nova tentativa sai por outra sessão/IP do proxy.
    const viaProxy = !!String(process.env.YTDLP_PROXY || '').trim(), MAXS = fast ? (viaProxy ? 2 : 1) : (viaProxy ? 8 : 3);
    for (let t = 0; t < MAXS; t++) {
      let ok = false;
      try {
        if (t) step('Legenda limitada pelo YouTube; tentando de novo… (' + t + '/' + (MAXS - 1) + ')');
        await run(['--no-playlist', '--ignore-no-formats-error', '--skip-download', '--no-simulate', '--no-warnings', '--write-subs', '--write-auto-subs', '--sleep-subtitles', '1',
          '--sub-langs', 'pt.*,pt,en.*,en', '--sub-format', 'json3', '-o', path.join(dir, '%(id)s.%(ext)s'), VURL], 120e3); ok = true;
      } catch (e) { /* 429 ou falha na legenda: confere abaixo se algum arquivo chegou */ }
      if (pickSub(dir, id) || ok) break;   // ok sem arquivo = o vídeo realmente não tem legenda (segue para a transcrição pelo áudio)
      if (t < MAXS - 1) await new Promise((r) => setTimeout(r, viaProxy ? 2000 : 15000));
    }
    const sub = pickSub(dir, id);
    const cues = sub ? parseJson3(JSON.parse(fs.readFileSync(sub.file, 'utf8'))) : [];   // vazio = sem legenda: a transcrição sai do áudio
    return {
      meta: { id, title: meta.title || '', channel: meta.channel || meta.uploader || '', duration: Number(meta.duration) || (cues.length ? cues[cues.length - 1].e : 0), thumb: meta.thumbnail || '', lang: sub && cues.length ? sub.lang : '',
        chapters: (meta.chapters || []).map((c) => ({ t: Math.round(c.start_time || 0), title: String(c.title || '') })).filter((c) => c.title) },
      cues,
    };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

/* ---------- 1b) sem legenda no YouTube: transcrição pelo áudio (Whisper no Groq ou na OpenAI) ---------- */
const FF = process.env.FFMPEG_PATH || 'ffmpeg';
function whisperCfg() {
  const e = process.env;
  if (e.GROQ_API_KEY) return { label: 'Groq', base: e.GROQ_BASE_URL || 'https://api.groq.com/openai/v1', key: e.GROQ_API_KEY, model: e.WHISPER_MODEL || 'whisper-large-v3-turbo' };
  if (e.OPENAI_API_KEY) return { label: 'OpenAI', base: e.OPENAI_BASE_URL || 'https://api.openai.com/v1', key: e.OPENAI_API_KEY, model: e.WHISPER_MODEL || 'whisper-1' };
  return null;
}
const ffrun = (args) => new Promise((ok, bad) => {
  const p = spawn(FF, args, { stdio: ['ignore', 'ignore', 'pipe'] }); let err = '';
  p.stderr.on('data', (d) => { err = (err + d).slice(-1500); });
  p.on('error', () => bad(new Error('O ffmpeg não está instalado no servidor (preciso dele para transcrever pelo áudio).')));
  p.on('exit', (c) => c === 0 ? ok() : bad(new Error('ffmpeg falhou: ' + err.trim().split('\n').pop())));
});
async function whisperChunk(cfg, file, offset, lang, note) {
  for (let tent = 0; tent < 4; tent++) {
    const fd = new FormData();
    fd.append('file', new Blob([fs.readFileSync(file)], { type: 'audio/mpeg' }), 'audio.mp3');
    fd.append('model', cfg.model); fd.append('response_format', 'verbose_json'); fd.append('temperature', '0');
    if (lang) fd.append('language', lang);
    const r = await fetch(cfg.base + '/audio/transcriptions', { method: 'POST', headers: { Authorization: 'Bearer ' + cfg.key }, body: fd, signal: AbortSignal.timeout(180e3) });
    if (r.status === 429 || r.status >= 500) { const w = Math.min(60, Math.max(2, Number(r.headers.get('retry-after')) || 5 * (tent + 1))); if (note) note(r.status === 429 ? 'A transcrição limitou o ritmo; aguardando ' + Math.ceil(w) + ' s…' : null); await new Promise((x) => setTimeout(x, w * 1000)); continue; }
    if (r.status === 401 || r.status === 403) throw new Error('A chave de transcrição (' + cfg.label + ') foi recusada.');
    if (!r.ok) throw new Error('Transcrição (' + cfg.label + ') falhou: ' + (await r.text()).slice(0, 160));
    const d = await r.json();
    return (d.segments || []).filter((x) => String(x.text || '').trim() && !(x.no_speech_prob > 0.85))
      .map((x) => ({ s: offset + Number(x.start), e: offset + Number(x.end), t: String(x.text).replace(/\s+/g, ' ').trim() }));
  }
  throw new Error('A transcrição (' + cfg.label + ') está limitando os pedidos. Tente de novo em alguns minutos.');
}
async function transcribeAudio(id, meta, step) {
  const cfg = whisperCfg();
  if (!cfg) throw Object.assign(new Error('Esse vídeo não tem legenda no YouTube. Para transcrever pelo áudio, configure GROQ_API_KEY (gratuita, em console.groq.com) ou OPENAI_API_KEY nas variáveis do servidor.'), { semLegenda: true });
  mkdir();
  const dir = fs.mkdtempSync(path.join(DIR, 'w-'));
  try {
    step('Sem legenda no YouTube: baixando o áudio para transcrever…');
    await run(['--no-playlist', '--no-warnings', '-f', 'ba[abr<=70]/wa/ba/b', '-x', '--audio-format', 'mp3', '--concurrent-fragments', '4', '--postprocessor-args', 'ffmpeg:-ac 1 -ar 16000 -b:a 32k', '-o', path.join(dir, 'audio.%(ext)s'), 'https://www.youtube.com/watch?v=' + id], 40 * 60e3);
    const src = fs.readdirSync(dir).find((f) => /^audio\./.test(f));
    if (!src) throw new Error('Não consegui baixar o áudio do vídeo.');
    return await transcribeFile(path.join(dir, src), dir, step);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
/* áudio ou vídeo qualquer (ffmpeg) → pedaços de 10 min → Whisper → trechos [{s,e,t}] */
async function transcribeFile(srcPath, dir, step) {
  const cfg = whisperCfg();
  if (!cfg) throw Object.assign(new Error('Para transcrever pelo áudio, configure GROQ_API_KEY (gratuita, em console.groq.com) ou OPENAI_API_KEY nas variáveis do servidor.'), { semLegenda: true });
  {
    const SEG = 600;   // pedaços de 10 min (≈2,5 MB cada), bem abaixo do limite de upload
    await ffrun(['-y', '-i', srcPath, '-vn', '-ac', '1', '-ar', '16000', '-b:a', '32k', '-f', 'segment', '-segment_time', String(SEG), '-reset_timestamps', '1', path.join(dir, 'p%04d.mp3')]);
    const parts = fs.readdirSync(dir).filter((f) => /^p\d+\.mp3$/.test(f)).sort();
    if (!parts.length) throw new Error('O áudio veio vazio.');
    const lang = process.env.WHISPER_LANG === undefined ? 'pt' : process.env.WHISPER_LANG;
    const res = new Array(parts.length); let done = 0, next = 0, bail = null, waitMsg = '';
    const label = () => 'Transcrevendo o áudio… (' + done + '/' + parts.length + ')' + (waitMsg ? ' — ' + waitMsg : '');
    const note = (m) => { waitMsg = m || ''; step(label()); };
    const PAR = Math.max(1, Math.min(8, Number(process.env.WHISPER_PARALLEL) || 4));
    step(label());
    // fila com N trabalhadores: um pedaço lento não segura os outros (antes eram lotes de 3 esperando o mais lento)
    await Promise.all(Array.from({ length: Math.min(PAR, parts.length) }, async () => {
      while (!bail && next < parts.length) {
        const i = next++;
        try { res[i] = await whisperChunk(cfg, path.join(dir, parts[i]), i * SEG, lang, note); waitMsg = ''; } catch (e) { bail = bail || e; }
        done++; step(label());
      }
    }));
    if (bail) throw bail;
    const cues = res.flat().sort((a, b) => a.s - b.s).filter((c) => c.e > c.s);
    if (!cues.length) throw Object.assign(new Error('Não encontrei fala neste vídeo.'), { semLegenda: true });
    return cues;
  }
}

/* ---------- arquivo enviado pelo usuário (sem depender do YouTube) ---------- */
const SRC = path.join(DIR, 'src');
const FID = /^f[a-f0-9]{16}$/;
const UPEXT = { 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm', 'video/x-matroska': 'mkv', 'video/x-m4v': 'm4v', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/webm': 'webm', 'audio/ogg': 'ogg' };
function srcFile(fid) {
  if (!FID.test(String(fid || ''))) return null;
  try { const f = fs.readdirSync(SRC).find((x) => x.startsWith(fid + '.')); return f ? path.join(SRC, f) : null; } catch { return null; }
}
function saveUpload(req, name, maxBytes) {
  return new Promise((ok, bad) => {
    const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    const fromName = (/\.(mp4|mov|webm|mkv|m4v|mp3|m4a|wav|ogg)$/i.exec(String(name || '')) || [])[1];
    const ext = UPEXT[type] || (fromName && fromName.toLowerCase());
    if (!ext) return bad(new Error('Formato não suportado. Use MP4, MOV, WebM, MKV, MP3 ou M4A.'));
    if (Number(req.headers['content-length'] || 0) > maxBytes) return bad(new Error('O arquivo passa de ' + Math.round(maxBytes / 1048576) + ' MB.'));
    fs.mkdirSync(SRC, { recursive: true });
    for (const f of fs.readdirSync(SRC)) { try { if (Date.now() - fs.statSync(path.join(SRC, f)).mtimeMs > 24 * 3600e3) fs.rmSync(path.join(SRC, f), { force: true }); } catch {} }
    const id = 'f' + crypto.randomBytes(8).toString('hex'), file = path.join(SRC, id + '.' + ext), out = fs.createWriteStream(file);
    let n = 0, dead = false;
    const fail = (e) => { if (dead) return; dead = true; out.destroy(); fs.rmSync(file, { force: true }); bad(e); };
    req.on('data', (c) => { n += c.length; if (n > maxBytes) { fail(new Error('O arquivo passa de ' + Math.round(maxBytes / 1048576) + ' MB.')); req.destroy(); } });
    req.on('error', fail); out.on('error', fail);
    req.pipe(out);
    out.on('finish', () => { if (!dead) n > 0 ? ok({ id, name: String(name || 'vídeo').slice(0, 120) }) : fail(new Error('Arquivo vazio.')); });
  });
}
function probeDuration(file) {
  return new Promise((ok) => {
    const p = spawn(FF, ['-hide_banner', '-i', file], { stdio: ['ignore', 'ignore', 'pipe'] }); let err = '';
    p.stderr.on('data', (d) => { err = (err + d).slice(-6000); });
    p.on('error', () => ok(0));
    p.on('exit', () => { const m = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(err); ok(m ? (+m[1]) * 3600 + (+m[2]) * 60 + parseFloat(m[3]) : 0); });
  });
}
/* identidade do arquivo (tamanho + trechos do começo, meio e fim): o mesmo vídeo enviado de novo reaproveita a análise salva */
function fileKey(file) {
  const fd = fs.openSync(file, 'r'); const size = fs.fstatSync(fd).size, h = crypto.createHash('sha1'); h.update(String(size));
  try { for (const pos of [0, Math.max(0, Math.floor(size / 2) - 524288), Math.max(0, size - 1048576)]) { const b = Buffer.alloc(Math.min(1048576, size)); const n = fs.readSync(fd, b, 0, b.length, pos); h.update(b.subarray(0, n)); } }
  finally { fs.closeSync(fd); }
  return 'u' + h.digest('hex').slice(0, 24);
}
function startAnalyzeFile(fid, name, refazer) {
  const file = srcFile(fid);
  if (!file) throw new Error('Arquivo não encontrado (ou expirou). Envie de novo.');
  const { id: jid, j } = newJob('analisar');
  (async () => {
    const mem = cache.get(fid);
    if (mem && !refazer) { j.result = mem.data; j.status = 'ok'; return; }
    const step = (s) => { j.step = s; };
    step('Lendo o arquivo…');
    let key = ''; try { key = fileKey(file); } catch { key = ''; }
    const hit = key && !refazer ? cget(key) : null;
    if (hit) { const data = { ...hit, cached: true, meta: { ...hit.meta, id: fid } }; cache.set(fid, { at: Date.now(), data }); j.result = data; j.status = 'ok'; j.step = 'Pronto'; return; }
    const dur = await probeDuration(file);
    const title = String(name || 'Vídeo enviado').replace(/\.[A-Za-z0-9]{2,4}$/, '').slice(0, 140);
    const done = (data) => { cache.set(fid, { at: Date.now(), data }); if (key) cset(key, { ...data, meta: { ...data.meta, id: key } }); j.result = data; j.status = 'ok'; j.step = 'Pronto'; };
    mkdir();
    const dir = fs.mkdtempSync(path.join(DIR, 'w-'));
    try {
      let fallback = !gem.enabled();
      if (!fallback) {
        // Gemini ouve o áudio em partes de 20 min (bem mais rápido que a transcrição)
        try {
          step('Preparando o áudio…');
          const SEG = 1200;
          await ffrun(['-y', '-i', file, '-vn', '-ac', '1', '-ar', '16000', '-b:a', '32k', '-f', 'segment', '-segment_time', String(SEG), '-reset_timestamps', '1', path.join(dir, 'g%04d.mp3')]);
          const parts = fs.readdirSync(dir).filter((f) => /^g\d+\.mp3$/.test(f)).sort().map((f, i) => ({ file: path.join(dir, f), off: i * SEG }));
          if (!parts.length) throw new Error('O áudio veio vazio.');
          const g = await gem.analyzeAudio(parts, dur, step, MIN, MAX);
          const total = dur || g.duracao || 0;
          const clips = pick(finalizeVideo(g.cortes, total), total);
          if (!clips.length) throw new Error('O Gemini não encontrou cortes neste vídeo.');
          const meta = { id: fid, source: 'file', title: title || g.titulo || 'Vídeo enviado', channel: '', duration: total || clips[clips.length - 1].end, thumb: '', lang: 'análise do áudio', chapters: [] };
          const tp = g.topicos.map((t) => ({ t: Math.round(t.t), title: t.title })).sort((x, y) => x.t - y.t).filter((t, i, arr) => !i || t.t - arr[i - 1].t >= 60);
          return done({ meta, origem: 'gemini', iaErro: '', resumo: String(g.resumo || '').slice(0, 600), topics: tp, clips, transcript: [] });
        } catch (e) {
          if (!whisperCfg()) throw e;   // sem reserva: mostra o erro
          step('Tentando outro método de análise…'); fallback = true;
          for (const f of fs.readdirSync(dir)) fs.rmSync(path.join(dir, f), { force: true });
        }
      }
      const cues = await transcribeFile(file, dir, step);
      const meta = { id: fid, source: 'file', title, channel: '', duration: dur || cues[cues.length - 1].e, thumb: '', lang: 'transcrito do áudio', chapters: [] };
      const an = await analyzeCues(meta, cues, step);
      done({ meta, ...an, transcript: cues.map((c) => [Math.round(c.s * 10) / 10, Math.round(c.e * 10) / 10, c.t]) });
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  })().catch((e) => { j.status = 'erro'; j.error = e.message; j.semLegenda = !!e.semLegenda; });
  return jid;
}

/* ---------- transcrição enviada pela extensão do Chrome (o navegador do usuário buscou no YouTube) ---------- */
function startImport(b) {
  const id = String(b.id || '');
  if (!/^[A-Za-z0-9_-]{11}$/.test(id)) throw new Error('Vídeo inválido.');
  const raw = Array.isArray(b.cues) ? b.cues.slice(0, 40000) : [];
  const cues = raw.map((c) => ({ s: Number(c[0]), e: Number(c[1]), t: String(c[2] || '').replace(/\s+/g, ' ').trim().slice(0, 500) }))
    .filter((c) => Number.isFinite(c.s) && Number.isFinite(c.e) && c.t && c.e >= c.s).sort((x, y) => x.s - y.s);
  if (cues.length < 3) throw new Error('A extensão não trouxe a transcrição deste vídeo.');
  for (let i = 0; i < cues.length - 1; i++) if (cues[i].e > cues[i + 1].s) cues[i].e = Math.max(cues[i].s + 0.1, cues[i + 1].s);
  const { id: jid, j } = newJob('analisar');
  (async () => {
    const hit = cget(id);
    if (hit) { j.result = { ...hit, cached: true }; j.status = 'ok'; return; }
    const step = (x) => { j.step = x; };
    const meta = { id, title: String(b.title || '').slice(0, 160), channel: String(b.channel || '').slice(0, 100), duration: Number(b.duration) || cues[cues.length - 1].e,
      thumb: 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg', lang: String(b.lang || 'legenda do YouTube').slice(0, 30), chapters: [] };
    const an = await analyzeCues(meta, cues, step);
    const data = { meta, ...an, transcript: cues.map((c) => [Math.round(c.s * 10) / 10, Math.round(c.e * 10) / 10, c.t]) };
    cset(id, data);
    j.result = data; j.status = 'ok'; j.step = 'Pronto';
  })().catch((e) => { j.status = 'erro'; j.error = e.message; });
  return jid;
}

/* ---------- 2) análise por IA ---------- */
function windows(cues, maxChars = 18000) {
  const w = []; let cur = [], n = 0;
  for (const c of cues) {
    const line = '[' + Math.round(c.s) + '] ' + c.t + '\n';
    if (n + line.length > maxChars && cur.length) { w.push(cur); cur = []; n = 0; }
    cur.push(c); n += line.length;
  }
  if (cur.length) w.push(cur);
  return w;
}
const SYS = 'Você é um editor de cortes virais para Reels, TikTok e Shorts, em português do Brasil. Responda sempre e somente com JSON válido.';
function promptWin(title, cues) {
  const body = cues.map((c) => '[' + Math.round(c.s) + '] ' + c.t).join('\n');
  return `Vídeo: "${title}"
Abaixo está um trecho da transcrição. Cada linha começa com o tempo em segundos entre colchetes.

"""
${body}
"""

Devolva JSON no formato:
{"topicos":[{"inicio":SEGUNDOS,"titulo":"assunto em até 8 palavras"}],
 "cortes":[{"inicio":SEGUNDOS,"fim":SEGUNDOS,"principal":true_ou_false,"titulo":"manchete curta com o fato concreto (até 12 palavras, sem enrolação)","gancho":"frase de abertura impactante do corte","nota":NUMERO_1_A_10,"motivo":"por que esse trecho pode viralizar (ou não)"}]}

Regras:
- de 1 a 4 tópicos, na ordem do vídeo;
- aja como um ROTEIRISTA EXPERT e editor de narrativas. Escolha SOMENTE os cortes principais: histórias e argumentos com começo, meio e fim completos (gancho que prende → desenvolvimento → desfecho, virada ou conclusão), que funcionem sozinhos para quem nunca viu o resto do vídeo;
- POUCOS E BONS: em média 1 corte a cada 8 a 10 minutos de transcrição, e pode ser zero. Não precisa cobrir o trecho inteiro: se uma parte não tem uma narrativa completa, não crie corte nela;
- descarte: introdução, vinheta, avisos, pedido de inscrição, agradecimentos, enrolação, momentos soltos sem desfecho, repetições e o que depende de contexto de outra parte;
- o corte começa já no gancho (primeira frase que prende) e termina quando a história ou a ideia se resolve, em frase completa, nem antes nem depois. Duração de ${MIN} a ${MAX} segundos; quando a narrativa precisar, use perto de ${MAX};
- "nota" (1 a 10) = chance de VIRALIZAR: gancho forte nos 3 primeiros segundos, emoção, polêmica, revelação, humor, dado surpreendente, história com começo-meio-fim, frase de efeito. Seja rigoroso e só inclua cortes com nota 7 ou mais;
- "principal": true apenas no melhor corte de cada assunto (nota mais alta); nos demais, false;
- use apenas tempos que aparecem na transcrição (inteiros);
- não invente nada que não esteja no texto.`;
}
async function aiWindow(title, cues) {
  const r = await ai.chatJSON({ system: SYS, user: promptWin(title, cues), maxTokens: 4000, temperature: 0.3 });
  const d = r && r.data || {};
  return { topicos: Array.isArray(d.topicos) ? d.topicos : [], cortes: Array.isArray(d.cortes) ? d.cortes : [] };
}
/* ajusta o corte às frases (começo de um trecho, fim de um trecho), entre MIN e MAX segundos */
function snap(c, cues, total) {
  const near = (t) => { let k = 0; for (let i = 0; i < cues.length; i++) { if (cues[i].s <= t + 0.6) k = i; else break; } return k; };
  let a = near(Number(c.inicio) || 0);
  let b = near(Math.max(Number(c.fim) || 0, Number(c.inicio) || 0));
  if (cues[b].e < (Number(c.fim) || 0) - 1 && b < cues.length - 1) b++;
  while (cues[b].e - cues[a].s < MIN && b < cues.length - 1) b++;
  while (cues[b].e - cues[a].s < MIN && a > 0) a--;
  while (cues[b].e - cues[a].s > MAX && b > a) b--;
  const start = cues[a].s, end = Math.min(cues[b].e, total || Infinity);
  return { start: +start.toFixed(1), end: +end.toFixed(1), dur: +(end - start).toFixed(1), a, b };
}
/* plano B (IA fora do ar/sem chave): corta nas pausas da fala */
function byPauses(cues, total) {
  const out = []; let a = 0;
  for (let i = 0; i < cues.length; i++) {
    const dur = cues[i].e - cues[a].s, gap = i < cues.length - 1 ? cues[i + 1].s - cues[i].e : 99;
    if ((dur >= 45 && gap > 1.2 && /[.!?…]$/.test(cues[i].t)) || dur >= 75 || i === cues.length - 1) {
      if (dur >= MIN) { const first = cues.slice(a, i + 1).map((c) => c.t).join(' ').split(/(?<=[.!?])\s/)[0]; out.push({ inicio: cues[a].s, fim: cues[i].e, titulo: first.slice(0, 90), gancho: first.slice(0, 120), nota: null, motivo: '' }); }
      a = i + 1;
    }
  }
  return out;
}
function finalize(clips, cues, total, max) {
  const kept = [];
  const sn = clips.map((c) => ({ c, s: snap(c, cues, total) })).filter((x) => x.s.dur >= 10)
    .sort((x, y) => (Number(y.c.nota) || 5) - (Number(x.c.nota) || 5));
  for (const x of sn) {
    const pr = x.c.principal === true;   // o corte principal pode conter os momentos fortes; só não repete outro principal
    const ov = kept.some((k) => k.principal === pr && Math.min(k.end, x.s.end) - Math.max(k.start, x.s.start) > 0.3 * Math.min(k.dur, x.s.dur));
    if (ov) continue;
    const txt = cues.slice(x.s.a, x.s.b + 1).map((c) => c.t).join(' ');
    kept.push({ principal: pr, start: x.s.start, end: x.s.end, dur: x.s.dur, title: String(x.c.titulo || '').trim().slice(0, 140), hook: String(x.c.gancho || '').trim().slice(0, 200),
      score: x.c.nota == null ? null : Math.max(1, Math.min(10, Number(x.c.nota) || 0)), why: String(x.c.motivo || '').slice(0, 200), text: txt.slice(0, 1200) });
    if (kept.length >= max) break;
  }
  return kept;
}
/* cobertura total: trechos do vídeo que a IA não aproveitou (≥ MIN s) viram cortes pelas pausas, sem nota */
function fillGaps(list, cues, total) {
  const used = list.map((c) => [c.start, c.end]).sort((a, b) => a[0] - b[0]);
  const gaps = []; let pos = 0;
  for (const [s, e] of used) { if (s - pos >= MIN) gaps.push([pos, s]); pos = Math.max(pos, e); }
  if ((total || cues[cues.length - 1].e) - pos >= MIN) gaps.push([pos, Infinity]);
  const extra = [];
  for (const [g0, g1] of gaps) {
    const sub = cues.filter((c) => c.s >= g0 - 0.01 && c.e <= g1 + 0.01);
    if (sub.length) extra.push(...finalize(byPauses(sub, total), sub, total, Infinity).filter((c) => c.dur >= MIN));
  }
  return list.concat(extra).sort((a, b) => a.start - b.start);
}
async function analyzeCues(meta, cues, step) {
  const wins = windows(cues), topics = [], clips = []; let iaOk = false, lastErr = '';
  let done = 0;
  const q = wins.map((w, i) => async () => {
    try { const r = await aiWindow(meta.title, w); topics.push(...r.topicos); clips.push(...r.cortes); iaOk = true; }
    catch (e) { lastErr = e.message; }
    step('A IA está analisando a transcrição… (' + (++done) + '/' + wins.length + ')');
    return i;
  });
  for (let i = 0; i < q.length; i += 3) await Promise.all(q.slice(i, i + 3).map((f) => f()));
  const max = Infinity; // o vídeo inteiro é analisado: sem teto de cortes
  let list = finalize(clips, cues, meta.duration, max), origem = 'ia';
  if (!list.length) { list = finalize(byPauses(cues, meta.duration), cues, meta.duration, max); origem = 'pausas'; }
  else list = pick(list, meta.duration);   // só as narrativas principais (sem preencher lacunas)
  // tópicos: capítulos do próprio YouTube, se existirem; senão os da IA (sem repetir tópicos muito próximos)
  let tp = meta.chapters.length ? meta.chapters.map((c) => ({ t: c.t, title: c.title })) : topics.map((t) => ({ t: Math.max(0, Math.round(Number(t.inicio) || 0)), title: String(t.titulo || '').trim() })).filter((t) => t.title)
    .sort((a, b) => a.t - b.t).filter((t, i, a) => !i || t.t - a[i - 1].t >= 60);
  let resumo = '';
  if (iaOk && tp.length) {
    try {
      step('Escrevendo o resumo…');
      const r = await ai.chatJSON({ system: SYS, user: `Vídeo: "${meta.title}" (${fmt(meta.duration)}).\nTópicos em ordem: ${tp.slice(0, 60).map((t) => fmt(t.t) + ' ' + t.title).join(' | ')}\nEscreva em JSON {"resumo":"2 a 3 frases dizendo do que trata o vídeo, sem inventar"}`, maxTokens: 400, temperature: 0.3 });
      resumo = String(r.data && r.data.resumo || '').slice(0, 600);
    } catch { /* resumo é opcional */ }
  }
  return { origem, iaErro: iaOk ? '' : lastErr, resumo, topics: tp, clips: list };
}


/* só os principais: nota ≥ 7 (ou os 3 melhores, se poucos passarem) e no máximo 1 corte a cada ~8 min de vídeo (entre 3 e 15) */
function pick(list, total) {
  if (!list.length) return list;
  const sc = (c) => (c.score == null ? 5 : c.score);
  const dur = total || list[list.length - 1].end, N = Math.max(3, Math.min(15, Number(process.env.YT_MAX_CORTES) || Math.ceil(dur / 60 / 8)));
  const byScore = list.slice().sort((a, b) => sc(b) - sc(a) || b.dur - a.dur);
  let good = byScore.filter((c) => sc(c) >= 7);
  if (good.length < Math.min(3, list.length)) good = byScore.slice(0, Math.min(3, list.length));
  return good.slice(0, N).sort((a, b) => a.start - b.start);
}

/* cortes vindos do Gemini (sem transcrição para ajustar): limita a 30 s–3 min, tira sobreposição entre cortes do mesmo tipo */
function finalizeVideo(raw, total) {
  const cl = raw.map((c) => {
    let st = Math.max(0, c._s), en = c._e;
    if (total) en = Math.min(en, total);
    if (en - st > MAX) en = st + MAX;
    if (en - st < MIN && (!total || st + MIN <= total)) en = st + MIN;
    return { c, st, en, dur: en - st };
  }).filter((x) => x.dur >= MIN - 0.5).sort((x, y) => (Number(y.c.nota) || 5) - (Number(x.c.nota) || 5));
  const kept = [];
  for (const x of cl) {
    const pr = x.c.principal === true;
    if (kept.some((k) => k.principal === pr && Math.min(k.end, x.en) - Math.max(k.start, x.st) > 0.3 * Math.min(k.dur, x.dur))) continue;
    kept.push({ principal: pr, start: +x.st.toFixed(1), end: +x.en.toFixed(1), dur: +x.dur.toFixed(1), title: String(x.c.titulo || '').trim().slice(0, 140), hook: String(x.c.gancho || '').trim().slice(0, 200),
      score: x.c.nota == null ? null : Math.max(1, Math.min(10, Number(x.c.nota) || 0)), why: String(x.c.motivo || '').slice(0, 200), text: String(x.c.texto || '').slice(0, 1200) });
  }
  return kept.sort((a, b) => a.start - b.start);
}

/* ---------- jobs ---------- */
function newJob(kind) {
  for (const [k, v] of jobs) if (v.exp < Date.now()) jobs.delete(k);
  const id = crypto.randomBytes(8).toString('hex'), j = { kind, status: 'run', step: 'Iniciando…', exp: Date.now() + 3 * 3600e3 };
  jobs.set(id, j); return { id, j };
}
const getJob = (id) => jobs.get(id);

function startAnalyze(url, refazer) {
  const id = videoId(url);
  if (!id) throw new Error('Cole um link do YouTube (youtube.com/watch, youtu.be, /live ou /shorts).');
  const { id: jid, j } = newJob('analisar');
  (async () => {
    const hit = refazer ? null : cget(id);
    if (hit) { j.result = { ...hit, cached: true }; j.status = 'ok'; j.step = 'Pronto'; return; }
    const step = (s) => { j.step = s; };
    let got = null;
    if (gem.enabled()) {
      // 1) legenda do YouTube (rápida e exata) por até 45 s; 2) sem legenda ou bloqueado: o Gemini assiste ao vídeo pelo link
      step('Buscando a legenda no YouTube…');
      try { got = await Promise.race([fetchInfo(id, step, true), new Promise((_, rej) => setTimeout(() => rej(new Error('tempo')), 45e3))]); }
      catch (e) { got = null; if (/ainda está no ar/.test(e.message)) throw e; }
      if (!got || !got.cues.length) {
        const meta = (got && got.meta) || await gem.basicMeta(id);
        try {
          const g = await gem.analyze(id, meta.duration, step, MIN, MAX);
          if (!meta.title && g.titulo) meta.title = g.titulo;
          if (!meta.duration) meta.duration = g.duracao || 0;
          const clips = pick(finalizeVideo(g.cortes, meta.duration), meta.duration);
          if (clips.length) {
            if (!meta.duration) meta.duration = clips[clips.length - 1].end;
            meta.lang = 'análise do vídeo';
            const tp = meta.chapters && meta.chapters.length ? meta.chapters.map((c) => ({ t: c.t, title: c.title })) : g.topicos.map((t) => ({ t: Math.round(t.t), title: t.title }))
              .sort((x, y) => x.t - y.t).filter((t, i, arr) => !i || t.t - arr[i - 1].t >= 60);
            const data = { meta, origem: 'gemini', iaErro: '', resumo: String(g.resumo || '').slice(0, 600), topics: tp, clips, transcript: [] };
            cset(id, data);
            j.result = data; j.status = 'ok'; j.step = 'Pronto'; return;
          }
          throw new Error('O Gemini não encontrou cortes neste vídeo.');
        } catch (e) {
          if (!whisperCfg()) throw e;   // sem reserva: mostra o erro
          step('Tentando outro método de análise…');
          got = { meta, cues: [] };
        }
      }
    } else {
    // Com proxy residencial rotativo cada nova tentativa sai por outro IP: tenta de novo quase na hora.
    const viaProxy = !!String(process.env.YTDLP_PROXY || '').trim(), MAXT = viaProxy ? 6 : 2;
    for (let t = 0; ; t++) {
      try { got = await fetchInfo(id, step); break; }
      catch (e) {
        if (t >= MAXT || !/limitou os pedidos/.test(e.message)) throw e;
        const w = viaProxy ? 3 * (t + 1) : 30 * (t + 1);
        step('O YouTube limitou os pedidos; ' + (viaProxy ? 'trocando de IP e tentando de novo' : 'esperando ' + w + ' s para tentar de novo') + '… (' + (t + 1) + '/' + MAXT + ')');
        await new Promise((r) => setTimeout(r, w * 1000));
      }
    }
    }
    const meta = got.meta; let cues = got.cues;
    if (!cues.length) { cues = await transcribeAudio(id, meta, step); meta.lang = 'transcrito do áudio'; if (!meta.duration) meta.duration = cues[cues.length - 1].e; }
    const an = await analyzeCues(meta, cues, step);
    const data = { meta, ...an, transcript: cues.map((c) => [Math.round(c.s * 10) / 10, Math.round(c.e * 10) / 10, c.t]) };
    cset(id, data);
    j.result = data; j.status = 'ok'; j.step = 'Pronto';
  })().catch((e) => { j.status = 'erro'; j.error = e.message; j.semLegenda = !!e.semLegenda; });
  return jid;
}

function startClip(vid, start, end) {
  const isFile = FID.test(String(vid || ''));
  if (!isFile && !/^[A-Za-z0-9_-]{11}$/.test(String(vid || ''))) throw new Error('Vídeo inválido.');
  if (isFile && !srcFile(vid)) throw new Error('O arquivo enviado expirou. Envie de novo.');
  start = Math.max(0, Number(start) || 0); end = Number(end) || 0;
  if (!(end - start >= 3) || end - start > 300) throw new Error('O corte precisa ter entre 3 e 300 segundos.');
  const { id: jid, j } = newJob('corte');
  mkdir();
  for (const f of fs.readdirSync(CLIPS)) { try { if (Date.now() - fs.statSync(path.join(CLIPS, f)).mtimeMs > 6 * 3600e3) fs.rmSync(path.join(CLIPS, f), { force: true }); } catch {} }
  (async () => {
    const raw = path.join(CLIPS, jid + '-raw.mp4'), fin = path.join(CLIPS, jid + '.mp4');
    if (isFile) {   // corte direto do arquivo enviado, recodificado em MP4 H.264 + AAC
      j.step = 'Cortando o trecho (' + fmt(start) + ' – ' + fmt(end) + ')…';
      await ffrun(['-y', '-ss', start.toFixed(2), '-i', srcFile(vid), '-t', (end - start).toFixed(2), '-map', '0:v:0?', '-map', '0:a:0?', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', fin]);
      j.file = jid; j.status = 'ok'; j.step = 'Pronto'; return;
    }
    j.step = 'Baixando só o trecho do YouTube (' + fmt(start) + ' – ' + fmt(end) + ')…';
    await run(['--no-playlist', '--no-warnings', '-f', 'bv*[height<=1080][vcodec^=avc1]+ba[acodec^=mp4a]/bv*[height<=1080]+ba/b[height<=1080]/b/bv*+ba/best', '--merge-output-format', 'mp4',
      '--download-sections', '*' + start.toFixed(2) + '-' + end.toFixed(2), '--force-keyframes-at-cuts', '-o', raw, 'https://www.youtube.com/watch?v=' + vid], 15 * 60e3);
    const real = fs.existsSync(raw) ? raw : fs.readdirSync(CLIPS).filter((f) => f.startsWith(jid + '-raw')).map((f) => path.join(CLIPS, f))[0];
    if (!real) throw new Error('O download terminou, mas o arquivo não apareceu.');
    j.step = 'Preparando o vídeo…';
    if (await media.hasFfmpeg()) { const o = await media.toMp4(real); fs.renameSync(o, fin); fs.rmSync(real, { force: true }); } else fs.renameSync(real, fin);
    j.file = jid; j.status = 'ok'; j.step = 'Pronto';
  })().catch((e) => { j.status = 'erro'; j.error = e.message; });
  return jid;
}
function clipFile(id) {
  if (!/^[a-f0-9]{16}$/.test(String(id || ''))) return null;
  const f = path.join(CLIPS, id + '.mp4');
  return fs.existsSync(f) ? f : null;
}
async function info() { return { ytdlp: await hasYtdlp(), ffmpeg: await media.hasFfmpeg(), cookies: cookiesInfo(), ai: ai.info().configured, gemini: gem.enabled(), audio: !!whisperCfg(), minDur: MIN, maxDur: MAX }; }

module.exports = { neutral, clientSafe, startImport, saveUpload, startAnalyzeFile, srcFile, probeDuration, videoId, parseJson3, snap, finalize, pick, byPauses, windows, startAnalyze, startClip, getJob, clipFile, info, fmt };
