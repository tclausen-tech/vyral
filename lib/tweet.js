// Dados de um tweet para o modelo "Tweet" do gerador: nome, @, texto, data, selo e foto do perfil (já embutida em data:URL,
// porque o X não libera a imagem para o navegador desenhar no card e exportar).
const xs = require('./xsource'), sf = require('./safefetch');

const clean = (t) => String(t || '').replace(/\s*https?:\/\/t\.co\/\w+\s*$/i, '').trim();   // tira o link curto que o X põe no fim quando há mídia
const bigAvatar = (u) => String(u || '').replace(/_(normal|bigger|mini)(\.\w+)$/i, '_400x400$2');

async function photoData(u) {
  try {
    const host = new URL(u).hostname;
    if (!/(^|\.)(twimg\.com|fxtwitter\.com|fixupx\.com|vxtwitter\.com)$/i.test(host)) return null;
    const r = await sf.get(String(u).replace(/name=orig/, 'name=large'), { max: 9e6, timeout: 20000, accept: 'image/*' });
    if (r.status !== 200 || !/^image\//i.test(r.type || '')) return null;
    return 'data:' + String(r.type).split(';')[0] + ';base64,' + r.buf.toString('base64');
  } catch { return null; }
}

async function avatarData(u) {
  if (!u) return null;
  try {
    const host = new URL(u).hostname;
    if (!/(^|\.)(twimg\.com|fxtwitter\.com|fixupx\.com|vxtwitter\.com)$/i.test(host)) return null;
    const r = await sf.get(bigAvatar(u), { max: 1.5e6, timeout: 10000, accept: 'image/*' });
    if (r.status !== 200 || !/^image\//i.test(r.type || '')) return null;
    return 'data:' + String(r.type).split(';')[0] + ';base64,' + r.buf.toString('base64');
  } catch { return null; }
}

// No card o vídeo ocupa no máximo 1080 px: não precisa da maior qualidade. Escolhe a melhor versão que caiba em ~60 MB
// (vídeos longos em 1080p passam de 120 MB e eram recusados).
function pick(m) {
  const a = (m.alts || []).filter((x) => x.url); if (!a.length) return m.url;
  const d = Number(m.duration) || 0, cap = 60e6;
  const fit = a.find((x) => x.bitrate && d ? x.bitrate * d / 8 <= cap : (x.bitrate || 0) <= 2.2e6);
  return (fit || a[a.length - 1]).url;                                     // a lista vem da maior para a menor qualidade
}
async function fromUrl(url) {
  const { user, id } = xs.parseTweetUrl(url);
  const t = await xs.fetchStatus(user, id);
  const all = t.media || [], ph = all.filter((m) => m.type === 'photo').slice(0, 2), vd = all.filter((m) => m.type !== 'photo').slice(0, 1);
  return {
    id: t.id, url: t.url, handle: t.handle, name: t.authorName || t.handle, text: clean(t.text),
    createdAt: t.createdAt, verified: !!t.verified, avatar: await avatarData(t.avatar),
    photos: (await Promise.all(ph.map((m) => photoData(m.url)))).filter(Boolean),
    photoUrls: ph.map((m) => m.url),                                   // plano B: o navegador pede cada foto pelo /api/tweet/media
    videos: vd.map((m) => ({ url: pick(m), thumb: m.thumb || '', type: m.type, duration: m.duration || 0 })),
    hasVideo: vd.length > 0,
  };
}
module.exports = { fromUrl, clean, avatarData, photoData };
