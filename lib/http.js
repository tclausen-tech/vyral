// Utilitários de rede usados pelos conectores
async function api(url, opt = {}) {
  const r = await fetch(url, opt);
  const t = await r.text();
  let j;
  try { j = JSON.parse(t); } catch { j = { raw: t }; }
  const errObj = j && j.error;
  const apiErr = errObj && typeof errObj === 'object' && errObj.code && errObj.code !== 'ok';
  if (!r.ok || apiErr) {
    const m = (errObj && (errObj.message || errObj.error_user_msg)) || j.error_description ||
      j.error_message || j.message || (typeof errObj === 'string' ? errObj : null) || t.slice(0, 300);
    const e = new Error((r.status ? r.status + ': ' : '') + m);
    e.status = r.status; e.body = j; throw e;
  }
  return { json: j, headers: r.headers, status: r.status };
}
const form = (o) => new URLSearchParams(Object.entries(o)
  .filter(([, v]) => v !== undefined && v !== null && v !== '')
  .map(([k, v]) => [k, String(v)]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
module.exports = { api, form, sleep };
