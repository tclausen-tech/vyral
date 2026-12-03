// Leitura de publicações do X: três fontes intercambiáveis + download de mídia.
//  fxrss       grátis (feed do FxTwitter + detalhes pela API pública deles). Comunitário e sem garantia.
//  xapi        API oficial do X (paga por uso).
//  twitterapi  serviço de terceiros (twitterapi.io), bem mais barato que o oficial.
//  mock        demonstração, sem internet.
const fs = require('fs'), path = require('path');
const { Readable } = require('stream');
const { api, form } = require('./http');
const media = require('./media');

const UA = 'Mozilla/5.0 (compatible; UoowPublisher/1.0)';
const E = () => ({
  fxWeb: (process.env.FX_WEB_BASE || 'https://fxtwitter.com').replace(/\/+$/, ''),
  fxApi: (process.env.FX_API_BASE || 'https://api.fxtwitter.com').replace(/\/+$/, ''),
  xapi: (process.env.X_API_BASE || 'https://api.x.com').replace(/\/+$/, ''),
  twapi: (process.env.TWAPI_BASE || 'https://api.twitterapi.io').replace(/\/+$/, ''),
});
// fetch com tempo limite e novas tentativas (rede instável, 429 e 5xx do serviço grátis)
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function rfetch(url, opt = {}, tries = 3) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { ...opt, signal: AbortSignal.timeout(opt.timeout || 20000), headers: { 'User-Agent': UA, ...(opt.headers || {}) } });
      if ((r.status === 429 || r.status >= 500) && i < tries - 1) { last = new Error('HTTP ' + r.status); await wait(1200 * (i + 1) + Math.random() * 600); continue; }
      return r;
    } catch (e) { last = e; if (i < tries - 1) await wait(1000 * (i + 1)); }
  }
  throw new Error(last && last.name === 'TimeoutError' ? 'tempo esgotado' : (last && last.message) || 'falha de rede');
}
async function rjson(url, opt) {
  const r = await rfetch(url, opt);
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = null; }
  if (!r.ok) throw new Error('HTTP ' + r.status + (j && (j.message || (j.error && (j.error.message || j.error))) ? ': ' + (j.message || j.error.message || j.error) : ''));
  if (!j) throw new Error('resposta inválida');
  return j;
}
const source = () => (process.env.X_SOURCE || 'fxrss').toLowerCase();
const big = (a) => BigInt(a);
const cmp = (a, b) => (big(a) < big(b) ? -1 : big(a) > big(b) ? 1 : 0);

