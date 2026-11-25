// Contas voltam da cópia USERS_BACKUP quando a pasta de dados é apagada (deploy sem volume).
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process'), assert = require('assert');
const d1 = fs.mkdtempSync(path.join(os.tmpdir(), 'c1-')), d2 = fs.mkdtempSync(path.join(os.tmpdir(), 'c2-'));
const run = (dir, env, code) => cp.execFileSync(process.execPath, ['-e', code], { cwd: __dirname + '/..', env: { ...process.env, DATA_DIR: dir, USERS_BACKUP: '', SESSION_SECRET: '', ...env }, encoding: 'utf8' });
const out1 = run(d1, {}, "const a=require('./lib/auth');a.create({name:'Ana',email:'ana@x.com',password:'senha1234',role:'admin'});console.log(a.backup())").trim();
const out2 = run(d2, { USERS_BACKUP: out1 }, "const a=require('./lib/auth');console.log(JSON.stringify(a.list().map(u=>u.email))+'|'+a.backup())").trim().split('\n').pop().split('|');
assert.deepStrictEqual(JSON.parse(out2[0]), ['ana@x.com']);
assert.strictEqual(out2[1], out1, 'mesma chave de sessão e mesmas contas');
console.log('  ok  contas: restauradas da cópia USERS_BACKUP com a mesma chave de sessão');
