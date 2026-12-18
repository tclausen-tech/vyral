// Ponte ClickUp → Publer (Instagram e Facebook dos clientes).
// Quando um card da pasta Clientes vai para "agendados", o post é agendado na Publer na data e hora do card.
// Quando vai para "publicar agora", sai na hora. Antes de qualquer envio, o card recebe um link para uma página do VYRAL
// onde alguém logado confere e clica em Confirmar (ou Cancelar). O card volta atualizado: campo "Publicação Meta", "Link do post" e um comentário.
// Só funciona para os clientes listados em CLICKUP_CLIENTES (piloto: ABS). O resto é ignorado sem mexer no card.
const crypto = require('crypto'), fs = require('fs'), path = require('path');
const store = require('./store');
const publer = require('./publer');
const media = require('./media');
const safefetch = require('./safefetch');
const { sleep } = require('./http');

const E = process.env;
const API = (E.CLICKUP_BASE_URL || 'https://api.clickup.com/api/v2').replace(/\/+$/, '');
const TEAM = E.CLICKUP_TEAM_ID || '31072744';                 // workspace BeeTake
const FOLDER = E.CLICKUP_FOLDER_ID || '901411867482';          // pasta Clientes (espaço Edição)
// campos da pasta Clientes (ids fixos; troque pelo .env se recriar algum campo)
const F = {
  cliente: E.CLICKUP_FIELD_CLIENTE || 'eb30328f-a84f-4c75-92a7-526fd7ae9c0c',
  legenda: E.CLICKUP_FIELD_LEGENDA || 'bcc6f655-5f71-40c6-89f1-c95751e9803d',          // 16 - Legenda final
  publicacao: E.CLICKUP_FIELD_PUBLICACAO || '7080536b-5f76-405a-9067-a242c3aa28ff',   // Publicação Meta
  link: E.CLICKUP_FIELD_LINK || '5a42ee3f-85a0-463d-aa7c-1184348d292e',               // Link do post
  plataformas: E.CLICKUP_FIELD_PLATAFORMAS || '0f83e59d-a361-4d5d-9532-6c355f6a81ea', // 14 - Plataformas
  confirmar: E.CLICKUP_FIELD_CONFIRMAR || '',                                          // Confirmar publicação (link)
};
const PUB = {   // opções do campo "Publicação Meta"
  fila: E.CLICKUP_OPT_NA_FILA || 'c8da4e74-1689-4929-86a6-702af68fdfe3',
  ok: E.CLICKUP_OPT_PUBLICADO || '0e25bcb4-902c-47cc-aee3-a4d019afa2f3',
  erro: E.CLICKUP_OPT_ERRO || '9cb1f4ed-9b7d-4616-84c2-2ddd20ff441a',
  aguardando: E.CLICKUP_OPT_AGUARDANDO || '',
};
const ST = { agendar: 'agendados', agora: 'publicar agora', erro: 'corrigir', cancelado: 'aprovado' };
const IMG = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const VID = { mp4: 'video/mp4', mov: 'video/quicktime' };
const MAX_FILE = Number(E.CLICKUP_MAX_FILE_MB || 200) * 1048576;   // limite da Publer
const CAPTION_MAX = 2200;                                           // limite do Instagram
const fmtWhen = (t) => new Date(t).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });
const PNAME = { instagram: 'Instagram', facebook: 'Facebook' };

class ClickUpError extends Error {}
let jobsRef = null;                       // lib/jobs (conexão com a Publer), passado em start() para evitar dependência circular
const inflight = new Set();
let recs = store.readJson('clickup-posts.json', {});      // taskId -> { when, mode, done: { accountId: {url, state} }, confirmUntil }
const saveRecs = () => store.writeJson('clickup-posts.json', recs);
const log = (...a) => console.log('[clickup]', ...a);

