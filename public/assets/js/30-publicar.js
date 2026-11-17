/* ---------- Publicar (precisa do servidor Node) ---------- */
const P={bl:null,name:'',type:'',isVideo:false,st:null,busy:false,poll:null,url:null};
const pst=t=>{$('pst').textContent=t};
const PJ=async(u,o)=>{const r=await fetch(u,o);const t=await r.text();let j;try{j=JSON.parse(t)}catch{throw new Error('Servidor de publicação não encontrado. Esta tela só funciona quando o gerador roda no seu servidor.')}if(r.status===401&&j.login){location.href='/login';throw new Error('Sessão expirada.')}if(!r.ok)throw new Error(j.error||('Erro '+r.status));return j};
const PROV={instagram:'Instagram',tiktok:'TikTok',youtube:'YouTube',facebook:'Facebook',twitter:'X (Twitter)',linkedin:'LinkedIn',pinterest:'Pinterest',threads:'Threads',bluesky:'Bluesky',google:'Google Meu Negócio',telegram:'Telegram',mastodon:'Mastodon',wordpress:'WordPress'};
const provN=p=>PROV[p]||(p?p.charAt(0).toUpperCase()+p.slice(1):'Rede');
const SEL={};
async function pubStatus(){
 try{P.st=await PJ('/api/publer');$('psrv').textContent=P.st.mock?'MODO SIMULAÇÃO: nada é publicado de verdade.':''}
 catch(e){P.st=null;$('psrv').textContent=e.message}
 renderConn();renderNets()}
function renderConn(){
 const w=$('pconn'),st=P.st;w.innerHTML='';
 if(st&&st.connected){
  w.innerHTML='<div class="pacc"><b>Conectada</b> · espaço: '+esc(st.ws||'—')+' · '+(st.accounts||[]).length+' conta(s)'+(st.env?' (chave definida no servidor)':'')+'</div>';
  if(st.mock)return;
  const r=document.createElement('button');r.type='button';r.className='sec';r.textContent='Atualizar contas';r.onclick=async()=>{r.disabled=true;try{const x=await PJ('/api/publer/refresh',{method:'POST'});if(x.choose)chooseWs(x.choose);else pubStatus()}catch(e){$('psrv').textContent='Erro: '+e.message}r.disabled=false};w.appendChild(r);
  if(!st.env){const d=document.createElement('button');d.type='button';d.className='sec';d.textContent='Desconectar';d.onclick=async()=>{try{await PJ('/api/publer/disconnect',{method:'POST'})}catch(e){}pubStatus()};w.appendChild(d)}
  return}
 w.innerHTML='<div class="hint" style="margin:0 0 6px">Na Publer, crie uma chave de API (Configurações &gt; API) com acesso a espaços de trabalho, contas, posts e mídia, e cole abaixo. As redes sociais são conectadas dentro da própria Publer.</div><input type="password" id="pkey" placeholder="Chave de API da Publer" style="width:100%;margin-bottom:6px" autocomplete="off"><input type="text" id="pws" placeholder="ID do espaço de trabalho (opcional)" style="width:100%;margin-bottom:6px"><button type="button" id="pcon">Conectar</button><div id="pwsl"></div>';
 w.querySelector('#pcon').onclick=()=>pubConnect(w.querySelector('#pkey').value,w.querySelector('#pws').value)}
async function pubConnect(key,ws){
 const m=$('psrv');m.textContent='Conectando…';
 try{const r=await PJ('/api/publer/connect',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:key.trim(),workspaceId:(ws||'').trim()})});
  if(r.choose){P.key=key.trim();m.textContent='';chooseWs(r.choose);return}
  m.textContent='';pubStatus()}
 catch(e){m.textContent='Erro: '+e.message}}
function chooseWs(list){
 const w=$('pconn');const box=document.createElement('div');box.innerHTML='<div class="hint">Escolha o espaço de trabalho:</div>';
 list.forEach(x=>{const b=document.createElement('button');b.type='button';b.className='sec';b.textContent=x.name||x.id;b.onclick=()=>pubConnect(P.key||'',x.id);box.appendChild(b)});
 w.appendChild(box)}
