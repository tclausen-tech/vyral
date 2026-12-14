// Login simples por e-mail e senha. Sessão em cookie assinado (HMAC), usuários em DATA_DIR/users.json.
// Senhas guardadas com scrypt (nunca em texto). O primeiro acesso cria o administrador; depois, só administradores criam contas.
const crypto = require('crypto'), fs = require('fs'), path = require('path');
const store = require('./store');

const COOKIE = 'vyral_session', DAYS = 30, MIN_PASS = 8;
const secure = () => /^https:/.test(process.env.BASE_URL || '');

// ---- segredo da sessão ----
let SECRET;
function secret() {
  if (SECRET) return SECRET;
  if (process.env.SESSION_SECRET) return (SECRET = crypto.createHash('sha256').update('s:' + process.env.SESSION_SECRET).digest());
  const f = path.join(store.DIR, 'session.key');
  try { SECRET = Buffer.from(fs.readFileSync(f, 'utf8').trim(), 'hex'); } catch {}
  if (!SECRET || SECRET.length !== 32) { const bk = backupData(); SECRET = bk && /^[0-9a-f]{64}$/.test(bk.key || '') ? Buffer.from(bk.key, 'hex') : crypto.randomBytes(32); fs.writeFileSync(f, SECRET.toString('hex'), { mode: 0o600 }); }
  return SECRET;
}
// Cópia das contas em variável de ambiente (USERS_BACKUP): se a hospedagem apagar a pasta de dados num deploy,
// as contas e a chave de sessão voltam sozinhas na subida do servidor.
let BK;
function backupData() {
  if (BK !== undefined) return BK;
  BK = null;
  try {
    const d = JSON.parse(Buffer.from(String(process.env.USERS_BACKUP || '').trim(), 'base64url').toString('utf8'));
    if (d && Array.isArray(d.users)) { d.users = d.users.filter((u) => u && u.id && u.email && u.hash); BK = d; }
  } catch {}
  return BK;
}
const sign = (s) => crypto.createHmac('sha256', secret()).update(s).digest('base64url');
const eq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
function cookies(req) {
  const o = {};
  String(req.headers.cookie || '').split(';').forEach((p) => { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); });
  return o;
}
const cookie = (val, maxAge) => `${COOKIE}=${encodeURIComponent(val)}; Path=/; HttpOnly; SameSite=Lax${secure() ? '; Secure' : ''}; Max-Age=${maxAge}`;

// ---- senhas ----
function hashPass(pw) {
  const salt = crypto.randomBytes(16);
  return 'scrypt$' + salt.toString('base64') + '$' + crypto.scryptSync(pw, salt, 64).toString('base64');
}
function checkPass(pw, h) {
  const [t, s, k] = String(h || '').split('$');
  if (t !== 'scrypt' || !s || !k) return false;
  const want = Buffer.from(k, 'base64'), got = crypto.scryptSync(pw, Buffer.from(s, 'base64'), want.length);
  return crypto.timingSafeEqual(want, got);
}
const DUMMY = hashPass('x-' + Math.random());           // para gastar o mesmo tempo quando o e-mail não existe

// ---- usuários ----
const load = () => {
  const u = store.readJson('users.json', []).filter((x) => x.hash);   // ignora contas antigas sem senha
  if (u.length) return u;
  const bk = backupData();                                            // pasta de dados vazia: restaura da cópia
  if (bk && bk.users.length) { store.writeJson('users.json', bk.users); console.log('Contas restauradas da cópia USERS_BACKUP (' + bk.users.length + ').'); return bk.users.slice(); }
  return u;
};
function backup(extra) { return Buffer.from(JSON.stringify({ v: 1, key: secret().toString('hex'), users: load(), ...(extra || {}) })).toString('base64url'); }
const seedExtra = () => backupData() || {};
const save = (u) => store.writeJson('users.json', u);
const norm = (e) => String(e || '').trim().toLowerCase();
const okEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 160;
const MENUS = ['cards', 'content', 'yt', 'news', 'pub'];
// Acesso restrito (cliente): menus e modelos liberados. Sem esses campos = acesso a tudo. Administradores nunca são restritos.
const clean = (a, ok) => [...new Set((Array.isArray(a) ? a : []).map(String).filter(ok))].slice(0, 80);
const cleanAccess = (b) => ({ menus: clean(b.menus, (x) => MENUS.includes(x)), models: clean(b.models, (x) => /^[\w-]{1,24}$/.test(x)) });
const restricted = (u) => !!u && u.role !== 'admin' && Array.isArray(u.menus);
const pub = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, status: u.status, createdAt: u.createdAt, lastLogin: u.lastLogin, ...(restricted(u) ? { menus: u.menus, models: u.models || [] } : {}) });
const list = () => load().map(pub);
const needsSetup = () => load().length === 0;
function checkNewPass(pw) { if (typeof pw !== 'string' || pw.length < MIN_PASS) throw new Error(`A senha precisa ter pelo menos ${MIN_PASS} caracteres.`); if (pw.length > 200) throw new Error('Senha longa demais.'); }

