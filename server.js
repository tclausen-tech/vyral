// Uoow Publisher: serve o gerador de cards e publica em Instagram, TikTok e YouTube.
// Sem dependências externas: só Node 18 ou mais novo.
const fs = require('fs'), path = require('path'), http = require('http'), crypto = require('crypto');

// ---- carrega o .env antes de qualquer outro módulo ----
// Aceita .env e, por engano comum no Windows, .env.txt ou vyral.env.
const ENV_NAMES = ['.env', '.env.txt', 'vyral.env', 'vyral.env.txt', 'config.env'];
let ENV_FILE = null;
for (const n of ENV_NAMES) {
  try {
    fs.readFileSync(path.join(__dirname, n), 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).forEach((l) => {
      const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (m && !l.trim().startsWith('#') && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    });
    ENV_FILE = n; break;
  } catch {}
}
if (!ENV_FILE && !process.env.APP_PASSWORD && !process.env.RAILWAY_ENVIRONMENT && !process.env.PORT) console.warn('AVISO: não encontrei o arquivo .env em ' + __dirname + '. Crie o .env ao lado do server.js (ou defina as variáveis no painel da hospedagem).');
else if (ENV_FILE !== '.env' && ENV_FILE !== 'config.env') console.warn('AVISO: usando ' + ENV_FILE + '. Renomeie para ".env".');

// Porta: PORT (padrão), ou a variável que a hospedagem define. Na KingHost ela se chama PORT_<nome do arquivo de início>
// (ex.: PORT_SERVER para server.js). Em Passenger/LiteSpeed PORT pode ser um caminho de socket.
const portVar = process.env.PORT !== undefined ? 'PORT' : Object.keys(process.env).find((k) => /^PORT_[A-Z0-9_]+$/.test(k) && /^\d+$/.test(process.env[k] || ''));
const rawPort = portVar ? process.env[portVar] : '';
const PORT = /^\d+$/.test(rawPort) ? Number(rawPort) : (rawPort || 3000);
process.env.BASE_URL = (process.env.BASE_URL || `http://localhost:${PORT}`).replace(/\/+$/, '');
const USER = process.env.APP_USER || 'uoow', PASS = process.env.APP_PASSWORD || '';
const SETUP_KEY = process.env.SETUP_KEY || PASS;   // protege o primeiro acesso (criação do administrador) em servidor público
const MAX_MB = Number(process.env.MAX_UPLOAD_MB || 500), MAX = MAX_MB * 1024 * 1024;
if (process.argv.includes('--check')) {   // node server.js --check  (ou: npm run check)
  const c = require('./lib/check');
  c.run().then((r) => { c.print(r); process.exit(r.some((x) => x.l === 'erro') ? 1 : 0); });
  return;
}
// confere se todos os arquivos do projeto subiram (erro comum ao enviar para o GitHub: a pasta lib/ ou public/ ficar de fora)
{
  const need = ['lib/store.js', 'lib/jobs.js', 'lib/media.js', 'lib/news.js', 'lib/ai.js', 'lib/auth.js', 'lib/http.js', 'lib/xsource.js', 'lib/articles.js', 'lib/tweet.js', 'lib/ytcuts.js', 'lib/publer.js', 'lib/clickup.js', 'lib/clickup-page.js', 'lib/check.js', 'public/index.html', 'public/assets/css/app.css', 'public/assets/js/00-base-navegacao.js'];
  const miss = need.filter((f) => !fs.existsSync(path.join(__dirname, f)));
  if (miss.length) {
    console.error('\nERRO: faltam arquivos do projeto nesta pasta (' + __dirname + '):\n  - ' + miss.join('\n  - ') + '\nIsso acontece quando as pastas "lib" e/ou "public" não foram enviadas ao GitHub. Envie o projeto completo (as pastas lib e public ficam ao lado do server.js) e faça o deploy de novo.\n');
    process.exit(1);
  }
}

const store = require('./lib/store');
const jobs = require('./lib/jobs');
const media = require('./lib/media');
const news = require('./lib/news');
const ai = require('./lib/ai');
const auth = require('./lib/auth');

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };
const research = require('./lib/research');
const clickup = require('./lib/clickup');
const clickupPage = require('./lib/clickup-page');
const render = require('./lib/render');

