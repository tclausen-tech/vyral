/* ---------- Piloto automático ---------- */
const AP={on:false,busy:false,since:0,t:null,sel:[],fail:new Map(),sent:[],log:[],ok:0,ko:0,ka:null,wl:null};
const apLS=(k,v)=>{try{if(v===undefined)return JSON.parse(localStorage.getItem('ap_'+k));localStorage.setItem('ap_'+k,JSON.stringify(v))}catch{return null}};
const apSay=t=>{AP.log.unshift(new Date().toLocaleTimeString('pt-BR')+' · '+t);AP.log=AP.log.slice(0,10);$('alog').innerHTML=AP.log.map(esc).join('<br>')};
const apStat=t=>{$('astat').textContent=t};
const apCount=()=>{$('acnt').textContent='Publicadas nesta sessão: '+AP.ok+' · Puladas por erro: '+AP.fail.size};
// mantém a aba "acordada" (navegador reduz a velocidade de abas em segundo plano)
async function apKeep(on){
 try{
  if(on){const c=nfCtx();if(c&&!AP.ka){const o=c.createOscillator(),g=c.createGain();g.gain.value=0.00001;o.frequency.value=30;o.connect(g);g.connect(c.destination);o.start();AP.ka=o}
   if(navigator.wakeLock&&!AP.wl)AP.wl=await navigator.wakeLock.request('screen').catch(()=>null)}
  else{if(AP.ka){AP.ka.stop();AP.ka=null}if(AP.wl){AP.wl.release().catch(()=>{});AP.wl=null}}
 }catch{}}
document.addEventListener('visibilitychange',()=>{if(AP.on){if(!document.hidden){apKeep(true);apTick()}}});
async function apSetup(){
 const m=$('amdl');if(!m.options.length){[...$('mdl').options].forEach(o=>{const x=document.createElement('option');x.value=o.value;x.textContent=o.textContent;m.appendChild(x)})}
 const sm=apLS('mdl');m.value=sm&&[...m.options].some(o=>o.value===sm)?sm:$('mdl').value;
 const mx=apLS('max2');$('amax').value=mx==null?0:mx;$('atk').checked=!!apLS('tk');$('avis').checked=apLS('vis')!==false;AP.sel=apLS('sel')||[];
 try{P.st=await PJ('/api/publer')}catch{}
 try{const ns=await PJ('/api/news/state');$('aauto').checked=!!(ns.settings&&ns.settings.autoApprove)}catch{}
 const box=$('aaccs'),accs=(P.st&&P.st.accounts)||[];
 if(!accs.length){box.textContent='Conecte a Publer na aba Publicar para escolher as contas.';return}
 box.innerHTML='<label>Contas onde publicar</label>';
 accs.forEach(a=>{const l=document.createElement('label');l.className='ck';l.innerHTML='<input type="checkbox" value="'+esc(a.id)+'"'+(AP.sel.includes(a.id)?' checked':'')+'> '+esc(provN(a.provider))+' · '+esc(a.name||a.id);l.firstChild.onchange=()=>{AP.sel=[...box.querySelectorAll('input:checked')].map(i=>i.value);apLS('sel',AP.sel)};box.appendChild(l)})}
$('amdl').onchange=()=>apLS('mdl',$('amdl').value);$('amax').onchange=()=>apLS('max2',$('amax').value);$('aauto').onchange=async()=>{try{await nJ('/api/news/settings','PUT',{autoApprove:$('aauto').checked})}catch(e){apSay('Não consegui salvar: '+e.message)}};
$('atk').onchange=()=>apLS('tk',$('atk').checked);$('avis').onchange=()=>apLS('vis',$('avis').checked);
function apNets(isVideo,headline){
 const accs=(P.st&&P.st.accounts)||[],nets={};
 for(const id of AP.sel){const a=accs.find(x=>x.id===id);if(!a)continue;const p=a.provider;
  if(p==='instagram')nets[id]={kind:isVideo?'reel':'feed'};
  else if(p==='tiktok')nets[id]={privacy:$('atk').checked?'PUBLIC_TO_EVERYONE':'SELF_ONLY'};
  else if(p==='youtube'){if(isVideo)nets[id]={title:(headline||'Vídeo').replace(/\*\*/g,'').slice(0,100),privacy:'public',short:true}}
  else nets[id]={}}
 return nets}
const apWait=async(fn,ms)=>{const t0=Date.now();while(Date.now()-t0<ms){if(fn())return true;await new Promise(r=>setTimeout(r,500))}return false};
const apSleep=ms=>new Promise(r=>setTimeout(r,ms));
async function apUpscale(it){
 return it;   // desativado de propósito: o piloto automático não gasta créditos do Firefly
 if(!UP.on)return it;let ch=false;
 for(let i=0;i<(it.media||[]).length;i++){const m=it.media[i];
  if(m.type!=='photo'||m.hd||(m.width&&Math.min(m.width,m.height||m.width)>=1000))continue;
  try{apStat('Melhorando foto '+(i+1)+'…');const {id}=await nJ('/api/upscale','POST',{newsId:it.id,index:i,scale:2,flavor:'photo'});await upWait(id,()=>{});await nJ('/api/upscale/'+id+'/apply','POST',{newsId:it.id,index:i});ch=true}catch(e){apSay('Foto sem upscale: '+e.message)}}
 return ch?await PJ('/api/news/items/'+it.id):it}
