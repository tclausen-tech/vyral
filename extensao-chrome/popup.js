const $ = (id) => document.getElementById(id);
const st = (t, erro) => { $('st').textContent = t; $('st').className = erro ? 'erro' : ''; };
chrome.storage.local.get('site').then((d) => { if (d.site) $('site').value = d.site; });
$('go').onclick = async () => {
  $('go').disabled = true;
  try {
    let site = $('site').value.trim().replace(/\/+$/, '');
    if (!/^https?:\/\//.test(site)) site = 'https://' + site;
    let origin; try { origin = new URL(site).origin; } catch (e) { throw new Error('Digite o endereço do seu VYRAL.'); }
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !/^https:\/\/www\.youtube\.com\/(watch|live|shorts)/.test(tab.url || '')) throw new Error('Abra a página de um vídeo do YouTube (youtube.com/watch…) e clique de novo.');
    if (!(await chrome.permissions.contains({ origins: [origin + '/*'] })) && !(await chrome.permissions.request({ origins: [origin + '/*'] }))) throw new Error('Preciso da sua permissão para falar com o VYRAL.');
    await chrome.storage.local.set({ site: origin });
    st('Lendo a transcrição no YouTube…');
    const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, world: 'MAIN', func: vyralExtrair });
    const d = r && r.result;
    if (!d || !d.ok) throw new Error((d && d.erro) || 'Não consegui ler o vídeo.');
    st('Enviando ' + d.cues.length + ' trechos para o VYRAL…');
    const resp = await fetch(origin + '/api/yt/import', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d), redirect: 'manual' });
    if (resp.type === 'opaqueredirect' || resp.status === 401 || resp.status === 403) { chrome.tabs.create({ url: origin + '/' }); throw new Error('Entre no VYRAL na aba que abri e clique de novo.'); }
    const j = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(j.error || 'O VYRAL recusou (' + resp.status + ').');
    chrome.tabs.create({ url: origin + '/#yt-job=' + j.id });
    st('Pronto! Abri o VYRAL para a análise.');
  } catch (e) { st(e.message, true); }
  $('go').disabled = false;
};