const send = (res, code, obj) => {
  const b = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(b);
};
const safeEq = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };
function authed(req) {
  if (!PASS) return false;
  const [t, b] = String(req.headers.authorization || '').split(' ');
  if (t !== 'Basic' || !b) return false;
  const s = Buffer.from(b, 'base64').toString(), i = s.indexOf(':');
  return i >= 0 && safeEq(s.slice(0, i), USER) && safeEq(s.slice(i + 1), PASS);
}
async function readRaw(req, limit = 1e6) {
  let n = 0; const chunks = [];
  for await (const c of req) { n += c.length; if (n > limit) throw new Error('Pedido grande demais.'); chunks.push(c); }
  return Buffer.concat(chunks);
}
async function readJson(req, limit = 1e6) {
  const raw = await readRaw(req, limit);
  try { return JSON.parse(raw.toString() || '{}'); } catch { throw new Error('JSON inválido.'); }
}
// serve arquivo com suporte a Range (a Meta e o TikTok podem pedir o vídeo em partes)
function serveFile(req, res, file, mime, extra = {}) {
  let st; try { st = fs.statSync(file); } catch { res.writeHead(404); return res.end(); }
  const h = { 'Content-Type': mime, 'Accept-Ranges': 'bytes', ...extra };
  const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (r && (r[1] || r[2])) {
    let s = r[1] ? Number(r[1]) : st.size - Number(r[2]), e = r[1] && r[2] ? Number(r[2]) : st.size - 1;
    if (s > e || s >= st.size) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
    e = Math.min(e, st.size - 1);
    res.writeHead(206, { ...h, 'Content-Range': `bytes ${s}-${e}/${st.size}`, 'Content-Length': e - s + 1 });
    return req.method === 'HEAD' ? res.end() : fs.createReadStream(file, { start: s, end: e }).pipe(res);
  }
  res.writeHead(200, { ...h, 'Content-Length': st.size });
  return req.method === 'HEAD' ? res.end() : fs.createReadStream(file).pipe(res);
}

async function upload(req, res) {
  const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  const ext = EXT[type];
  if (!ext) return send(res, 415, { error: 'Formato não suportado: ' + (type || 'desconhecido') + '. Use JPG, PNG, WebP, MP4, WebM ou MOV.' });
  if (Number(req.headers['content-length'] || 0) > MAX) return send(res, 413, { error: `O arquivo passa de ${MAX_MB} MB.` });
  const id = crypto.randomBytes(12).toString('hex');
  let file = path.join(store.UPLOADS, id + '.' + ext), n = 0;
  try {
    await new Promise((ok, bad) => {
      const ws = fs.createWriteStream(file);
      req.on('data', (c) => { n += c.length; if (n > MAX) { bad(new Error(`O arquivo passa de ${MAX_MB} MB.`)); req.destroy(); } });
      req.on('error', bad); ws.on('error', bad); ws.on('finish', ok);
      req.pipe(ws);
    });
  } catch (e) { fs.rmSync(file, { force: true }); return send(res, 413, { error: e.message }); }
  let out = id + '.' + ext, outExt = ext, warn = null, converted = false;
  if (['mp4', 'webm', 'mov'].includes(ext)) {
    if (await media.hasFfmpeg()) {
      try { const f2 = await media.toMp4(file); fs.rmSync(file, { force: true }); file = f2; out = path.basename(f2); outExt = 'mp4'; converted = true; }
      catch (e) { warn = 'Não consegui converter o vídeo (' + e.message + '). Vou usar o arquivo original.'; }
    } else if (ext !== 'mp4') warn = 'ffmpeg não está instalado no servidor, então o vídeo ' + ext.toUpperCase() + ' não será aceito pelo Instagram.';
  }
  send(res, 200, { mediaId: out, ext: outExt, size: fs.statSync(file).size, isVideo: outExt !== 'jpg' && outExt !== 'png' && outExt !== 'webp', converted, warn });
}

