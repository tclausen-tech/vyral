// Lê uma página de notícia a partir do link: título, texto, data, nome do site e imagens candidatas.
// Tudo passa pelo safefetch (bloqueia endereços internos) e o texto é tratado como conteúdo de terceiros.
const fs = require('fs'), crypto = require('crypto');
const sf = require('./safefetch'), { meta, imgSize } = require('./research');

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', laquo: '«', raquo: '»', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’' };
const decode = (s) => String(s || '').replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
  if (e[0] === '#') { const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); try { return String.fromCodePoint(n); } catch { return ''; } }
  return ENT[e.toLowerCase()] !== undefined ? ENT[e.toLowerCase()] : m;
});
const text = (h) => decode(String(h).replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const clip = (s, n) => String(s || '').slice(0, n);

function html(buf, type) {                                   // respeita o charset (muitos sites BR ainda usam latin1)
  const head = buf.slice(0, 4096).toString('latin1');
  const cs = ((/charset=["']?([\w-]+)/i.exec(String(type || '')) || /<meta[^>]+charset=["']?([\w-]+)/i.exec(head) || [])[1] || 'utf-8').toLowerCase();
  try { return new TextDecoder(/^(iso-8859-1|latin1|windows-1252|us-ascii)$/.test(cs) ? 'windows-1252' : cs).decode(buf); } catch { return buf.toString('utf8'); }
}
const BAD_P = /(leia (também|mais)|veja (também|mais)|publicidade|continua depois|assine|cookies?|newsletter|todos os direitos|siga o|receba as|clique aqui|compartilh)/i;

function body(h) {
  let s = h.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|noscript|svg|nav|footer|header|aside|form|iframe|figure)\b[\s\S]*?<\/\1>/gi, ' ');
  const pick = (tag) => { let best = ''; const re = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'gi'); let m; while ((m = re.exec(s))) if (m[1].length > best.length) best = m[1]; return best; };
  const scope = pick('article') || pick('main') || s;
  const out = []; let n = 0; const re = /<p\b[^>]*>([\s\S]*?)<\/p>/gi; let m;
  while ((m = re.exec(scope)) && n < 6000) {
    const t = text(m[1]);
    if (t.length < 50 || BAD_P.test(t) && t.length < 140) continue;
    out.push(t); n += t.length;
  }
  return { text: out.join('\n\n'), scopeHtml: scope };
}
function images(h, base, first) {
  const found = [], add = (u) => { try { const a = new URL(decode(u), base).href; if (/^https?:/.test(a) && !found.includes(a)) found.push(a); } catch {} };
  if (first) add(first);
  const re = /<img\b[^>]*?(?:data-src|data-lazy-src|src)=["']([^"']+)["']/gi; let m;
  while ((m = re.exec(h)) && found.length < 8) if (!/\.(svg|gif)(\?|$)|\b(logo|icon|avatar|sprite|banner|ads?|pixel|placeholder|favicon)\b/i.test(m[1])) add(m[1]);
  return found.slice(0, 5);
}
function published(h) {
  const m = /<meta[^>]+(?:property|name)=["'](?:article:published_time|og:article:published_time|pubdate|date|DC\.date\.issued)["'][^>]*content=["']([^"']+)["']/i.exec(h) || /<time[^>]+datetime=["']([^"']+)["']/i.exec(h);
  const t = m ? Date.parse(m[1]) : NaN; return Number.isFinite(t) && t < Date.now() + 864e5 ? t : null;
}
function norm(u) { const x = new URL(u); ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid', 'ref'].forEach((k) => x.searchParams.delete(k)); x.hash = ''; return x.href.replace(/\/$/, ''); }

async function read(link) {
  let u; try { u = new URL(String(link || '').trim()); } catch { throw new Error('Link inválido. Cole o endereço completo da notícia (começando com https://).'); }
  if (!/^https?:$/.test(u.protocol)) throw new Error('Link inválido. Cole o endereço completo da notícia (começando com https://).');
  let p;
  try { p = await sf.get(u.href, { max: 2.5e6, timeout: 15000, accept: 'text/html,application/xhtml+xml' }); }
  catch (e) { throw new Error('Não consegui abrir o link (' + e.message + ').'); }
  if (p.status >= 400) throw new Error('O site respondeu com erro ' + p.status + ' (pode bloquear leitura automática ou exigir assinatura).');
  if (!/html/.test(p.type)) throw new Error('O link não é uma página de notícia (tipo ' + (p.type || 'desconhecido') + ').');
  const h = html(p.buf, p.type), m = meta(h, p.url), b = body(h);
  const desc = (/<meta[^>]+(?:property|name)=["'](?:og:description|description)["'][^>]*content=["']([^"']+)["']/i.exec(h) || /<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["'](?:og:description|description)["']/i.exec(h) || [])[1];
  const title = clip(m.title ? text(m.title).replace(/\s*[|\-–—]\s*[^|\-–—]{2,40}$/, '') : '', 220);
  const full = [title, desc ? text(desc) : '', b.text].filter(Boolean).join('\n\n');
  if (!title || full.length < 120) throw new Error('Não consegui ler o texto dessa página (ela pode exigir login/assinatura ou carregar o conteúdo só por JavaScript). Tente outro link da mesma notícia.');
  const final = norm(p.url);
  return {
    id: '1' + BigInt('0x' + crypto.createHash('sha1').update(final).digest('hex').slice(0, 14)).toString().padStart(17, '0'), url: final,   // só dígitos (as rotas esperam x + números) e sempre 18 dígitos: não colide com ids de tweet (19)
    title,
    site: clip(m.site || u.hostname.replace(/^www\./, ''), 60), text: clip(full, 6000), createdAt: published(h) || Date.now(),
    images: images(b.scopeHtml, p.url, m.image),
  };
}

// baixa uma imagem do site (qualquer host público), conferindo tipo, tamanho em bytes e dimensões mínimas
async function downloadImage(url, destBase, maxBytes) {
  const r = await sf.get(url, { max: Math.min(maxBytes || 12e6, 12e6), timeout: 20000, accept: 'image/*' });
  if (r.status !== 200) throw new Error('download ' + r.status);
  const ext = EXT[r.type]; if (!ext) throw new Error('tipo de arquivo inesperado: ' + (r.type || 'desconhecido'));
  if (r.truncated) throw new Error('arquivo maior que o limite');
  const sz = imgSize(r.buf); if (!sz || sz.w < 400 || sz.h < 250) throw new Error('imagem pequena demais');
  const file = destBase + '.' + ext; fs.writeFileSync(file, r.buf);
  return { file, ext, mime: r.type, size: r.buf.length, width: sz.w, height: sz.h };
}
module.exports = { read, downloadImage };
