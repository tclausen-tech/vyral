/* ---------- Cortes do YouTube: link → transcrição, tópicos e cortes sugeridos → gerar o corte → Gerador de Cards ---------- */
const ytStar=c=>c.score==null?0:Math.max(1,Math.min(5,Math.round(c.score/2)));
const YT={fl:0,d:null,sel:new Set(),files:{},busy:{},sort:'tempo'};
const ytT=s=>{s=Math.max(0,Math.round(s));const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;return (h?h+':'+String(m).padStart(2,'0'):m)+':'+String(x).padStart(2,'0')};
const ytP=v=>{v=String(v).trim();if(!v)return NaN;const p=v.split(':').map(Number);if(p.some(isNaN))return NaN;return p.reduce((a,b)=>a*60+b,0)};
const ytSt=(t,bad)=>{const e=$('yts');e.textContent=t;e.style.color=bad?'var(--pulso,#ff6b6b)':'var(--mut)'};
async function ytApi(url,opt){let r;try{r=await fetch(url,opt)}catch(e){throw new Error('Sem conexão com o servidor.')}const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||('Erro '+r.status));return j}
async function ytJob(id,on){for(;;){await new Promise(r=>setTimeout(r,1200));const j=await ytApi('/api/yt/job?id='+id);if(on)on(j);if(j.status==='ok')return j;if(j.status==='erro'){const e=new Error(j.error||'Falhou.');e.semLegenda=j.semLegenda;throw e}}}
async function ytEnter(){
 const sel=$('ytmd');if(!sel.options.length){[...$('mdl').options].forEach(o=>sel.add(new Option(o.textContent,o.value)));sel.value=[...sel.options].some(o=>o.value==='m12')?'m12':$('mdl').value}
 try{const i=await ytApi('/api/yt/info');YT.info=i;const w=[];
  if(!i.ytdlp)w.push('O yt-dlp não está instalado neste servidor: links do YouTube não funcionam, mas o envio de arquivo sim.');
  if(!i.ffmpeg)w.push('Sem ffmpeg no servidor: o envio de arquivo não funciona.');
  if(i.ytdlp&&!i.ffmpeg)w.push('Sem ffmpeg: os cortes saem sem conversão.');
  if(i.ytdlp&&!i.ai)w.push('Sem IA configurada: os cortes serão sugeridos só pelas pausas da fala.');
  if(i.ytdlp&&!i.audio&&!i.gemini)w.push('Para vídeos sem legenda no YouTube, configure GROQ_API_KEY (gratuita) para transcrever pelo áudio.');
  $('ytsys').textContent=w.join(' ');$('ytgo').disabled=!(i.ytdlp||i.gemini)}catch(e){$('ytsys').textContent=''}
}
async function ytAnalyze(refazer){refazer=refazer===true;
 const url=$('ytu').value.trim();if(!url){ytSt('Cole o link do vídeo ou da live.',true);return}
 $('ytgo').disabled=true;$('ytv').hidden=true;$('ytc').hidden=true;$('ytx').hidden=true;ytSt('Enviando o link…');
 try{
  const {id}=await ytApi('/api/yt/analyze',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url,refazer})});
  const j=await ytJob(id,j=>ytSt(j.step||'Analisando…'));
  YT.d=j.result;YT.sel=new Set();YT.files={};YT.busy={};ytRender();
  $('ytrf').hidden=!YT.d.cached;
  ytSt(YT.d.cached?'Análise salva: '+YT.d.clips.length+' cortes (já feita antes, abriu na hora).':YT.d.origem!=='pausas'?'Pronto: '+YT.d.clips.length+' cortes sugeridos pela IA.':'Pronto: cortes sugeridos pelas pausas da fala'+(YT.d.iaErro?' (a IA falhou: '+YT.d.iaErro+')':'')+'.')
 }catch(e){ytSt(e.message,true)}finally{$('ytgo').disabled=!(YT.info&&(YT.info.ytdlp||YT.info.gemini))}
}
let ytStop=null;
function ytPlay(t,end){const m=YT.d.meta;
 if(m.source==='file'){const v=$('ytvid');v.currentTime=t;v.play().catch(()=>{});if(ytStop)v.removeEventListener('timeupdate',ytStop);ytStop=end?()=>{if(v.currentTime>=end){v.pause();v.removeEventListener('timeupdate',ytStop)}}:null;if(ytStop)v.addEventListener('timeupdate',ytStop);v.scrollIntoView({block:'nearest',behavior:'smooth'});return}
 const id=m.id;$('ytp').src='https://www.youtube.com/embed/'+id+'?start='+Math.floor(t)+(end?'&end='+Math.ceil(end):'')+'&autoplay=1&rel=0&modestbranding=1';$('ytp').scrollIntoView({block:'nearest',behavior:'smooth'})}