// erros ficam no console e em DATA_DIR/erros.log (o proxy da hospedagem esconde o texto do erro)
function logErr(e) {
  console.error(e);
  try { fs.appendFileSync(path.join(store.DIR, 'erros.log'), new Date().toISOString() + ' ' + (e && e.stack || e) + '\n'); } catch {}
}
async function handle(req, res) {
  const u = new URL(req.url, 'http://x'), p = u.pathname, m = req.method;
  res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer');

  if (p === '/healthz') return send(res, 200, { ok: true, node: process.version, fetch: typeof fetch === 'function', baseUrl: process.env.BASE_URL || null });
  // Para hospedagens que "dormem" o app: um cron externo (cron-job.org, UptimeRobot...) chama /cron/<CRON_KEY> a cada 5 min.
  // Isso acorda o app, publica o que estiver agendado e verifica os perfis do X.
  if (process.env.CRON_KEY && p === '/cron/' + process.env.CRON_KEY) { jobs.tick(); news.checkNow(); return send(res, 200, { ok: true, at: new Date().toISOString() }); }
  // ClickUp avisa aqui quando um card muda de status (conferido pela assinatura do webhook, não pelo login)
  if (m === 'POST' && p === '/webhooks/clickup') {
    let raw; try { raw = await readRaw(req, 1e6); } catch (e) { return send(res, 413, { error: e.message }); }
    const r = clickup.webhook(raw, req.headers['x-signature']);
    return send(res, r.code, r.body);
  }
  let mm;
  // ---- login por e-mail e senha ----
  const sameOrigin = () => { const o = req.headers.origin; if (!o) return true; try { return new URL(o).host === req.headers.host; } catch { return false; } };
  if (m === 'GET' && p === '/login') {
    if (auth.fromReq(req)) { const nx = u.searchParams.get('next') || ''; res.writeHead(302, { Location: /^\/confirmar\/[a-f0-9]{32}$/.test(nx) ? nx : '/' }); return res.end(); }
    res.setHeader('X-Frame-Options', 'DENY');
    return serveFile(req, res, path.join(__dirname, 'public', 'login.html'), 'text/html; charset=utf-8', { 'Cache-Control': 'no-cache' });
  }
  if (m === 'GET' && p === '/api/auth/state') return send(res, 200, { setup: auth.needsSetup(), needsCode: !!SETUP_KEY });
  if (m === 'POST' && (p === '/api/auth/login' || p === '/api/auth/setup' || p === '/logout')) {
    if (!sameOrigin()) return send(res, 403, { error: 'Origem não permitida.' });
    try {
      if (p === '/logout') { auth.clearSession(res); return send(res, 200, { ok: true }); }
      const b = await readJson(req, 20e3), ip = String(req.socket.remoteAddress || '');
      if (p === '/api/auth/login') { const me = auth.login(res, b, req.headers['x-forwarded-for'] ? String(req.headers['x-forwarded-for']).split(',')[0].trim() : ip); return send(res, 200, { ok: true, user: auth.pub(me) }); }
      if (SETUP_KEY && !safeEq(String(b.code || ''), SETUP_KEY)) return send(res, 403, { error: 'Código de instalação incorreto.' });
      const me = auth.setup(b); auth.login(res, { email: me.email, password: b.password }, ip);
      return send(res, 200, { ok: true, user: auth.pub(me) });
    } catch (e) { return send(res, 400, { error: e.message }); }
  }
  // ---- quem está acessando ----
  const su = auth.fromReq(req);
  if (su && su.status === 'ativo') req.user = su;
  else if (authed(req)) req.user = { id: 'senha', name: 'Acesso por senha', role: 'admin', status: 'ativo', viaPassword: true };
  else {
    if (m === 'GET' && (p === '/' || p === '/index.html')) { res.writeHead(302, { Location: '/login' }); return res.end(); }
    if (m === 'GET' && /^\/confirmar\/[a-f0-9]{32}$/.test(p)) { res.writeHead(302, { Location: '/login?next=' + encodeURIComponent(p) }); return res.end(); }
    return send(res, 401, { error: 'Entre com o seu e-mail e senha.', login: true });
  }

  // ---- contas de cliente: só os menus liberados pelo administrador ----
  if (auth.restricted(req.user)) {
    const MENU = [[/^\/api\/yt\//, 'yt'], [/^\/api\/news\//, 'news'], [/^\/api\/(publer|publish)/, 'pub'], [/^\/api\/(research|ai\/content)/, 'content'], [/^\/api\/(users|jobs)/, '#admin']];
    const hit = MENU.find(([re]) => re.test(p));
    if (hit && !(hit[1] !== '#admin' && req.user.menus.includes(hit[1]))) return send(res, 403, { error: 'Seu acesso não inclui esta área.' });
  }

  // ---- confirmação dos cards do ClickUp: nada vai para a Publer sem o clique em Confirmar ----
  if ((mm = p.match(/^\/confirmar\/([a-f0-9]{32})$/)) && (m === 'GET' || m === 'POST')) {
    if (auth.restricted(req.user) && !req.user.menus.includes('pub')) return send(res, 403, { error: 'Seu acesso não inclui esta área.' });
    const html = (code, body) => { res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "default-src 'none'; img-src https:; media-src https:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'" }); res.end(body); };
    try {
      if (m === 'GET') return html(200, clickupPage.page(await clickup.preview(mm[1]), mm[1], clickup.fmtWhen));
      if (!sameOrigin()) return html(403, clickupPage.done({ error: 'Origem não permitida.' }, clickup.fmtWhen));
      const f = new URLSearchParams((await readRaw(req, 20e3)).toString()), who = req.user.name || req.user.email || 'alguém';
      if (f.get('action') === 'cancel') { const r = await clickup.cancel(mm[1], who); return html(r.error ? 409 : 200, clickupPage.done(r.error ? r : { cancelled: true }, clickup.fmtWhen)); }
      if (f.get('action') === 'confirm') { const r = await clickup.confirm(mm[1], String(f.get('fp') || ''), who); return html(r.error ? 409 : 200, clickupPage.done(r, clickup.fmtWhen)); }
      return html(400, clickupPage.done({ error: 'Ação desconhecida.' }, clickup.fmtWhen));
    } catch (e) { return html(500, clickupPage.done({ error: 'Não consegui falar com o ClickUp agora: ' + e.message }, clickup.fmtWhen)); }
  }

  // ---- páginas ----
  if (m === 'GET' && (p === '/' || p === '/index.html')) {
    res.setHeader('X-Frame-Options', 'DENY');
    return serveFile(req, res, path.join(__dirname, 'public', 'index.html'), 'text/html; charset=utf-8', { 'Cache-Control': 'no-cache' });
  }

  // ---- arquivos do site (css/js): public/assets/*, só leitura e sem sair da pasta ----
  if (m === 'GET' && p.startsWith('/assets/')) {
    const root = path.join(__dirname, 'public', 'assets'), f = path.join(root, path.normalize(decodeURIComponent(p.slice(8))));
    const mime = { '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json; charset=utf-8' }[path.extname(f).toLowerCase()];
    if (!f.startsWith(root + path.sep) || !mime || !fs.existsSync(f)) return send(res, 404, { error: 'Arquivo não encontrado.' });
    return serveFile(req, res, f, mime, { 'Cache-Control': 'no-cache' });   // no-cache: o navegador confere se mudou, então atualizações aparecem na hora
  }

  // ---- endcard: se existir DATA_DIR/endcard.mp4, ele vale no lugar do que vem no projeto ----
  if (m === 'GET' && p === '/endcard.mp4') {
    const own = path.join(process.env.DATA_DIR || path.join(__dirname, 'data'), 'endcard.mp4');
    return serveFile(req, res, fs.existsSync(own) ? own : path.join(__dirname, 'public', 'endcard.mp4'), 'video/mp4', { 'Cache-Control': 'no-cache' });
  }

  // ---- API ----
  try {
    if (m === 'GET' && p === '/api/status') return send(res, 200, { mock: jobs.MOCK, base: process.env.BASE_URL, maxMb: MAX_MB, ffmpeg: await media.hasFfmpeg(), ffmpegPath: process.env.FFMPEG_PATH || 'ffmpeg', ffmpegWhy: media.ffmpegWhy() });
    // ---- Publer ----
    if (m === 'GET' && p === '/api/publer') return send(res, 200, jobs.status());
    if (m === 'POST' && p === '/api/publer/connect') {
      const b = await readJson(req, 20e3);
      if (jobs.MOCK) return send(res, 200, jobs.status());
      return send(res, 200, await jobs.connect(b.key, b.workspaceId));
    }
    if (m === 'POST' && p === '/api/publer/refresh') return send(res, 200, jobs.MOCK ? jobs.status() : await jobs.refresh());
    if (m === 'POST' && p === '/api/publer/disconnect') { jobs.disconnect(); return send(res, 200, { ok: true }); }
    if (m === 'PUT' && p === '/api/upload') return await upload(req, res);
    if (m === 'POST' && p === '/api/publish') {
      const body = await readJson(req);
      if (body.inboxId) news.assertApproved(String(body.inboxId));      // trava: só publica notícia aprovada
      const job = jobs.create(body);
      if (body.inboxId) news.markJob(String(body.inboxId), job.id);
      return send(res, 200, job);
    }

    // ---- ponte ClickUp → Publer (só administrador) ----
    if (p === '/api/clickup' || p === '/api/clickup/webhook') {
      if (req.user.role !== 'admin') return send(res, 403, { error: 'Só administradores acessam a ligação com o ClickUp.' });
      if (m === 'GET' && p === '/api/clickup') return send(res, 200, clickup.status());
      if (m === 'POST' && p === '/api/clickup/webhook') { await clickup.ensureWebhook(true); return send(res, 200, clickup.status()); }
    }

    // ---- conta e equipe ----
    if (m === 'GET' && p === '/api/me') return send(res, 200, req.user.viaPassword ? { id: 'senha', name: req.user.name, email: '', role: 'admin', viaPassword: true } : auth.pub(req.user));
    if (m === 'POST' && p === '/api/me/password') {
      if (req.user.viaPassword) return send(res, 400, { error: 'O acesso de emergência usa a senha do .env.' });
      const b = await readJson(req, 20e3); auth.changeOwnPassword(res, req.user, b.current, b.next); return send(res, 200, { ok: true });
    }
    if (p === '/api/users' || p === '/api/users/backup' || /^\/api\/users\/[a-f0-9]{16}\/(block|unblock|admin|member|password|delete|access)$/.test(p)) {
      if (req.user.role !== 'admin') return send(res, 403, { error: 'Só administradores acessam a equipe.' });
      if (m === 'GET' && p === '/api/users') return send(res, 200, auth.list());
      if (m === 'GET' && p === '/api/users/backup') return send(res, 200, { backup: auth.backup(news.exportSources()), persistent: !!process.env.USERS_BACKUP });
      if (m === 'POST' && p === '/api/users') return send(res, 200, auth.pub(auth.create(await readJson(req, 20e3))));
      if (m === 'POST' && (mm = /^\/api\/users\/([a-f0-9]{16})\/(\w+)$/.exec(p))) {
        if (mm[1] === req.user.id && ['block', 'member', 'delete'].includes(mm[2])) return send(res, 400, { error: 'Você não pode fazer isso com a sua própria conta.' });
        return send(res, 200, auth.update(req.user, mm[1], mm[2], ['password', 'access'].includes(mm[2]) ? await readJson(req, 20e3) : {}));
      }
    }

    if (m === 'GET' && p === '/api/ai/info') return send(res, 200, ai.info());
    // ---- exportar vídeo SEM gravar (ffmpeg no servidor): envia arquivos, pede a montagem, acompanha e baixa ----
    if (m === 'PUT' && p === '/api/render/upload') { if (!(await media.hasFfmpeg())) return send(res, 400, { error: 'ffmpeg não está instalado no servidor.' }); const ext = (u.searchParams.get('t') === 'png') ? 'png' : 'bin'; return send(res, 200, { id: await render.saveUpload(req, ext === 'png' ? 12 * 1024 * 1024 : MAX, ext) }); }
    if (m === 'POST' && p === '/api/render') { const b = await readJson(req, 200e3); return send(res, 200, { id: render.start(b) }); }
    if ((mm = /^\/api\/render\/([a-f0-9]{16})(\/file)?$/.exec(p)) && m === 'GET') {
      const j = render.get(mm[1]); if (!j) return send(res, 404, { error: 'Montagem não encontrada (ou expirou).' });
      if (!mm[2]) return send(res, 200, { status: j.status, progress: j.progress, error: j.error });
      if (j.status !== 'pronto') return send(res, 409, { error: 'O vídeo ainda não está pronto.' });
      return serveFile(req, res, j.out, 'video/mp4', { 'Cache-Control': 'private, no-store' });
    }
    // ---- pesquisa na internet para o Gerador de Conteúdo (manchete + imagens prontas para o card) ----
    if (m === 'GET' && p === '/api/tweet/media') {   // foto/vídeo de um tweet, repassado pelo servidor (o navegador não pode usar direto: o X bloqueia)
      const u = new URL(req.url, 'http://x').searchParams.get('u') || '';
      const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'tw-'));
      try {
        const f = await require('./lib/xsource').download(u, path.join(dir, 'm'), 120e6);
        const buf = fs.readFileSync(f.file);
        res.writeHead(200, { 'Content-Type': f.mime, 'Content-Length': buf.length, 'Cache-Control': 'no-store' });
        return res.end(buf);
      } catch (e) { return send(res, 400, { error: e.message }); }
      finally { fs.rmSync(dir, { recursive: true, force: true }); }
    }
    if (m === 'POST' && p === '/api/tweet') { const b = await readJson(req, 4e3); try { return send(res, 200, await require('./lib/tweet').fromUrl(String(b.url || ''))); } catch (e) { return send(res, 400, { error: e.message }); } }
    // ---- cortes a partir de links do YouTube ----
    if (m === 'GET' && p === '/api/yt/info') return send(res, 200, await require('./lib/ytcuts').info());
    if (m === 'PUT' && p === '/api/yt/upload') { const q = new URL(req.url, 'http://x').searchParams; try { return send(res, 200, await require('./lib/ytcuts').saveUpload(req, q.get('name') || '', Number(process.env.YT_UPLOAD_MAX_MB || 3072) * 1048576)); } catch (e) { return send(res, 400, { error: e.message }); } }
    if (m === 'POST' && p === '/api/yt/analyze-file') { const b = await readJson(req, 4e3); try { return send(res, 200, { id: require('./lib/ytcuts').startAnalyzeFile(String(b.fid || ''), String(b.name || '')) }); } catch (e) { return send(res, 400, { error: e.message }); } }
    if (m === 'GET' && p === '/api/yt/src') { const f = require('./lib/ytcuts').srcFile(new URL(req.url, 'http://x').searchParams.get('id')); if (!f) return send(res, 404, { error: 'Arquivo não encontrado.' }); return serveFile(req, res, f, /\.(mp3|m4a|wav|ogg)$/.test(f) ? 'audio/mpeg' : /\.webm$/.test(f) ? 'video/webm' : 'video/mp4', { 'Cache-Control': 'private, no-store' }); }
    if (m === 'POST' && p === '/api/yt/import') { const b = await readJson(req, 8e6); try { return send(res, 200, { id: require('./lib/ytcuts').startImport(b) }); } catch (e) { return send(res, 400, { error: e.message }); } }
    if (m === 'POST' && p === '/api/yt/analyze') { const b = await readJson(req, 4e3); try { return send(res, 200, { id: require('./lib/ytcuts').startAnalyze(b.url) }); } catch (e) { return send(res, 400, { error: e.message }); } }
    if (m === 'POST' && p === '/api/yt/clip') { const b = await readJson(req, 4e3); try { return send(res, 200, { id: require('./lib/ytcuts').startClip(b.vid, b.start, b.end) }); } catch (e) { return send(res, 400, { error: e.message }); } }
    if (m === 'GET' && p === '/api/yt/job') { const j = require('./lib/ytcuts').getJob(String(u.searchParams.get('id') || '')); if (!j) return send(res, 404, { error: 'Tarefa não encontrada (o servidor pode ter reiniciado).' }); return send(res, 200, { status: j.status, step: j.step, error: j.error || '', semLegenda: !!j.semLegenda, file: j.file || '', result: j.status === 'ok' ? j.result || null : null }); }
    if (m === 'GET' && p === '/api/yt/file') { const f = require('./lib/ytcuts').clipFile(u.searchParams.get('id')); if (!f) return send(res, 404, { error: 'Corte não encontrado.' }); return serveFile(req, res, f, 'video/mp4', { 'Cache-Control': 'private, no-store' }); }
    if (m === 'POST' && p === '/api/research') { const b = await readJson(req, 20e3); return send(res, 200, await research.run(b.topic, news.settings().categories)); }
    if (m === 'GET' && (mm = /^\/api\/research\/([a-f0-9]{12})\/img\/(\d)$/.exec(p))) { const f = research.image(mm[1], mm[2]); if (!f) return send(res, 404, { error: 'Imagem não encontrada.' }); return serveFile(req, res, f.file, f.mime, { 'Cache-Control': 'private, max-age=3600' }); }
    if (m === 'POST' && p === '/api/ai/content') {
      const b = await readJson(req);
      const prompt = String(b.prompt || '');
      if (!prompt || prompt.length > 30000) return send(res, 400, { error: 'Pedido inválido.' });
      const r = await ai.chatJSON({ system: 'Você é um editor de conteúdo para Instagram. Responda sempre e somente com JSON válido, em português do Brasil.', user: prompt, maxTokens: 2500, temperature: 0.8 });
      return send(res, 200, r.data);
    }

    // ---- notícias capturadas ----
    if (m === 'POST' && p === '/api/news/delete') { const b = await readJson(req); if (!b.all && !Array.isArray(b.ids)) return send(res, 400, { error: 'Informe ids ou all.' }); return send(res, 200, news.removeMany({ ids: b.ids, all: !!b.all, tab: b.tab })); }
    if (m === 'GET' && p === '/api/news/state') return send(res, 200, news.state());
    if (m === 'GET' && p === '/api/news/items') return send(res, 200, news.list({ tab: u.searchParams.get('tab'), limit: Number(u.searchParams.get('limit')) || 60 }));
    if (m === 'POST' && p === '/api/news/profiles') { const b = await readJson(req); return send(res, 200, await news.addProfile(b.value || b.handle, b.backfill, b.kind, b.label)); }
    if (m === 'POST' && p === '/api/news/check') { news.checkNow(); return send(res, 200, { ok: true }); }
    if (m === 'POST' && (mm = /^\/api\/news\/profiles\/([A-Za-z0-9_]{1,15})\/check$/.exec(p))) { news.checkNow(mm[1]); return send(res, 200, { ok: true }); }
    if (m === 'PATCH' && (mm = /^\/api\/news\/profiles\/([A-Za-z0-9_]{1,15})$/.exec(p))) { const b = await readJson(req); return send(res, 200, news.setActive(mm[1], b.active)); }
    if (m === 'DELETE' && (mm = /^\/api\/news\/profiles\/([A-Za-z0-9_]{1,15})$/.exec(p))) { news.removeProfile(mm[1]); return send(res, 200, { ok: true }); }
    if (m === 'POST' && p === '/api/news/import') { const b = await readJson(req); return send(res, 200, news.view(await news.importLink(b.url))); }
    if (m === 'PUT' && p === '/api/news/settings') return send(res, 200, news.setSettings(await readJson(req)));
    if (m === 'POST' && p === '/api/news/settings/reset-editorial') return send(res, 200, news.resetEditorial());
    if ((mm = /^\/api\/news\/items\/(x\d+)(?:\/(approve|reject|reopen|reprocess|refetch|vision|review|media\/(\d)))?$/.exec(p))) {
      const id = mm[1], act = mm[2];
      if (m === 'GET' && mm[3] !== undefined) { const f = news.mediaFile(id, mm[3]); if (!f) return send(res, 404, { error: 'Mídia não encontrada.' }); return serveFile(req, res, f.file, f.mime, { 'Cache-Control': 'private, max-age=3600' }); }
      if (m === 'GET' && !act) { const it = news.get(id); return it ? send(res, 200, news.view(it)) : send(res, 404, { error: 'Notícia não encontrada.' }); }
      if (m === 'PATCH' && !act) return send(res, 200, news.patch(id, await readJson(req)));
      if (m === 'DELETE' && !act) { news.remove(id); return send(res, 200, { ok: true }); }
      if (m === 'POST' && act === 'vision') return send(res, 200, await news.analyzeMedia(id));
      if (m === 'POST' && act === 'review') { const b = await readJson(req, 20e3); return send(res, 200, news.sendToReview(id, b.note)); }
      if (m === 'POST' && act === 'approve') return send(res, 200, news.setStatus(id, 'aprovada'));
      if (m === 'POST' && act === 'reject') return send(res, 200, news.setStatus(id, 'rejeitada'));
      if (m === 'POST' && act === 'reopen') return send(res, 200, news.setStatus(id, 'pendente'));
      if (m === 'POST' && act === 'reprocess') return send(res, 200, news.reprocess(id));
      if (m === 'POST' && act === 'refetch') return send(res, 200, await news.refetchMedia(id));
    }
    if (m === 'GET' && p === '/api/jobs') return send(res, 200, jobs.list().slice(0, 50));
    if (m === 'POST' && (mm = /^\/api\/jobs\/([a-f0-9]+)\/retry$/.exec(p))) { jobs.retry(mm[1]); return send(res, 200, { ok: true }); }
    if (m === 'DELETE' && (mm = /^\/api\/jobs\/([a-f0-9]+)$/.exec(p))) { jobs.remove(mm[1]); return send(res, 200, { ok: true }); }
  } catch (e) { return send(res, 400, { error: e.message }); }

  send(res, 404, { error: 'Não encontrado.' });
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((e) => { logErr(e); if (!res.headersSent) send(res, 500, { error: 'Erro interno.' }); else res.end(); });
});
if (typeof fetch !== 'function') { console.error('Este servidor precisa de Node.js 18 ou mais novo (versão atual: ' + process.version + '). Troque a versão no painel da hospedagem.'); process.exit(1); }
server.requestTimeout = 30 * 60 * 1000;
server.listen(PORT, process.env.HOST || undefined, () => {
  jobs.startScheduler();
  clickup.start(jobs);
  news.start((id) => jobs.list().find((j) => j.id === id));
  require('./lib/check').run().then((r) => { console.log('--- conferência da configuração ---'); require('./lib/check').print(r); }).catch(() => {});
  console.log(`VYRAL em ${process.env.BASE_URL} (porta ${PORT})${jobs.MOCK ? ' — MODO SIMULAÇÃO, nada é publicado de verdade' : ''}`);
});