// ---- configuração ----
const token = () => String(E.CLICKUP_TOKEN || '').trim();
function clients() {      // {"ABS": ["nome ou id da conta na Publer", ...]}
  if (!E.CLICKUP_CLIENTES) return {};
  try {
    const o = JSON.parse(E.CLICKUP_CLIENTES), out = {};
    for (const [k, v] of Object.entries(o || {})) out[norm(k)] = { name: k, accounts: (Array.isArray(v) ? v : [v]).map(String).filter(Boolean) };
    return out;
  } catch { log('CLICKUP_CLIENTES não é um JSON válido.'); return {}; }
}
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const hook = () => store.readSecret('clickup.json', {});
const secret = () => hook().secret || E.CLICKUP_WEBHOOK_SECRET || '';

// ---- API do ClickUp ----
async function cu(method, p, json) {
  if (!token()) throw new ClickUpError('CLICKUP_TOKEN não está definido no .env.');
  let r;
  for (let i = 0; i < 3; i++) {
    try {
      r = await fetch(API + p, { method, headers: Object.assign({ Authorization: token(), Accept: 'application/json' }, json !== undefined ? { 'Content-Type': 'application/json' } : {}), body: json !== undefined ? JSON.stringify(json) : undefined, signal: AbortSignal.timeout(30000) });
    } catch (e) { if (i < 2) { await sleep(1500 * (i + 1)); continue; } throw new ClickUpError('Não consegui falar com o ClickUp (' + e.message + ').'); }
    if ((r.status === 429 || r.status >= 500) && i < 2) { await sleep(3000 * (i + 1)); continue; }
    break;
  }
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = { raw: t.slice(0, 200) }; }
  if (!r.ok) throw new ClickUpError('ClickUp ' + r.status + ': ' + (j.err || j.error || j.raw || '').toString().slice(0, 200));
  return j;
}
const getTask = (id) => cu('GET', '/task/' + encodeURIComponent(id));
const setField = (id, field, value) => cu('POST', '/task/' + encodeURIComponent(id) + '/field/' + field, { value });
const comment = (id, text) => cu('POST', '/task/' + encodeURIComponent(id) + '/comment', { comment_text: text, notify_all: false });
const clearField = (id, field) => cu('DELETE', '/task/' + encodeURIComponent(id) + '/field/' + field);
const setStatus = (id, status) => cu('PUT', '/task/' + encodeURIComponent(id), { status });

// ---- leitura do card ----
const fieldOf = (task, id) => (task.custom_fields || []).find((f) => f.id === id) || null;
function dropdownName(f) {
  if (!f || f.value === undefined || f.value === null || f.value === '') return '';
  const opts = (f.type_config && f.type_config.options) || [];
  const o = opts.find((x) => x.id === f.value) || opts.find((x) => String(x.orderindex) === String(f.value));
  return o ? String(o.name || o.label || '') : '';
}
function dropdownId(f) {
  if (!f || f.value === undefined || f.value === null || f.value === '') return '';
  const opts = (f.type_config && f.type_config.options) || [];
  const o = opts.find((x) => x.id === f.value) || opts.find((x) => String(x.orderindex) === String(f.value));
  return o ? String(o.id) : String(f.value);
}
function labelNames(f) {
  if (!f || !Array.isArray(f.value)) return [];
  const opts = (f.type_config && f.type_config.options) || [];
  return f.value.map((v) => { const o = opts.find((x) => x.id === (v && v.id || v)); return o ? String(o.label || o.name || '') : ''; }).filter(Boolean);
}
function readCard(task) {
  const plat = labelNames(fieldOf(task, F.plataformas)).map(norm);
  const files = (task.attachments || [])
    .map((a) => ({ title: String(a.title || a.id || ''), url: String(a.url || ''), ext: String(a.extension || path.extname(String(a.title || '')).slice(1) || '').toLowerCase(), size: Number(a.size || 0) }))
    .filter((a) => a.url && (IMG[a.ext] || VID[a.ext]))
    .map((a) => ({ ...a, isVideo: !!VID[a.ext] }))
    .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR', { numeric: true }));
  return {
    id: String(task.id), name: String(task.name || ''), url: String(task.url || ''), status: norm(task.status && task.status.status),
    cliente: dropdownName(fieldOf(task, F.cliente)).trim(),
    caption: String((fieldOf(task, F.legenda) || {}).value || '').trim(),
    when: task.due_date ? Number(task.due_date) : null,
    instagram: plat.includes('instagram'), facebook: plat.some((p) => /^faceb/.test(p)),
    files, pub: dropdownId(fieldOf(task, F.publicacao)),
  };
}

