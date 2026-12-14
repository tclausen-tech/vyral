// Contas de cliente: menus e modelos liberados por conta (lib/auth) e bloqueio das áreas não liberadas no servidor.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'acc-')); process.env.DATA_DIR = tmp;
const auth = require('../lib/auth');
const adm = auth.setup({ name: 'Adm', email: 'adm@x.com', password: 'senha-longa-1' });
const cli = auth.create({ name: 'Cliente', email: 'cli@x.com', password: 'senha-longa-2', role: 'cliente' });
assert.deepStrictEqual(auth.pub(cli).menus, ['cards']); assert.deepStrictEqual(auth.pub(cli).models, []);
assert.ok(auth.restricted(auth.list().length && require('../lib/store').readJson('users.json', []).find((u) => u.id === cli.id)));
let r = auth.update(adm, cli.id, 'access', { menus: ['cards', 'yt', 'hack'], models: ['m12', 'm3', '../x', 'm12'] });
assert.deepStrictEqual(r.menus, ['cards', 'yt']); assert.deepStrictEqual(r.models, ['m12', 'm3']);
assert.throws(() => auth.update(adm, adm.id, 'access', { menus: [] }), /acesso total/);
const full = auth.create({ name: 'Equipe', email: 'eq@x.com', password: 'senha-longa-3' }); assert.strictEqual(auth.pub(full).menus, undefined);
assert.strictEqual(auth.update(adm, cli.id, 'access', { all: true }).menus, undefined);
auth.update(adm, cli.id, 'access', { menus: ['cards'], models: ['m12'] });
// servidor: o cliente só entra nas áreas liberadas
(async () => {
  const port = 3950 + Math.floor(Math.random() * 40);
  const srv = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: String(port), DATA_DIR: tmp }, stdio: 'ignore' });
  const base = 'http://127.0.0.1:' + port;
  for (let i = 0; i < 60; i++) { try { await fetch(base + '/api/auth/state'); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  const login = async (email, password) => { const x = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) }); return (x.headers.get('set-cookie') || '').split(';')[0]; };
  const get = (c, u, o = {}) => fetch(base + u, { ...o, headers: { cookie: c, 'Content-Type': 'application/json' } });
  try {
    const c = await login('cli@x.com', 'senha-longa-2'), a = await login('adm@x.com', 'senha-longa-1');
    const me = await (await get(c, '/api/me')).json(); assert.deepStrictEqual(me.models, ['m12']);
    for (const u of ['/api/yt/info', '/api/news/state', '/api/publer', '/api/users']) assert.strictEqual((await get(c, u)).status, 403, u);
    assert.notStrictEqual((await get(c, '/api/ai/info')).status, 403);
    assert.notStrictEqual((await get(a, '/api/yt/info')).status, 403); assert.strictEqual((await get(a, '/api/users')).status, 200);
    await get(a, '/api/users/' + cli.id + '/access', { method: 'POST', body: JSON.stringify({ menus: ['cards', 'yt'], models: ['m12'] }) });
    assert.notStrictEqual((await get(c, '/api/yt/info')).status, 403, 'liberado depois de marcar');
    console.log('  ok  contas de cliente: menus e modelos liberados, áreas bloqueadas no servidor');
  } finally { srv.kill(); fs.rmSync(tmp, { recursive: true, force: true }); }
})().catch((e) => { console.error(e); process.exit(1); });
