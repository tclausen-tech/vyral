// Cortes do YouTube sem baixar nada: o Gemini recebe o LINK e assiste ao vídeo (vídeos públicos).
//   Precisa de GEMINI_API_KEY (ou AI_API_KEY com AI_PROVIDER=gemini). Opcionais:
//   GEMINI_VIDEO_MODEL (padrão gemini-flash-latest), YT_GEMINI=0 (desliga), GEMINI_API_BASE (testes), YT_GEMINI_SEG (segundos por chamada, padrão 3600).
const ai = require('./ai');

const KEY = () => process.env.GEMINI_API_KEY || ((process.env.AI_PROVIDER || 'gemini').toLowerCase() === 'gemini' ? process.env.AI_API_KEY : '') || '';
const BASE = () => (process.env.GEMINI_API_BASE || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, '');
const enabled = () => !!KEY() && process.env.YT_GEMINI !== '0';
const MODELS = () => [...new Set([process.env.GEMINI_VIDEO_MODEL, 'gemini-flash-latest', 'gemini-3-flash-preview'].filter(Boolean))];
const SEG = () => Math.max(600, Number(process.env.YT_GEMINI_SEG) || 3600);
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

function prompt(id, a, b, total, MIN, MAX) {
  const parte = b ? `Analise SOMENTE o trecho de ${fmt(a)} a ${fmt(b)} (tempos do vídeo completo).` : 'Analise o vídeo INTEIRO, do começo ao fim.';
  return `Você é um editor de cortes virais para Reels, TikTok e Shorts, em português do Brasil. Assista ao vídeo e ouça o áudio. ${parte}

Devolva SOMENTE JSON, neste formato (todos os tempos como MM:SS ou H:MM:SS, contados desde o INÍCIO DO VÍDEO COMPLETO):
{"titulo_video":"título do vídeo","duracao":"duração total do vídeo",
 "resumo":"2 a 3 frases dizendo do que trata ${b ? 'este trecho' : 'o vídeo'}",
 "topicos":[{"inicio":"MM:SS","titulo":"assunto em até 8 palavras"}],
 "cortes":[{"inicio":"MM:SS","fim":"MM:SS","principal":true_ou_false,"titulo":"manchete curta com o fato concreto (até 12 palavras)","gancho":"frase de abertura impactante do corte","nota":NUMERO_1_A_10,"motivo":"por que esse trecho pode viralizar (1 frase)","texto":"o que é dito no corte, fiel ao áudio, até 500 caracteres"}]}

Regras:
- encontre TODOS os cortes possíveis, cobrindo ${b ? 'o trecho' : 'o vídeo'} do começo ao fim, sem pular partes: cada assunto, história, argumento, piada, polêmica, revelação ou conclusão que funcione sozinho vira um corte;
- cada corte tem de ${MIN} a ${MAX} segundos, começa no início de uma frase, termina numa frase completa e faz sentido sozinho;
- "principal": true para o CORTE PRINCIPAL de cada assunto: o trecho completo, desde a primeira palavra em que o assunto começa até a última palavra em que ele termina, sem cortar a ideia no meio. Costuma ser o mais longo (de 90 a ${MAX} segundos). Os outros cortes (principal false) são momentos fortes menores, que podem ficar dentro do principal;
- "nota" (1 a 10) = chance de VIRALIZAR: gancho forte nos 3 primeiros segundos, emoção, polêmica, revelação, humor, dado surpreendente, história com começo-meio-fim, frase de efeito. Seja rigoroso: 9 e 10 só para o que tem tudo isso; trecho morno leva nota baixa (e entra mesmo assim);
- de 1 a 6 tópicos, na ordem do vídeo;
- não invente nada que não esteja no vídeo.`;
}