const SMALLW=new Set('de da do das dos a o as os e em no na nos nas com para por que ao aos um uma pra pro'.split(' '));
function apTitle(h){
 const EMO=/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu;
 if(/\*\*[^*]+\*\*/.test(h||''))return String(h).replace(EMO,'').replace(/\s+/g,' ').trim().replace(/[.\s]+$/,'');
 let t=String(h||'').replace(/\*\*/g,'').replace(EMO,'').replace(/\s+/g,' ').trim().replace(/[.\s]+$/,'');
 const w=t.split(' ');if(w.length<4)return '**'+t+'**';
 const k=t.indexOf(':');if(k>8&&k<t.length*0.6)return '**'+t.slice(0,k)+'**'+t.slice(k);
 let n=Math.max(2,Math.min(4,Math.round(w.length*0.25)));
 while(n<w.length-2&&SMALLW.has(w[n-1].toLowerCase()))n++;
 return '**'+w.slice(0,n).join(' ')+'** '+w.slice(n).join(' ')}
// zera tudo o que o card engine pode ter deixado "ocupado"
function apReset(){try{busy=false;EXP.on=false;setBtns(false)}catch{}PUBGO=false;P.busy=false;try{$('pgo').disabled=false}catch{}}
// IA olha as fotos: (1) devolve para revisão se estiver muito poluída; (2) guarda quanto cortar do rodapé (assinatura de outra página)
async function apVision(it){
 if(!$('avis').checked||it.reviewOk)return it;   // já revisada e aprovada por você: não pergunta de novo
 let v;try{v=await nJ('/api/news/items/'+it.id+'/vision','POST',{})}catch{return it}
 const used=pickMedia(v),bad=used.map(i=>(v.vision||{})[i]).find(x=>x&&x.polluted);
 if(bad){
  const note='Imagem muito poluída'+(bad.reason?' ('+bad.reason.replace(/[.\s]+$/,'')+')':'')+'. Ajuste a mão e aprove de novo.';
  try{await nJ('/api/news/items/'+it.id+'/review','POST',{note})}catch{}
  const e=new Error(note);e.review=true;throw e}
 return v}
// corta de baixo a assinatura de outra marca e recoloca a foto no card
async function apCrop(it){
 if(!$('avis').checked)return 0;let n=0;const idx=pickMedia(it);
 for(let k=0;k<idx.length;k++){const i=idx[k],v=(it.vision||{})[i];
  if(!v||!v.watermark||!(v.cropBottom>0)||!(S[k]&&S[k].el)||S[k].video)continue;
  try{const r=await fetch('/api/news/items/'+it.id+'/media/'+i+'?v='+((it.media[i]||{}).size||0));if(!r.ok)continue;
   const im=await createImageBitmap(await r.blob()),h=Math.round(im.height*(1-v.cropBottom/100)),c=document.createElement('canvas');
   c.width=im.width;c.height=h;c.getContext('2d').drawImage(im,0,0,im.width,h,0,0,im.width,h);
   const out=await new Promise(res=>c.toBlob(res,'image/jpeg',.93));load(k,new File([out],'sem-assinatura-'+i+'.jpg',{type:'image/jpeg'}));n++}catch{}}
 return n}
async function apOne(it){
 const name=(it.ai.headline||'').replace(/\*\*/g,'').slice(0,60),pick=$('amdl').value;
 apStat('Montando: '+name);
 // (o piloto NÃO usa o melhorador (Adobe Firefly): melhorar foto só no botão manual)
 it=await apVision(it);
 NEWS.items=[it];
 // o modelo escolhido no painel do piloto é SEMPRE o usado
 $('mdl').value=pick;$('mdl').dispatchEvent(new Event('change'));
 $('fit').value='cover';$('fit').dispatchEvent(new Event('change'));
 [0,1,2].forEach(n=>{if(S[n].el&&S[n].video)S[n].el.pause();S[n]={el:null,video:false};$('f'+n).value='';$('z'+n).value=100;$('x'+n).value=50;$('y'+n).value=50});
 await newsOpen(it.id);
 if(await apCrop(it))apSay('Assinatura de outra página cortada do rodapé da foto.');
 if($('mdl').value!==pick){$('mdl').value=pick;$('mdl').dispatchEvent(new Event('change'))}
 await apSleep(2500);
 $('ttl').value=apTitle(it.ai.headline);$('cat').value=it.ai.cardCategory||it.ai.category||'';$('ttl').dispatchEvent(new Event('input'));
 render();await apSleep(800);
 const bx0=boxes();[0,1,2].forEach(n=>{if(bx0[n]&&S[n]&&S[n].el&&!S[n].video)try{zFit(n,'fill')}catch{}});
 render();await apSleep(1200);
 if($('card').dataset.m!==pick)throw new Error('o modelo do card não ficou como o escolhido');
 if(!S.some((s,n)=>bx0[n]&&s.el))throw new Error('a mídia não carregou no card');
 const anyVid=S.some((s,n)=>bx0[n]&&s.video);
 P.bl=null;PUBGO=true;(anyVid?exportVideo:exportImage)();
 if(!await apWait(()=>P.bl||/^Erro|Não foi possível/.test($('st').textContent),anyVid?15*60e3:90e3)||!P.bl)throw new Error('não consegui exportar o card ('+$('st').textContent+')');
 try{P.st=await PJ('/api/publer')}catch{}
 const nets=apNets(P.isVideo,it.ai.headline);if(!Object.keys(nets).length)throw new Error('nenhuma das contas escolhidas aceita este tipo de mídia');
 apStat('Publicando: '+name);
 P.inboxId=it.id;
 const ok=await pubGo({nets});if(!ok)throw new Error(P.lastErr||'falha ao publicar');
 return name}
