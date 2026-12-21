// Cortes sem baixar nada pelo servidor: o Gemini recebe o LINK do YouTube (vídeos públicos) ou o ÁUDIO de um arquivo enviado
// e devolve tópicos, resumo e cortes com tempos. Precisa de GEMINI_API_KEY (ou AI_API_KEY com AI_PROVIDER=gemini). Opcionais:
//   GEMINI_VIDEO_MODEL (padrão gemini-flash-latest), YT_GEMINI=0 (desliga), GEMINI_API_BASE (testes),
//   YT_GEMINI_SEG (segundos por chamada em links, padrão 1200), YT_GEMINI_PAR (chamadas ao mesmo tempo, padrão 2).
const fs = require('fs');
const ai = require('./ai');

const KEY = () => process.env.GEMINI_API_KEY || ((process.env.AI_PROVIDER || 'gemini').toLowerCase() === 'gemini' ? process.env.AI_API_KEY : '') || '';
const BASE = () => (process.env.GEMINI_API_BASE || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, '');
const UPBASE = () => BASE().replace(/\/v1beta$/, '/upload/v1beta');
const enabled = () => !!KEY() && process.env.YT_GEMINI !== '0';
const MODELS = () => [...new Set([process.env.GEMINI_VIDEO_MODEL, 'gemini-flash-latest', 'gemini-3-flash-preview'].filter(Boolean))];
// ~100 tokens por segundo de vídeo (resolução baixa + áudio): fatias de 20 min ficam em ~120 mil tokens, abaixo do limite por minuto do plano gratuito
const SEG = () => Math.max(300, Number(process.env.YT_GEMINI_SEG) || 1200);
const PAR = () => Math.max(1, Math.min(4, Number(process.env.YT_GEMINI_PAR) || 2));
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fmt = (s) => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };

/* "12:34", "1:02:03" ou "754" → segundos */
function parseTime(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  const s = String(v == null ? '' : v).trim().replace(',', '.');
  if (!s) return NaN;
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s);
  const p = s.split(':').map(Number);
  if (p.some((x) => !Number.isFinite(x)) || p.length > 3) return NaN;
  return p.reduce((a, x) => a * 60 + x, 0);
}

/* título, canal, miniatura e duração sem o yt-dlp (oEmbed + página do vídeo) */
async function basicMeta(id) {
  const m = { id, title: '', channel: '', duration: 0, thumb: 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg', lang: '', chapters: [] };
  const url = 'https://www.youtube.com/watch?v=' + id;
  await Promise.all([
    (async () => {
      try {
        const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(url), { signal: AbortSignal.timeout(8000) });
        if (r.ok) { const d = await r.json(); m.title = String(d.title || ''); m.channel = String(d.author_name || ''); if (d.thumbnail_url) m.thumb = d.thumbnail_url; }
      } catch { /* opcional */ }
    })(),
    (async () => {
      try {
        const r = await fetch(url, { headers: { 'user-agent': UA, 'accept-language': 'pt-BR,pt;q=0.9,en;q=0.8', cookie: 'CONSENT=YES+1; SOCS=CAI' }, signal: AbortSignal.timeout(10000) });
        const t = await r.text(); const x = /"lengthSeconds":"(\d+)"/.exec(t); if (x) m.duration = Number(x[1]);
        if (!m.title) { const y = /<title>(.*?)<\/title>/.exec(t); if (y) m.title = y[1].replace(/ - YouTube$/, ''); }
      } catch { /* opcional */ }
    })(),
  ]);
  return m;
}