function ytRender(){
 const d=YT.d,m=d.meta;
 $('ytv').hidden=false;$('ytc').hidden=false;$('ytx').hidden=false;
 $('ytth').src=m.thumb||'';$('ytti').textContent=m.title;$('ytch').textContent=(m.channel?m.channel+' · ':'')+ytT(m.duration)+(m.source==='file'?' · arquivo enviado · ':' · legenda: ')+m.lang;
 YT.fid=null;$('ytatt').hidden=m.source==='file';$('ytatth').textContent='Para gerar os cortes, anexe o arquivo deste vídeo (os tempos são os mesmos).';
 const fl=m.source==='file';$('ytp').hidden=fl;$('ytvid').hidden=!fl;$('ytth').hidden=fl||!m.thumb;
 if(fl){$('ytp').src='about:blank';$('ytvid').src='/api/yt/src?id='+m.id}else{$('ytvid').pause();$('ytvid').removeAttribute('src');$('ytp').src='https://www.youtube.com/embed/'+m.id+'?rel=0&modestbranding=1'}
 $('ytre').textContent=d.resumo||'';$('ytre').hidden=!d.resumo;
 $('ytt').innerHTML=d.topics.length?d.topics.map(t=>'<button type="button" class="yttp" data-t="'+t.t+'"><b>'+ytT(t.t)+'</b> '+esc(t.title)+'</button>').join(''):'<div class="hint">Sem tópicos.</div>';
 ytCuts();
 const tx=$('ytxt');tx.innerHTML=d.transcript.map((c,i)=>'<div class="ytr" data-t="'+c[0]+'"><b>'+ytT(c[0])+'</b> <span>'+esc(c[2])+'</span></div>').join('');$('ytq').value='';
}
function ytCuts(){
 const d=YT.d;let L=d.clips.map((c,i)=>({c,i})).filter(x=>!YT.fl||ytStar(x.c)>=YT.fl);
 if(YT.sort==='tempo')L.sort((a,b)=>a.c.start-b.c.start);else L.sort((a,b)=>(b.c.score||0)-(a.c.score||0)||(b.c.dur-a.c.dur));
 $('ytcn').textContent='('+L.length+')';
 const W=d.meta.duration||1;
 $('ytcl').innerHTML=L.map(({c,i})=>{
  const f=YT.files[i],bz=YT.busy[i];
  return '<div class="ytc'+(c.principal?' ytpr':'')+'" data-i="'+i+'">'+(c.principal?'<div class="ytptag">CORTE PRINCIPAL · do início ao fim do assunto</div>':'')
  +'<div class="ytch"><label class="ytsel"><input type="checkbox" data-a="sel"'+(YT.sel.has(i)?' checked':'')+'></label>'
  +(c.score!=null?'<span class="ytstars s'+ytStar(c)+'" title="Chance de viralizar: nota '+c.score+'/10">'+'★'.repeat(ytStar(c))+'<i>'+'★'.repeat(5-ytStar(c))+'</i></span>':'<span class="ytstars" title="Sem nota (trecho de cobertura)"><i>★★★★★</i></span>')
  +'<input type="text" class="ytti2" data-a="title" value="'+esc(c.title).replace(/"/g,'&quot;')+'" placeholder="Manchete do corte"></div>'
  +'<div class="ytbar" title="posição no vídeo"><i style="left:'+(c.start/W*100)+'%;width:'+Math.max(.6,(c.end-c.start)/W*100)+'%"></i></div>'
  +'<div class="ytrow"><button type="button" class="sec ytn" data-a="s-">−1s</button><input type="text" class="ytt1" data-a="start" value="'+ytT(c.start)+'"><button type="button" class="sec ytn" data-a="s+">+1s</button>'
  +'<span class="ytdash">→</span><button type="button" class="sec ytn" data-a="e-">−1s</button><input type="text" class="ytt1" data-a="end" value="'+ytT(c.end)+'"><button type="button" class="sec ytn" data-a="e+">+1s</button>'
  +'<span class="ytdur">'+Math.round(c.end-c.start)+' s</span></div>'
  +(c.hook?'<div class="ythook">“'+esc(c.hook)+'”</div>':'')+(c.why?'<div class="hint">'+esc(c.why)+'</div>':'')
  +'<details><summary>Transcrição do corte</summary><div class="ytex">'+esc(c.text)+'</div></details>'
  +'<div class="bt"><button type="button" class="sec" data-a="play">▶ Ver</button>'
  +(f?'<button type="button" data-a="mount">Montar card</button><a class="ytdl" href="'+f.url+'" download="corte-'+ytT(c.start).replace(':','m')+'s.mp4">Baixar MP4</a>':'<button type="button" data-a="gen"'+(bz?' disabled':'')+'>'+(bz?'Baixando…':'Gerar corte')+'</button>')
  +'<span class="hint ytms" id="ytm'+i+'">'+(bz||'')+'</span></div></div>'}).join('')||'<div class="hint">Nenhum corte sugerido.</div>';
}
async function ytGen(i,quiet){
 const c=YT.d.clips[i];if(YT.files[i]||YT.busy[i])return;const vsrc=YT.fid||YT.d.meta.id;
 const pad=3,s0=Math.max(0,c.start-pad),e0=Math.min(YT.d.meta.duration||c.end+pad,c.end+pad);
 YT.busy[i]='Na fila…';ytCuts();
 try{
  const {id}=await ytApi('/api/yt/clip',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({vid:vsrc,start:s0,end:e0})});
  const j=await ytJob(id,j=>{YT.busy[i]=j.step||'Baixando…';const e=$('ytm'+i);if(e)e.textContent=YT.busy[i]});
  const r=await fetch('/api/yt/file?id='+j.file);if(!r.ok)throw new Error('Não consegui buscar o corte pronto.');
  const bl=await r.blob();YT.files[i]={blob:bl,url:URL.createObjectURL(bl),pad:c.start-s0,dur:c.end-c.start};
 }catch(e){ytSt('Corte '+ytT(c.start)+': '+e.message,true)}finally{delete YT.busy[i];ytCuts()}
}
async function ytMount(i){
 const c=YT.d.clips[i],f=YT.files[i];if(!f)return;
 show('cards');
 [0,1,2].forEach(n=>{if(S[n].el&&S[n].video)S[n].el.pause();S[n]={el:null,video:false};$('f'+n).value='';$('z'+n).value=100;$('x'+n).value=50;$('y'+n).value=50});
 $('mdl').value=$('ytmd').value;$('mdl').dispatchEvent(new Event('change'));
 $('lay').value='one';$('lay').dispatchEvent(new Event('change'));
 const t=(c.title||'').replace(/\s+/g,' ').trim();$('ttl').value=t;$('ttl').dispatchEvent(new Event('input'));
 P.title=t.replace(/\*\*/g,'').slice(0,100);P.inboxId=null;if(typeof renderNets==='function')renderNets();
 load(0,new File([f.blob],'corte-youtube.mp4',{type:'video/mp4'}));
 const v=S[0].el;v.addEventListener('loadeddata',()=>{const d=v.duration||0;S[0].t0=Math.min(f.pad,Math.max(0,d-1));S[0].t1=Math.min(d,S[0].t0+f.dur);try{v.currentTime=S[0].t0+0.05}catch(e){};trimUI(0);render()},{once:true});
 render();
}
function ytNudge(i,which,dt){const c=YT.d.clips[i];if(which==='s')c.start=Math.max(0,Math.min(c.end-3,c.start+dt));else c.end=Math.min(YT.d.meta.duration||1e9,Math.max(c.start+3,c.end+dt));
 if(YT.files[i]){URL.revokeObjectURL(YT.files[i].url);delete YT.files[i]}
 if(YT.d.transcript.length)c.text=YT.d.transcript.filter(x=>x[1]>c.start&&x[0]<c.end).map(x=>x[2]).join(' ').slice(0,1200);ytCuts()}
