// Fila de publicações: cria, agenda, executa e guarda o histórico
const crypto = require('crypto'), fs = require('fs'), path = require('path');
const store = require('./store');
const { sleep } = require('./http');
const MOCK = process.env.PUBLISH_MODE === 'mock';
const publer = require('./publer');
const MIME = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime' };
const VIDEO = new Set(['mp4', 'webm', 'mov']);
const TT_PRIV = ['SELF_ONLY', 'MUTUAL_FOLLOW_FRIENDS', 'FOLLOWER_OF_CREATOR', 'PUBLIC_TO_EVERYONE'];

let jobs = store.jobs();
const acc = store.accounts();
const pub = new Map();            // (não usado mais: a Publer recebe o arquivo direto)
const running = new Set();
const saveJobs = () => store.saveJobs(jobs);
const saveAcc = () => store.saveAccounts(acc);
// configuração da Publer: salva pela tela (chave + workspace + contas) ou vinda do .env
const conf = () => acc.publer || (process.env.PUBLER_API_KEY ? { key: process.env.PUBLER_API_KEY.trim(), ws: String(process.env.PUBLER_WORKSPACE_ID || ''), accounts: [] } : null);

function mediaInfo(mediaId) {
  if (!/^[a-f0-9]{24}(-n)?\.(jpg|png|webp|mp4|webm|mov)$/.test(String(mediaId))) throw new Error('Mídia inválida. Envie o arquivo de novo.');
  const file = path.join(store.UPLOADS, mediaId);
  if (!fs.existsSync(file)) throw new Error('A mídia não está mais no servidor. Envie o arquivo de novo.');
  const ext = mediaId.split('.').pop();
  return { id: mediaId, file, ext, mime: MIME[ext], isVideo: VIDEO.has(ext), size: fs.statSync(file).size };
}

const MOCK_ACCOUNTS = [
  { id: 'mock-ig', provider: 'instagram', name: 'conta de teste', type: 'ig_business' },
  { id: 'mock-tt', provider: 'tiktok', name: 'conta de teste', type: '' },
  { id: 'mock-yt', provider: 'youtube', name: 'conta de teste', type: '' },
];
function status() {
  if (MOCK) return { connected: true, mock: true, ws: 'simulação', accounts: MOCK_ACCOUNTS };
  const c = conf();
  return { connected: !!(c && c.key), env: !acc.publer && !!c, ws: c && c.wsName || null, accounts: (c && c.accounts) || [] };
}
async function connect(key, workspaceId) {
  const r = await publer.connect(key, workspaceId);
  if (r.choose) return r;
  acc.publer = r; saveAcc(); return status();
}
async function refresh() {
  let c = conf(); if (!c) throw new Error('A Publer não está conectada.');
  if (!c.ws) { const r = await publer.connect(c.key); if (r.choose) return { choose: r.choose }; c = r; }
  c.accounts = await publer.accounts(c); c.at = Date.now(); acc.publer = c; saveAcc(); return status();
}
function disconnect() { delete acc.publer; saveAcc(); }

const YT_PRIV = ['private', 'unlisted', 'public'];
function validate(m, nets) {
  const out = {};
  const list = MOCK ? MOCK_ACCOUNTS : ((conf() || {}).accounts || []);
  for (const [id, o0] of Object.entries(nets || {})) {
    const a = list.find((x) => x.id === id), o = o0 || {};
    if (!a) throw new Error('Conta não encontrada na Publer. Atualize a lista de contas.');
    const p = a.provider, PN = { tiktok: 'TikTok', youtube: 'YouTube', linkedin: 'LinkedIn', twitter: 'X (Twitter)' }, label = (PN[p] || p.charAt(0).toUpperCase() + p.slice(1)) + ' · ' + a.name;
    if (p === 'instagram') {
      const kind = o.kind;
      if (!['feed', 'reel', 'story'].includes(kind)) throw new Error(label + ': escolha o tipo de publicação.');
      if (m.isVideo && kind === 'feed') throw new Error(label + ': vídeo deve ser Reel ou Story.');
      if (!m.isVideo && kind === 'reel') throw new Error(label + ': Reel precisa de vídeo.');
      out[id] = { provider: p, label, kind };
    } else if (p === 'tiktok') {
      const privacy = TT_PRIV.includes(o.privacy) ? o.privacy : 'SELF_ONLY';
      out[id] = { provider: p, label, privacy, noComment: !!o.noComment, noDuet: !!o.noDuet, noStitch: !!o.noStitch, brandOwn: !!o.brandOwn, brandPaid: !!o.brandPaid };
    } else if (p === 'youtube') {
      if (!m.isVideo) throw new Error(label + ': só aceita vídeo.');
      if (!String(o.title || '').trim()) throw new Error(label + ': informe o título.');
      out[id] = { provider: p, label, title: String(o.title).slice(0, 100), description: String(o.description || '').slice(0, 4900), privacy: YT_PRIV.includes(o.privacy) ? o.privacy : 'private', short: !!o.short };
    } else out[id] = { provider: p, label };
  }
  if (!Object.keys(out).length) throw new Error('Marque pelo menos uma conta.');
  return out;
}

function create(body) {
  const m = mediaInfo(body.mediaId);
  const networks = validate(m, body.networks);
  const when = body.when ? Number(body.when) : null;
  const job = {
    id: crypto.randomBytes(6).toString('hex'), createdAt: Date.now(),
    runAt: null, when: when && when > Date.now() + 60000 ? when : null,
    media: m, caption: String(body.caption || '').slice(0, 4000), networks, results: {},
  };
  Object.keys(networks).forEach((n) => { job.results[n] = { status: 'pendente', msg: 'Aguardando' }; });
  job.status = 'fila';
  jobs.unshift(job); saveJobs();
  setImmediate(() => runJob(job));
  return job;
}