function prompt(a, b, MIN, MAX, audio) {
  const que = audio ? 'o áudio' : 'o vídeo';
  const parte = audio ? 'Analise o áudio INTEIRO, do começo ao fim.' : b ? `Analise SOMENTE o trecho de ${fmt(a)} a ${fmt(b)} (tempos do vídeo completo).` : 'Analise o vídeo INTEIRO, do começo ao fim.';
  const tempos = audio ? 'contados desde o INÍCIO DESTE ÁUDIO' : 'contados desde o INÍCIO DO VÍDEO COMPLETO';
  return `Você é um editor de cortes virais para Reels, TikTok e Shorts, em português do Brasil. ${audio ? 'Ouça o áudio.' : 'Assista ao vídeo e ouça o áudio.'} ${parte}

Devolva SOMENTE JSON, neste formato (todos os tempos como MM:SS ou H:MM:SS, ${tempos}):
{"titulo_video":"título sugerido","duracao":"duração total",
 "resumo":"2 a 3 frases dizendo do que trata ${b ? 'este trecho' : que}",
 "topicos":[{"inicio":"MM:SS","titulo":"assunto em até 8 palavras"}],
 "cortes":[{"inicio":"MM:SS","fim":"MM:SS","principal":true_ou_false,"titulo":"manchete curta com o fato concreto (até 12 palavras)","gancho":"frase de abertura impactante do corte","nota":NUMERO_1_A_10,"motivo":"por que esse trecho pode viralizar (1 frase)","texto":"o que é dito no corte, fiel ao áudio, até 500 caracteres"}]}

Regras:
- aja como um ROTEIRISTA EXPERT e editor de narrativas. Escolha SOMENTE os cortes principais: histórias e argumentos com começo, meio e fim completos (um gancho que prende → desenvolvimento → desfecho, virada ou conclusão). Cada corte tem de funcionar sozinho para quem nunca viu o resto d${audio ? 'o áudio' : 'o vídeo'};
- POUCOS E BONS: em média 1 corte a cada 8 a 10 minutos. Não precisa cobrir ${b ? 'o trecho' : que} inteiro: se uma parte não tem uma narrativa completa, não crie corte nela;
- descarte: introdução, vinheta, avisos, pedido de inscrição, agradecimentos, enrolação, momentos soltos sem desfecho, repetições e qualquer trecho que dependa de contexto de outra parte;
- o corte começa já no gancho (primeira frase que prende, sem aquecimento) e termina quando a história ou a ideia se resolve, em frase completa, nem antes nem depois. Duração de ${MIN} a ${MAX} segundos; quando a narrativa precisar, use perto de ${MAX};
- "nota" (1 a 10) = chance de VIRALIZAR: gancho forte nos 3 primeiros segundos, emoção, polêmica, revelação, humor, dado surpreendente, história com começo-meio-fim, frase de efeito. Seja rigoroso e só inclua cortes com nota 7 ou mais;
- "principal": true apenas no melhor corte ${b ? 'do trecho' : 'de cada assunto'} (os de nota mais alta); nos demais, false;
- de 1 a 6 tópicos, na ordem d${audio ? 'o áudio' : 'o vídeo'};
- não invente nada que não esteja ${audio ? 'no áudio' : 'no vídeo'}.`;
}

/* espera pedida pelo Gemini num 429: lê "retryDelay":"18s" do corpo (ou o cabeçalho) */
function waitFrom(r, txt, tent) {
  let w = Number(r.headers.get('retry-after')) || 0;
  const m = /"retryDelay"\s*:\s*"([\d.]+)s"/.exec(txt || ''); if (m) w = Math.max(w, Number(m[1]));
  return Math.min(60, Math.max(3, (w || 6 * (tent + 1)) + 1));
}