// confere o card e monta o plano; devolve { errors } ou { plan }
function plan(card, mode, client, accounts, now = Date.now()) {
  const errors = [];
  if (!card.caption) errors.push('O campo "16 - Legenda final" está vazio.');
  else if (card.caption.length > CAPTION_MAX) errors.push('A legenda tem ' + card.caption.length + ' caracteres; o Instagram aceita até ' + CAPTION_MAX + '.');
  if (!card.instagram && !card.facebook) errors.push('Marque Instagram e/ou Facebook em "14 - Plataformas".');
  let when = null;
  if (mode === 'agendar') {
    if (!card.when) errors.push('O card não tem data de entrega. Coloque a data e a hora em que o post deve sair.');
    else if (card.when < now + 2 * 60e3) errors.push('A data e hora do card (' + fmtWhen(card.when) + ') já passaram. Ajuste a data, ou mova para "publicar agora".');
    else when = card.when;
  }
  if (!card.files.length) errors.push('O card não tem a arte anexada. Anexe a imagem, as imagens do carrossel (01, 02...) ou o vídeo ao card.');
  else {
    const vids = card.files.filter((f) => VID[f.ext]);
    if (vids.length && card.files.length > 1) errors.push('Há vídeo junto com outros arquivos. Nesta versão, o carrossel aceita só imagens, e o vídeo vai sozinho como Reel.');
    if (card.files.length > 10) errors.push('O carrossel tem ' + card.files.length + ' arquivos; o Instagram aceita até 10.');
    const big = card.files.find((f) => f.size > MAX_FILE);
    if (big) errors.push('O arquivo "' + big.title + '" passa de ' + Math.round(MAX_FILE / 1048576) + ' MB.');
  }
  // contas da Publer ligadas a este cliente
  const mine = (accounts || []).filter((a) => client.accounts.some((k) => k === a.id || norm(k) === norm(a.name)));
  const targets = [];
  for (const prov of ['instagram', 'facebook']) {
    if (!card[prov]) continue;
    const list = mine.filter((a) => a.provider === prov);
    if (!list.length) errors.push('Não achei a conta de ' + PNAME[prov] + ' do cliente ' + client.name + ' na Publer. Confira CLICKUP_CLIENTES e se a conta está conectada na Publer.');
    list.forEach((a) => targets.push({ accountId: a.id, provider: prov, label: PNAME[prov] + ' · ' + a.name }));
  }
  if (errors.length) return { errors };
  const isVideo = !!VID[card.files[0].ext];
  return { plan: { when, caption: card.caption, files: card.files, isVideo, carousel: card.files.length > 1, targets } };
}

// baixa os anexos do card e envia para a Publer (uma vez só para todas as contas)
async function uploadFiles(conf, files, mock) {
  const out = [];
  for (const f of files) {
    if (mock) { out.push({ id: 'teste-' + f.title, type: VID[f.ext] ? 'video' : 'image' }); continue; }
    const r = await safefetch.get(f.url, { max: MAX_FILE, timeout: 180000 });
    if (r.status !== 200 || !r.buf.length) throw new ClickUpError('Não consegui baixar o anexo "' + f.title + '" do ClickUp (status ' + r.status + ').');
    if (r.truncated) throw new ClickUpError('O anexo "' + f.title + '" passa de ' + Math.round(MAX_FILE / 1048576) + ' MB.');
    let file = path.join(store.UPLOADS, 'cu-' + crypto.randomBytes(8).toString('hex') + '.' + (f.ext === 'jpeg' ? 'jpg' : f.ext));
    fs.writeFileSync(file, r.buf);
    let mime = IMG[f.ext] || VID[f.ext], ext = f.ext;
    try {
      if (VID[f.ext] && (await media.hasFfmpeg())) {       // mesmo cuidado da tela Publicar: MP4 H.264 + AAC
        try { const f2 = await media.toMp4(file); fs.rmSync(file, { force: true }); file = f2; mime = 'video/mp4'; ext = 'mp4'; } catch (e) { log('conversão falhou, uso o original:', e.message); }
      }
      const m = await publer.upload(conf, file, mime, 'arte-' + (out.length + 1) + '.' + ext);
      out.push({ id: m.id, type: VID[f.ext] ? 'video' : 'image', path: m.path, thumbnail: m.thumbnail });
    } finally { fs.rmSync(file, { force: true }); }
  }
  return out;
}

