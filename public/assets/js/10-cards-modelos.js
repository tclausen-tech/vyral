/* ---------- modelos ---------- */
const MODELS={
 m1:{H:[1080,1350]},m2:{H:[1080,1350]},
 m3:{H:[1080],area:{x:15,y:12,w:1051,h:1053},gap:4},
 m4:{H:[1080],area:{x:16,y:236,w:1049,h:826},gap:0},
 m7:{H:[1080,1350],area:{x:14,y:13,w:1053,h:1053},gap:4,r:[23,23,23,23]},
 m5:{H:[1920]},
 m6:{H:[1350]},
 m9:{H:[1350,1080]},
 m10:{H:[1350]},
 m11:{H:[1350]}
};
const S=[{el:null,video:false},{el:null,video:false},{el:null,video:false}];
const cvs=[0,1,2,3].map(n=>document.createElement('canvas'));
[cvs[3],cvs[0],cvs[1],cvs[2]].forEach(c=>$('photos').appendChild(c));
const EXP={on:false};
const UP={on:false};
[0,1,2].forEach(n=>{const d=document.createElement('div');d.className='ph';d.id='p'+n;
 d.innerHTML=`<label id="lb${n}">Foto ${n+1} (imagem ou vídeo)</label><input type="file" id="f${n}" accept="image/*,video/*"><label>Zoom <span id="zv${n}" style="opacity:.7">100%</span></label><input type="range" id="z${n}" min="10" max="400" value="100"><div style="display:flex;gap:6px"><button type="button" class="sec" id="zf${n}" style="flex:1">Preencher o quadro</button><button type="button" class="sec" id="zc${n}" style="flex:1">Caber inteira</button></div><label>Horizontal</label><input type="range" id="x${n}" min="0" max="100" value="50"><label>Vertical</label><input type="range" id="y${n}" min="0" max="100" value="50"><label style="display:flex;gap:6px;align-items:center;margin-top:6px"><input type="checkbox" id="bw${n}"> Foto em preto e branco (P&amp;B)</label>`;
 d.insertAdjacentHTML('beforeend',`<div class="upw" id="up${n}" style="display:none;flex-direction:column;gap:6px;margin-top:8px;padding:10px;border:1px dashed var(--bd);border-radius:10px"><label style="font-weight:700">Melhorar qualidade (Adobe Firefly)</label><div class="hint" id="upi${n}"></div><div style="display:flex;gap:6px"><select id="ups${n}"><option value="2">Alta (2,4 MP)</option><option value="4">Máxima (4 MP)</option></select><select id="upf${n}"><option value="photo">Foto</option><option value="photo_denoiser">Foto com ruído</option><option value="sublime">Arte / ilustração</option></select></div><button type="button" class="sec" id="upb${n}">✨ Melhorar imagem</button><div class="hint" id="upm${n}"></div></div>`);
 $('ctl').appendChild(d);
 const t=document.createElement('div');t.className='tl';t.id='t'+n;
 t.innerHTML=`<span class="nm">Vídeo ${n+1}</span><button id="pl${n}" class="sec">▶</button><input type="range" id="sk${n}" min="0" max="1000" value="0"><span class="tm" id="tm${n}">0:00 / 0:00</span><div class="trim"><span class="nm">Cortar</span><div class="trk" id="trk${n}"><canvas></canvas><div class="tk-dm" style="left:0;width:0"></div><div class="tk-dm tk-d2" style="right:0;width:0"></div><div class="tk-sel"></div><div class="tk-h tk-l"></div><div class="tk-h tk-r"></div><div class="tk-p"></div></div><span class="tm" id="trt${n}">0:00.0 – 0:00.0</span><button id="trr${n}" class="sec" type="button">Redefinir</button></div>`;
 $('tls').appendChild(t);
});
const fmtT=s=>{s=Math.max(0,s||0);return Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0')};
const curH=()=>+$('fmt').value;
function dims(s){if(!s.el)return null;const w=s.video?s.el.videoWidth:s.el.naturalWidth,h=s.video?s.el.videoHeight:s.el.naturalHeight;return w&&h?[w,h]:null}
function rrPath(c,x,y,w,h,r){c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath()}
function paint(ctx,n,w,h,label,o){
 o=o||{};
 ctx.fillStyle=o.blur?'#4a4a4a':'#d9d9dc';ctx.fillRect(0,0,w,h);
 const d=dims(S[n]);
 if(!d){if(label&&!o.blur){ctx.fillStyle='#888';ctx.font='26px Montserrat,Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('Foto '+(n+1),w/2,h/2)}return}
 const z=$('z'+n).value/100,px=$('x'+n).value/100,py=$('y'+n).value/100,bw=$('bw'+n).checked;
 const base=$('fit').value==='cover'?Math.max(w/d[0],h/d[1]):Math.min(w/d[0],h/d[1]);
 const k=base*z*(o.blur?1.15:1),dw=d[0]*k,dh=d[1]*k;
 const hasF='filter' in ctx,fl=[];
 if(bw)fl.push('grayscale(1)');if(o.blur)fl.push('blur(28px)');
 ctx.save();ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip();
 if(fl.length&&hasF)ctx.filter=fl.join(' ');
 ctx.drawImage(S[n].el,(w-dw)*px,(h-dh)*py,dw,dh);
 ctx.restore();
 if(!hasF){
  if(bw){const id=ctx.getImageData(0,0,w,h),p=id.data;for(let j=0;j<p.length;j+=4){const g=.299*p[j]+.587*p[j+1]+.114*p[j+2];p[j]=p[j+1]=p[j+2]=g}ctx.putImageData(id,0,0)}
  if(o.blur){const t=document.createElement('canvas');t.width=Math.ceil(w/24);t.height=Math.ceil(h/24);t.getContext('2d').drawImage(ctx.canvas,0,0,t.width,t.height);ctx.imageSmoothingEnabled=true;ctx.drawImage(t,0,0,w,h)}
 }
}
const HDR={top:181},AZ={d:0};   // AZ.d = quanto o cabeçalho do UOOW Azul Claro/Escuro cresceu para caber o título
const areaOf=(m)=>{const a=MODELS[m].area;if(m==='m7')return{x:a.x,y:a.y,w:a.w,h:a.h+(curH()-1080)};if(m==='m3')return{x:a.x,y:171+AZ.d,w:a.w,h:894-AZ.d};if(m==='m4')return{x:a.x,y:a.y+AZ.d,w:a.w,h:a.h-AZ.d};return a};
function boxes(){const r=boxes0();while(r.length<4)r.push(null);return r}
function boxes0(){
 const m=$('mdl').value,H=curH(),lay=$('lay').value;
 if(m==='m9'){const W=1080,g=6,top=(typeof TW9!=='undefined'&&TW9.h)||260,Hh=H-top;
  if(lay==='side'){const w=(W-g)/2;return [{x:0,y:top,w,h:Hh},{x:w+g,y:top,w,h:Hh},null]}
  if(lay==='stack'){const h=(Hh-g)/2;return [{x:0,y:top,w:W,h},{x:0,y:top+h+g,w:W,h},null]}
  return [{x:0,y:top,w:W,h:Hh},null,null]}
 if(m==='m5'||m==='m6'||m==='m10'||m==='m11'){const W=1080,Hh=m==='m5'?1920:m==='m10'?960:1350,g=6;
  if(lay==='side'){const w=(W-g)/2;return [{x:0,y:0,w,h:Hh},{x:w+g,y:0,w,h:Hh},null]}
  if(lay==='stack'){const h=(Hh-g)/2;return [{x:0,y:0,w:W,h},{x:0,y:h+g,w:W,h},null]}
  return [{x:0,y:0,w:W,h:Hh},null,null]}
 let top,bot,x,W,g;
 if(m==='m1'||m==='m2'){top=HDR.top;bot=H===1080?11:12;x=8;W=1064;g=6}
 else{const a=areaOf(m);top=m==='m7'?HDR.top-23:a.y;x=a.x;W=a.w;bot=H-a.y-a.h;g=MODELS[m].gap}
 const A=H-top-bot;
 if(m==='m2'){const w=(W-g)/2,h=(A-g)/2;return [{x,y:top,w,h},{x,y:top+h+g,w,h},{x:x+w+g,y:top,w,h:A}]}
 if(lay==='side'){const w=(W-g)/2;return [{x,y:top,w,h:A},{x:x+w+g,y:top,w,h:A},null]}
 if(lay==='stack'){const h=(A-g)/2;return [{x,y:top,w:W,h},{x,y:top+h+g,w:W,h},null]}
 return [{x,y:top,w:W,h:A},null,null];
}
function clipOf(){const m=$('mdl').value;return MODELS[m].r?{a:areaOf(m),r:MODELS[m].r}:null}
const LG12={img:null,key:'',orig:{}};
function logoURL(size){
 const c=document.createElement('canvas');c.width=c.height=size;const x=c.getContext('2d'),d=[LG12.img.naturalWidth,LG12.img.naturalHeight];
 const z=$('lg12z').value/100,px=$('lg12x').value/100,py=$('lg12y').value/100,k=Math.max(size/d[0],size/d[1])*z,w=d[0]*k,h=d[1]*k,bd=Math.round(size*.03);
 x.fillStyle='#fff';x.beginPath();x.arc(size/2,size/2,size/2,0,7);x.fill();
 x.save();x.beginPath();x.arc(size/2,size/2,size/2-bd,0,7);x.clip();x.drawImage(LG12.img,(size-w)*px,(size-h)*py,w,h);x.restore();
 x.lineWidth=bd;x.strokeStyle='#000';x.beginPath();x.arc(size/2,size/2,size/2-bd/2,0,7);x.stroke();
 return c.toDataURL('image/png')}
function applyLogo(m){
 const el=document.querySelector(m==='m2'?'#card .circ':'#card .logo');
 [['.logo'],['.circ']].forEach(([q])=>{const e=document.querySelector('#card '+q);if(e&&!LG12.orig[q])LG12.orig[q]=e.getAttribute('src')});
 $('lg12o').style.display=LG12.img?'flex':'none';
 ['.logo','.circ'].forEach(q=>{const e=document.querySelector('#card '+q);if(e&&!LG12.img)e.setAttribute('src',LG12.orig[q])});
 if(!LG12.img||!el)return;
 const key=[m,$('lg12z').value,$('lg12x').value,$('lg12y').value,LG12.id].join('|');
 if(key!==LG12.key){LG12.key=key;el.setAttribute('src',logoURL(m==='m2'?294:232))}
}
$('lg12f').addEventListener('change',e=>{const f=e.target.files[0];if(!f)return;const i=new Image();i.onload=()=>{LG12.img=i;LG12.id=Date.now();LG12.key='';['lg12z','lg12x','lg12y'].forEach((id,j)=>$(id).value=j?50:100);render()};i.src=URL.createObjectURL(f)});
$('lg12r').onclick=()=>{LG12.img=null;LG12.key='';$('lg12f').value='';render()};
const OVER_SECS=5;
function overOn(){return !($('mdl').value==='m5'&&S[0].video&&S[0].el.currentTime>=OVER_SECS)}
function drawAll(){$('over').style.visibility=overOn()?'visible':'hidden';boxes().forEach((b,n)=>{const c=cvs[n];if(!b){c.style.display='none';return}
 c.style.display='';const w=Math.round(b.w),h=Math.round(b.h);
 if(c.width!==w||c.height!==h){c.width=w;c.height=h}
 Object.assign(c.style,{left:b.x+'px',top:b.y+'px',width:w+'px',height:h+'px',borderRadius:b.r?b.r+'px':'0'});
 paint(c.getContext('2d'),b.n??n,w,h,true,b)})}
/* título sem palavra sozinha: se a última linha ficar curta (1 palavra), estreita o texto aos poucos até ela ganhar companhia, sem mudar o número de linhas */
function ttlLines(e){const r=document.createRange();r.selectNodeContents(e);const g={};[...r.getClientRects()].filter(x=>x.width>1).forEach(x=>{const k=Math.round(x.top/4);const o=g[k]||(g[k]={l:1e9,r:-1e9});o.l=Math.min(o.l,x.left);o.r=Math.max(o.r,x.right)});return Object.keys(g).sort((a,b)=>a-b).map(k=>g[k].r-g[k].l)}
function fixOrphan(){
 document.querySelectorAll('#card .vttl').forEach(e=>{
  e.style.paddingRight='';if(!e.offsetParent)return;
  const base=ttlLines(e);if(base.length<2)return;
  const bad=a=>a[a.length-1]<Math.max(...a)*.38;
  if(!bad(base))return;
  const sc=e.getBoundingClientRect().width/(e.offsetWidth||1)||1;
  for(let pad=10;pad<=e.offsetWidth*.3;pad+=10){e.style.paddingRight=pad+'px';const t=ttlLines(e);if(t.length===base.length&&!bad(t))return}
  e.style.paddingRight=''})}
function fit(){const st=$('stage'),ch=$('card').offsetHeight||1080,sw=(st.clientWidth-24)/1080,sh=st.clientHeight>200&&getComputedStyle(st).display==='flex'?(st.clientHeight-24)/ch:Infinity,s=Math.max(.1,Math.min(1,sw,sh));const wp=$('wrap');wp.style.transform='scale('+s+')';wp.style.width=(1080*s)+'px';wp.style.height=(ch*s)+'px'}
const hl=s=>esc(curly(s.replace(/\s+$/,''))).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>');
function setFmt(){const m=$('mdl').value,o=MODELS[m].H,cur=+$('fmt').value;
 $('fmt').innerHTML=o.map(h=>`<option value="${h}">1080 × ${h}${h===1080&&m!=='m1'&&m!=='m2'?'':''}</option>`).join('');
 $('fmt').value=o.includes(cur)?cur:o[0];$('fmt').disabled=o.length===1}
function render(){
 const m=$('mdl').value,c=$('card');c.dataset.m=m;
 const H=curH();c.style.height=H+'px';
 document.querySelectorAll('.vcat').forEach(e=>e.textContent=$('cat').value);
 document.querySelectorAll('.vttl').forEach(e=>e.innerHTML=hl($('ttl').value));
 fixOrphan();
 typeof renderAz==="function"&&renderAz();
 if(m==='m1'||m==='m2'){const tt=document.querySelector('#card .ttl'),bot=63+tt.offsetHeight+10;HDR.top=Math.max(181,Math.min(Math.round(bot),Math.round(H*.45)))}else if(m==='m7'){const tt=document.querySelector('#card .gttl');HDR.top=Math.max(194,Math.min(Math.round(75+tt.offsetHeight+17),Math.round(H*.45)));document.querySelector('#card .gthdr').style.height=(HDR.top-10)+'px'}else HDR.top=181+((m==='m3'||m==='m4')?AZ.d:0);
 if(m==='m7'){const d=H-1080;[['.gtclip','height',1053+d],['.gtcont','height',1055+d]].forEach(([q,k,v])=>{const e=document.querySelector('#card '+q);if(e)e.style[k]=v+'px'});const f=document.querySelector('#card .gtfoot');if(f)f.style.top=(953+d)+'px'}
 $('lg12w').style.display=(m==='m1'||m==='m2')?'flex':'none';applyLogo(m);
 const cl=clipOf(),ph=$('photos');ph.style.height=H+'px';
 ph.style.clipPath=cl?`inset(${cl.a.y}px ${1080-cl.a.x-cl.a.w}px ${H-cl.a.y-cl.a.h}px ${cl.a.x}px round ${cl.r.map(v=>v+'px').join(' ')})`:'none';
 const one=m!=='m2'&&$('lay').value==='one';
 const used=m==='m2'?[true,true,true]:[true,!one,false];
 const L=m==='m2'?['Foto 1 (esquerda, em cima)','Foto 2 (esquerda, embaixo)','Foto 3 (direita, grande)']:(m==='m5'||m==='m6'||m==='m10'||m==='m11')?['Fundo / foto 1','Foto 2','']:m==='m9'?['Foto 1 (esquerda)','Foto 2 (direita)','']:['Foto 1','Foto 2','Foto 3'];
 [0,1,2].forEach(n=>{$('p'+n).style.display=used[n]?'':'none';{const u=$('up'+n),dm=dims(S[n]);u.style.display=(used[n]&&S[n].el&&!S[n].video)?'flex':'none';$('upb'+n).disabled=!UP.on||UP.busy;$('upi'+n).textContent=dm?'Resolução atual: '+dm[0]+' × '+dm[1]+' px':'';{const q=$('upm'+n);if(!UP.on&&!q.textContent)q.textContent='Faltam as chaves do Adobe Firefly no servidor (FIREFLY_CLIENT_ID / FIREFLY_CLIENT_SECRET).';else if(UP.on&&q.textContent.startsWith('Falta a chave'))q.textContent=''}}$('t'+n).classList.toggle('on',S[n].video&&used[n]);
  $('lb'+n).textContent=(L[n]||'Foto '+(n+1))+' (imagem ou vídeo)'});
 $('layw').style.display=m==='m2'?'none':'';
 $('catw').style.display=(m==='m5'||m==='m6'||m==='m9')?'none':'';
 $('all').style.display=(S[0].video||S[1].video||S[2].video)?'':'none';
 const ci=document.querySelector('.circ');if(ci)ci.style.top=(547+(H-1080)/2+(HDR.top-181)/2)+'px';
 renderAbs();typeof renderGt==="function"&&renderGt();typeof renderC11==="function"&&renderC11();typeof renderC10==="function"&&renderC10();typeof renderTweet==="function"&&renderTweet();typeof renderTwx==="function"&&renderTwx();drawAll();fit();
}
function load(n,f){
 if(S[n].el&&S[n].video){S[n].el.pause()}
 const url=URL.createObjectURL(f);
 if(f.type.startsWith('video')){
  const v=document.createElement('video');v.loop=true;v.playsInline=true;v.preload='auto';
  S[n]={el:v,video:true,t0:0,t1:0,url:url};
  v.addEventListener('loadeddata',()=>{S[n].t0=0;S[n].t1=v.duration||0;try{v.currentTime=0.05}catch(e){};render();tl(n);trimUI(n);strip(n)});
  v.addEventListener('seeked',()=>{drawAll();tl(n)});
  v.addEventListener('timeupdate',()=>tl(n));
  v.addEventListener('play',()=>{$('pl'+n).textContent='❚❚';ensureAudio(n)});
  v.addEventListener('pause',()=>$('pl'+n).textContent='▶');
  v.src=url;
 }else{const i=new Image();i.onload=()=>{S[n]={el:i,video:false,file:f};render()};i.src=url}
}
function tl(n){const s=S[n];if(!s.video)return;const d=s.el.duration||0;
 if(!tl.drag)$('sk'+n).value=d?Math.round(s.el.currentTime/d*1000):0;
 $('tm'+n).textContent=fmtT(s.el.currentTime)+' / '+fmtT(d);
 const ph=$('trk'+n).querySelector('.tk-p');if(ph)ph.style.left=(d?s.el.currentTime/d*100:0)+'%'}
[0,1,2].forEach(n=>{
 $('f'+n).addEventListener('change',e=>{if(e.target.files[0])load(n,e.target.files[0])});
 $('pl'+n).onclick=()=>{const s=S[n],v=s.el;if(!v)return;if(v.paused){if(s.t1&&(v.currentTime>=s.t1-0.05||v.currentTime<s.t0))v.currentTime=s.t0;v.play()}else v.pause()};
 $('sk'+n).addEventListener('input',e=>{const v=S[n].el;if(v&&v.duration){tl.drag=true;v.currentTime=e.target.value/1000*v.duration;tl(n);tl.drag=false}});
});
$('all').onclick=()=>{const vs=S.filter(s=>s.video).map(s=>s.el);const p=vs.some(v=>!v.paused);vs.forEach(v=>p?v.pause():v.play())};
$('mdl').addEventListener('change',()=>{setFmt()});
document.querySelectorAll('#v-cards .panel input[type=range],#v-cards .panel input[type=text],#v-cards .panel textarea,#v-cards .panel select').forEach(e=>e.addEventListener('input',render));
$('mdl').addEventListener('change',render);
window.addEventListener('resize',fit);
(function tick(){if(!EXP.on)S.forEach(s=>{if(s.video&&!s.el.paused&&s.t1>0){const t=s.el.currentTime;if(t>=s.t1-0.03||t<s.t0-0.05)s.el.currentTime=s.t0}});if(S.some(s=>s.video&&!s.el.paused))drawAll();requestAnimationFrame(tick)})();