async function call(id, a, b, total, MIN, MAX, step) {
  let lastErr;
  for (const model of MODELS()) {
    for (let tent = 0; tent < 4; tent++) {
      const part = { file_data: { file_uri: 'https://www.youtube.com/watch?v=' + id } };
      if (b) part.video_metadata = { start_offset: Math.floor(a) + 's', end_offset: Math.ceil(b) + 's' };
      const body = { contents: [{ parts: [part, { text: prompt(id, a, b, total, MIN, MAX) }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.3, maxOutputTokens: 32000, mediaResolution: 'MEDIA_RESOLUTION_LOW' } };
      let r;
      try { r = await fetch(BASE() + '/models/' + model + ':generateContent', { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': KEY() }, body: JSON.stringify(body), signal: AbortSignal.timeout(420e3) }); }
      catch (e) { lastErr = new Error('O Gemini demorou demais ou não respondeu.'); break; }
      if (r.status === 429 || r.status === 503 || r.status === 500) {
        const w = Math.min(45, Math.max(3, Number(r.headers.get('retry-after')) || 6 * (tent + 1)));
        if (step) step('O Gemini pediu um instante; tentando de novo em ' + Math.ceil(w) + ' s…');
        lastErr = new Error('O Gemini está limitando os pedidos agora. Tente de novo em alguns minutos.');
        await sleep(w * 1000); continue;
      }
      const txt = await r.text();
      if (r.status === 401 || r.status === 403) throw new Error('A chave do Gemini foi recusada (' + r.status + '). Confira GEMINI_API_KEY.');
      if (r.status === 404) { lastErr = new Error('Modelo ' + model + ' indisponível.'); break; }   // tenta o próximo modelo
      if (!r.ok) {
        if (/private|unavailable|not (be )?accessible|age|restricted|permission/i.test(txt)) throw new Error('O Gemini não conseguiu abrir este vídeo. Ele precisa ser público (não privado, não restrito por idade e não pode ser uma live em andamento).');
        lastErr = new Error('Gemini: ' + txt.slice(0, 200)); break;
      }
      let d; try { d = JSON.parse(txt); } catch { lastErr = new Error('Resposta inválida do Gemini.'); break; }
      const out = (d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts || []).map((p) => p.text || '').join('');
      if (!out.trim()) { lastErr = new Error('O Gemini não devolveu resultado para este vídeo (pode estar bloqueado ou indisponível).'); break; }
      try { return ai.parseJSON(out); } catch { lastErr = new Error('O Gemini devolveu um JSON inválido.'); break; }
    }
  }
  throw lastErr || new Error('O Gemini falhou.');
}

/* Analisa o vídeo (em fatias de ~1 h, até 3 em paralelo). Devolve { duracao, titulo, resumo, topicos:[{t,title}], cortes:[bruto] } com tempos em segundos. */
async function analyze(id, total, step, MIN, MAX) {
  const segLen = SEG();
  const segs = [];
  if (total && total > segLen * 1.25) { for (let a = 0; a < total; a += segLen) segs.push([a, Math.min(total, a + segLen)]); }
  else segs.push([0, 0]);
  const out = new Array(segs.length); let done = 0, next = 0, bail = null;
  step(segs.length > 1 ? 'O Gemini está assistindo ao vídeo… (0/' + segs.length + ')' : 'O Gemini está assistindo ao vídeo…');
  await Promise.all(Array.from({ length: Math.min(3, segs.length) }, async () => {
    while (!bail && next < segs.length) {
      const i = next++, [a, b] = segs[i];
      try { out[i] = await call(id, a, b, total, MIN, MAX, step); } catch (e) { bail = bail || e; }
      done++; if (segs.length > 1) step('O Gemini está assistindo ao vídeo… (' + done + '/' + segs.length + ')');
    }
  }));
  if (bail) throw bail;
  let duracao = total || 0, titulo = '', resumo = ''; const topicos = [], cortes = [];
  out.forEach((d, i) => {
    d = d || {}; const [a, b] = segs[i];
    const dur = parseTime(d.duracao); if (!duracao && dur > 0) duracao = dur;
    if (!titulo && d.titulo_video) titulo = String(d.titulo_video);
    if (!resumo && d.resumo) resumo = String(d.resumo);
    let tp = (Array.isArray(d.topicos) ? d.topicos : []).map((t) => ({ t: parseTime(t.inicio), title: String(t.titulo || '').trim() }));
    let cs = (Array.isArray(d.cortes) ? d.cortes : []).map((c) => ({ ...c, _s: parseTime(c.inicio), _e: parseTime(c.fim) })).filter((c) => c._s >= 0 && c._e > c._s);
    // se o Gemini contou o tempo a partir do começo da fatia, soma o deslocamento
    if (b && a > 0 && cs.length && cs.every((c) => c._e <= (b - a) + 5) && cs.some((c) => c._s < a - 30)) { cs = cs.map((c) => ({ ...c, _s: c._s + a, _e: c._e + a })); tp = tp.map((t) => ({ ...t, t: t.t + a })); }
    topicos.push(...tp.filter((t) => t.t >= 0 && t.title)); cortes.push(...cs);
  });
  return { duracao, titulo, resumo, topicos, cortes };
}

module.exports = { enabled, analyze, basicMeta, parseTime };
