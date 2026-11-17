const $=id=>document.getElementById(id);
const esc=s=>s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const curly=s=>s.replace(/(^|[\s(])"/g,'$1“').replace(/"/g,'”').replace(/'/g,'’');
/* ---------- navegação ---------- */
const VT={team:['Equipe','Aprove, bloqueie e defina quem é administrador.'],cards:['Gerador de Cards','Monte o card, ajuste fotos e vídeos e exporte em JPG ou MP4.'],content:['Gerador de Conteúdo','Títulos, categorias, resumo e enquete gerados pela IA.'],news:['Notícias','Capture, revise e aprove antes de publicar.'],pub:['Publicar','Publique e agende em todas as suas redes pela Publer.']};
function show(v){$('v-team').hidden=v!=='team';$('n-team').classList.toggle('on',v==='team');$('v-cards').hidden=v!=='cards';$('v-content').hidden=v!=='content';$('v-pub').hidden=v!=='pub';$('v-news').hidden=v!=='news';$('n-news').classList.toggle('on',v==='news');$('n-cards').classList.toggle('on',v==='cards');$('n-content').classList.toggle('on',v==='content');$('n-pub').classList.toggle('on',v==='pub');$('vt').textContent=VT[v][0];$('vs').textContent=VT[v][1];if(v==='cards')fit();if(v==='pub')pubEnter();if(v==='news')newsEnter()}
$('n-cards').onclick=()=>show('cards');$('n-team').onclick=()=>{show('team');teamLoad()};$('n-content').onclick=()=>show('content');$('n-pub').onclick=()=>show('pub');$('n-news').onclick=()=>show('news');
