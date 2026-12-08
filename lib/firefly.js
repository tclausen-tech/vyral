// Melhora de imagem pela API do Adobe Firefly (Firefly Services): gera uma nova versão em alta resolução
// a partir da foto enviada como imagem de referência (Firefly Image 5). Substitui a Freepik.
// Credenciais (Adobe Developer Console, projeto com a API "Firefly"): FIREFLY_CLIENT_ID e FIREFLY_CLIENT_SECRET.
const { sleep } = require('./http');
const API = process.env.FIREFLY_BASE_URL || 'https://firefly-api.adobe.io';
const IMS = process.env.FIREFLY_IMS_URL || 'https://ims-na1.adobelogin.com/ims/token/v3';
const GEN = process.env.FIREFLY_GEN_PATH || '/v3/images/generate-async';
const SCOPE = process.env.FIREFLY_SCOPE || 'openid,AdobeID,session,additional_info,read_organizations,firefly_api,ff_apis';
const id_ = () => String(process.env.FIREFLY_CLIENT_ID || '').trim();
const secret = () => String(process.env.FIREFLY_CLIENT_SECRET || '').trim();
const enabled = () => !!(id_() && secret());
const MIMES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const FLAVORS = {
  photo: 'Enhance this photograph: sharper, cleaner, richer detail and natural texture. Keep the exact same composition, subjects, faces, colors, lighting and any text unchanged.',
  photo_denoiser: 'Restore this noisy photograph: remove noise and compression artifacts, recover fine detail and sharpness. Keep the exact same composition, subjects, faces, colors, lighting and any text unchanged.',
  sublime: 'Upscale this artwork or illustration with crisp clean lines and refined detail. Keep the exact same composition, style, colors and any text unchanged.',
};
const jobs = new Map();           // id -> { status, error, buf, mime, exp }
let tok = { v: '', exp: 0 };

async function jfetch(url, opt = {}) {
  const r = await fetch(url, opt);
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = { raw: t }; }
  if (!r.ok) {
    const msg = (j && (j.error_description || j.message || j.error_code || (j.error && (j.error.message || j.error)) || j.detail)) || t.slice(0, 200);
    const e = new Error('Firefly ' + r.status + ': ' + (typeof msg === 'string' ? msg : JSON.stringify(msg)));
    e.status = r.status; throw e;
  }
  return j;
}
async function token() {
  if (tok.v && tok.exp > Date.now() + 60e3) return tok.v;
  const j = await jfetch(IMS, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: id_(), client_secret: secret(), scope: SCOPE }).toString() });
  if (!j.access_token) throw new Error('A Adobe não devolveu o token de acesso.');
  tok = { v: j.access_token, exp: Date.now() + (Number(j.expires_in) || 3600) * 1000 };
  return tok.v;
}
const hdr = async (extra = {}) => ({ Authorization: 'Bearer ' + await token(), 'x-api-key': id_(), ...extra });

function opts(o = {}) {
  const scale = [2, 4].includes(Number(o.scale)) ? Number(o.scale) : 2;
  const flavor = FLAVORS[o.flavor] ? o.flavor : 'photo';
  // 2× = 2.4MP, 4× = 4MP (o máximo do Image 5). Proporção 'auto' = a mesma da foto enviada.
  return { resolutionLevel: scale === 4 ? '4MP' : '2.4MP', aspectRatio: 'auto', prompt: FLAVORS[flavor], flavor, scale };
}
function mimeOf(buf) {
  const b = Buffer.from(buf);
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
  if (b.slice(0, 4).toString('latin1') === 'RIFF' && b.slice(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return 'image/png';
}
async function upscale(buf, o = {}, onStatus = () => {}) {
  if (!enabled()) throw new Error('As chaves do Adobe Firefly não estão configuradas (FIREFLY_CLIENT_ID e FIREFLY_CLIENT_SECRET no servidor).');
  const p = opts(o);
  onStatus('ENVIADO');
  const up = await jfetch(API + '/v2/storage/image', { method: 'POST', headers: await hdr({ 'Content-Type': mimeOf(buf) }), body: buf });
  const uploadId = up.images && up.images[0] && up.images[0].id;
  if (!uploadId) throw new Error('A Adobe não aceitou o envio da foto.');
  const body = { prompt: p.prompt, numVariations: 1, aspectRatio: p.aspectRatio, resolutionLevel: p.resolutionLevel,
    referenceBlobs: [{ usage: 'general', id: uploadId }] };
  const c = await jfetch(API + GEN, { method: 'POST', headers: await hdr({ 'Content-Type': 'application/json', Accept: 'application/json' }), body: JSON.stringify(body) });
  const statusUrl = c.statusUrl || (c.jobId && API + '/v3/status/' + c.jobId);
  if (!statusUrl) throw new Error('A Adobe não devolveu o número da tarefa.');
  const t0 = Date.now();
  for (;;) {
    await sleep(2500);
    if (Date.now() - t0 > 5 * 60e3) throw new Error('A Adobe demorou mais de 5 minutos. Tente de novo.');
    const s = await jfetch(statusUrl, { headers: await hdr({ Accept: 'application/json' }) });
    const st = String(s.status || '').toLowerCase();
    onStatus(st === 'running' ? 'IN_PROGRESS' : st === 'pending' ? 'CREATED' : s.status);
    if (st === 'failed' || st === 'cancelled') throw new Error('A Adobe não conseguiu melhorar essa imagem' + (s.message ? ': ' + s.message : '.'));
    if (st === 'succeeded') {
      const url = s.result && s.result.outputs && s.result.outputs[0] && s.result.outputs[0].image && s.result.outputs[0].image.url
        || s.outputs && s.outputs[0] && s.outputs[0].image && s.outputs[0].image.url;
      if (!url) throw new Error('A Adobe terminou, mas não devolveu a imagem (talvez bloqueada pelo filtro de conteúdo).');
      const r = await fetch(url); if (!r.ok) throw new Error('Não consegui baixar a imagem pronta (' + r.status + ').');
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
module.exports = { enabled, upscale, start, get, MIMES, opts };