async function apTick(){
 if(!AP.on)return;
 if(AP.busy){ // trava de segurança: se algo ficou preso por muito tempo, solta
  if(Date.now()-AP.since>(AP.vid?20:6)*60e3){apSay('Uma etapa travou; liberando e seguindo para a próxima.');apReset();AP.busy=false}
  return}
 const max=Math.max(0,Number($('amax').value)||0);AP.sent=AP.sent.filter(t=>Date.now()-t<3600e3);   // 0 = sem limite
 if(max>0&&AP.sent.length>=max){const w=Math.ceil((AP.sent[0]+3600e3-Date.now())/60000);apStat('Limite de '+max+'/hora atingido. Volta a postar em ~'+w+' min.');return}
 if(AP.sent.length&&Date.now()-AP.sent[AP.sent.length-1]<15e3){apStat('Ligado. Próximo post em instantes (15 s entre posts)…');return}
 try{const js=await PJ('/api/jobs');if(js.filter(j=>['executando','fila'].includes(j.status)).length>AP.sel.length){apStat('Ligado. A Publer só aceita 1 post por minuto em cada conta; aguardando liberar…');return}}catch{}
 if(!AP.sel.length){apStat('Escolha pelo menos uma conta.');return}
 let list;try{list=await PJ('/api/news/items?tab=aprovadas&limit=200')}catch(e){apStat('Sem conexão com o servidor; tentando de novo…');return}
 const cand=list.slice().reverse().filter(i=>!i.job&&i.stage!=='processando'&&i.ai&&i.ai.headline&&!AP.fail.has(i.id));
 const semMidia=cand.filter(i=>!(i.media||[]).length);semMidia.forEach(i=>{AP.fail.set(i.id,'sem mídia');apSay('Pulada (sem foto ou vídeo): '+i.ai.headline.replace(/\*\*/g,'').slice(0,50))});
 const it=cand.find(i=>(i.media||[]).length);apCount();
 if(!it){apStat('Ligado. Aguardando notícias aprovadas…');return}
 AP.busy=true;AP.since=Date.now();AP.vid=(it.media||[]).some(x=>x.type!=='photo');
 let name=(it.ai.headline||'').replace(/\*\*/g,'').slice(0,60);
 try{
  const to=new Promise((_,no)=>setTimeout(()=>no(new Error('tempo esgotado')),(AP.vid?18:5)*60e3));
  name=await Promise.race([apOne(it),to]);
  AP.sent.push(Date.now());AP.ok++;apSay('Publicado: '+name);
 }catch(e){if(e.review){apSay('Devolvida para revisão: "'+name+'" — '+e.message);notify(false,'Piloto: precisa da sua revisão',name+' — '+e.message)}else{AP.fail.set(it.id,e.message);apSay('Erro em "'+name+'": '+e.message+' (pulada)');notify(false,'Piloto: notícia pulada',name+' — '+e.message)}apReset()}
 finally{AP.busy=false;P.inboxId=null;apCount();show('news');newsLoadItems(true);apStat(AP.on?'Ligado. Aguardando notícias aprovadas…':'');setTimeout(apTick,15000)}}
function apSet(on){
 AP.on=on;apLS('on',on);$('apilot').textContent=on?'Desligar piloto automático':'Ligar piloto automático';$('apilot').className=on?'sec':'';
 clearInterval(AP.t);apKeep(on);
 if(on){AP.fail.clear();apCount();apStat('Ligado.');apTick();AP.t=setInterval(apTick,15000)}else apStat('')}
$('apilot').onclick=()=>{nfCtx();if(!AP.on&&!AP.sel.length){apStat('Escolha as contas antes de ligar.');return}apSet(!AP.on)};
$('aretry').onclick=()=>{AP.fail.clear();apCount();apTick()};
apSetup().then(()=>{if(apLS('on')&&AP.sel.length)apSet(true)});