function ytSetTime(i,which,v){const t=ytP(v);if(isNaN(t)){ytCuts();return}const c=YT.d.clips[i];
 if(which==='start')c.start=Math.max(0,Math.min(c.end-3,t));else c.end=Math.max(c.start+3,Math.min(YT.d.meta.duration||1e9,t));
 if(YT.files[i]){URL.revokeObjectURL(YT.files[i].url);delete YT.files[i]}
 if(YT.d.transcript.length)c.text=YT.d.transcript.filter(x=>x[1]>c.start&&x[0]<c.end).map(x=>x[2]).join(' ').slice(0,1200);ytCuts()}
function ytUpload(f){return new Promise((ok,bad)=>{const x=new XMLHttpRequest();x.open('PUT','/api/yt/upload?name='+encodeURIComponent(f.name));x.setRequestHeader('Content-Type',f.type||'application/octet-stream');
   x.upload.onprogress=e=>{if(e.lengthComputable)ytSt('Enviando o arquivo… '+Math.round(e.loaded/e.total*100)+'% ('+Math.round(e.loaded/1048576)+' de '+Math.round(e.total/1048576)+' MB)')};
   x.onload=()=>{let j={};try{j=JSON.parse(x.responseText)}catch(e){}x.status===200?ok(j):bad(new Error(j.error||(x.status===413?'O arquivo é grande demais para este servidor.':'Falha no envio ('+x.status+').')))};
   x.onerror=()=>bad(new Error('A conexão caiu durante o envio.'));x.send(f)})}
