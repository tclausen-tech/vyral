// Armazenamento em arquivos JSON. Os tokens das redes podem ser criptografados (AES-256-GCM).
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
const UPLOADS = path.join(DIR, 'uploads');
fs.mkdirSync(UPLOADS, { recursive: true });
const KEY = process.env.TOKEN_ENC_KEY ? crypto.createHash('sha256').update(process.env.TOKEN_ENC_KEY).digest() : null;

function enc(s) {
  if (!KEY) return s;
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const b = Buffer.concat([c.update(s, 'utf8'), c.final()]);
  return 'enc:' + Buffer.concat([iv, c.getAuthTag(), b]).toString('base64');
}
function dec(s) {
  if (!s.startsWith('enc:')) return s;
  if (!KEY) throw new Error('Os dados estão criptografados, mas TOKEN_ENC_KEY não está definida.');
  const b = Buffer.from(s.slice(4), 'base64');
  const d = crypto.createDecipheriv('aes-256-gcm', KEY, b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
}
function read(name, def, secret) {
  try {
    const raw = fs.readFileSync(path.join(DIR, name), 'utf8');
    return JSON.parse(secret ? dec(raw) : raw);
  } catch (e) {
    if (e.code === 'ENOENT') return def;
    console.error('[store] não consegui ler', name, e.message);
    return def;
  }
}
function write(name, obj, secret) {
  const f = path.join(DIR, name), t = f + '.tmp';
  const txt = JSON.stringify(obj, null, 1);
  fs.writeFileSync(t, secret ? enc(txt) : txt, { mode: 0o600 });
  fs.renameSync(t, f);
}
module.exports = {
  DIR, UPLOADS,
  readJson: (name, def) => read(name, def, false),
  writeJson: (name, obj) => write(name, obj, false),
  accounts: () => read('accounts.json', {}, true),
  saveAccounts: (a) => write('accounts.json', a, true),
  jobs: () => read('jobs.json', [], false),
  saveJobs: (j) => write('jobs.json', j, false),
  readSecret: (name, def) => read(name, def, true),
  writeSecret: (name, obj) => write(name, obj, true),
};