function parseHandle(s) {
  const m = String(s || '').trim().match(/^(?:https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/)?@?([A-Za-z0-9_]{1,15})(?:[/?#].*)?$/);
  if (!m) throw new Error('Perfil inválido. Use @usuario ou o link do perfil.');
  return m[1];
}
function parseTweetUrl(s) {
  const m = String(s || '').trim().match(/^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter|fxtwitter|vxtwitter|fixupx|fixvx)\.com\/(?:([A-Za-z0-9_]{1,15})|i\/web)\/status(?:es)?\/(\d{5,25})/i);
  if (!m) throw new Error('Link inválido. Cole o link de uma publicação do X (x.com/usuario/status/123…).');
  return { user: m[1] || 'i', id: m[2] };
}

// ---------- normalização (todas as fontes viram o mesmo formato) ----------
const origImg = (u) => (u && !/\?/.test(u) && /pbs\.twimg\.com/.test(u) ? u + '?name=orig' : u);
function fxMedia(m) {
  const md = [];
  m = m || {};
  const photos = (m.photos || []).slice(), videos = (m.videos || []).slice();
  if (!photos.length && !videos.length && Array.isArray(m.all)) m.all.forEach((x) => (x.type === 'photo' ? photos : videos).push(x));
  photos.forEach((p) => md.push({ type: 'photo', url: origImg(p.url), width: p.width, height: p.height }));
  videos.forEach((v) => {
    let best = v.url, alts = [];
    if (Array.isArray(v.formats) && v.formats.length) {
      const mp4 = v.formats.filter((f) => f.url && (f.container === 'mp4' || /\.mp4/.test(f.url))).sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
      if (mp4[0]) best = mp4[0].url;
      alts = mp4.map((f) => ({ url: f.url, bitrate: f.bitrate || 0 }));       // todas as qualidades: o modelo Tweet escolhe uma que caiba
    }
    md.push({ type: v.type === 'gif' ? 'gif' : 'video', url: best, alts, thumb: v.thumbnail_url, width: v.width, height: v.height, duration: v.duration });
  });
  return md;
}
function fromFx(t) {
  let md = fxMedia(t.media);
  if (!md.length && t.quote && t.quote.media) md = fxMedia(t.quote.media);       // mídia que está no post citado
  if (!md.length && t.retweet_of && t.retweet_of.media) md = fxMedia(t.retweet_of.media);
  const m = {};
  (m.photos || []).forEach((p) => md.push({ type: 'photo', url: origImg(p.url), width: p.width, height: p.height }));
  (m.videos || []).forEach((v) => {
    let best = v.url, alts = [];
    if (Array.isArray(v.formats) && v.formats.length) {
      const mp4 = v.formats.filter((f) => f.url && (f.container === 'mp4' || /\.mp4/.test(f.url))).sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
      if (mp4[0]) best = mp4[0].url;
      alts = mp4.map((f) => ({ url: f.url, bitrate: f.bitrate || 0 }));       // todas as qualidades: o modelo Tweet escolhe uma que caiba
    }
    md.push({ type: v.type === 'gif' ? 'gif' : 'video', url: best, alts, thumb: v.thumbnail_url, width: v.width, height: v.height, duration: v.duration });
  });
  return {
    id: String(t.id), url: t.url, handle: (t.author && t.author.screen_name) || '', authorName: (t.author && t.author.name) || '',
    avatar: (t.author && t.author.avatar_url) || null, verified: !!(t.author && (t.author.verified || (t.author.verification && t.author.verification.verified))),
    text: t.text || '', createdAt: t.created_timestamp ? t.created_timestamp * 1000 : (Date.parse(t.created_at) || Date.now()),
    lang: t.lang || null, metrics: { likes: t.likes || 0, reposts: t.retweets || 0, replies: t.replies || 0, views: t.views || 0 },
    media: md, isReply: !!(t.replying_to || t.replying_to_status),
    quoted: t.quote ? { handle: (t.quote.author && t.quote.author.screen_name) || '', text: t.quote.text || '' } : null,
  };
}
function fromVx(t) {
  const md = [];
  for (const m of t.media_extended || []) {
    if (m.type === 'image') md.push({ type: 'photo', url: origImg(m.url), width: m.size && m.size.width, height: m.size && m.size.height });
    else if (m.url) md.push({ type: m.type === 'gif' ? 'gif' : 'video', url: m.url, thumb: m.thumbnail_url, width: m.size && m.size.width, height: m.size && m.size.height, duration: m.duration_millis ? m.duration_millis / 1000 : undefined });
  }
  return {
    id: String(t.tweetID), url: t.tweetURL, handle: t.user_screen_name || '', authorName: t.user_name || '',
    avatar: t.user_profile_image_url || null, verified: false,
    text: t.text || '', createdAt: t.date_epoch ? t.date_epoch * 1000 : (Date.parse(t.date) || Date.now()), lang: t.lang || null,
    metrics: { likes: t.likes || 0, reposts: t.retweets || 0, replies: t.replies || 0, views: 0 },
    media: md, isReply: !!t.replyingToID, quoted: t.qrt ? { handle: t.qrt.user_screen_name || '', text: t.qrt.text || '' } : null,
  };
}
function bestMp4(variants) {
  const v = (variants || []).filter((x) => (x.content_type || '').includes('mp4') && x.url).sort((a, b) => (b.bit_rate || b.bitrate || 0) - (a.bit_rate || a.bitrate || 0));
  return v[0] && v[0].url;
}
function fromXapi(t, inc, user) {
  const keys = (t.attachments && t.attachments.media_keys) || [], md = [];
  for (const k of keys) {
    const x = (inc.media || []).find((q) => q.media_key === k); if (!x) continue;
    if (x.type === 'photo') md.push({ type: 'photo', url: origImg(x.url), width: x.width, height: x.height });
    else { const u = bestMp4(x.variants); if (u) md.push({ type: x.type === 'animated_gif' ? 'gif' : 'video', url: u, thumb: x.preview_image_url, width: x.width, height: x.height, duration: x.duration_ms ? x.duration_ms / 1000 : undefined }); }
  }
  const q = (t.referenced_tweets || []).find((r) => r.type === 'quoted'), qt = q && (inc.tweets || []).find((z) => z.id === q.id);
  const pm = t.public_metrics || {};
  return {
    id: String(t.id), url: `https://x.com/${user.username}/status/${t.id}`, handle: user.username, authorName: user.name || user.username,
    text: (t.note_tweet && t.note_tweet.text) || t.text || '', createdAt: Date.parse(t.created_at) || Date.now(), lang: t.lang || null,
    metrics: { likes: pm.like_count || 0, reposts: pm.retweet_count || 0, replies: pm.reply_count || 0, views: pm.impression_count || 0 },
    media: md, isReply: (t.referenced_tweets || []).some((r) => r.type === 'replied_to'),
    quoted: qt ? { handle: '', text: qt.text || '' } : null,
  };
}
function fromTwapi(t) {
  const md = [], em = (t.extendedEntities && t.extendedEntities.media) || (t.entities && t.entities.media) || [];
  for (const x of em) {
    if (x.type === 'photo') md.push({ type: 'photo', url: origImg(x.media_url_https || x.url) });
    else { const u = bestMp4(x.video_info && x.video_info.variants); if (u) md.push({ type: x.type === 'animated_gif' ? 'gif' : 'video', url: u, thumb: x.media_url_https }); }
  }
  const a = t.author || {};
  return {
    id: String(t.id), url: t.url || `https://x.com/${a.userName}/status/${t.id}`, handle: a.userName || '', authorName: a.name || a.userName || '',
    text: t.text || '', createdAt: Date.parse(t.createdAt) || Date.now(), lang: t.lang || null,
    metrics: { likes: t.likeCount || 0, reposts: t.retweetCount || 0, replies: t.replyCount || 0, views: t.viewCount || 0 },
    media: md, isReply: !!t.isReply || !!t.inReplyToId,
    quoted: t.quoted_tweet ? { handle: (t.quoted_tweet.author && t.quoted_tweet.author.userName) || '', text: t.quoted_tweet.text || '' } : null,
    retweet: !!t.retweeted_tweet,
  };
}

// ---------- uma publicação (link manual e detalhes) ----------
async function fetchStatus(user, id) {
  const e = E();
  if (source() === 'mock') return mockTweet(id, user === 'i' ? 'demo' : user);
  let err;
  const hosts = [e.fxApi, ...(process.env.FX_API_BASE ? [] : ['https://api.fixupx.com'])];
  for (const h of hosts) {
    try { const j = await rjson(`${h}/${user || 'i'}/status/${id}`); if (!j.tweet) throw new Error('resposta sem a publicação'); return fromFx(j.tweet); }
    catch (x) { err = x; if (/HTTP 404/.test(x.message)) break; }
  }
  try {
    const j = await rjson(`https://api.vxtwitter.com/${user === 'i' ? 'i' : user}/status/${id}`);
    if (j && j.tweetID) return fromVx(j);
  } catch (x) { err = err || x; }
  {
    if (source() === 'xapi' && process.env.X_BEARER_TOKEN) {
      const q = form({ expansions: 'attachments.media_keys,author_id,referenced_tweets.id', 'tweet.fields': 'created_at,lang,public_metrics,note_tweet,referenced_tweets', 'user.fields': 'username,name', 'media.fields': 'type,url,preview_image_url,variants,width,height,duration_ms' });
      const j = (await api(`${e.xapi}/2/tweets/${id}?${q}`, { headers: { Authorization: 'Bearer ' + process.env.X_BEARER_TOKEN } })).json;
      if (!j.data) throw err;
      const u = (j.includes && j.includes.users || []).find((x) => x.id === j.data.author_id) || { username: user, name: user };
      return fromXapi(j.data, j.includes || {}, u);
    }
    throw new Error('Não consegui ler a publicação (' + err.message + '). Ela pode ser de conta privada, ter sido apagada ou o serviço está fora do ar.');
  }
}

// ---------- linha do tempo de um perfil ----------
// Devolve [{ id, tweet? }]: com "tweet" quando a fonte já traz tudo; sem ele, os detalhes vêm de fetchStatus.
async function listTimeline(p, opt) {
  const e = E(), s = source();
  if (s === 'mock') return mockTimeline(p);
  if (s === 'fxrss') {
    const errs = [], ids = [];
    const add = (id) => { id = String(id || ''); if (/^\d{5,25}$/.test(id) && !ids.includes(id)) ids.push(id); };
    // 1) feed RSS do FxTwitter (e espelho)
    for (const base of [e.fxWeb, ...(process.env.FX_WEB_BASE ? [] : ['https://fixupx.com'])]) {
      if (ids.length) break;
      try {
        const r = await rfetch(`${base}/${p.handle}/feed.xml?count=40`);
        if (!r.ok) throw new Error('HTTP ' + r.status + (r.status === 404 ? ' (perfil não existe ou é privado)' : ''));
        const xml = await r.text();
        for (const m of xml.matchAll(/<item[\s>][\s\S]*?<\/item>|<entry[\s>][\s\S]*?<\/entry>/g)) {
          const blk = m[0], link = /<link[^>]*>([^<]+)<\/link>/.exec(blk) || /<link[^>]*href="([^"]+)"/.exec(blk) || /<guid[^>]*>([^<]+)<\/guid>/.exec(blk) || /<id>([^<]+)<\/id>/.exec(blk);
          const id = link && /status(?:es)?\/(\d{5,25})/.exec(link[1]); if (id) add(id[1]);
        }
        if (!ids.length) throw new Error('feed vazio');
      } catch (x) { errs.push('feed: ' + x.message); }
    }
    // 2) API de perfil do FxTwitter
    if (!ids.length) {
      try {
        const j = await rjson(`${e.fxApi}/2/profile/${p.handle}/statuses`);
        for (const t of (j.results || j.statuses || j.tweets || [])) add(t.id || t.id_str);
      } catch (x) { errs.push('api: ' + x.message); }
    }
    // 3) linha do tempo pública incorporada (syndication)
    if (!ids.length) {
      try {
        const r = await rfetch(`https://syndication.twitter.com/srv/timeline-profile/screen-name/${p.handle}`, { headers: { Accept: 'text/html' } });
        const h = await r.text(), m = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(h);
        if (m) { const j = JSON.parse(m[1]); const ent = (((j.props || {}).pageProps || {}).timeline || {}).entries || []; for (const x of ent) { const t = x.content && x.content.tweet; if (t) add(t.id_str || t.id); } }
        if (!ids.length) throw new Error('sem publicações');
      } catch (x) { errs.push('incorporado: ' + x.message); }
    }
    if (!ids.length) throw new Error('Não consegui ler o perfil por nenhuma fonte grátis (' + errs.join(' · ') + '). Tente de novo em alguns minutos; se persistir, use X_SOURCE=twitterapi.');
    return ids.sort(cmp).map((id) => ({ id }));
  }
  if (s === 'xapi') {
    const tk = process.env.X_BEARER_TOKEN; if (!tk) throw new Error('Defina X_BEARER_TOKEN no .env para usar a API oficial do X.');
    const H = { Authorization: 'Bearer ' + tk };
    if (!p.userId) {
      const u = (await api(`${e.xapi}/2/users/by/username/${p.handle}`, { headers: H })).json;
      if (!u.data) throw new Error('Perfil não encontrado no X.');
      p.userId = u.data.id; p.userName = u.data.name;
    }
    const ex = [opt.skipRetweets && 'retweets', opt.skipReplies && 'replies'].filter(Boolean).join(',');
    const q = { max_results: 20, exclude: ex, expansions: 'attachments.media_keys,referenced_tweets.id', 'tweet.fields': 'created_at,lang,public_metrics,note_tweet,referenced_tweets', 'media.fields': 'type,url,preview_image_url,variants,width,height,duration_ms' };
    if (p.lastId) q.since_id = p.lastId;
    const j = (await api(`${e.xapi}/2/users/${p.userId}/tweets?` + form(q), { headers: H })).json;
    const user = { username: p.handle, name: p.userName || p.handle };
    return (j.data || []).map((t) => ({ id: String(t.id), tweet: fromXapi(t, j.includes || {}, user) })).sort((a, b) => cmp(a.id, b.id));
  }
  if (s === 'twitterapi') {
    const k = process.env.TWITTERAPI_KEY; if (!k) throw new Error('Defina TWITTERAPI_KEY no .env para usar o twitterapi.io.');
    const j = (await api(`${e.twapi}/twitter/user/last_tweets?` + form({ userName: p.handle }), { headers: { 'x-api-key': k } })).json;
    const arr = (j.data && (j.data.tweets || j.data)) || j.tweets || [];
    if (!Array.isArray(arr)) throw new Error('Resposta inesperada do twitterapi.io: ' + JSON.stringify(j).slice(0, 200));
    return arr.map((t) => fromTwapi(t)).map((t) => ({ id: t.id, tweet: t })).sort((a, b) => cmp(a.id, b.id));
  }
  throw new Error('X_SOURCE desconhecido: ' + s + '. Use fxrss, xapi, twitterapi ou mock.');
}

