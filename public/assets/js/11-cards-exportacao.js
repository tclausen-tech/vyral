/* ---------- exportação ---------- */
let AC=null,REC=null,busy=false;
const st=t=>{$('st').textContent=t};
const setBtns=d=>['dl','dl2','dv','dv2','pubgo','pub2'].forEach(i=>$(i).disabled=d);
function ensureAudio(n){
 const s=S[n];if(!s.video)return;
 if(!AC){AC=new (window.AudioContext||window.webkitAudioContext)();REC=AC.createMediaStreamDestination()}
 if(AC.state==='suspended')AC.resume();
 if(!s.node){s.node=AC.createMediaElementSource(s.el);s.gain=AC.createGain();s.node.connect(s.gain);s.gain.connect(AC.destination);s.node.connect(REC)}
}
async function layers(){
 const H=curH(),wp=$('wrap'),old=wp.style.transform;wp.style.transform='none';
 try{await document.fonts.ready;
  const o={scale:1,width:1080,height:H,windowWidth:1080,backgroundColor:null};
  const b=await html2canvas($('card'),{...o,ignoreElements:el=>el.id==='photos'||el.id==='over'});
  const v=await html2canvas($('card'),{...o,onclone:d=>{d.getElementById('card').style.background='transparent';d.getElementById('over').style.visibility='visible';d.getElementById('under').style.visibility='hidden';d.getElementById('photos').style.visibility='hidden'}});
  const mk=src=>{const c=document.createElement('canvas');c.width=1080;c.height=H;c.getContext('2d').drawImage(src,0,0,1080,H);return c};
  return {base:mk(b),over:mk(v)};
 }finally{wp.style.transform=old}
}
function compose(ctx,L,withOver=true,skipVideo=false){
 ctx.fillStyle='#fff';ctx.fillRect(0,0,1080,L.base.height);
 ctx.drawImage(L.base,0,0);
 const cl=clipOf();
 ctx.save();
 if(cl){ctx.beginPath();if(ctx.roundRect)ctx.roundRect(cl.a.x,cl.a.y,cl.a.w,cl.a.h,cl.r);else ctx.rect(cl.a.x,cl.a.y,cl.a.w,cl.a.h);ctx.clip()}
 const bx=boxes();[3,0,1,2].forEach(i=>{const b=bx[i];if(!b)return;if(skipVideo&&S[b.n??i].video)return;ctx.save();ctx.translate(b.x,b.y);if(b.r){rrPath(ctx,0,0,b.w,b.h,b.r);ctx.clip()}paint(ctx,b.n??i,b.w,b.h,false,b);ctx.restore()});
 ctx.restore();
 if(withOver){if(typeof c11Glass==='function')c11Glass(ctx);ctx.drawImage(L.over,0,0)}
}
let PUBGO=false;
function save(bl,ext){if(PUBGO){PUBGO=false;pubSetMedia(bl,'card-uoow-'+Date.now()+'.'+ext);show('pub');return}const a=document.createElement('a');a.download='card-uoow-'+Date.now()+'.'+ext;a.href=URL.createObjectURL(bl);document.body.appendChild(a);a.click();a.remove()}
async function exportImage(){
 if(busy)return;busy=true;setBtns(true);S.forEach(s=>{if(s.video)s.el.pause()});
 try{st('Gerando imagem…');const L=await layers();
  const out=document.createElement('canvas');out.width=1080;out.height=L.base.height;compose(out.getContext('2d'),L);
  out.toBlob(bl=>{if(!bl){st('Não foi possível gerar a imagem.');return}save(bl,'jpg');st('Imagem JPG exportada.')},'image/jpeg',0.95);
 }catch(e){st('Erro: '+e.message)}finally{busy=false;setBtns(false)}
}
const seekTo=(v,t)=>new Promise(r=>{const to=setTimeout(r,800);v.addEventListener('seeked',()=>{clearTimeout(to);r()},{once:true});v.currentTime=t});
async function exportVideoRec(){
 const bx=boxes(),vids=S.map((s,n)=>({s,n})).filter(o=>o.s.video&&bx[o.n]);
 if(!vids.length){st('Adicione pelo menos um vídeo em uma das fotos.');return}
 if(!window.MediaRecorder){st('Este navegador não grava vídeo. Use Chrome, Edge ou Safari.');return}
 if(busy)return;busy=true;EXP.on=true;setBtns(true);document.body.classList.add('exporting');
 try{
  st('Preparando…');
  let ec=null;
  if($('endc').checked&&$('mdl').value!=='m14'){
   try{if(!window.EC_URL){const r=await fetch('/endcard.mp4');if(!r.ok)throw new Error('endcard');window.EC_URL=URL.createObjectURL(await r.blob())}
    ec=document.createElement('video');ec.src=window.EC_URL;ec.preload='auto';ec.playsInline=true;
    await new Promise((res,rej)=>{ec.oncanplaythrough=res;ec.onerror=()=>rej(new Error('endcard'));setTimeout(res,8000)});
    if(!AC){AC=new (window.AudioContext||window.webkitAudioContext)();REC=AC.createMediaStreamDestination()}
    if(AC.state==='suspended')AC.resume();
    ec.node=AC.createMediaElementSource(ec);ec.node.connect(REC);
   }catch(e){ec=null;st('Não consegui carregar o endcard; exportando sem ele.')}
  }
  vids.forEach(o=>{o.s.el.pause();ensureAudio(o.n);o.s.gain.gain.value=0});
  const L=await layers();
  const out=document.createElement('canvas');out.width=1080;out.height=L.base.height;const ctx=out.getContext('2d');
  const dur=o=>(o.s.t1-o.s.t0)||o.s.el.duration||0;
  const longest=vids.reduce((a,b)=>dur(b)>dur(a)?b:a);
  vids.forEach(o=>{o.s.el.loop=false});
  await Promise.all(vids.map(o=>seekTo(o.s.el,o.s.t0)));
  compose(ctx,L);
  const stream=out.captureStream(30);REC.stream.getAudioTracks().forEach(t=>stream.addTrack(t));
  const mime=['video/mp4;codecs=avc1.640028,mp4a.40.2','video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/mp4;codecs=avc1,opus','video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'].find(m=>MediaRecorder.isTypeSupported(m));
  const rec=new MediaRecorder(stream,mime?{mimeType:mime,videoBitsPerSecond:8e6}:{videoBitsPerSecond:8e6});
  const chunks=[];rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
  const done=new Promise(r=>{rec.onstop=r});
  const E=longest.s.el,total=dur(longest);let run=true;
  const finish=async()=>{
   if(!ec){setTimeout(()=>rec.stop(),150);return}
   try{vids.forEach(o=>o.s.el.pause());ec.currentTime=0;await ec.play();
    const dy=Math.round((L.base.height-1080)/2);
    await new Promise(res=>{(function f(){ctx.fillStyle='#000';ctx.fillRect(0,0,1080,L.base.height);ctx.drawImage(ec,0,dy,1080,1080);st('Gravando o endcard…');if(ec.ended||ec.paused&&ec.currentTime>0)res();else requestAnimationFrame(f)})()})}
   catch(e){}
   setTimeout(()=>rec.stop(),150)};
  // espera todos os vídeos terem dados suficientes antes de gravar
  st('Carregando os vídeos…');
  await Promise.all(vids.map(o=>new Promise(r=>{const v=o.s.el;if(v.readyState>=4)return r();const to=setTimeout(r,6000);v.addEventListener('canplaythrough',()=>{clearTimeout(to);r()},{once:true})})));
  rec.start(250);
  await Promise.all(vids.map(o=>o.s.el.play()));
  // se algum vídeo engasgar (buffering) ou a aba for para segundo plano, a gravação PAUSA junto com os vídeos
  // e só volta quando tudo estiver pronto: assim não sai quadro congelado nem pedaço pulado.
  let held=false,holdUntil=0;
  const hold=(why)=>{if(!held){held=true;holdUntil=performance.now()+500;if(rec.state==='recording')rec.pause();vids.forEach(o=>o.s.el.pause())}st(why)};
  const release=()=>{if(held&&performance.now()>=holdUntil){held=false;if(rec.state==='paused')rec.resume();vids.forEach(o=>o.s.el.play().catch(()=>{}))}};
  (function loop(){if(!run)return;
   vids.forEach(o=>{const v=o.s.el,end=o.s.t1||v.duration;if(v.currentTime>=end-0.04||v.ended){if(o===longest){run=false;finish()}else{v.currentTime=o.s.t0;v.play()}}});
   if(!run)return;
   const hid=document.hidden,slow=!hid&&vids.some(o=>{const v=o.s.el;return !v.ended&&v.readyState<3});
   if(hid||slow||held){if(hid||slow)hold(hid?'Volte para esta aba: a gravação está pausada até você voltar.':'Carregando um trecho do vídeo… a gravação foi pausada para não travar.');else release();if(!hid){compose(ctx,L,overOn());}requestAnimationFrame(loop);return}
   compose(ctx,L,overOn());st('Gravando… '+fmtT(E.currentTime-longest.s.t0)+' / '+fmtT(total)+'. Mantenha esta aba aberta.');requestAnimationFrame(loop)})();
  await done;
  const mp4=(rec.mimeType||mime||'').startsWith('video/mp4');
  save(new Blob(chunks,{type:mp4?'video/mp4':'video/webm'}),mp4?'mp4':'webm');
  st((mp4?'Vídeo MP4 exportado, com áudio.':'Este navegador não grava MP4, então o vídeo saiu em WebM, com áudio. Use Chrome, Edge ou Safari para MP4.')+' Atenção: vídeo GRAVADO pelo navegador toca só em tempo real (não dá para pular). Para sair com avanço/volta e sem buffering, o servidor precisa ter ffmpeg.');
 }catch(e){st('Erro: '+e.message)}
 finally{document.body.classList.remove('exporting');vids.forEach(o=>{o.s.el.pause();o.s.el.loop=true;if(o.s.gain)o.s.gain.gain.value=1});busy=false;EXP.on=false;setBtns(false);drawAll()}
}

