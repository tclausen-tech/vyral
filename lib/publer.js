// Publicação pela Publer (https://publer.com): uma chave de API publica em Instagram, TikTok, YouTube, Facebook, LinkedIn, X etc.
// As contas são conectadas dentro da própria Publer; aqui só usamos a chave.
const fs = require('fs');
const { sleep } = require('./http');
const BASE = process.env.PUBLER_BASE_URL || 'https://app.publer.com/api/v1';

class PublerError extends Error {}
function pick(j) {                                   // junta as mensagens de erro que a Publer devolver
  const out = [];
  const walk = (v, d = 0) => {
    if (d > 4 || v == null) return;
    if (typeof v === 'string') { if (v.trim()) out.push(v.trim()); return; }
    if (Array.isArray(v)) return v.forEach((x) => walk(x, d + 1));
    if (typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (/error|message|reason|detail|failure/i.test(k) || typeof x === 'object' || typeof x === 'string') walk(x, d + 1); }
  };
  walk(j); return [...new Set(out)].join(' · ').slice(0, 400);
}
async function call(conf, method, path, { json, formData, noWs } = {}) {
  const h = { Authorization: 'Bearer-API ' + conf.key, Accept: 'application/json' };
  if (!noWs) h['Publer-Workspace-Id'] = conf.ws;
  let body;
  if (json !== undefined) { h['Content-Type'] = 'application/json'; body = JSON.stringify(json); }
  else if (formData) body = formData;
  let r;
  for (let i = 0; i < 3; i++) {                       // tenta de novo se a Publer pedir calma (429) ou falhar a leitura
    try { r = await fetch(BASE + path, { method, headers: h, body, signal: AbortSignal.timeout(120000) }); }
    catch (e) { if (i < 2 && method === 'GET') { await sleep(1500 * (i + 1)); continue; } throw new PublerError('O servidor não conseguiu falar com a Publer (sem internet, rede bloqueada ou demora).'); }
    if ((r.status === 429 || (method === 'GET' && r.status >= 500)) && i < 2) { await sleep(2500 * (i + 1)); continue; }
    break;
  }
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = { raw: t.slice(0, 300) }; }
  if (!r.ok) {
    const det = pick(j.errors || j.error || j.message || j);
    if (r.status === 401) throw new PublerError('A Publer não aceitou a chave de API. Gere outra em Publer > Configurações > API e cole de novo.');
    if (r.status === 403) throw new PublerError('A chave não tem permissão para isso' + (det ? ' (' + det + ')' : '') + '. Ao criar a chave, marque os acessos: workspaces, accounts, posts e media.');
    if (r.status === 413) throw new PublerError('O arquivo é grande demais para a Publer (limite de 200 MB).');
    if (r.status === 429) throw new PublerError('Muitas requisições para a Publer. Espere um minuto e tente de novo.');
    throw new PublerError('Publer ' + r.status + (det ? ': ' + det : ''));
  }
  return j;
}
const arr = (j) => (Array.isArray(j) ? j : Array.isArray(j && j.data) ? j.data : Array.isArray(j && j.accounts) ? j.accounts : Array.isArray(j && j.workspaces) ? j.workspaces : []);

async function workspaces(key) {
  return arr(await call({ key }, 'GET', '/workspaces', { noWs: true })).map((w) => ({ id: String(w.id), name: w.name || 'Workspace' }));
}
async function accounts(conf) {
  return arr(await call(conf, 'GET', '/accounts')).map((a) => ({
    id: String(a.id), provider: String(a.provider || '').toLowerCase(), name: a.name || a.username || a.provider, type: a.type || '', picture: a.picture || null,
  })).filter((a) => a.id && a.provider);
}
// valida a chave, escolhe o workspace e traz as contas
async function connect(key, workspaceId) {
  key = String(key || '').trim().replace(/^Bearer-API\s+/i, '').replace(/\s+/g, '');
  if (key.length < 10) throw new PublerError('Cole a chave de API completa da Publer.');
  const ws = await workspaces(key);
  if (!ws.length) throw new PublerError('A chave é válida, mas não achei nenhum workspace na sua conta Publer.');
  let w = workspaceId && ws.find((x) => x.id === String(workspaceId));
  if (!w) { if (ws.length > 1) return { choose: ws, key }; w = ws[0]; }
  const conf = { key, ws: w.id, wsName: w.name };
  conf.accounts = await accounts(conf); conf.at = Date.now();
  return conf;
}

// envia o arquivo para a biblioteca da Publer e devolve o objeto de mídia
async function upload(conf, file, mime, name) {
  const fd = new FormData();
  fd.append('file', new Blob([fs.readFileSync(file)], { type: mime }), name || require('path').basename(file));
  const j = await call(conf, 'POST', '/media', { formData: fd });
  const m = (j && j.data) || j;
  if (!m || !m.id) throw new PublerError('A Publer recebeu o arquivo mas não devolveu o identificador da mídia.');
  return m;
}

