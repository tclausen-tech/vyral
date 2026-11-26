// Contas voltam da cópia USERS_BACKUP quando a pasta de dados é apagada (deploy sem volume).
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process'), assert = require('assert');
const d1 = fs.mkdtempSync(path.join(os.tmpdir(), 'c1-')), d2 = fs.mkdtempSync(path.join(os.tmpdir(), 'c2-'));
const run = (dir, env, code) => cp.execFileSync(process.execPath, ['-e', code], { cwd: __dirname + '/..', env: { ...process.env, DATA_DIR: dir, USERS_BACKUP: '', SESSION_SECRET: '', ...env }, encoding: 'utf8' });
const out1 = run(d1, {}, "const a=require('./lib/auth');a.create({name:'Ana',email:'ana@x.com',password:'senha1234',role:'admin'});console.log(a.backup())").trim();
const out2 = run(d2, { USERS_BACKUP: out1 }, "const a=require('./lib/auth');console.log(JSON.stringify(a.list().map(u=>u.email))+'|'+a.backup())").trim().split('\n').pop().split('|');
assert.deepStrictEqual(JSON.parse(out2[0]), ['ana@x.com']);
assert.strictEqual(out2[1], out1, 'mesma chave de sessão e mesmas contas');
console.log('  ok  contas: restauradas da cópia USERS_BACKUP com a mesma chave de sessão');

// fontes (perfis) também voltam da cópia
const d3 = fs.mkdtempSync(path.join(os.tmpdir(), 'c3-')), d4 = fs.mkdtempSync(path.join(os.tmpdir(), 'c4-'));
const b2 = run(d3, {}, "const a=require('./lib/auth');a.create({name:'Ana',email:'ana@x.com',password:'senha1234',role:'admin'});console.log(a.backup({profiles:[{kind:'x',handle:'choquei',label:'@choquei',active:true,initialized:true,lastId:'1'}],settings:{autoApprove:true}}))").trim();
const r3 = run(d4, { USERS_BACKUP: b2 }, "const n=require('./lib/news');const e=n.exportSources();console.log(JSON.stringify([e.profiles.map(p=>p.handle),e.settings.autoApprove]));process.exit(0)").trim().split('\n').pop();
assert.strictEqual(r3, '[["choquei"],true]');
console.log('  ok  contas: fontes (perfis) e ajustes restaurados da cópia');