async function ytFile(){
 const f=$('ytf').files[0];if(!f){ytSt('Escolha o arquivo do vídeo.',true);return}
 $('ytfg').disabled=true;$('ytgo').disabled=true;$('ytv').hidden=true;$('ytc').hidden=true;$('ytx').hidden=true;
 try{
  const up=await ytUpload(f);
  const {id}=await ytApi('/api/yt/analyze-file',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({fid:up.id,name:f.name})});
  const j=await ytJob(id,j=>ytSt(j.step||'Analisando…'));
  YT.d=j.result;YT.sel=new Set();YT.files={};YT.busy={};ytRender();
  ytSt(YT.d.origem==='ia'?'Pronto: '+YT.d.clips.length+' cortes sugeridos pela IA.':'Pronto: cortes sugeridos pelas pausas da fala'+(YT.d.iaErro?' (a IA falhou: '+YT.d.iaErro+')':'')+'.')
 }catch(e){ytSt(e.message,true)}finally{$('ytfg').disabled=false;$('ytgo').disabled=!(YT.info&&(YT.info.ytdlp||YT.info.gemini))}
}
$('ytfg').onclick=ytFile;
$('ytab').onclick=async()=>{const f=$('ytaf').files[0];if(!f){ytSt('Escolha o arquivo do vídeo.',true);return}
 $('ytab').disabled=true;try{const up=await ytUpload(f);YT.fid=up.id;YT.files={};ytCuts();$('ytatth').textContent='Arquivo anexado: os cortes serão gerados dele.';ytSt('Arquivo anexado. Já pode gerar os cortes.')}catch(e){ytSt(e.message,true)}finally{$('ytab').disabled=false}};