// ---------- download de mídia ----------
// A mídia só é baixada dos servidores de imagens e vídeos do X (evita que uma resposta adulterada
// faça o seu servidor acessar endereços internos).
function allowedMedia(u) {
  let x; try { x = new URL(u); } catch { throw new Error('endereço de mídia inválido'); }
  const extra = (process.env.NEWS_MEDIA_HOSTS || '').split(',').map((h) => h.trim()).filter(Boolean);
  const okHost = x.hostname === 'twimg.com' || x.hostname.endsWith('.twimg.com') || extra.includes(x.hostname);
  if (!okHost || !/^https?:$/.test(x.protocol) || (x.protocol === 'http:' && !extra.includes(x.hostname)))
    throw new Error('mídia fora dos servidores do X (' + x.hostname + ')');
}
async function download(url, destBase, maxBytes) {
  allowedMedia(url);
  if (/\.m3u8(\?|$)/.test(url)) {
    if (!(await media.hasFfmpeg())) throw new Error('vídeo em formato HLS e o ffmpeg não está instalado');
    const out = destBase + '.mp4';
    await media.fromStream(url, out);
    return { file: out, ext: 'mp4', mime: 'video/mp4', size: fs.statSync(out).size };
  }
  let r = await rfetch(url, { redirect: 'follow', timeout: 60000 });
  if (!r.ok && /name=orig/.test(url)) r = await rfetch(url.replace('name=orig', 'name=large'), { redirect: 'follow', timeout: 60000 });
  if (!r.ok) throw new Error('download ' + r.status);
  const ct = (r.headers.get('content-type') || '').split(';')[0].toLowerCase();
  const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/webm': 'webm' }[ct];
  if (!ext) throw new Error('tipo de arquivo inesperado: ' + (ct || 'desconhecido'));
  if (Number(r.headers.get('content-length') || 0) > maxBytes) throw new Error('arquivo maior que o limite');
  const file = destBase + '.' + ext; let n = 0;
  const ws = fs.createWriteStream(file);
  try {
    await new Promise((ok, bad) => {
      const rs = Readable.fromWeb(r.body);
      rs.on('data', (c) => { n += c.length; if (n > maxBytes) rs.destroy(new Error('arquivo maior que o limite')); });
      rs.on('error', bad); ws.on('error', bad); ws.on('finish', ok); rs.pipe(ws);
    });
  } catch (e) { ws.destroy(); fs.rmSync(file, { force: true }); throw e; }
  return { file, ext, mime: ct, size: n };
}

