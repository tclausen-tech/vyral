// Fila de notícias: item preso em "processando" volta a andar, e a aprovação automática só pega o que está pronto e com mídia.
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fila-'));
process.env.DATA_DIR = dir; process.env.AI_PROVIDER = 'mock'; delete process.env.AI_API_KEY; delete process.env.GROQ_API_KEY; process.env.AI_FAST = 'off';
const mk = (id, extra) => ({ id, tweetId: id.slice(1), origin: 'perfil', handle: 'abc', srcKind: 'x', url: 'https://x.com/abc/status/' + id.slice(1), text: 'Governo anuncia novo pacote de medidas para a economia do país hoje', textRaw: 'x', postedAt: Date.now(), fetchedAt: Date.now(), metrics: {}, media: [{ type: 'photo', file: 'x.jpg' }], stage: 'processando', stageMsg: 'Na fila…', status: 'pendente', ai: null, ...extra });
fs.writeFileSync(path.join(dir, 'news.json'), JSON.stringify({ profiles: [], items: [mk('x1000000000000000001'), mk('x1000000000000000002', { media: [] })], settings: { autoApprove: true }, seen: {} }));
const news = require('../lib/news');
news.start(() => null);
setTimeout(() => {
  const a = news.get('x1000000000000000001'), b = news.get('x1000000000000000002');
  assert.notStrictEqual(a.stage, 'processando', 'item preso voltou a andar');
  assert.notStrictEqual(b.stage, 'processando');
  if (a.stage === 'pronto' && a.ai && a.ai.isNews !== false && !a.ai.needsCheck && !a.dupOf) assert.strictEqual(a.status, 'aprovada', 'aprovou sozinho');
  assert.strictEqual(b.status, 'pendente', 'sem mídia não é aprovada sozinha');
  console.log('  ok  fila: item preso é retomado e aprovação automática respeita as regras (' + a.stage + '/' + a.status + ')');
  process.exit(0);
}, 4000);
