// Confere se cada folha de sprites do cursor GTA VI bate com o manifest (largura = frames × 48) e se o servidor aceita .json
const fs = require('fs'), path = require('path'), assert = require('assert');
const dir = path.join(__dirname, '..', 'public', 'assets', 'cursors', 'gta6');
const man = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
const need = ['pointer', 'link', 'text', 'unavailable', 'busy', 'working', 'help', 'precision', 'move', 'resize-h', 'resize-v', 'resize-d1', 'resize-d2'];
need.forEach((k) => assert(man[k], 'falta o cursor ' + k));
for (const [k, m] of Object.entries(man)) {
  const b = fs.readFileSync(path.join(dir, k + '.png'));
  assert.strictEqual(b.readUInt32BE(16), m.frames * m.size, k + ': largura da folha diferente de frames × tamanho');
  assert.strictEqual(b.readUInt32BE(20), m.size, k + ': altura da folha');
  assert.strictEqual(m.d.length, m.frames, k + ': tempos por quadro');
}
assert(/'\.json'/.test(fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8')), 'server.js não serve .json em /assets');
console.log('  ok  cursor GTA VI: ' + Object.keys(man).length + ' folhas conferidas');
