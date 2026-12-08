// Testa lib/firefly.js com fetch simulado (sem chamar a Adobe).
process.env.FIREFLY_CLIENT_ID = 'cid'; process.env.FIREFLY_CLIENT_SECRET = 'sec';
const assert = require('assert');
const http = require('../lib/http'); http.sleep = () => Promise.resolve();
const calls = [];
global.fetch = async (url, opt = {}) => {
  calls.push({ url: String(url), opt });
  const J = (o, s = 200) => ({ ok: s < 400, status: s, text: async () => JSON.stringify(o), headers: new Map() });
  if (url.includes('adobelogin')) return J({ access_token: 'TKN', expires_in: 3600 });
  if (url.endsWith('/v2/storage/image')) return J({ images: [{ id: 'up1' }] });
  if (url.endsWith('/v3/images/generate-async')) return J({ jobId: 'j1', statusUrl: 'https://firefly-api.adobe.io/v3/status/j1' });
  if (url.includes('/v3/status/')) { const n = calls.filter((c) => c.url.includes('/v3/status/')).length;
    return J(n < 2 ? { status: 'running' } : { status: 'succeeded', result: { outputs: [{ image: { url: 'https://cdn.test/out.png' } }] } }); }
  if (url === 'https://cdn.test/out.png') return { ok: true, status: 200, arrayBuffer: async () => Buffer.from('PNGDATA'), headers: new Map([['content-type', 'image/png']]) };
  throw new Error('url inesperada ' + url);
};
const ff = require('../lib/firefly');
(async () => {
  assert.strictEqual(ff.enabled(), true);
  assert.strictEqual(ff.opts({ scale: 4 }).resolutionLevel, '4MP');
  assert.strictEqual(ff.opts({ scale: 9 }).resolutionLevel, '2.4MP');
  const seen = [];
  const r = await ff.upscale(Buffer.from([0xff, 0xd8, 1, 2]), { scale: 4, flavor: 'sublime' }, (s) => seen.push(s));
  assert.strictEqual(r.buf.toString(), 'PNGDATA'); assert.strictEqual(r.mime, 'image/png');
  assert.ok(seen.includes('IN_PROGRESS'));
  const up = calls.find((c) => c.url.endsWith('/v2/storage/image'));
  assert.strictEqual(up.opt.headers['Content-Type'], 'image/jpeg'); assert.strictEqual(up.opt.headers['x-api-key'], 'cid'); assert.strictEqual(up.opt.headers.Authorization, 'Bearer TKN');
  const g = JSON.parse(calls.find((c) => c.url.endsWith('/generate-async')).opt.body);
  assert.strictEqual(g.resolutionLevel, '4MP'); assert.strictEqual(g.aspectRatio, 'auto'); assert.deepStrictEqual(g.referenceBlobs, [{ usage: 'general', id: 'up1' }]);
  assert.strictEqual(calls.filter((c) => c.url.includes('adobelogin')).length, 1, 'token em cache');
  delete process.env.FIREFLY_CLIENT_SECRET; assert.strictEqual(ff.enabled(), false);
  await assert.rejects(() => ff.upscale(Buffer.from('x')), /não estão configuradas/);
  console.log('firefly ok');
})().catch((e) => { console.error(e); process.exit(1); });