// ---- 1) o card chegou em "agendados" ou "publicar agora": confere tudo e pede confirmação ----
// Nada vai para a Publer aqui. O card ganha um link para a página de confirmação do VYRAL.
const modeOf = (card) => (card.status === ST.agendar ? 'agendar' : card.status === norm(ST.agora) ? 'agora' : null);
function context() {
  const mock = !!(jobsRef && jobsRef.MOCK);
  const conf = mock ? { accounts: jobsRef.status().accounts } : jobsRef && jobsRef.publerConf();
  if (!conf || (!mock && !conf.key)) throw new ClickUpError('A Publer não está conectada no VYRAL. Conecte na tela Publicar.');
  return { mock, conf };
}
// resumo do que vai sair; entra na página e no formulário para conferir se o card mudou antes do clique
const fingerprint = (card, P) => crypto.createHash('sha256').update(JSON.stringify([card.cliente, P.when, P.caption, P.files.map((f) => f.url), P.targets.map((t) => t.accountId)])).digest('hex').slice(0, 20);
async function prepare(taskId) {
  if (inflight.has(taskId)) return;
  inflight.add(taskId);
  try {
    const card = readCard(await getTask(taskId));
    const mode = modeOf(card);
    if (!mode) return;
    const client = clients()[norm(card.cliente)];
    if (!client) { log('card', taskId, 'ignorado: cliente "' + card.cliente + '" não está em CLICKUP_CLIENTES'); return; }
    if (card.pub === PUB.fila || card.pub === PUB.ok) { log('card', taskId, 'ignorado: já está na fila ou publicado'); return; }
    const { conf } = context();
    const r = plan(card, mode, client, conf.accounts || []);
    if (r.errors) return await fail(taskId, r.errors);
    const P = r.plan, tok = crypto.randomBytes(16).toString('hex');
    const rec = recs[taskId] && recs[taskId].when === P.when ? recs[taskId] : { when: P.when, mode, done: {}, at: Date.now() };
    rec.confirm = { token: tok, mode, at: Date.now() }; recs[taskId] = rec; saveRecs();
    const url = String(E.BASE_URL || '').replace(/\/+$/, '') + '/confirmar/' + tok;
    if (PUB.aguardando) await setField(taskId, F.publicacao, PUB.aguardando);
    if (F.confirmar) await setField(taskId, F.confirmar, url);
    await comment(taskId, 'Confira e confirme antes de sair: ' + url + '\n'
      + (mode === 'agendar' ? 'Vai ser agendado para ' + fmtWhen(P.when) : 'Vai ser publicado assim que você confirmar') + ' em: ' + P.targets.map((t) => t.label).join(', ') + '.\n'
      + 'Nada é enviado à Publer sem a confirmação.');
  } catch (e) { log('erro ao preparar o card', taskId, e.message); }
  finally { inflight.delete(taskId); }
}