// ---------- demonstração ----------
const DEMO = [
  'Cantora anuncia turnê no Brasil com shows em cinco capitais a partir de março; ingressos começam a ser vendidos na próxima semana, segundo a organização.',
  'Seleção divulga lista de convocados para os próximos amistosos e inclui três novidades no ataque, informou a comissão técnica.',
  'Plataforma de streaming confirma data de estreia da nova temporada de série de sucesso e libera o primeiro trailer.',
  'Governo estuda mudar regras de cobrança de tarifas bancárias, diz fonte ligada ao ministério; proposta ainda não foi oficializada.',
  'Influenciador viraliza ao mostrar bastidores de campanha de marca e divide opiniões nas redes.',
];
let demoN = 0;
function mockTweet(id, handle) {
  const n = Number(BigInt(id) % 1000n);
  return {
    id: String(id), url: `https://x.com/${handle}/status/${id}`, handle, authorName: 'Perfil de Demonstração', text: DEMO[n % DEMO.length],
    createdAt: Date.now() - 60000, lang: 'pt', metrics: { likes: 100 + n, reposts: 20 + (n % 40), replies: 5 + (n % 9), views: 5000 + n * 13 }, media: [], isReply: false, quoted: null,
  };
}
function mockTimeline(p) {
  const base = BigInt('1900000000000000000') + BigInt(Math.floor(Date.now() / 60000));
  const ids = [];
  for (let i = 0; i < 3 + (demoN++ % 2); i++) ids.push(String(base - BigInt(i * 7)));
  return ids.sort(cmp).map((id) => ({ id, tweet: mockTweet(id, p.handle) }));
}

module.exports = { source, parseHandle, parseTweetUrl, fetchStatus, listTimeline, download, cmp };
