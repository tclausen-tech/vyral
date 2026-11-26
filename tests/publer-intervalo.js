// Publer: posts da mesma conta esperam o intervalo e, se a Publer reclamar do horário, tenta de novo.
const assert = require('assert');
process.env.PUBLER_GAP_SEC = '1'; process.env.PUBLER_RETRY_SEC = '1'; process.env.PUBLER_VERIFY_SEC = '1';
const calls = []; let n = 0;
global.fetch = async (url, o) => {
  const m = (o && o.method) || 'GET', u = String(url).replace(/^.*\/api\/v1/, '');
  calls.push(Date.now() + ' ' + m + ' ' + u);
  const R = (st, j) => ({ status: st, ok: st < 400, text: async () => JSON.stringify(j) });
  if (m === 'POST') { n++; return n === 1 ? R(400, { errors: ['Já há um post neste horário. É preciso um intervalo de um minuto entre posts.'] }) : R(200, { data: { job_id: 'j' + n } }); }
  if (/job_status/.test(u)) return R(200, { data: { status: 'complete', result: { ok: true } } });
  return R(200, { posts: [] });
};
const pb = require('../lib/publer');
(async () => {
  const conf = { key: 'k', ws: 'w' }, base = { accountId: 'A1', provider: 'instagram', o: {}, m: 'feed', caption: 'x', media: { id: 'm' } };
  const t0 = Date.now();
  const r = await Promise.allSettled([pb.post(conf, base, () => {}), pb.post(conf, base, () => {})]);
  const posts = calls.filter((c) => / POST /.test(c)).map((c) => +c.split(' ')[0]);
  assert.strictEqual(posts.length, 3, 'tentou de novo depois do erro de horário (3 chamadas: 1 falha + 2 posts)');
  assert.ok(posts[1] - posts[0] >= 900 && posts[2] - posts[1] >= 900, 'respeitou o intervalo entre as chamadas');
  console.log('  ok  publer: intervalo entre posts e nova tentativa no erro de horário (' + r.map((x) => x.status).join(',') + ', ' + (Date.now() - t0) + 'ms)');
  process.exit(0);
})();