// ---- 2) página de confirmação ----
function byToken(tok) {
  if (!/^[a-f0-9]{32}$/.test(String(tok))) return null;
  for (const [taskId, rec] of Object.entries(recs)) {
    const c = rec.confirm;
    if (c && c.token.length === tok.length && crypto.timingSafeEqual(Buffer.from(c.token), Buffer.from(tok)) && Date.now() - c.at < 7 * 86400e3) return { taskId, rec };
  }
  return null;
}
// relê o card e devolve o que a página mostra; { error } quando não dá mais para confirmar
async function preview(tok) {
  const hit = byToken(tok);
  if (!hit) return { error: 'Este link de confirmação não vale mais. Ele expira em 7 dias e é trocado quando o card volta para "agendados" ou "publicar agora".' };
  const card = readCard(await getTask(hit.taskId));
  const mode = modeOf(card);
  if (mode !== hit.rec.confirm.mode) return { error: 'O card "' + card.name + '" não está mais em "' + (hit.rec.confirm.mode === 'agendar' ? ST.agendar : ST.agora) + '". Nada foi enviado.', card };
  if (card.pub === PUB.fila || card.pub === PUB.ok) return { error: 'Este card já foi enviado à Publer.', card };
  const client = clients()[norm(card.cliente)];
  if (!client) return { error: 'O cliente "' + card.cliente + '" não está ligado à Publer (CLICKUP_CLIENTES).', card };
  const { mock, conf } = context();
  const r = plan(card, mode, client, conf.accounts || []);
  if (r.errors) return { error: 'O card tem problemas:\n- ' + r.errors.join('\n- '), card };
  return { taskId: hit.taskId, card, mode, client: client.name, plan: r.plan, fp: fingerprint(card, r.plan), mock, conf };
}
async function confirm(tok, fp, user) {
  const v = await preview(tok);
  if (v.error) return v;
  if (v.fp !== fp) return { error: 'O card mudou desde que você abriu esta página (data, legenda, arte ou contas). Abra o link de novo para conferir.' };
  const rec = recs[v.taskId]; delete rec.confirm; saveRecs();
  if (F.confirmar) await clearField(v.taskId, F.confirmar).catch(() => {});
  setImmediate(() => execute(v, user).catch((e) => log(e.message)));
  return { ok: true, card: v.card, mode: v.mode, when: v.plan.when };
}
async function cancel(tok, user) {
  const hit = byToken(tok);
  if (!hit) return { error: 'Este link de confirmação não vale mais.' };
  delete hit.rec.confirm; if (!Object.keys(hit.rec.done || {}).length) delete recs[hit.taskId]; saveRecs();
  await clearField(hit.taskId, F.publicacao).catch(() => {});
  if (F.confirmar) await clearField(hit.taskId, F.confirmar).catch(() => {});
  await comment(hit.taskId, 'Publicação cancelada por ' + (user || 'alguém') + ' na página de confirmação. Nada foi enviado à Publer. O card voltou para "' + ST.cancelado + '".');
  await setStatus(hit.taskId, ST.cancelado).catch((e) => log('não consegui mudar o status do card', hit.taskId, e.message));
  return { ok: true };
}

