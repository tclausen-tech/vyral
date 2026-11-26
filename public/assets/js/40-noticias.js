/* ---------- Notícias capturadas ---------- */
const NEWS={sel:new Set(),tab:'pendentes',st:null,items:[],sig:'',poll:null,setLoaded:false};
const NTABS=[['pendentes','Pendentes'],['virais','Mais virais (24h)'],['aprovadas','Aprovadas'],['rejeitadas','Rejeitadas']];
const nmsg=(t,err)=>{$('nmsg').textContent=t||'';$('nmsg').style.color=err?'#FF2E88':''};
const nJ=(u,method,body)=>PJ(u,{method,headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
const ago=t=>{if(!t)return 'nunca';const m=Math.round((Date.now()-t)/60000);return m<1?'agora':m<60?'há '+m+' min':m<1440?'há '+Math.round(m/60)+' h':'há '+Math.round(m/1440)+' d'};
function nbadge(){const c=NEWS.st&&NEWS.st.counts?NEWS.st.counts.pendente:0,b=$('nbadge');b.hidden=!c;b.textContent=c}
async function newsLoadState(){
 try{NEWS.st=await PJ('/api/news/state')}catch(e){NEWS.st=null;$('nsrc').textContent=e.message;return}
 const s=NEWS.st;
 renderTabs();
 $('nsrc').textContent='Fonte do X: '+({fxrss:'FxTwitter (grátis)',xapi:'API oficial do X',twitterapi:'twitterapi.io',mock:'demonstração'}[s.source]||s.source)+' · IA: '+(s.ai.configured?(s.ai.provider+(s.ai.model?' / '+s.ai.model:'')):'não configurada (veja o .env)')+' · verifica a cada '+s.pollMinutes+' min · nada é publicado sem a sua aprovação';
 renderProfiles();if(!NEWS.setLoaded){fillSettings();NEWS.setLoaded=true}nbadge()}
function renderProfiles(){
 const box=$('nprof');box.innerHTML='';const ps=(NEWS.st&&NEWS.st.profiles)||[];
 if(!ps.length){box.innerHTML='<div class="hint" style="margin-top:6px">Nenhum perfil ainda. Adicione um acima.</div>';return}
 for(const p of ps){
  const d=document.createElement('div');d.className='nprof';
  d.innerHTML='<div><b>'+esc(p.label||'@'+p.handle)+'</b> <span class="ntag">'+(KIC[p.kind||'x'])+'</span> · '+(p.active?'ativo':'pausado')+' · '+p.count+' capturadas · verificado '+ago(p.lastCheck)+(p.lastError?'<br><span style="color:#FF2E88">'+esc(p.lastError)+'</span>':'')+'</div>';
  const bar=document.createElement('div');bar.className='nact';
  const add=(t,sec,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=t;if(sec)b.className='sec';b.onclick=fn;bar.appendChild(b)};
  add('Verificar',1,async()=>{try{await nJ('/api/news/profiles/'+p.handle+'/check','POST');setTimeout(()=>{newsLoadState();newsLoadItems(true)},2500)}catch(e){nmsg(e.message,true)}});
  add(p.active?'Pausar':'Ativar',1,async()=>{await nJ('/api/news/profiles/'+p.handle,'PATCH',{active:!p.active});newsLoadState()});
  add('Remover',1,async()=>{if(confirm('Remover '+(p.label||'@'+p.handle)+' da lista? As notícias já capturadas continuam.')){await nJ('/api/news/profiles/'+p.handle,'DELETE');newsLoadState()}});
  d.appendChild(bar);box.appendChild(d)}}
function fillSettings(){const s=NEWS.st.settings;$('ned').value=s.editorial;$('ncat').value=s.categories.join('\n');$('nsr').checked=!!s.skipReplies;$('nsrt').checked=!!s.skipRetweets;$('nsnm').checked=s.skipNoMedia!==false;$('nage').value=s.maxAgeHours}
$('nsave').onclick=async()=>{try{await nJ('/api/news/settings','PUT',{editorial:$('ned').value,categories:$('ncat').value.split('\n').map(x=>x.trim()).filter(Boolean),skipReplies:$('nsr').checked,skipRetweets:$('nsrt').checked,skipNoMedia:$('nsnm').checked,maxAgeHours:Number($('nage').value)||48});nmsg('Configurações salvas. Valem para as próximas notícias.');await newsLoadState();fillSettings()}catch(e){nmsg(e.message,true)}};
$('nreset').onclick=async()=>{if(!confirm('Voltar ao padrão editorial original? O texto atual será perdido.'))return;try{await nJ('/api/news/settings/reset-editorial','POST');await newsLoadState();fillSettings();nmsg('Padrão editorial restaurado.')}catch(e){nmsg(e.message,true)}};
const KIC={x:'X'};
$('nadd').onclick=async()=>{const h=$('nhandle').value.trim();if(!h)return;try{await nJ('/api/news/profiles','POST',{handle:h,backfill:Number($('nback').value)});$('nhandle').value='';nmsg('Fonte adicionada. Buscando as publicações…');setTimeout(()=>{newsLoadState();newsLoadItems(true);nmsg('')},3000)}catch(e){nmsg(e.message,true)}};
$('nhandle').addEventListener('keydown',e=>{if(e.key==='Enter')$('nadd').click()});
$('ncheck').onclick=async()=>{try{await nJ('/api/news/check','POST');nmsg('Verificando todos os perfis…');setTimeout(()=>{newsLoadState();newsLoadItems(true);nmsg('')},4000)}catch(e){nmsg(e.message,true)}};
$('nimp').onclick=async()=>{const links=[...new Set($('nlink').value.split(/[\s,]+/).filter(x=>/^https?:\/\//i.test(x)))];if(!links.length){nmsg('Cole o link da notícia (começando com https://).',true);return}
 $('nimp').disabled=true;let ok=0;const bad=[],failed=[];
 for(let i=0;i<links.length;i++){nmsg('Importando '+(i+1)+' de '+links.length+'…');try{await nJ('/api/news/import','POST',{url:links[i]});ok++}catch(e){failed.push(links[i]);bad.push((links.length>1?links[i].replace(/^https?:\/\/(www\.)?/,'').slice(0,40)+': ':'')+e.message)}}
 if(ok){$('nlink').value=failed.join('\n');NEWS.tab='pendentes';renderTabs();newsLoadItems(true)}
 nmsg((ok?ok+(ok>1?' notícias importadas':' notícia importada')+'. A IA está reescrevendo; aparecem em Pendentes.':'')+(bad.length?(ok?' ':'')+'Não deu certo: '+bad.join(' | '):''),!ok);
 $('nimp').disabled=false};
$('nlink').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();$('nimp').click()}});
function renderTabs(){const b=$('ntabs');b.innerHTML='';const c=(NEWS.st&&NEWS.st.counts)||{},N={pendentes:c.pendente,aprovadas:c.aprovada,rejeitadas:c.rejeitada};
 for(const [k,t] of NTABS){const x=document.createElement('button');x.type='button';x.className='ntab'+(NEWS.tab===k?'':' sec');x.innerHTML=esc(t)+(N[k]!=null?'<span class="cnt">'+N[k]+'</span>':'');x.onclick=()=>{NEWS.tab=k;NEWS.sel.clear();renderTabs();newsLoadItems(true)};b.appendChild(x)}}
async function newsLoadItems(force){
 let list;try{list=await PJ('/api/news/items?tab='+NEWS.tab)}catch(e){return}
 const sig=JSON.stringify(list.map(i=>[i.id,i.stage,i.status,i.job&&i.job.status,i.ai&&i.ai.at,i.stageMsg]));
 const ae=document.activeElement,typing=ae&&$('nlist').contains(ae)&&/INPUT|TEXTAREA|SELECT/.test(ae.tagName);
 if(!force&&(sig===NEWS.sig||typing))return;
 NEWS.items=list;NEWS.sig=sig;renderItems()}
function selUpdate(){
 const ids=NEWS.items.map(i=>i.id);NEWS.sel=new Set([...NEWS.sel].filter(x=>ids.includes(x)));
 const n=NEWS.sel.size;{const np=[...NEWS.sel].filter(id=>{const i=NEWS.items.find(x=>x.id===id);return i&&i.status==='pendente'}).length;$('napprsel').disabled=!np;$('napprsel').textContent='Aprovar selecionadas ('+np+')'}$('ndelsel').disabled=!n;$('ndelsel').textContent='Excluir selecionadas ('+n+')';
 $('nselall').checked=!!ids.length&&n===ids.length;$('nselall').indeterminate=n>0&&n<ids.length}
async function nbulkDel(body,msg){
 if(!confirm(msg))return;
 try{const r=await nJ('/api/news/delete','POST',body);NEWS.sel.clear();nmsg(r.removed+' notícia(s) excluída(s).');await newsLoadItems(true);newsLoadState()}catch(e){nmsg(e.message,true)}}
$('nselall').onchange=e=>{NEWS.sel=e.target.checked?new Set(NEWS.items.map(i=>i.id)):new Set();renderItems()};
$('ndelsel').onclick=()=>nbulkDel({ids:[...NEWS.sel]},'Excluir '+NEWS.sel.size+' notícia(s) selecionada(s)? As mídias baixadas também serão apagadas. Não dá para desfazer.');
$('ndeltab').onclick=()=>nbulkDel({all:true,tab:NEWS.tab},'Excluir TODAS as notícias da aba "'+(NTABS.find(t=>t[0]===NEWS.tab)||[])[1]+'"? Não dá para desfazer.');
$('ndelall').onclick=()=>{if(prompt('Isto apaga TODAS as notícias capturadas, em todas as abas. Digite EXCLUIR para confirmar:')==='EXCLUIR')nbulkDel({all:true},'Última confirmação: apagar tudo?')};
const nview=()=>{let l=NEWS.items.slice();const q=($('nq').value||'').toLowerCase().trim();
 if(q)l=l.filter(i=>((i.ai&&(i.ai.headline+' '+i.ai.subtitle+' '+i.ai.cardCategory))+' '+i.handle+' '+i.text).toLowerCase().includes(q));
 const so=$('nsort').value;if(so==='viral')l.sort((a,b)=>(b.score||0)-(a.score||0));else if(so==='old')l.sort((a,b)=>(a.postedAt||0)-(b.postedAt||0));
 return l};
function renderItems(){
 const box=$('nlist');box.innerHTML='';const l=nview();selUpdate();renderTabs();
 if(!l.length){box.innerHTML='<div class="nempty">'+(NEWS.items.length?'Nenhuma notícia com essa busca.':'Nada aqui ainda.')+'</div>';return}
 for(const it of l)box.appendChild(itemCard(it))}
$('nq').addEventListener('input',()=>renderItems());$('nsort').onchange=()=>renderItems();
$('napprsel').onclick=async()=>{const ids=[...NEWS.sel].filter(id=>{const i=NEWS.items.find(x=>x.id===id);return i&&i.status==='pendente'&&i.ai&&i.ai.headline});
 if(!ids.length)return;$('napprsel').disabled=true;let ok=0;for(const id of ids){try{await nJ('/api/news/items/'+id+'/approve','POST');ok++}catch(e){}}
 NEWS.sel.clear();nmsg(ok+' notícia(s) aprovada(s).');await newsLoadItems(true);newsLoadState()};
async function nsave(id,k,v){try{const r=await nJ('/api/news/items/'+id,'PATCH',{[k]:v});const i=NEWS.items.findIndex(x=>x.id===id);if(i>=0)NEWS.items[i]=r}catch(e){nmsg(e.message,true)}}
async function nact(id,act,msg){try{await nJ('/api/news/items/'+id+'/'+act,'POST');await newsLoadItems(true);newsLoadState()}catch(e){alert(e.message)}}
const wcount=t=>String(t||'').replace(/\*\*/g,'').trim().split(/\s+/).filter(Boolean).length;
function itemCard(it){
 const d=document.createElement('div');d.className='ncard'+(NEWS.sel.has(it.id)?' sel':'');
 const a=it.ai||{},m=it.metrics||{},tags=[];
 const T=(t,c)=>tags.push('<span class="ntag '+(c||'')+'">'+esc(t)+'</span>');
 if(it.stage==='processando')T(it.stageMsg||'Processando…');
 if(it.stage==='erro')T('Erro na IA: '+(it.aiError||'sem manchete'),'e');
 if(a.needsCheck)T('Checar: '+(a.needsCheckReason||'verifique a fonte'),'w');
 if(a.isNews===false)T('Não parece notícia','w');
 if(a.confidence==='baixa')T('Confiança baixa','w');
 if(it.dup)T('Possível duplicata','w');
 if(it.reviewNote)T('Revisar: '+it.reviewNote,'w');
 if(it.mediaError)T('Mídia: '+it.mediaError,'e');
 if(it.job)T('Publicação: '+it.job.status,it.job.status==='concluído'?'g':it.job.status==='erro'?'e':'');
 const ms=(it.media||[]);const url=i=>'/api/news/items/'+it.id+'/media/'+i+'?v='+(ms[i].size||0);
 const tile=i=>ms[i].type==='photo'?'<img loading="lazy" alt="" src="'+url(i)+'">':'<video muted preload="metadata" src="'+url(i)+'#t=0.1"></video>';
 const shown=ms.slice(0,2);
 const stBadge=it.status==='aprovada'?'<span class="ntag g">Aprovada</span>':it.status==='rejeitada'?'<span class="ntag e">Rejeitada</span>':'<span class="ntag">Pendente</span>';
 const vid=ms.some(x=>x.type!=='photo')?'<span class="ntag w">▶ vídeo</span>':'';
 const thumb='<div class="nthumb'+(shown.length>1?' two':'')+'">'+(shown.length?shown.map((x,i)=>tile(i)).join(''):'<div class="nodo">sem mídia</div>')+'<div class="bd">'+stBadge+vid+'</div><label class="ck"><input type="checkbox" data-sel="'+it.id+'"'+(NEWS.sel.has(it.id)?' checked':'')+'></label>'+(ms.length>2?'<span class="more">+'+(ms.length-2)+'</span>':'')+'</div>';
 const cats=(NEWS.st&&NEWS.st.settings.categories)||[];
 const opts=[...new Set([...(a.category?[a.category]:[]),...cats])].map(c=>'<option'+(c===a.category?' selected':'')+'>'+esc(c)+'</option>').join('');
 const hl=a.headline?esc(a.headline).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>'):'<i style="color:var(--mut)">sem manchete ainda</i>';
 d.innerHTML=thumb+'<div class="nbody2">'+
  (a.cardCategory||a.category?'<span class="ncat">'+esc(a.cardCategory||a.category)+'</span>':'')+
  '<h3 class="nhl">'+hl+'</h3>'+(a.subtitle?'<div class="nsub">'+esc(a.subtitle)+'</div>':'')+
  '<div class="nmeta"><span><b>'+esc(it.srcLabel||'@'+it.handle)+'</b></span><span>'+ago(it.postedAt)+'</span>'+(it.srcKind==='link'?'':'<span>♥ '+(m.likes||0)+'</span><span>↻ '+(m.reposts||0)+'</span><span>💬 '+(m.replies||0)+'</span>')+(it.url?'<a href="'+esc(it.url)+'" target="_blank" rel="noopener" style="color:inherit">original ↗</a>':'')+'</div>'+
  (tags.length?'<div class="ntags">'+tags.join('')+'</div>':'')+
  '<div class="nbtns"></div>'+
  '<div class="nedit" hidden>'+
   '<details><summary>Texto original</summary><p style="white-space:pre-wrap;font-size:13px">'+esc(it.text)+'</p></details>'+
   '<div><label>Manchete <span class="nwc" data-wc></span></label><input type="text" data-k="headline" value="'+esc(a.headline||'')+'" maxlength="200"></div>'+
   ((a.altHeadlines||[]).length?'<div class="nalt">'+a.altHeadlines.map((h,i)=>'<button type="button" class="sec" data-alt="'+i+'">'+esc(h)+'</button>').join('')+'</div>':'')+
   '<div><label>Categoria do card (frase do topo)</label><input type="text" data-k="cardCategory" value="'+esc(a.cardCategory||a.category||'')+'" maxlength="32"></div>'+
   '<div><label>Subtítulo</label><input type="text" data-k="subtitle" value="'+esc(a.subtitle||'')+'" maxlength="220"></div>'+
   '<div><label>Categoria (filtro)</label><select data-k="category">'+opts+'</select></div>'+
   '<div><label>Resumo</label><textarea data-k="summary" style="min-height:70px">'+esc(a.summary||'')+'</textarea></div>'+
   '<div><label>Legenda para as redes</label><textarea data-k="caption" style="min-height:80px">'+esc(a.caption||'')+'</textarea></div>'+
   '<div class="nbtns ex"></div></div></div>';
 const wc=d.querySelector('[data-wc]'),hi=d.querySelector('[data-k=headline]');
 const upW=()=>{const n=wcount(hi.value);wc.textContent=n+' palavras (ideal 7 a 16)';wc.className='nwc'+(n<7||n>18?' bad':'')};upW();hi.addEventListener('input',upW);
 d.querySelectorAll('[data-k]').forEach(e=>e.addEventListener('change',()=>nsave(it.id,e.dataset.k,e.value)));
 d.querySelector('[data-sel]').onchange=e=>{e.target.checked?NEWS.sel.add(it.id):NEWS.sel.delete(it.id);d.classList.toggle('sel',e.target.checked);selUpdate()};
 d.querySelectorAll('[data-alt]').forEach(b=>b.onclick=()=>{const v=a.altHeadlines[Number(b.dataset.alt)];hi.value=v;upW();nsave(it.id,'headline',v)});
 const bar=d.querySelector('.nbtns:not(.ex)'),ex=d.querySelector('.nbtns.ex'),ed=d.querySelector('.nedit');
 const btn=(bx,t,sec,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=t;if(sec)b.className='sec';b.onclick=fn;bx.appendChild(b)};
 if(it.status==='pendente'){btn(bar,'Aprovar',0,()=>nact(it.id,'approve'));btn(bar,'Rejeitar',1,()=>nact(it.id,'reject'))}
 else if(it.status==='aprovada')btn(bar,'Abrir no gerador',0,()=>newsOpen(it.id));
 else btn(bar,'Restaurar',0,()=>nact(it.id,'reopen'));
 btn(bar,'Editar',1,()=>{ed.hidden=!ed.hidden});
 if(it.status==='pendente')btn(bar,'Gerador',1,()=>newsOpen(it.id));
 if(it.status==='aprovada')btn(ex,'Voltar para pendente',1,()=>nact(it.id,'reopen'));
 if(it.stage==='processando')btn(ex,'Destravar e reprocessar',0,()=>nact(it.id,'reprocess'));
 if(it.status!=='rejeitada'&&it.stage!=='processando')btn(ex,'Reescrever com IA',1,()=>{if(confirm('Reescrever de novo? As suas edições nesta notícia serão substituídas.'))nact(it.id,'reprocess')});
 if(!ms.length&&it.stage!=='processando')btn(bar,'Buscar mídia',0,async function(){this.disabled=true;this.textContent='Buscando…';try{await nJ('/api/news/items/'+it.id+'/refetch','POST')}catch(e){alert(e.message)}newsLoadItems(true)});
 if(ms.some(x=>x.type==='photo'))btn(ex,'✨ Melhorar fotos',1,()=>newsUp(it));
 btn(ex,'Excluir',1,async()=>{if(confirm('Excluir esta notícia e a mídia baixada?')){await nJ('/api/news/items/'+it.id,'DELETE');newsLoadItems(true);newsLoadState()}});
 return d}
// leva a notícia (texto + mídia) para o gerador de cards
// escolhe as melhores mídias: 1 vídeo (+1 foto) ou as 2 maiores fotos, lado a lado
function pickMedia(it){
 const ms=(it.media||[]).map((m,i)=>({m,i,a:(m.width||1000)*(m.height||1000)}));
 const vids=ms.filter(x=>x.m.type!=='photo'),ph=ms.filter(x=>x.m.type==='photo').sort((a,b)=>b.a-a.a);
 let sel=[];if(vids.length){sel=[vids[0]];if(ph.length)sel.push(ph[0])}else sel=ph.slice(0,2);
 if(!sel.length)sel=ms.slice(0,1);
 return sel.sort((a,b)=>a.i-b.i).map(x=>x.i)}
async function newsOpen(id){
 const it=NEWS.items.find(x=>x.id===id);if(!it)return;const a=it.ai||{};
 $('ttl').value=a.headline||'';$('cat').value=a.cardCategory||a.category||'';
 
 $('pcap').value=a.caption||'';P.title=(a.headline||'').slice(0,100);renderNets();
 P.inboxId=id;
 show('cards');st('Carregando a mídia da notícia…');
 try{
  const all=it.media||[],idx=pickMedia(it);
  if(['m1','m2'].includes($('mdl').value)||true){$('lay').value=idx.length>=2?'side':'one';$('lay').dispatchEvent(new Event('change'))}
  for(let k=0;k<idx.length;k++){const i=idx[k];const r=await fetch('/api/news/items/'+id+'/media/'+i+'?v='+(all[i].size||0));if(!r.ok)continue;const bl=await r.blob();load(k,new File([bl],'noticia-'+i+'.'+(all[i].mime.split('/')[1]||'bin'),{type:all[i].mime}))}
  render();
  st(it.status==='aprovada'?'Notícia carregada. Monte o card, exporte e publique.':'Notícia carregada. Ela ainda está PENDENTE: aprove na aba Notícias antes de publicar.')
 }catch(e){render();st('Textos carregados, mas a mídia falhou: '+e.message)}
}
async function pubInbox(){
 const b=$('pinbox');if(!P.inboxId){b.hidden=true;return}
 b.hidden=false;b.innerHTML='Carregando notícia ligada…';
 try{const it=await PJ('/api/news/items/'+P.inboxId);const ok=it.status==='aprovada';
  b.innerHTML='<div><b>Notícia ligada:</b> '+esc((it.ai&&it.ai.headline)||it.id)+' · <b style="color:'+(ok?'#FFB547':'#FF2E88')+'">'+(ok?'aprovada':'ainda NÃO aprovada, a publicação será recusada')+'</b></div>';
  const x=document.createElement('button');x.type='button';x.className='sec';x.textContent='Desvincular';x.onclick=()=>{P.inboxId=null;pubInbox()};b.appendChild(x)}
 catch(e){b.innerHTML='A notícia ligada não existe mais. ';const x=document.createElement('button');x.type='button';x.className='sec';x.textContent='Desvincular';x.onclick=()=>{P.inboxId=null;pubInbox()};b.appendChild(x)}}
function newsEnter(){renderTabs();newsLoadState();newsLoadItems(true);clearTimeout(NEWS.poll);const tick=()=>{if($('v-news').hidden)return;newsLoadItems(false);newsLoadState();NEWS.poll=setTimeout(tick,10000)};NEWS.poll=setTimeout(tick,10000)}
setInterval(async()=>{try{NEWS.st=Object.assign(NEWS.st||{},{counts:(await PJ('/api/news/state')).counts});nbadge()}catch{}},45000);
setTimeout(async()=>{try{const s=await PJ('/api/news/state');NEWS.st=s;nbadge()}catch{}},1500);
setFmt();render();

$('nsave').onclick=async()=>{try{const r=await PJ('/api/users/backup');try{await navigator.clipboard.writeText(r.backup);nmsg('Cópia das fontes e contas copiada. No Railway, cole em Variables › USERS_BACKUP e salve (só precisa refazer quando mudar a lista).')}catch(e){prompt('Copie e cole em USERS_BACKUP:',r.backup)}}catch(e){nmsg('Só o administrador salva a cópia: '+e.message,true)}};
