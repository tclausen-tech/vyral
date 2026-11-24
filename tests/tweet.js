// lib/tweet: limpa o link curto do fim, troca o tamanho do avatar e só aceita avatar de hosts do X
const assert = require('assert'), sf = require('../lib/safefetch');
const xs = require('../lib/xsource');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
let asked = [];
sf.get = async (u) => { asked.push(u); return { status: 200, type: 'image/png', buf: png }; };
xs.fetchStatus = async () => ({ id: '1', url: 'https://x.com/a/status/1', handle: 'a', authorName: 'Ana', text: 'oi mundo https://t.co/AbC123', createdAt: 1466121600000, verified: true, avatar: 'https://pbs.twimg.com/profile_images/9/x_normal.jpg' });
const tw = require('../lib/tweet');
(async () => {
  const r = await tw.fromUrl('https://x.com/a/status/12345678');
  assert.strictEqual(r.text, 'oi mundo'); assert.strictEqual(r.name, 'Ana'); assert.strictEqual(r.verified, true);
  assert.ok(r.avatar.startsWith('data:image/png;base64,')); assert.ok(/_400x400\.jpg$/.test(asked[0]));
  assert.strictEqual(await tw.avatarData('https://evil.example.com/a.png'), null);
  await assert.rejects(() => tw.fromUrl('https://example.com/nada'), /Link inválido/);
  xs.fetchStatus = async () => ({ id: '2', url: 'u', handle: 'a', authorName: 'Ana', text: 'x', createdAt: 1, avatar: null, media: [{ type: 'photo', url: 'https://pbs.twimg.com/media/A.jpg?name=orig' }, { type: 'photo', url: 'https://pbs.twimg.com/media/B.jpg?name=orig' }, { type: 'photo', url: 'https://pbs.twimg.com/media/C.jpg?name=orig' }, { type: 'video', url: 'https://video.twimg.com/v.mp4' }] });
  asked = []; const r2 = await tw.fromUrl('https://x.com/a/status/12345679');
  assert.strictEqual(r2.photos.length, 2); assert.ok(r2.hasVideo); assert.ok(asked.every((u) => /name=large/.test(u)), 'fotos em tamanho large');
  console.log('  ok  tweet: texto limpo, avatar embutido em 400x400 e hosts restritos');
})();