// ---- 3) depois do clique em Confirmar: envia à Publer e atualiza o card ----
async function execute(v, user) {
  const taskId = v.taskId, P = v.plan, mock = v.mock, conf = v.conf;
  if (inflight.has(taskId)) return;
  inflight.add(taskId);
  try {
    await setField(taskId, F.publicacao, PUB.fila);
    const rec = recs[taskId] && recs[taskId].when === P.when ? recs[taskId] : { when: P.when, mode: v.mode, done: {}, at: Date.now() };
    recs[taskId] = rec; saveRecs();
    const todo = P.targets.filter((t) => !rec.done[t.accountId]);     // o que já saiu numa tentativa anterior não sai de novo
    let media0 = null; const errs = [];
    for (const t of todo) {
      try {
        if (!media0) media0 = await uploadFiles(conf, P.files, mock);
        const o = t.provider === 'instagram' ? { kind: P.isVideo ? 'reel' : 'feed' } : {};
        const out = mock
          ? { id: 'teste', url: null, state: P.when ? 'agendado' : 'publicado' }
          : await publer.post(conf, { accountId: t.accountId, provider: t.provider, o, m: { isVideo: P.isVideo }, caption: P.caption, media: P.carousel ? media0 : media0[0], when: P.when }, (m) => log(taskId, t.label, m));
        rec.done[t.accountId] = { url: out.url || null, state: out.state, label: t.label }; saveRecs();
      } catch (e) { errs.push(t.label + ': ' + String(e.message || e).slice(0, 300)); }
    }
    const who = user ? ' (confirmado por ' + user + ')' : '';
    if (errs.length) {
      const okList = Object.values(rec.done).map((d) => d.label);
      return await fail(taskId, errs, okList.length ? 'Já ' + (P.when ? 'agendado' : 'publicado') + ' (não vai sair de novo): ' + okList.join(', ') + '.' : '');
    }
    const labels = Object.values(rec.done).map((d) => d.label).join(', '), urls = Object.values(rec.done).map((d) => d.url).filter(Boolean);
    if (P.when) {
      rec.confirmUntil = P.when + 24 * 3600e3; saveRecs();
      await comment(taskId, (mock ? '[SIMULAÇÃO] ' : '') + 'Agendado na Publer para ' + fmtWhen(P.when) + ' em: ' + labels + who + '.\nPara mudar a data ou a legenda depois disso, altere direto na Publer.');
    } else {
      await setField(taskId, F.publicacao, PUB.ok);
      if (urls[0]) await setField(taskId, F.link, urls[0]);
      await comment(taskId, (mock ? '[SIMULAÇÃO] ' : '') + 'Publicado agora em: ' + labels + who + '.' + (urls.length ? '\n' + urls.join('\n') : ''));
      delete recs[taskId]; saveRecs();
      await setStatus(taskId, ST.agendar);    // volta para agendados; como já está "Publicado", não pede confirmação de novo
    }
  } catch (e) {
    log('erro no card', taskId, e.message);
    try { await fail(taskId, [String(e.message || e).slice(0, 300)]); } catch (e2) { log('não consegui avisar no card', taskId, e2.message); }
  } finally { inflight.delete(taskId); }
}
async function fail(taskId, errors, extra) {
  if (recs[taskId] && recs[taskId].confirm) { delete recs[taskId].confirm; saveRecs(); }
  await setField(taskId, F.publicacao, PUB.erro);
  if (F.confirmar) await clearField(taskId, F.confirmar).catch(() => {});
  await comment(taskId, 'Não consegui publicar este card na Meta:\n- ' + errors.join('\n- ') + (extra ? '\n' + extra : '') + '\nCorrija e mova o card de novo para "agendados" ou "publicar agora".');
  await setStatus(taskId, ST.erro);
}

// ---- confirmação dos agendados: depois do horário, procura o post na Publer e marca "Publicado" com o link ----
async function confirmScheduled() {
  if (!jobsRef || jobsRef.MOCK) return;
  const conf = jobsRef.publerConf(); if (!conf || !conf.key) return;
  for (const [taskId, rec] of Object.entries(recs)) {
    const end = rec.when ? rec.when + 24 * 3600e3 : (rec.at || 0) + 7 * 86400e3;      // registros velhos são apagados
    if (Date.now() > end) { delete recs[taskId]; saveRecs(); continue; }
    if (!rec.when || !rec.confirmUntil || Date.now() < rec.when + 5 * 60e3) continue;   // só confere o que foi agendado por inteiro
    try {
      const task = await getTask(taskId), card = readCard(task);
      let urls = [], failed = [], pending = 0;
      for (const [acc, d] of Object.entries(rec.done)) {
        const f = await publer.findPublished(conf, { accountId: acc, caption: card.caption, from: rec.when - 10 * 60e3, to: rec.when + 6 * 3600e3 });
        if (f && f.state === 'publicado') { if (f.url) urls.push(f.url); } else if (f && f.state === 'falhou') failed.push(d.label); else pending++;
      }
      if (failed.length) { delete recs[taskId]; saveRecs(); await fail(taskId, ['A Publer marcou o post como falha em: ' + failed.join(', ') + '. Veja o motivo na Publer, em Posts > Falhas.']); continue; }
      if (pending) continue;
      delete recs[taskId]; saveRecs();
      await setField(taskId, F.publicacao, PUB.ok);
      if (urls[0]) await setField(taskId, F.link, urls[0]);
      await comment(taskId, 'Publicado no horário agendado.' + (urls.length ? '\n' + urls.join('\n') : ''));
    } catch (e) { log('confirmação do card', taskId, e.message); }
  }
}

