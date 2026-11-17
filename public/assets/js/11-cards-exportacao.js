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
function compose(ctx,L,withOver=true){
 ctx.fillStyle='#fff';ctx.fillRect(0,0,1080,L.base.height);
 ctx.drawImage(L.base,0,0);
 const cl=clipOf();
 ctx.save();
 if(cl){ctx.beginPath();if(ctx.roundRect)ctx.roundRect(cl.a.x,cl.a.y,cl.a.w,cl.a.h,cl.r);else ctx.rect(cl.a.x,cl.a.y,cl.a.w,cl.a.h);ctx.clip()}
 const bx=boxes();[3,0,1,2].forEach(i=>{const b=bx[i];if(!b)return;ctx.save();ctx.translate(b.x,b.y);if(b.r){rrPath(ctx,0,0,b.w,b.h,b.r);ctx.clip()}paint(ctx,b.n??i,b.w,b.h,false,b);ctx.restore()});
 ctx.restore();
 if(withOver)ctx.drawImage(L.over,0,0);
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
async function exportVideo(){
 const bx=boxes(),vids=S.map((s,n)=>({s,n})).filter(o=>o.s.video&&bx[o.n]);
 if(!vids.length){st('Adicione pelo menos um vídeo em uma das fotos.');return}
 if(!window.MediaRecorder){st('Este navegador não grava vídeo. Use Chrome, Edge ou Safari.');return}
 if(busy)return;busy=true;EXP.on=true;setBtns(true);
 try{
  st('Preparando…');
  let ec=null;
  if($('endc').checked){
   try{ec=document.createElement('video');ec.src='/endcard.mp4';ec.preload='auto';ec.playsInline=true;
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
  rec.start(250);
  await Promise.all(vids.map(o=>o.s.el.play()));
  (function loop(){if(!run)return;
   vids.forEach(o=>{const v=o.s.el,end=o.s.t1||v.duration;if(v.currentTime>=end-0.04||v.ended){if(o===longest){run=false;finish()}else{v.currentTime=o.s.t0;v.play()}}});
   if(!run)return;
   compose(ctx,L,overOn());st('Gravando… '+fmtT(E.currentTime-longest.s.t0)+' / '+fmtT(total)+'. Mantenha esta aba aberta.');requestAnimationFrame(loop)})();
  await done;
  const mp4=(rec.mimeType||mime||'').startsWith('video/mp4');
  save(new Blob(chunks,{type:mp4?'video/mp4':'video/webm'}),mp4?'mp4':'webm');
  st(mp4?'Vídeo MP4 exportado, com áudio.':'Este navegador não grava MP4, então o vídeo saiu em WebM, com áudio. Use Chrome, Edge ou Safari para MP4.');
 }catch(e){st('Erro: '+e.message)}
 finally{vids.forEach(o=>{o.s.el.pause();o.s.el.loop=true;if(o.s.gain)o.s.gain.gain.value=1});busy=false;EXP.on=false;setBtns(false);drawAll()}
}
$('dl').onclick=$('dl2').onclick=()=>{PUBGO=false;exportImage()};$('dv').onclick=$('dv2').onclick=()=>{PUBGO=false;exportVideo()};

