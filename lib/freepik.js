// Melhora de imagem (upscale) pela API da Freepik (Magnific "Precision V2").
// A API usa só a chave (cabeçalho x-freepik-api-key). O "secret" é opcional e hoje não é usado.
const { sleep } = require('./http');
const BASE = process.env.FREEPIK_BASE_URL || 'https://api.freepik.com';
const PATH = '/v1/ai/image-upscaler-precision-v2';
const key = () => String(process.env.FREEPIK_API_KEY || '').trim();
const enabled = () => !!key();
const MIMES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const FLAVORS = ['photo', 'photo_denoiser', 'sublime'];
const jobs = new Map();           // id -> { status, error, buf, mime, exp }

async function fp(path, opt = {}) {
  const r = await fetch(BASE + path, { ...opt, headers: { 'x-freepik-api-key': key(), 'Content-Type': 'application/json', Accept: 'application/json', ...(opt.headers || {}) } });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = { raw: t }; }
  if (!r.ok) {
    const msg = (j && (j.message || (j.error && (j.error.message || j.error)) || (j.detail))) || t.slice(0, 200);
    const e = new Error('Freepik ' + r.status + ': ' + (typeof msg === 'string' ? msg : JSON.stringify(msg)));
    e.status = r.status; throw e;
  }
  return j;
}
function opts(o = {}) {
  const scale = [2, 4].includes(Number(o.scale)) ? Number(o.scale) : 2;
  const flavor = FLAVORS.includes(o.flavor) ? o.flavor : 'photo';
  const c = (v, d) => { const x = Math.round(Number(v)); return Number.isFinite(x) ? Math.max(0, Math.min(100, x)) : d; };
  return { scale_factor: scale, flavor, sharpen: c(o.sharpen, 7), smart_grain: c(o.grain, 7), ultra_detail: c(o.detail, 30) };
}
async function upscale(buf, o = {}, onStatus = () => {}) {
  if (!enabled()) throw new Error('A chave da Freepik não está configurada (FREEPIK_API_KEY no .env do servidor).');
  const body = { image: Buffer.from(buf).toString('base64'), ...opts(o) };
  const c = await fp(PATH, { method: 'POST', body: JSON.stringify(body) });
  const id = c.data && c.data.task_id; if (!id) throw new Error('A Freepik não devolveu o número da tarefa.');
  const t0 = Date.now();
  for (;;) {
    await sleep(2500);
    if (Date.now() - t0 > 5 * 60e3) throw new Error('A Freepik demorou mais de 5 minutos. Tente de novo.');
    const s = await fp(PATH + '/' + id), d = s.data || {};
    onStatus(d.status);
    if (d.status === 'FAILED') throw new Error('A Freepik não conseguiu melhorar essa imagem.');
    if (d.status === 'COMPLETED' && d.generated && d.generated[0]) {
      const r = await fetch(d.generated[0]); if (!r.ok) throw new Error('Não consegui baixar a imagem pronta (' + r.status + ').');
      const out = Buffer.from(await r.arrayBuffer());
      const mime = (r.headers.get('content-type') || 'image/png').split(';')[0].trim();
      return { buf: out, mime: MIMES[mime] ? mime : 'image/png' };
    }
  }
}
// tarefa em segundo plano: o navegador pergunta o andamento
function start(buf, o) {
  for (const [k, v] of jobs) if (v.exp < Date.now()) jobs.delete(k);
  const id = require('crypto').randomBytes(8).toString('hex'), j = { status: 'ENVIADO', exp: Date.now() + 30 * 60e3 };
  jobs.set(id, j);
  upscale(buf, o, (st) => { j.status = st || j.status; }).then((r) => { j.buf = r.buf; j.mime = r.mime; j.status = 'PRONTO'; j.exp = Date.now() + 30 * 60e3; }, (e) => { j.status = 'ERRO'; j.error = e.message; });
  return id;
}
const get = (id) => jobs.get(id);
module.exports = { enabled, upscale, start, get, MIMES };
