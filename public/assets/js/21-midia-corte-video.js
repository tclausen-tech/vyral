/* ---------- corte de vídeo (início e fim) ---------- */
const fmtP=x=>{x=Math.max(0,x||0);const m=Math.floor(x/60),s=x-m*60;return m+':'+(s<10?'0':'')+s.toFixed(1)};
function trimUI(n){const s=S[n];if(!s.video)return;const d=s.el.duration||0;if(!d)return;
 const a=s.t0/d*100,b=s.t1/d*100,t=$('trk'+n);
 t.querySelectorAll('.tk-dm')[0].style.width=a+'%';const d2=t.querySelector('.tk-d2');d2.style.width=(100-b)+'%';
 const sel=t.querySelector('.tk-sel');sel.style.left=a+'%';sel.style.width=(b-a)+'%';
 t.querySelector('.tk-l').style.left=a+'%';t.querySelector('.tk-r').style.left='calc('+b+'% - 14px)';
 $('trt'+n).textContent=fmtP(s.t0)+' – '+fmtP(s.t1)+' ('+fmtP(s.t1-s.t0)+')'}
async function strip(n){const s=S[n];if(!s||!s.video)return;
 const cv=$('trk'+n).querySelector('canvas'),K=12,W=720,Hh=44;cv.width=W;cv.height=Hh;const x=cv.getContext('2d');x.fillStyle='#333';x.fillRect(0,0,W,Hh);
 const v=document.createElement('video');v.muted=true;v.preload='auto';v.src=s.url;
 await new Promise(r=>{v.addEventListener('loadeddata',r,{once:true});v.addEventListener('error',r,{once:true})});
 const d=v.duration;if(!d)return;
 for(let i=0;i<K;i++){if(S[n]!==s)return;
  await new Promise(r=>{const to=setTimeout(r,1500);v.addEventListener('seeked',()=>{clearTimeout(to);r()},{once:true});v.currentTime=Math.min(d-0.05,(i+0.5)/K*d)});
  const vw=v.videoWidth,vh=v.videoHeight;if(!vw)continue;const sw=W/K,k=Math.max(sw/vw,Hh/vh),dw=vw*k,dh=vh*k;
  x.save();x.beginPath();x.rect(i*sw,0,sw,Hh);x.clip();x.drawImage(v,i*sw+(sw-dw)/2,(Hh-dh)/2,dw,dh);x.restore()}}
[0,1,2].forEach(n=>{const trk=$('trk'+n);
 ['l','r'].forEach(k=>{const hd=trk.querySelector('.tk-'+k);
  hd.addEventListener('pointerdown',e=>{const s=S[n];if(!s.video)return;e.preventDefault();hd.setPointerCapture(e.pointerId);
   const mv=ev=>{const r=trk.getBoundingClientRect(),d=s.el.duration,x=Math.min(1,Math.max(0,(ev.clientX-r.left)/r.width))*d;
    if(k==='l')s.t0=Math.min(x,s.t1-0.2);else s.t1=Math.max(x,s.t0+0.2);
    s.el.currentTime=k==='l'?s.t0:Math.max(s.t0,s.t1-0.05);trimUI(n)};
   const up=()=>{hd.removeEventListener('pointermove',mv);hd.removeEventListener('pointerup',up);hd.removeEventListener('pointercancel',up)};
   hd.addEventListener('pointermove',mv);hd.addEventListener('pointerup',up);hd.addEventListener('pointercancel',up)})});
 trk.addEventListener('pointerdown',e=>{if(e.target.classList.contains('tk-h'))return;const s=S[n];if(!s.video||!s.el.duration)return;
  const r=trk.getBoundingClientRect(),x=Math.min(1,Math.max(0,(e.clientX-r.left)/r.width))*s.el.duration;
  s.el.currentTime=Math.min(s.t1,Math.max(s.t0,x))});
 $('trr'+n).onclick=()=>{const s=S[n];if(s.video){s.t0=0;s.t1=s.el.duration||0;trimUI(n)}};
});