/* src: { id } (link do YouTube) ou { uri, mime } (arquivo já no Gemini). a/b: recorte em segundos (só links). */
async function call(src, a, b, MIN, MAX, step) {
  let lastErr;
  const audio = !!src.uri && !/^video/.test(src.mime || '');
  for (const model of MODELS()) {
    for (let tent = 0; tent < 6; tent++) {
      let part;
      if (src.uri) part = { file_data: { file_uri: src.uri, mime_type: src.mime } };
      else { part = { file_data: { file_uri: 'https://www.youtube.com/watch?v=' + src.id } }; if (b) part.video_metadata = { start_offset: Math.floor(a) + 's', end_offset: Math.ceil(b) + 's' }; }
      const gen = { responseMimeType: 'application/json', temperature: 0.3, maxOutputTokens: 32000 }; if (!audio) gen.mediaResolution = 'MEDIA_RESOLUTION_LOW';
      const body = { contents: [{ parts: [part, { text: prompt(a, b, MIN, MAX, audio) }] }], generationConfig: gen };
      let r;
      try { r = await fetch(BASE() + '/models/' + model + ':generateContent', { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': KEY() }, body: JSON.stringify(body), signal: AbortSignal.timeout(420e3) }); }
      catch (e) { lastErr = new Error('O Gemini demorou demais ou não respondeu.'); break; }
      const txt = await r.text();
      if (r.status === 429 || r.status === 503 || r.status === 500) {
        if (r.status === 429 && /PerDay|per day|daily/i.test(txt) && !/PerMinute/i.test(txt)) { lastErr = new Error('A cota diária do Gemini acabou (plano gratuito). Ative o faturamento no Google AI Studio ou tente amanhã.'); break; }
        const w = waitFrom(r, txt, tent);
        if (step) step('Aguardando um instante; tentando de novo em ' + Math.ceil(w) + ' s…');
        lastErr = new Error('O Gemini está limitando os pedidos (cota por minuto). ' + (/token/i.test(txt) ? 'O plano atual não comporta um vídeo tão longo de uma vez: diminua YT_GEMINI_SEG ou ative o faturamento.' : 'Tente de novo em alguns minutos.'));
        await sleep(w * 1000); continue;
      }
      if (r.status === 401 || r.status === 403) throw new Error('A chave do Gemini foi recusada (' + r.status + '). Confira GEMINI_API_KEY.');
      if (r.status === 404) { lastErr = new Error('Modelo ' + model + ' indisponível.'); break; }   // tenta o próximo modelo
      if (!r.ok) {
        if (/private|unavailable|not (be )?accessible|age|restricted|permission/i.test(txt)) throw new Error('O Gemini não conseguiu abrir este vídeo. Ele precisa ser público (não privado, não restrito por idade e não pode ser uma live em andamento).');
        lastErr = new Error('Gemini: ' + txt.slice(0, 200)); break;
      }
      let d; try { d = JSON.parse(txt); } catch { lastErr = new Error('Resposta inválida do Gemini.'); break; }
      const out = (d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts || []).map((p) => p.text || '').join('');
      if (!out.trim()) { lastErr = new Error('O Gemini não devolveu resultado (o conteúdo pode estar bloqueado ou indisponível).'); break; }
      try { return ai.parseJSON(out); } catch { lastErr = new Error('O Gemini devolveu um JSON inválido.'); break; }
    }
  }
  throw lastErr || new Error('O Gemini falhou.');
}

/* junta as respostas das fatias → tempos em segundos. outs: [{ d, off, b, rel }]; rel = tempos relativos à fatia (arquivos) */
function merge(outs, total) {
  let duracao = total || 0, titulo = '', resumo = ''; const topicos = [], cortes = [];
  outs.forEach((o) => {
    const d = o.d || {}, a = o.off || 0;
    const dur = parseTime(d.duracao); if (!duracao && dur > 0 && !o.rel) duracao = dur;
    if (!titulo && d.titulo_video) titulo = String(d.titulo_video);
    if (!resumo && d.resumo) resumo = String(d.resumo);
    let tp = (Array.isArray(d.topicos) ? d.topicos : []).map((t) => ({ t: parseTime(t.inicio), title: String(t.titulo || '').trim() }));
    let cs = (Array.isArray(d.cortes) ? d.cortes : []).map((c) => ({ ...c, _s: parseTime(c.inicio), _e: parseTime(c.fim) })).filter((c) => c._s >= 0 && c._e > c._s);
    if (o.rel) { cs = cs.map((c) => ({ ...c, _s: c._s + a, _e: c._e + a })); tp = tp.map((t) => ({ ...t, t: t.t + a })); }
    else if (o.b && a > 0 && cs.length && cs.every((c) => c._e <= (o.b - a) + 5) && cs.some((c) => c._s < a - 30)) {
      // o Gemini contou o tempo a partir do começo da fatia: soma o deslocamento
      cs = cs.map((c) => ({ ...c, _s: c._s + a, _e: c._e + a })); tp = tp.map((t) => ({ ...t, t: t.t + a }));
    }
    topicos.push(...tp.filter((t) => t.t >= 0 && t.title)); cortes.push(...cs);
  });
  return { duracao, titulo, resumo, topicos, cortes };
}

/* fila com N trabalhadores: work(i) para i em 0..count-1 */
async function pool(n, count, work, onDone) {
  const out = new Array(count); let next = 0, done = 0, bail = null;
  await Promise.all(Array.from({ length: Math.min(n, count) }, async () => {
    while (!bail && next < count) { const i = next++; try { out[i] = await work(i); } catch (e) { bail = bail || e; } done++; if (onDone) onDone(done); }
  }));
  if (bail) throw bail;
  return out;
}

/* LINK do YouTube: o Gemini assiste ao vídeo em fatias de 20 min (2 ao mesmo tempo) */
async function analyze(id, total, step, MIN, MAX) {
  const segLen = SEG(), segs = [];
  if (total && total > segLen * 1.25) { for (let a = 0; a < total; a += segLen) segs.push([a, Math.min(total, a + segLen)]); }
  else segs.push([0, 0]);
  step(segs.length > 1 ? 'A IA está assistindo ao vídeo… (0/' + segs.length + ')' : 'A IA está assistindo ao vídeo…');
  const res = await pool(PAR(), segs.length, (i) => call({ id }, segs[i][0], segs[i][1], MIN, MAX, step), (n) => { if (segs.length > 1) step('A IA está assistindo ao vídeo… (' + n + '/' + segs.length + ')'); });
  return merge(res.map((d, i) => ({ d, off: segs[i][0], b: segs[i][1] })), total);
}

/* envia um arquivo de áudio ao Gemini (File API, upload retomável) e espera ficar pronto */
async function upload(file, mime) {
  const size = fs.statSync(file).size;
  const r1 = await fetch(UPBASE() + '/files', { method: 'POST', headers: { 'x-goog-api-key': KEY(), 'x-goog-upload-protocol': 'resumable', 'x-goog-upload-command': 'start', 'x-goog-upload-header-content-length': String(size), 'x-goog-upload-header-content-type': mime, 'content-type': 'application/json' }, body: JSON.stringify({ file: { display_name: 'audio-' + Date.now() } }), signal: AbortSignal.timeout(60e3) });
  const url = r1.headers.get('x-goog-upload-url');
  if (!r1.ok || !url) { if (r1.status === 401 || r1.status === 403) throw new Error('A chave do Gemini foi recusada (' + r1.status + '). Confira GEMINI_API_KEY.'); throw new Error('Não consegui enviar o áudio ao Gemini (' + r1.status + ').'); }
  const r2 = await fetch(url, { method: 'POST', headers: { 'x-goog-upload-offset': '0', 'x-goog-upload-command': 'upload, finalize' }, body: fs.readFileSync(file), signal: AbortSignal.timeout(600e3) });
  if (!r2.ok) throw new Error('Falha ao enviar o áudio ao Gemini (' + r2.status + ').');
  let f = (await r2.json()).file || {};
  for (let i = 0; i < 60 && f.state && f.state !== 'ACTIVE'; i++) {
    if (f.state === 'FAILED') throw new Error('O Gemini não conseguiu processar o áudio.');
    await sleep(3000);
    const g = await fetch(BASE() + '/' + f.name, { headers: { 'x-goog-api-key': KEY() }, signal: AbortSignal.timeout(30e3) });
    if (g.ok) f = await g.json();
  }
  return { name: f.name, uri: f.uri, mime: f.mimeType || mime };
}
const forget = (f) => { fetch(BASE() + '/' + f.name, { method: 'DELETE', headers: { 'x-goog-api-key': KEY() }, signal: AbortSignal.timeout(15e3) }).catch(() => {}); };

/* ARQUIVO enviado: partes de áudio (mp3) já extraídas pelo chamador; parts = [{ file, off }] */
async function analyzeAudio(parts, total, step, MIN, MAX) {
  step(parts.length > 1 ? 'A IA está ouvindo o áudio… (0/' + parts.length + ')' : 'A IA está ouvindo o áudio…');
  const res = await pool(Math.min(PAR(), 2), parts.length, async (i) => {
    const f = await upload(parts[i].file, 'audio/mpeg');
    try { return await call({ uri: f.uri, mime: f.mime }, 0, 0, MIN, MAX, step); } finally { forget(f); }
  }, (n) => { if (parts.length > 1) step('A IA está ouvindo o áudio… (' + n + '/' + parts.length + ')'); });
  return merge(res.map((d, i) => ({ d, off: parts[i].off, rel: true })), total);
}

module.exports = { enabled, analyze, analyzeAudio, basicMeta, parseTime };