function netOpts(a){
 const v=P.isVideo,has=!!P.bl,p=a.provider,id=a.id;
 if(p==='instagram')return '<div class="f"><div><label>Tipo</label><select data-k="kind">'+(v?'<option value="reel">Reel</option><option value="story">Story</option>':'<option value="feed">Post no feed</option><option value="story">Story</option>')+'</select></div></div>';
 if(p==='tiktok')return '<div class="f"><div><label>Quem pode ver</label><select data-k="privacy"><option value="SELF_ONLY">Só eu</option><option value="MUTUAL_FOLLOW_FRIENDS">Amigos</option><option value="FOLLOWER_OF_CREATOR">Seguidores</option><option value="PUBLIC_TO_EVERYONE">Todos</option></select></div></div><div class="f"><label class="ck"><input type="checkbox" data-k="noComment"> Desativar comentários</label><label class="ck"><input type="checkbox" data-k="noDuet"> Desativar dueto</label><label class="ck"><input type="checkbox" data-k="noStitch"> Desativar stitch</label><label class="ck"><input type="checkbox" data-k="brandOwn"> Promove minha marca</label><label class="ck"><input type="checkbox" data-k="brandPaid"> Parceria paga</label></div>';
 if(p==='youtube')return '<div class="f"><div><label>Título (até 100)</label><input type="text" data-k="title" maxlength="100" value="'+esc(P.title||'')+'"></div><div><label>Visibilidade</label><select data-k="privacy"><option value="private">Privado</option><option value="unlisted">Não listado</option><option value="public">Público</option></select></div></div><div><label>Descrição (se vazio, usa a legenda)</label><textarea data-k="description" style="min-height:60px"></textarea></div><div class="f"><label class="ck"><input type="checkbox" data-k="short"> É um Short</label></div>';
 return ''}
function renderNets(){
 const box=$('pnets'),accs=(P.st&&P.st.accounts)||[],v=P.isVideo,has=!!P.bl;
 // guarda o que já estava marcado/preenchido
 box.querySelectorAll('.pnet').forEach(d=>{const id=d.dataset.id;SEL[id]={on:d.querySelector('.pck').checked,o:{}};d.querySelectorAll('[data-k]').forEach(e=>{SEL[id].o[e.dataset.k]=e.type==='checkbox'?e.checked:e.value})});
 box.innerHTML='';$('pnone').hidden=accs.length>0;
 if(P.st&&P.st.connected&&!accs.length){$('pnone').hidden=false;$('pnone').textContent='Nenhuma conta encontrada. Conecte redes na Publer e clique em "Atualizar contas".'}
 for(const a of accs){
  const off=a.provider==='youtube'&&has&&!v,d=document.createElement('div');d.className='pnet'+(off?' off':'');d.dataset.id=a.id;
  d.innerHTML='<label class="h"><input type="checkbox" class="pck"'+(off?' disabled':'')+'> '+esc(provN(a.provider))+' · '+esc(a.name||a.id)+(off?' <span class="hint" style="font-weight:400">(só vídeo)</span>':'')+'</label>'+netOpts(a);
  box.appendChild(d);
  const s=SEL[a.id];if(s){d.querySelector('.pck').checked=s.on&&!off;d.querySelectorAll('[data-k]').forEach(e=>{const val=s.o[e.dataset.k];if(val===undefined||(e.dataset.k==='title'&&!val))return;if(e.type==='checkbox')e.checked=val;else if(e.tagName!=='SELECT'||[...e.options].some(o=>o.value===val))e.value=val})}}}
function pubSetMedia(bl,name){
 P.bl=bl;P.name=name;P.type=(bl.type||'').split(';')[0];P.isVideo=P.type.startsWith('video/');
 if(P.url)URL.revokeObjectURL(P.url);P.url=URL.createObjectURL(bl);
 $('pprev').innerHTML=P.isVideo?'<video controls playsinline></video>':'<img alt="">';$('pprev').firstChild.src=P.url;
 $('pinfo').textContent=P.type+' · '+(bl.size/1048576).toFixed(1)+' MB';
 if(!$('pcap').value)$('pcap').value=curly(($('ttl').value||'').replace(/\*\*/g,''));
 P.title=curly(($('ttl').value||'').replace(/\*\*/g,'').replace(/\n/g,' ')).slice(0,100);
 renderNets()}
