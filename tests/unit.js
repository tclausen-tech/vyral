// Testes automáticos sem dependências: `npm test`. Cobrem as regras que mais quebram (limpeza de assinatura, proteção SSRF, leitura de imagem/página).
process.env.DATA_DIR = require('path').join(require('os').tmpdir(), 'vyral-test-' + process.pid);
process.env.AI_PROVIDER = 'mock';
const assert = require('assert'), fs = require('fs');
let n = 0; const t = (nome, fn) => { try { fn(); n++; console.log('  ok  ' + nome); } catch (e) { console.error('FALHOU: ' + nome + '\n  ' + e.message); process.exitCode = 1; } };

const { stripSignature } = require('../lib/clean');
t('corta crédito e @perfil no fim', () => assert.strictEqual(stripSignature('Neymar volta aos treinos.\n\n📸 Reprodução: @choquei\nSiga @metropoles'), 'Neymar volta aos treinos.'));
t('corta "— Veículo" colado no fim', () => assert.strictEqual(stripSignature('Governo anuncia auxílio — CNN Brasil'), 'Governo anuncia auxílio'));
t('corta (Foto: X) e hashtags/@ do fim', () => assert.strictEqual(stripSignature('Chuva alaga ruas de SP. (Foto: Reuters) #SP @g1'), 'Chuva alaga ruas de SP.'));
t('corta link curto no fim', () => assert.strictEqual(stripSignature('Lula sanciona lei.\nMais em g1.globo.com/politica'), 'Lula sanciona lei.'));
t('não mexe em texto normal com hífen', () => assert.strictEqual(stripSignature('O dólar caiu hoje - e muita gente não entendeu.'), 'O dólar caiu hoje - e muita gente não entendeu.'));
t('nunca devolve vazio', () => assert.ok(stripSignature('Fonte: Globo').length > 0));

const safe = require('../lib/safefetch');
t('bloqueia endereços internos', () => { for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.0.9', '172.16.5.5', '169.254.169.254', '::1', 'fd00::1', '::ffff:127.0.0.1']) assert.ok(safe.privateIp(ip), ip); });
t('libera endereços públicos', () => { for (const ip of ['8.8.8.8', '177.1.2.3', '2606:4700::1111']) assert.ok(!safe.privateIp(ip), ip); });

const rs = require('../lib/research');
t('lê tamanho de PNG', () => { const b = Buffer.alloc(32); Buffer.from([0x89, 0x50, 0x4e, 0x47]).copy(b); b.writeUInt32BE(1280, 16); b.writeUInt32BE(720, 20); assert.deepStrictEqual(rs.imgSize(b), { w: 1280, h: 720 }); });
t('lê tamanho de JPEG', () => { const b = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0x02, 0xd0, 0x05, 0x00, 3, 0, 0, 0, 0, 0, 0, 0]); assert.deepStrictEqual(rs.imgSize(b), { w: 1280, h: 720 }); });
t('acha og:image e og:title (qualquer ordem dos atributos)', () => {
  const m = rs.meta('<head><meta content="Titulo X" property="og:title"><meta property="og:image" content="/c.jpg"></head>', 'https://site.com/a/b');
  assert.strictEqual(m.title, 'Titulo X'); assert.strictEqual(m.image, 'https://site.com/c.jpg');
});

const ai = require('../lib/ai');
t('ai: modo demonstração devolve JSON de notícia', async () => { });
ai.chatJSON({ system: 's', user: 'CATEGORIAS PERMITIDAS: Geral\n"""\nTexto de teste. Segunda frase.\n"""' }).then((r) => { assert.ok(r.data.manchete); console.log('  ok  ai mock'); n++; }).catch((e) => { console.error('FALHOU ai mock ' + e.message); process.exitCode = 1; })
  .finally(() => { fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true }); console.log(n + ' testes ok' + (process.exitCode ? ' (HÁ FALHAS)' : '')); });
