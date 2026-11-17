/* ---------- Avisos: som + alerta no canto inferior direito ---------- */
const NF={ctx:null};
function nfCtx(){try{if(!NF.ctx)NF.ctx=new (window.AudioContext||window.webkitAudioContext)();if(NF.ctx.state==='suspended')NF.ctx.resume();return NF.ctx}catch{return null}}
['click','keydown','touchstart'].forEach(ev=>document.addEventListener(ev,()=>nfCtx(),{once:true,passive:true}));
function nfSound(ok){const c=nfCtx();if(!c)return;const t0=c.currentTime+0.02;
 const notes=ok?[[784,0],[988,.11],[1319,.22],[1568,.36]]:[[330,0],[247,.16]];
 notes.forEach(([f,d],i)=>{const o=c.createOscillator(),g=c.createGain();o.type=ok?'triangle':'sine';o.frequency.value=f;
  g.gain.setValueAtTime(0.0001,t0+d);g.gain.exponentialRampToValueAtTime(ok?0.28:0.2,t0+d+.02);g.gain.exponentialRampToValueAtTime(0.0001,t0+d+(ok&&i===notes.length-1?.7:.22));
  o.connect(g);g.connect(c.destination);o.start(t0+d);o.stop(t0+d+.8)})}
function notify(ok,title,msg){NF.n=(NF.n||0)+1;NF.last=title+' | '+(msg||'');
 let box=$('toasts');if(!box){box=document.createElement('div');box.id='toasts';box.style.cssText='position:fixed;right:18px;bottom:18px;z-index:100000;display:flex;flex-direction:column;gap:10px;max-width:min(92vw,380px)';document.body.appendChild(box)}
 const t=document.createElement('div'),col=ok?'#FFB547':'#FF2E88';
 t.style.cssText='background:#0f1012;color:#fff;border:1px solid '+col+';border-left:6px solid '+col+';border-radius:12px;padding:12px 14px;box-shadow:0 10px 30px rgba(0,0,0,.45);font:14px/1.35 "Space Grotesk",system-ui,sans-serif;cursor:pointer;opacity:0;transform:translateY(12px);transition:.25s';
 t.innerHTML='<div style="font-weight:700;color:'+col+'">'+(ok?'✔ ':'⚠ ')+esc(title)+'</div>'+(msg?'<div style="opacity:.85;margin-top:2px">'+esc(msg)+'</div>':'');
 t.onclick=()=>t.remove();box.appendChild(t);requestAnimationFrame(()=>{t.style.opacity=1;t.style.transform='none'});
 setTimeout(()=>{t.style.opacity=0;setTimeout(()=>t.remove(),300)},ok?8000:12000);nfSound(ok);
 try{if(document.hidden&&window.Notification&&Notification.permission==='granted')new Notification(title,{body:msg||''})}catch{}}
// vigia as publicações e avisa quando uma termina
const JW={known:null,t:null};
async function jwTick(){
 let list;try{list=await PJ('/api/jobs')}catch{return}
 const cur={};
 for(const j of list){cur[j.id]=j.status;
  if(!JW.known)continue;const was=JW.known[j.id];
  if(was===j.status||['concluído','erro','parcial'].indexOf(j.status)<0)continue;
  const who=Object.values(j.networks||{}).map(x=>x.label).join(', ')||'redes';
  if(j.status==='concluído')notify(true,'Publicado!',who+(j.caption?' · '+j.caption.split('\n')[0].slice(0,70):''));
  else{const bad=Object.values(j.results||{}).find(r=>r.status==='erro');notify(false,j.status==='parcial'?'Publicado só em parte':'Falha ao publicar',(bad&&bad.msg)||who)}}
 JW.known=cur}
JW.t=setInterval(jwTick,5000);setTimeout(jwTick,1500);
try{if(window.Notification&&Notification.permission==='default')document.addEventListener('click',()=>Notification.requestPermission().catch(()=>{}),{once:true})}catch{}