$('pfile').addEventListener('change',e=>{const f=e.target.files[0];if(f)pubSetMedia(f,f.name)});
$('pcapfill').onclick=()=>{$('pcap').value=curly(($('ttl').value||'').replace(/\*\*/g,''))};
const goPub=()=>{const bx=boxes(),anyVid=S.some((s,n)=>s.video&&bx[n]);PUBGO=true;(anyVid?exportVideo:exportImage)()};
$('pubgo').onclick=$('pub2').onclick=goPub;
function upl(bl,name){return new Promise((ok,bad)=>{const x=new XMLHttpRequest();x.open('PUT','/api/upload?name='+encodeURIComponent(name));
 x.setRequestHeader('Content-Type',(bl.type||'').split(';')[0]||'application/octet-stream');
 x.upload.onprogress=e=>{if(e.lengthComputable){$('pbi').style.width=(e.loaded/e.total*100)+'%';pst('Enviando para o servidor… '+Math.round(e.loaded/e.total*100)+'%')}};
 x.onload=()=>{let j;try{j=JSON.parse(x.responseText)}catch{return bad(new Error('Falha no envio ('+x.status+')'))}x.status<300?ok(j):bad(new Error(j.error||'Falha no envio'))};
 x.onerror=()=>bad(new Error('Falha de rede no envio.'));x.send(bl)})}
async function pubGo(auto){
 if(P.busy)return false;P.lastErr='';
 try{
  if(!P.bl)throw new Error('Escolha ou exporte uma mídia primeiro.');
  const nets={},cap=$('pcap').value.trim();
  if(auto&&auto.nets)Object.assign(nets,auto.nets);else document.querySelectorAll('#pnets .pnet').forEach(d=>{if(!d.querySelector('.pck').checked)return;const o={};d.querySelectorAll('[data-k]').forEach(e=>{o[e.dataset.k]=e.type==='checkbox'?e.checked:e.value});if(o.description!==undefined&&!o.description.trim())o.description=cap;nets[d.dataset.id]=o});
  if(!Object.keys(nets).length)throw new Error('Marque pelo menos uma rede.');
  let when=null;if(!auto&&$('pw-sch').checked){when=new Date($('pw-dt').value).getTime();if(!when||when<Date.now()+60000)throw new Error('Escolha uma data e hora no futuro para agendar.')}
  P.busy=true;$('pgo').disabled=true;$('pbi').style.width='0';
  const up=await upl(P.bl,P.name);
  if(up.warn)pst(up.warn);
  await PJ('/api/publish',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mediaId:up.mediaId,caption:cap,networks:nets,when,inboxId:P.inboxId||undefined})});
  pst(when?'Agendado na Publer. Ela publica no horário, mesmo com esta página fechada.':'Enviado. Acompanhe o andamento no histórico abaixo.');
  $('pbi').style.width='100%';pubJobs();return true;
 }catch(e){P.lastErr=e.message;pst('Erro: '+e.message);$('pbi').style.width='0';return false}
 finally{P.busy=false;$('pgo').disabled=false}}
$('pgo').onclick=()=>pubGo();
const fmtDT=t=>new Date(t).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'});
async function pubJobs(){
 let list=[];try{list=await PJ('/api/jobs')}catch{return}
 const box=$('pjobs');box.innerHTML=list.length?'':'<div class="hint">Nada publicado ainda.</div>';
 for(const j of list){
  const d=document.createElement('div');d.className='pjob';
  const lines=Object.entries(j.results).map(([n,r])=>'<div>'+esc((j.networks&&j.networks[n]&&j.networks[n].label)||n)+': <b>'+esc(r.status)+'</b> · '+esc(r.msg||'')+(r.url?' · <a href="'+esc(r.url)+'" target="_blank" rel="noopener">abrir</a>':'')+'</div>').join('');
  d.innerHTML='<div class="r"><span>'+(j.when?'Agendado para '+fmtDT(j.when):'Criado em '+fmtDT(j.createdAt))+' · '+esc(j.media.ext.toUpperCase())+'</span><span class="tag '+esc(j.status)+'">'+esc(j.status)+'</span></div>'+lines;
  const bar=document.createElement('div');bar.className='r';
  if(['erro','parcial'].includes(j.status)){const b=document.createElement('button');b.type='button';b.textContent='Tentar de novo';b.onclick=async()=>{try{await PJ('/api/jobs/'+j.id+'/retry',{method:'POST'})}catch(e){pst('Erro: '+e.message)}pubJobs()};bar.appendChild(b)}
  if(j.status!=='executando'){const b=document.createElement('button');b.type='button';b.className='sec';b.textContent='Remover';b.onclick=async()=>{try{await PJ('/api/jobs/'+j.id,{method:'DELETE'})}catch(e){pst('Erro: '+e.message)}pubJobs()};bar.appendChild(b)}
  if(bar.children.length)d.appendChild(bar);box.appendChild(d)}
 clearTimeout(P.poll);if(!$('v-pub').hidden)P.poll=setTimeout(pubJobs,list.some(j=>['executando','fila','agendado'].includes(j.status))?3000:15000)}
function pubEnter(){pubStatus();pubJobs();pubInbox()}