// ---- webhook ----
function checkSignature(raw, sig) {
  const s = secret(); if (!s || !sig) return false;
  const want = crypto.createHmac('sha256', s).update(raw).digest('hex');
  const a = Buffer.from(want), b = Buffer.from(String(sig));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
// devolve { code, body } para o servidor responder na hora; o trabalho segue em segundo plano
function webhook(raw, sig) {
  if (!secret()) return { code: 503, body: { error: 'Webhook do ClickUp não configurado.' } };
  if (!checkSignature(raw, sig)) return { code: 401, body: { error: 'Assinatura inválida.' } };
  let j; try { j = JSON.parse(raw.toString('utf8')); } catch { return { code: 400, body: { error: 'JSON inválido.' } }; }
  if (j.event === 'taskStatusUpdated' && j.task_id) {
    const to = norm(((j.history_items || []).find((h) => h.field === 'status') || {}).after && (j.history_items.find((h) => h.field === 'status').after.status));
    if (!to || to === ST.agendar || to === norm(ST.agora)) setImmediate(() => prepare(String(j.task_id)).catch((e) => log(e.message)));
  }
  return { code: 200, body: { ok: true } };
}

// cadastra (ou reaproveita) o webhook do ClickUp na pasta Clientes, apontando para BASE_URL/webhooks/clickup
async function ensureWebhook(force) {
  const base = String(E.BASE_URL || '');
  if (!token()) throw new ClickUpError('Defina CLICKUP_TOKEN no .env.');
  if (!/^https:\/\//.test(base)) throw new ClickUpError('BASE_URL precisa ser o endereço público com https para o ClickUp conseguir avisar.');
  const endpoint = base + '/webhooks/clickup', cur = hook();
  if (!force && cur.endpoint === endpoint && cur.secret) return { id: cur.id, endpoint, reused: true };
  const list = (await cu('GET', '/team/' + TEAM + '/webhook')).webhooks || [];
  const same = list.find((w) => w.endpoint === endpoint && String(w.folder_id || '') === FOLDER && w.secret);
  if (same) { store.writeSecret('clickup.json', { id: same.id, secret: same.secret, endpoint }); return { id: same.id, endpoint, reused: true }; }
  const r = await cu('POST', '/team/' + TEAM + '/webhook', { endpoint, events: ['taskStatusUpdated'], folder_id: Number(FOLDER) });
  const w = r.webhook || r;
  if (!w || !w.secret) throw new ClickUpError('O ClickUp criou o webhook mas não devolveu o segredo.');
  store.writeSecret('clickup.json', { id: r.id || w.id, secret: w.secret, endpoint });
  return { id: r.id || w.id, endpoint, reused: false };
}

function status() {
  const h = hook();
  return {
    token: !!token(), webhook: !!secret(), endpoint: h.endpoint || null,
    clientes: Object.values(clients()).map((c) => ({ cliente: c.name, contas: c.accounts })),
    aguardandoConfirmacao: Object.keys(recs).length,
  };
}

function start(jobs) {
  jobsRef = jobs;
  if (!token()) return;
  if (!Object.keys(clients()).length) log('CLICKUP_TOKEN definido, mas CLICKUP_CLIENTES está vazio: nenhum cliente será publicado.');
  if (/^https:\/\//.test(String(E.BASE_URL || '')) && !E.CLICKUP_WEBHOOK_SECRET)
    ensureWebhook().then((r) => log('webhook ' + (r.reused ? 'ok' : 'criado') + ': ' + r.endpoint)).catch((e) => log('webhook:', e.message));
  setInterval(() => confirmScheduled().catch((e) => log(e.message)), 5 * 60e3).unref();
}

module.exports = { start, webhook, ensureWebhook, status, prepare, preview, confirm, cancel, execute, fmtWhen, confirmScheduled, readCard, plan, checkSignature, ClickUpError, F, PUB, _reset: () => { recs = {}; } };