// media pode ser uma mídia ou uma lista (carrossel de fotos, vindo do ClickUp)
function network(provider, o, m, caption, media) {
  const med = Array.isArray(media) ? media : [media];
  if (provider === 'instagram') {
    if (o.kind === 'story') return { type: m.isVideo ? 'video' : 'photo', media: med, details: { type: 'story' } };
    if (o.kind === 'reel') return { type: 'video', text: caption, media: med, details: { type: 'reel', feed: true } };
    return { type: 'photo', text: caption, media: med };
  }
  if (provider === 'tiktok') return { type: m.isVideo ? 'video' : 'photo', text: caption, media: med, details: { privacy: o.privacy, comment: !o.noComment, duet: !o.noDuet, stitch: !o.noStitch, promotional: !!o.brandOwn, paid: !!o.brandPaid } };
  if (provider === 'youtube') return { type: 'video', title: o.title, text: o.description || caption, media: med, details: Object.assign({ privacy: o.privacy }, o.short ? { type: 'short' } : {}) };
  return { type: m.isVideo ? 'video' : 'photo', text: caption, media: med };
}

// procura mensagens de falha em qualquer parte da resposta do job
function deepFail(v, d = 0, key = '') {
  if (v == null || d > 6) return [];
  if (typeof v === 'string') return /fail|error|erro/i.test(key) && v.trim() ? [v.trim()] : [];
  if (typeof v === 'boolean') return [];
  if (Array.isArray(v)) return v.flatMap((x) => deepFail(x, d + 1, key));
  const out = [];
  for (const [k, x] of Object.entries(v)) {
    if (/^(plan|locked|rate)$/i.test(k)) continue;
    if (/fail|error|erro/i.test(k) && x && (typeof x === 'object' ? Object.keys(x).length : x !== false)) {
      const m = pick(x); out.push(m || 'falha sem detalhes');
    } else out.push(...deepFail(x, d + 1, k));
  }
  return out;
}
const postsArr = (j) => (Array.isArray(j) ? j : Array.isArray(j && j.posts) ? j.posts : Array.isArray(j && j.data) ? j.data : Array.isArray(j && j.data && j.data.posts) ? j.data.posts : []);
// confere na Publer o que aconteceu com o post. NUNCA vira erro por não conseguir conferir; só falha se a Publer mostrar o post como "falhou".
async function verify(conf, { accountId, caption, scheduled, t0 }, log) {
  const key = String(caption || '').replace(/\s+/g, ' ').trim().slice(0, 15).toLowerCase();
  const limit = Date.now() + (Number(process.env.PUBLER_VERIFY_SEC) || (scheduled ? 12 : 45)) * 1000;
  const from = new Date(t0 - 60e3).toISOString(), to = new Date(Date.now() + (scheduled ? 400 * 86400e3 : 3600e3)).toISOString();
  let last = null;
  for (let i = 0; Date.now() < limit; i++) {
    await sleep(i === 0 ? 2500 : 5000);
    let list = [];
    try { list = postsArr(await call(conf, 'GET', '/posts?' + new URLSearchParams({ 'account_ids[]': accountId, from, to }).toString())); }
    catch (e) { if (/401|403/.test(e.message)) break; continue; }
    const ofAcc = list.filter((p) => !p.account_id || String(p.account_id) === String(accountId));
    const byText = ofAcc.filter((p) => key && String(p.text || '').replace(/\s+/g, ' ').toLowerCase().includes(key));
    const mine = byText.length ? byText : ofAcc.filter((p) => !p.scheduled_at || Date.parse(p.scheduled_at) >= t0 - 120e3);
    const bad = mine.find((p) => /fail|error/i.test(String(p.state || '')));
    if (bad) throw new PublerError('A rede recusou o post (a Publer marcou como falha). Veja o motivo na Publer, em Posts > Falhas.');
    const ok = mine.find((p) => /publish|posted/i.test(String(p.state || '')));
    if (ok) return { state: 'publicado', url: ok.post_link || null };
    if (scheduled && mine.find((p) => /schedul/i.test(String(p.state || '')))) return { state: 'agendado', url: null };
    last = mine[0] || last;
    log('Confirmando na Publer…');
  }
  return { state: 'enviado', url: last && last.post_link || null };
}

