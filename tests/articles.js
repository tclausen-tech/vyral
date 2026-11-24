// lib/articles: lê título, texto, data, site e imagens de uma página; troca de charset; baixa imagem só se for grande o bastante
process.env.ALLOW_PRIVATE_FETCH = '1';
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const img = fs.readFileSync(path.join(__dirname, 'e2e', 'rs1.jpg'));
const P = 'O governo anunciou nesta terça-feira um novo pacote de medidas para o setor, com foco em reduzir custos e ampliar o acesso da população aos serviços.';
const page = `<!doctype html><html><head><meta charset="utf-8"><title>Pacote de medidas é anunciado | Portal Teste</title>
<meta property="og:title" content="Pacote de medidas é anunciado &amp; deve valer já"><meta property="og:site_name" content="Portal Teste"><meta property="og:image" content="/img/capa.jpg">
<meta property="og:description" content="Resumo curto da notícia."><meta property="article:published_time" content="2026-11-20T10:00:00-03:00"></head>
<body><header><p>Menu do site com bastante texto de navegação que não deve entrar no resultado final aqui</p></header>
<article><h1>Título</h1><p>${P}</p><p>Leia também: outra notícia</p><img src="/img/logo.png"><img src="/img/meio.jpg"><p>${P} Segundo o ministério, as regras passam a valer imediatamente em todo o país.</p></article><footer><p>${P} rodapé não entra</p></footer></body></html>`;
const latin = Buffer.concat([Buffer.from('<html><head><meta http-equiv="Content-Type" content="text/html; charset=iso-8859-1"><title>Ação rápida</title></head><body><article><p>', 'latin1'), Buffer.from(P.replace('governo', 'governo ação'), 'latin1'), Buffer.from('</p></article></body></html>', 'latin1')]);
const tiny = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const SHELL = '<html><head><title>Blog</title></head><body><div id="app"></div><script src="/app.js"></script></body></html>';
const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;
const full = `<html><head><meta charset="utf-8"><meta property="og:title" content="Erros comuns em propostas"><meta property="og:site_name" content="Portal JAMAP"><meta property="og:image" content="/img/capa.jpg"><meta property="og:description" content="Erros comuns em propostas de licitação podem desclassificar sua empresa. Veja como evitar falhas."></head><body><div class="post"><p>${P}</p><p>${P} Mais um parágrafo com conteúdo para o teste da leitura.</p></div></body></html>`;
const srv = http.createServer((req, res) => {
  const ua = String(req.headers['user-agent'] || ''), bot = /Twitterbot|facebookexternalhit/.test(ua);
  if (req.url.startsWith('/spa')) { res.setHeader('Content-Type', 'text/html; charset=utf-8'); return res.end(bot ? full : SHELL); }        // só robôs de link recebem o texto
  if (req.url.startsWith('/bloq')) { if (!bot) { res.statusCode = 403; return res.end('no'); } res.setHeader('Content-Type', 'text/html; charset=utf-8'); return res.end(full); }
  if (req.url.startsWith('/ld')) { res.setHeader('Content-Type', 'text/html; charset=utf-8'); return res.end(`<html><head><title>X | Site</title>${ld({ '@context': 'https://schema.org', '@type': 'BlogPosting', headline: 'Título pelo JSON-LD', description: 'Descrição.', datePublished: '2026-11-01T09:00:00Z', image: ['/img/capa.jpg'], articleBody: P + ' ' + P })}</head><body><div id="app"></div></body></html>`); }
  if (req.url.startsWith('/divs')) { res.setHeader('Content-Type', 'text/html; charset=utf-8'); return res.end(`<html><head><title>Só divs</title></head><body><main><div>${P}</div><div>${P} Segundo trecho em outro bloco para ficar com bastante texto.</div></main></body></html>`); }
  req.url = req.url.split('?')[0];
  if (req.url === '/n') { res.setHeader('Content-Type', 'text/html; charset=utf-8'); return res.end(page); }
  if (req.url === '/latin') { res.setHeader('Content-Type', 'text/html'); return res.end(latin); }
  if (req.url === '/pdf') { res.setHeader('Content-Type', 'application/pdf'); return res.end('x'); }
  if (req.url === '/404') { res.statusCode = 404; return res.end('no'); }
  if (/^\/img\/(capa|meio)\.jpg/.test(req.url)) { res.setHeader('Content-Type', 'image/jpeg'); return res.end(img); }
  if (req.url === '/tiny.png') { res.setHeader('Content-Type', 'image/png'); return res.end(tiny); }
  res.statusCode = 404; res.end();
}).listen(0, async () => {
  const B = 'http://127.0.0.1:' + srv.address().port, a = require('../lib/articles');
  const r = await a.read(B + '/n?utm_source=x');
  assert.ok(/^1\d{17}$/.test(r.id), 'id numérico: ' + r.id); assert.strictEqual((await a.read(B + '/n')).id, r.id, 'mesmo link = mesmo id'); assert.strictEqual(r.url, B + '/n');
  assert.strictEqual(r.title, 'Pacote de medidas é anunciado & deve valer já'); assert.strictEqual(r.site, 'Portal Teste');
  assert.ok(r.text.includes('Segundo o ministério') && !/Menu do site|rodapé|Leia também/.test(r.text), 'só o corpo do artigo');
  assert.strictEqual(r.images[0], B + '/img/capa.jpg'); assert.ok(r.images.includes(B + '/img/meio.jpg') && !r.images.some((u) => /logo/.test(u)));
  assert.strictEqual(new Date(r.createdAt).toISOString(), '2026-11-20T13:00:00.000Z');
  assert.ok((await a.read(B + '/latin')).text.includes('ação'), 'charset latin1');
  await assert.rejects(() => a.read(B + '/pdf'), /não é uma página/); await assert.rejects(() => a.read(B + '/404'), /erro 404/);
  await assert.rejects(() => a.read('ftp://x'), /Link inválido/); await assert.rejects(() => a.read('texto qualquer'), /Link inválido/);
  const spa = await a.read(B + '/spa/x'); assert.ok(spa.text.includes('Segundo') || spa.text.length > 300, 'SPA: lê como robô de link');
  assert.ok((await a.read(B + '/bloq/x')).text.length > 200, '403 para navegador: tenta como robô de link');
  const l = await a.read(B + '/ld/x'); assert.strictEqual(l.title, 'Título pelo JSON-LD'); assert.ok(l.text.length > 250 && l.images[0] === B + '/img/capa.jpg' && new Date(l.createdAt).getFullYear() === 2026, 'JSON-LD');
  assert.ok((await a.read(B + '/divs/x')).text.includes('Segundo trecho'), 'sem <p>: usa blocos');
  const d = await a.downloadImage(r.images[0], path.join(require('os').tmpdir(), 'art-test'), 5e6); assert.ok(d.width > 400 && d.ext === 'jpg');
  await assert.rejects(() => a.downloadImage(B + '/tiny.png', '/tmp/art-tiny', 5e6), /pequena demais/);
  console.log('  ok  articles: título, corpo, data, imagens, charset e erros'); srv.close();
});