const fmtWhen = (t) => new Date(t).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });
async function runNet(job, net, mediaFor, log) {
  const o = job.networks[net], m = job.media;
  if (MOCK) { log('Simulando…'); await sleep(900); return { id: 'teste-' + net, url: null, note: 'Simulação: nada foi publicado de verdade.' }; }
  const c = conf(); if (!c || !c.key) throw new Error('A Publer não está conectada.');
  const media = await mediaFor(c);
  const r = await publer.post(c, { accountId: net, provider: o.provider, o, m, caption: job.caption, media, when: job.when }, log);
  return { id: r.id, url: r.url, note: job.when ? 'Agendado na Publer para ' + fmtWhen(job.when) + '.' : r.state === 'publicado' ? 'Publicado.' : 'Enviado à Publer. Se não aparecer na rede em alguns minutos, confira em Posts na Publer.' };
}

async function runJob(job) {
  if (running.has(job.id)) return;
  running.add(job.id); job.status = 'executando'; saveJobs();
  if (job.when && job.when < Date.now() + 30000) job.when = null;      // horário já passou (ex.: tentar de novo): publica agora
  let up = null;                    // o arquivo é enviado uma vez só para a Publer
  const mediaFor = async (c) => {
    if (!up) { const r = await publer.upload(c, job.media.file, job.media.mime, 'card.' + job.media.ext); up = { id: r.id, type: job.media.isVideo ? 'video' : 'image', path: r.path, thumbnail: r.thumbnail }; }
    return up;
  };
  try {
    for (const net of Object.keys(job.networks)) {
      if (job.results[net] && job.results[net].status === 'ok') continue;
      job.results[net] = { status: 'executando', msg: 'Iniciando…' }; saveJobs();
      const log = (m) => { job.results[net].msg = m; saveJobs(); };
      try {
        const out = await runNet(job, net, mediaFor, log);
        job.results[net] = { status: 'ok', msg: out.note || 'Publicado.', url: out.url || null, id: out.id || null };
      } catch (e) {
        job.results[net] = { status: 'erro', msg: String(e.message || e).slice(0, 500) };
      }
      saveJobs();
    }
  } finally { running.delete(job.id); }
  const rs = Object.values(job.results);
  job.status = rs.every((r) => r.status === 'ok') ? 'concluído' : rs.some((r) => r.status === 'ok') ? 'parcial' : 'erro';
  job.finishedAt = Date.now(); saveJobs();
  if (job.status === 'concluído') dropMedia(job);
}

function dropMedia(job) {
  if (jobs.some((j) => j.id !== job.id && j.media.id === job.media.id && j.status !== 'concluído')) return;
  fs.rm(job.media.file, { force: true }, () => {});
}
function retry(id) {
  const job = jobs.find((j) => j.id === id);
  if (!job) throw new Error('Publicação não encontrada.');
  if (!['erro', 'parcial'].includes(job.status)) throw new Error('Só dá para tentar de novo quando houve erro.');
  mediaInfo(job.media.id);
  for (const n of Object.keys(job.results)) if (job.results[n].status !== 'ok') job.results[n] = { status: 'pendente', msg: 'Aguardando' };
  setImmediate(() => runJob(job));
}
function remove(id) {
  const job = jobs.find((j) => j.id === id);
  if (!job) return;
  if (job.status === 'executando' || running.has(id)) throw new Error('Está publicando agora. Aguarde terminar.');
  jobs = jobs.filter((j) => j.id !== id); saveJobs();
  dropMedia(job);
}

function tick() {
  const now = Date.now();
  for (const [t, v] of pub) if (v.exp < now) pub.delete(t);
}
function startScheduler() {
  // o que estava em andamento quando o servidor caiu volta como erro (dá para tentar de novo)
  for (const j of jobs) {
    if (['agendado', 'fila'].includes(j.status) && Object.keys(j.networks || {}).some((n) => ['instagram', 'tiktok', 'youtube'].includes(n))) {
      for (const n of Object.keys(j.results)) if (j.results[n].status !== 'ok') j.results[n] = { status: 'erro', msg: 'Publicação criada no sistema antigo, que foi trocado pela Publer. Crie de novo.' };
      j.status = 'erro'; j.runAt = null; continue;
    }
    if (j.status === 'executando') {
      for (const n of Object.keys(j.results)) if (j.results[n].status === 'executando' || j.results[n].status === 'pendente')
        j.results[n] = { status: 'erro', msg: 'O servidor reiniciou durante a publicação. Use "Tentar de novo".' };
      j.status = Object.values(j.results).some((r) => r.status === 'ok') ? 'parcial' : 'erro';
    } else if (j.status === 'fila') setImmediate(() => runJob(j));
  }
  saveJobs();
  setInterval(tick, 15000);
  // limpeza diária de uploads antigos que não pertencem a nenhuma publicação
  const clean = () => {
    const used = new Set(jobs.map((j) => j.media.id));
    for (const f of fs.readdirSync(store.UPLOADS)) {
      const p = path.join(store.UPLOADS, f);
      if (!used.has(f) && Date.now() - fs.statSync(p).mtimeMs > 24 * 3600e3) fs.rmSync(p, { force: true });
    }
  };
  clean(); setInterval(clean, 6 * 3600e3);
}

module.exports = {
  MOCK, pub, status, connect, refresh, disconnect, create, retry, remove, startScheduler, tick, mediaInfo, publerConf: conf,
  list: () => jobs,
};