// publica agora (when vazio) ou agenda na própria Publer
// A Publer exige pelo menos 1 minuto entre dois posts da mesma conta ("Já há um post neste horário").
// Fila por conta: cada post espera o anterior e o intervalo mínimo; se mesmo assim a Publer reclamar, espera e tenta de novo.
const GAP_MS = (Number(process.env.PUBLER_GAP_SEC) || 62) * 1000;   // a Publer exige 1 min entre posts da mesma conta
const lane = new Map();                                  // accountId -> { tail: Promise, last: timestamp }
const tooSoon = (e) => /intervalo de um minuto|um minuto entre|j[aá] h[aá] um post|one minute|1 minute|same time|mesmo hor[aá]rio/i.test(String(e && e.message));
async function post(conf, args, log) {
  const k = String(args.accountId); const L = lane.get(k) || { tail: Promise.resolve(), last: 0 }; lane.set(k, L);
  const run = async () => {
    for (let i = 0; ; i++) {
      const w = L.last + GAP_MS - Date.now();
      if (w > 0) { log('Esperando ' + Math.ceil(w / 1000) + 's (a Publer exige 1 min entre posts da mesma conta)…'); await sleep(w); }
      L.last = Date.now();
      try { const r = await postOnce(conf, args, log); L.last = Date.now(); return r; }
      catch (e) { L.last = Date.now(); if (i < 3 && tooSoon(e)) { log('A Publer pediu intervalo; esperando 65s para tentar de novo…'); await sleep((Number(process.env.PUBLER_RETRY_SEC) || 65) * 1000); continue; } throw e; }
    }
  };
  const p = L.tail.then(run, run); L.tail = p.catch(() => {}); return p;
}
async function postOnce(conf, { accountId, provider, o, m, caption, media, when }, log) {
  const acct = { id: accountId };
  if (when) acct.scheduled_at = new Date(when).toISOString();
  const body = { bulk: { state: 'scheduled', posts: [{ networks: { [provider]: network(provider, o, m, caption, media) }, accounts: [acct] }] } };
  const t0 = Date.now();
  const j = await call(conf, 'POST', when ? '/posts/schedule' : '/posts/schedule/publish', { json: body });
  const id = (j.data && j.data.job_id) || j.job_id;
  if (!id) throw new PublerError('A Publer não devolveu o número da tarefa.');
  log(when ? 'Agendando na Publer…' : 'Publicando…');
  const t1 = Date.now();
  for (let i = 0; ; i++) {
    await sleep(i < 5 ? 2000 : 4000);
    if (Date.now() - t1 > 5 * 60e3) throw new PublerError('A Publer demorou mais de 5 minutos para processar. Veja no painel da Publer se saiu.');
    const s = await call(conf, 'GET', '/job_status/' + id), d = s.data || s;
    const st = String(d.status || (d.result && d.result.status) || '').toLowerCase();
    if (['working', 'processing', 'pending', 'queued', 'in_progress', 'running', ''].includes(st)) continue;
    const errs = deepFail(d.result || d);
    if (st === 'failed' || errs.length) throw new PublerError('A Publer não conseguiu publicar: ' + ([...new Set(errs)].join(' · ') || 'sem detalhes') + '.');
    if (!['complete', 'completed', 'success', 'succeeded', 'done'].includes(st)) throw new PublerError('A Publer devolveu um status inesperado ("' + st + '"). Veja no painel da Publer se saiu.');
    // o job terminou sem erro; agora confere se o post realmente aparece como publicado/agendado
    const v = await verify(conf, { accountId, caption, scheduled: !!when, t0 }, log);
    let url = v.url;
    if (!url) JSON.stringify(d, (k, x) => { if (!url && typeof x === 'string' && /^https?:\/\//.test(x) && /permalink|post_link|url|link/i.test(k)) url = x; return x; });
    return { id, url, state: v.state };
  }
}
// procura um post já publicado de uma conta num intervalo de tempo (usado para confirmar os agendamentos do ClickUp)
async function findPublished(conf, { accountId, caption, from, to }) {
  const key = String(caption || '').replace(/\s+/g, ' ').trim().slice(0, 15).toLowerCase();
  const list = postsArr(await call(conf, 'GET', '/posts?' + new URLSearchParams({ 'account_ids[]': accountId, from: new Date(from).toISOString(), to: new Date(to).toISOString() }).toString()));
  const mine = list.filter((p) => (!p.account_id || String(p.account_id) === String(accountId)) && (!key || String(p.text || '').replace(/\s+/g, ' ').toLowerCase().includes(key)));
  const bad = mine.find((p) => /fail|error/i.test(String(p.state || '')));
  const ok = mine.find((p) => /publish|posted/i.test(String(p.state || '')));
  return ok ? { state: 'publicado', url: ok.post_link || null } : bad ? { state: 'falhou', url: null } : null;
}
module.exports = { PublerError, connect, accounts, upload, post, workspaces, findPublished };
