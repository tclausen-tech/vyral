/* Roda DENTRO da página do YouTube (mundo MAIN), com a sessão e o IP do próprio usuário.
   Devolve { ok, id, title, channel, duration, lang, cues:[[ini,fim,texto]] } ou { ok:false, erro }. */
async function vyralExtrair() {
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  const ts = (t) => { const p = String(t).trim().split(':').map(Number); return p.some(isNaN) ? NaN : p.reduce((a, b) => a * 60 + b, 0); };
  const player = document.getElementById('movie_player');
  let pr = null;
  try { pr = player && player.getPlayerResponse && player.getPlayerResponse(); } catch (e) {}
  pr = pr || window.ytInitialPlayerResponse;
  const vd = (pr && pr.videoDetails) || {};
  const id = vd.videoId || new URL(location.href).searchParams.get('v') || (/\/(?:live|shorts)\/([\w-]{11})/.exec(location.pathname) || [])[1];
  if (!id) return { ok: false, erro: 'Abra a página de um vídeo do YouTube antes de enviar.' };
  const out = { ok: true, id, title: vd.title || document.title.replace(/ - YouTube$/, ''), channel: vd.author || '', duration: Number(vd.lengthSeconds) || 0, lang: '', cues: [] };

  // 1) faixas de legenda do próprio player (json3)
  try {
    const tracks = (((pr || {}).captions || {}).playerCaptionsTracklistRenderer || {}).captionTracks || [];
    const pick = (re) => tracks.find((t) => re.test(t.languageCode || ''));
    const tr = pick(/^pt/) || pick(/^en/) || tracks[0];
    if (tr && tr.baseUrl) {
      const u = new URL(tr.baseUrl, location.origin); u.searchParams.set('fmt', 'json3');
      const r = await fetch(u.toString(), { credentials: 'include' });
      const txt = r.ok ? await r.text() : '';
      if (txt) {
        const j = JSON.parse(txt), ev = (j.events || []).filter((e) => e.segs && e.dDurationMs !== undefined);
        out.cues = ev.map((e) => [e.tStartMs / 1000, (e.tStartMs + e.dDurationMs) / 1000, e.segs.map((s) => s.utf8 || '').join('').replace(/\n/g, ' ').trim()]).filter((c) => c[2]);
        out.lang = tr.languageCode || '';
      }
    }
  } catch (e) {}
  if (out.cues.length >= 3) return out;

  // 2) plano B: abre o painel "Mostrar transcrição" do YouTube e lê as linhas (funciona mesmo quando o YouTube pede token na legenda)
  try {
    const seg = () => document.querySelectorAll('ytd-transcript-segment-renderer');
    if (!seg().length) {
      const mais = document.querySelector('#description-inner tp-yt-paper-button#expand, #description #expand, ytd-text-inline-expander #expand');
      if (mais) { mais.click(); await esperar(400); }
      const bt = [...document.querySelectorAll('ytd-video-description-transcript-section-renderer button, ytd-button-renderer button, button')]
        .find((b) => /transcri/i.test((b.getAttribute('aria-label') || '') + ' ' + (b.textContent || '')));
      if (bt) bt.click();
      for (let i = 0; i < 30 && !seg().length; i++) await esperar(250);
    }
    const lines = [...seg()].map((el) => ({ t: ts((el.querySelector('.segment-timestamp') || {}).textContent || ''), x: ((el.querySelector('.segment-text') || {}).textContent || '').replace(/\s+/g, ' ').trim() })).filter((l) => !isNaN(l.t) && l.x);
    out.cues = lines.map((l, i) => [l.t, i + 1 < lines.length ? lines[i + 1].t : l.t + 4, l.x]);
    out.lang = 'transcrição do YouTube';
  } catch (e) {}
  if (out.cues.length >= 3) return out;
  return { ok: false, erro: 'Não achei a transcrição deste vídeo. Se ele não tem legenda nem "Mostrar transcrição", use o envio do arquivo no VYRAL.' };
}
if (typeof module !== 'undefined') module.exports = { vyralExtrair };