/* ---------- exportação RÁPIDA: o servidor monta o MP4 (ffmpeg), sem gravar em tempo real ---------- */
let FFOK=null;
let FFWHY='';
async function ffAvailable(){if(FFOK===true)return true;try{const j=await PJ('/api/status');FFOK=!!j.ffmpeg;FFWHY=j.ffmpeg?'':(j.ffmpegWhy||'')+(j.ffmpegPath?' [caminho: '+j.ffmpegPath+']':'')}catch(e){FFOK=false;FFWHY='não consegui consultar o servidor ('+e.message+')'}return FFOK}
const toPng=c=>new Promise(r=>c.toBlob(r,'image/png'));
async function upBlob(bl,t){const r=await fetch('/api/render/upload?t='+t,{method:'PUT',body:bl,headers:{'Content-Type':'application/octet-stream'}});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'Falha ao enviar para o servidor.');return j.id}
async function exportVideoFast(){
 const bx=boxes(),vids=S.map((s,n)=>({s,n})).filter(o=>o.s.video&&bx[o.n]);
 if(!vids.length)throw new Error('sem vídeo');
 vids.forEach(o=>o.s.el.pause());
 const H=curH(),L=await layers(),cl=clipOf();
 // camada fixa: fundo + fotos (as caixas de vídeo ficam de fora)
 const still=document.createElement('canvas');still.width=1080;still.height=H;compose(still.getContext('2d'),L,false,true);
 const dur=o=>(o.s.t1-o.s.t0)||o.s.el.duration||0,full=o=>!(o.s.t0>0.05)&&(!o.s.t1||Math.abs(o.s.t1-o.s.el.duration)<0.1);
 const order=[3,0,1,2].filter(i=>bx[i]&&S[bx[i].n??i].video);
 st('Enviando as camadas do card…');
 const stillId=await upBlob(await toPng(still),'png'),overId=await upBlob(await toPng(L.over),'png');
 const layers_=[];
 for(let q=0;q<order.length;q++){
  const i=order[q],b=bx[i],n=b.n??i,s=S[n],d=dims(s);
  const z=$('z'+n).value/100,px=$('x'+n).value/100,py=$('y'+n).value/100,bw=$('bw'+n).checked;
  const base=$('fit').value==='cover'?Math.max(b.w/d[0],b.h/d[1]):Math.min(b.w/d[0],b.h/d[1]);
  const k=base*z,dw=d[0]*k,dh=d[1]*k;
  // máscara: onde o vídeo aparece (caixa ∩ recorte arredondado do modelo)
  const m=document.createElement('canvas');m.width=1080;m.height=H;const mc=m.getContext('2d');
  mc.save();if(cl){mc.beginPath();if(mc.roundRect)mc.roundRect(cl.a.x,cl.a.y,cl.a.w,cl.a.h,cl.r);else mc.rect(cl.a.x,cl.a.y,cl.a.w,cl.a.h);mc.clip()}
  mc.translate(b.x,b.y);if(b.r)rrPath(mc,0,0,b.w,b.h,b.r);else{mc.beginPath();mc.rect(0,0,b.w,b.h)}mc.fillStyle='#fff';mc.fill();mc.restore();
  st('Enviando o vídeo '+(q+1)+' de '+order.length+'…');
  const blob=await (await fetch(s.url)).blob(),fileId=await upBlob(blob,'bin'),maskId=await upBlob(await toPng(m),'png');
  layers_.push({file:fileId,mask:maskId,x:b.x,y:b.y,w:b.w,h:b.h,dw,dh,ox:(b.w-dw)*px,oy:(b.h-dh)*py,bw,t0:s.t0||0,dur:dur({s,n}),full:full({s,n})});
 }
 const over5=$('mdl').value==='m5'&&S[0].video?OVER_SECS:0;
 const r=await fetch('/api/render',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({H,still:stillId,over:overId,overUntil:over5,endcard:$('endc').checked&&$('mdl').value!=='m14',layers:layers_})});
 const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'O servidor recusou a montagem.');
 for(;;){await new Promise(r=>setTimeout(r,700));const p=await PJ('/api/render/'+j.id);
  if(p.status==='erro')throw new Error(p.error||'Falha ao montar o vídeo.');
  st('Montando o vídeo no servidor… '+Math.round((p.progress||0)*100)+'%');
  if(p.status==='pronto')break}
 const f=await fetch('/api/render/'+j.id+'/file');if(!f.ok)throw new Error('Não consegui baixar o vídeo pronto.');
 save(await f.blob(),'mp4');st('Vídeo MP4 montado no servidor (sem gravação) e exportado, com áudio.');
}
// botão principal: tenta o modo rápido; se o servidor não tiver ffmpeg ou der erro, cai na gravação em tempo real
// aviso fixo embaixo do botão de vídeo: mostra qual modo está valendo e, se caiu na gravação, o motivo
function fxHint(t,bad){const e=$('fxhint');if(!e)return;e.textContent=t;e.style.color=bad?'var(--pulso)':'var(--mut)'}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function exportVideo(){
 if(busy)return;
 const bx=boxes();if(!S.some((s,n)=>s.video&&bx[n])){st('Adicione pelo menos um vídeo em uma das fotos.');return}
 if(await ffAvailable()){
  busy=true;EXP.on=true;setBtns(true);const pg=PUBGO;let why='';
  try{await exportVideoFast();fxHint('Exportação rápida pelo servidor (sem gravar): funcionando.');return}
  catch(e){PUBGO=pg;why=e.message}
  finally{busy=false;EXP.on=false;setBtns(false);try{drawAll()}catch{}}
  fxHint('A montagem no servidor falhou: '+why+'. Usando a gravação pelo navegador (pode engasgar).',true);
  st('Montagem no servidor falhou: '+why+'. Vou gravar pelo navegador…');await sleep(3500);
 }else{
  fxHint('O servidor não tem ffmpeg (ou ele não respondeu), então o vídeo é GRAVADO pelo navegador e pode engasgar. Motivo: '+(FFWHY||'sem detalhe')+'.',true);
  st('Servidor sem ffmpeg: vou gravar pelo navegador (pode engasgar).');await sleep(2500);
 }
 return exportVideoRec();
}
$('dl').onclick=$('dl2').onclick=()=>{PUBGO=false;exportImage()};$('dv').onclick=$('dv2').onclick=()=>{PUBGO=false;exportVideo()};
window.addEventListener('load',()=>{ffAvailable().then(ok=>fxHint(ok?'Exportação rápida pelo servidor (sem gravar): disponível.':'O servidor não tem ffmpeg: o vídeo será GRAVADO pelo navegador e pode engasgar. Motivo: '+(FFWHY||'sem detalhe')+'.',!ok));});
