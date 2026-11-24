// Busca páginas e imagens da internet com proteção contra SSRF: só http/https, nunca endereços internos
// (localhost, 10.x, 192.168.x, 169.254.x...), com limite de tamanho, tempo e redirecionamentos conferidos um a um.
const dns = require('dns').promises, net = require('net');
const UA = 'Mozilla/5.0 (compatible; VYRAL/1.0; +https://beetake.com.br)';
const ALLOW_PRIVATE = process.env.ALLOW_PRIVATE_FETCH === '1';        // só para testes

function privateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const x = ip.toLowerCase();
  if (x === '::1' || x === '::' || x.startsWith('fe80') || x.startsWith('fc') || x.startsWith('fd')) return true;
  const m = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(x); return m ? privateIp(m[1]) : false;
}
async function assertPublic(u) {
  const url = new URL(u);
  if (!/^https?:$/.test(url.protocol)) throw new Error('Endereço não permitido.');
  if (ALLOW_PRIVATE) return url;
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host)) { if (privateIp(host)) throw new Error('Endereço interno bloqueado.'); return url; }
  const list = await dns.lookup(host, { all: true });
  if (!list.length || list.some((a) => privateIp(a.address))) throw new Error('Endereço interno bloqueado.');
  return url;
}
// devolve { url (final), status, type, buf }
async function get(u, { max = 1.5e6, timeout = 12000, accept = '*/*', ua } = {}) {
  let cur = u;
  for (let hop = 0; hop < 6; hop++) {
    await assertPublic(cur);
    const r = await fetch(cur, { redirect: 'manual', signal: AbortSignal.timeout(timeout), headers: { 'User-Agent': ua || UA, Accept: accept, 'Accept-Language': 'pt-BR,pt;q=0.9' } });
    const loc = r.headers.get('location');
    if (r.status >= 300 && r.status < 400 && loc) { cur = new URL(loc, cur).href; continue; }
    const chunks = []; let n = 0;
    if (r.body) for await (const c of r.body) { n += c.length; if (n > max) { try { r.body.cancel(); } catch {} break; } chunks.push(c); }
    return { url: cur, status: r.status, type: (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase(), buf: Buffer.concat(chunks), truncated: n > max };
  }
  throw new Error('Redirecionamentos demais.');
}
module.exports = { get, privateIp, assertPublic };