async function ytFromHash(){
 const id=location.hash.slice('#yt-job='.length);history.replaceState(null,'',location.pathname+location.search);
 if(!/^[a-f0-9]{16}$/.test(id))return;
 show('yt');ytEnter();$('ytv').hidden=true;$('ytc').hidden=true;$('ytx').hidden=true;ytSt('Vídeo recebido da extensão. Analisando…');
 try{const j=await ytJob(id,j=>ytSt(j.step||'Analisando…'));YT.d=j.result;YT.sel=new Set();YT.files={};YT.busy={};ytRender();
  ytSt(YT.d.origem==='ia'?'Pronto: '+YT.d.clips.length+' cortes sugeridos pela IA.':'Pronto: cortes sugeridos pelas pausas da fala'+(YT.d.iaErro?' (a IA falhou: '+YT.d.iaErro+')':'')+'.')}catch(e){ytSt(e.message,true)}}
if(/^#yt-job=/.test(location.hash))ytFromHash();
$('ytgo').onclick=()=>ytAnalyze();$('ytrf').onclick=()=>ytAnalyze(true);$('ytu').addEventListener('keydown',e=>{if(e.key==='Enter')ytAnalyze()});
$('ytt').addEventListener('click',e=>{const b=e.target.closest('.yttp');if(b)ytPlay(Number(b.dataset.t))});
$('ytxt').addEventListener('click',e=>{const r=e.target.closest('.ytr');if(r)ytPlay(Number(r.dataset.t))});
$('ytq').addEventListener('input',()=>{const q=$('ytq').value.trim().toLowerCase();$('ytxt').querySelectorAll('.ytr').forEach(r=>{r.hidden=!!q&&!r.textContent.toLowerCase().includes(q)})});
$('ytsa').onclick=()=>{const all=YT.sel.size<YT.d.clips.length;YT.sel=new Set(all?YT.d.clips.map((_,i)=>i):[]);$('ytsa').textContent=all?'Desmarcar todos':'Marcar todos';ytCuts()};
$('ytfl').onchange=()=>{YT.fl=Number($('ytfl').value);ytCuts()};
$('ytso').onchange=()=>{YT.sort=$('ytso').value;ytCuts()};
$('ytcl').addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;const card=b.closest('.ytc'),i=Number(card.dataset.i),a=b.dataset.a,c=YT.d.clips[i];
 if(a==='play')ytPlay(c.start,c.end);else if(a==='gen')ytGen(i);else if(a==='mount')ytMount(i);
 else if(a==='s-')ytNudge(i,'s',-1);else if(a==='s+')ytNudge(i,'s',1);else if(a==='e-')ytNudge(i,'e',-1);else if(a==='e+')ytNudge(i,'e',1);
 else if(a==='sel'){b.checked?YT.sel.add(i):YT.sel.delete(i)}});
$('ytcl').addEventListener('change',e=>{const b=e.target.closest('[data-a]');if(!b)return;const i=Number(b.closest('.ytc').dataset.i);
 if(b.dataset.a==='title')YT.d.clips[i].title=b.value;else if(b.dataset.a==='start'||b.dataset.a==='end')ytSetTime(i,b.dataset.a,b.value)});
$('ytall').onclick=async()=>{const ids=[...YT.sel].filter(i=>!YT.files[i]);if(!ids.length){ytSt('Marque os cortes que quer gerar.',true);return}
 $('ytall').disabled=true;for(const i of ids)await ytGen(i);$('ytall').disabled=false;ytSt('Cortes gerados. Clique em “Montar card” em cada um.')};