function create({ name, email, password, role }) {
  email = norm(email); name = String(name || '').trim().slice(0, 80);
  if (!name) throw new Error('Informe o nome.');
  if (!okEmail(email)) throw new Error('E-mail inválido.');
  checkNewPass(password);
  const users = load();
  if (users.some((x) => x.email === email)) throw new Error('Já existe uma conta com esse e-mail.');
  const u = { id: crypto.randomBytes(8).toString('hex'), name, email, hash: hashPass(password), pv: 1, role: role === 'admin' ? 'admin' : 'membro', status: 'ativo', createdAt: Date.now() };
  if (role === 'cliente') Object.assign(u, { menus: ['cards'], models: [] });
  users.push(u); save(users); return u;
}
function setup(body) {                                   // primeiro acesso: cria o administrador
  if (!needsSetup()) throw new Error('A plataforma já foi configurada. Entre com o seu e-mail e senha.');
  return create({ ...body, role: 'admin' });
}

// ---- sessão ----
function setSession(res, u) {
  const body = Buffer.from(JSON.stringify({ u: u.id, p: u.pv || 1, e: Date.now() + DAYS * 864e5 })).toString('base64url');
  res.setHeader('Set-Cookie', cookie(body + '.' + sign(body), DAYS * 86400));
}
function clearSession(res) { res.setHeader('Set-Cookie', cookie('', 0)); }
function fromReq(req) {                                  // usuário da sessão (qualquer status) ou null
  const c = cookies(req)[COOKIE]; if (!c) return null;
  const [body, sig] = c.split('.'); if (!body || !sig || !eq(sig, sign(body))) return null;
  let d; try { d = JSON.parse(Buffer.from(body, 'base64url').toString()); } catch { return null; }
  if (!d.e || d.e < Date.now()) return null;
  const u = load().find((x) => x.id === d.u);
  return u && (u.pv || 1) === d.p ? u : null;           // trocar a senha encerra as outras sessões
}

// ---- login com proteção contra tentativas em sequência ----
const fails = new Map();                                 // ip|email -> { n, until }
function login(res, { email, password }, ip) {
  email = norm(email);
  const key = ip + '|' + email, f = fails.get(key);
  if (f && f.until > Date.now()) throw new Error('Muitas tentativas. Espere alguns minutos e tente de novo.');
  const u = load().find((x) => x.email === email);
  const ok = checkPass(String(password || ''), u ? u.hash : DUMMY) && !!u;
  if (!ok) {
    const n = (f && !(f.until && f.until <= Date.now()) ? f.n : 0) + 1;
    fails.set(key, { n, until: n >= 5 ? Date.now() + 10 * 60e3 : 0 });
    if (fails.size > 5000) fails.clear();
    throw new Error('E-mail ou senha incorretos.');
  }
  fails.delete(key);
  if (u.status !== 'ativo') throw new Error('Esta conta está bloqueada. Fale com um administrador.');
  const users = load(); const me = users.find((x) => x.id === u.id); me.lastLogin = Date.now(); save(users);
  setSession(res, me); return me;
}

// ---- administração ----
function update(actor, id, act, body = {}) {
  const users = load(), u = users.find((x) => x.id === id);
  if (!u) throw new Error('Usuário não encontrado.');
  const admins = users.filter((x) => x.role === 'admin' && x.status === 'ativo');
  const lastAdmin = u.role === 'admin' && u.status === 'ativo' && admins.length <= 1;
  if (act === 'unblock') u.status = 'ativo';
  else if (act === 'block') { if (lastAdmin) throw new Error('Não dá para bloquear o único administrador.'); u.status = 'bloqueado'; }
  else if (act === 'admin') { u.role = 'admin'; delete u.menus; delete u.models; }
  else if (act === 'access') { if (u.role === 'admin') throw new Error('Administradores têm acesso total.'); if (body.all) { delete u.menus; delete u.models; } else Object.assign(u, cleanAccess(body)); }
  else if (act === 'member') { if (lastAdmin) throw new Error('Precisa existir pelo menos um administrador.'); u.role = 'membro'; }
  else if (act === 'password') { checkNewPass(body.password); u.hash = hashPass(body.password); u.pv = (u.pv || 1) + 1; }
  else if (act === 'delete') { if (lastAdmin) throw new Error('Não dá para remover o único administrador.'); users.splice(users.indexOf(u), 1); }
  else throw new Error('Ação inválida.');
  save(users); return pub(u);
}
function changeOwnPassword(res, user, current, next) {
  if (!checkPass(String(current || ''), user.hash)) throw new Error('A senha atual está incorreta.');
  checkNewPass(next);
  const users = load(), u = users.find((x) => x.id === user.id);
  u.hash = hashPass(next); u.pv = (u.pv || 1) + 1; save(users); setSession(res, u);
}
module.exports = { restricted, MENUS, needsSetup, setup, create, login, fromReq, clearSession, list, backup, seedExtra, update, changeOwnPassword, pub, MIN_PASS };
