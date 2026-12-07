/* ---------- cursor animado GTA VI (Cursors-4U, CC BY-NC 4.0) ----------
   Os .ani do Windows não funcionam em navegador: foram convertidos em folhas de sprites (public/assets/cursors/gta6/*.png + manifest.json).
   O cursor nativo é escondido e um elemento animado segue o mouse; a forma muda conforme o `cursor` que a página pediria (link, texto, bloqueado…). */
(function(){
 if(!window.matchMedia||!matchMedia('(pointer:fine)').matches)return;            // celular/tablet: não faz nada
 const BASE='/assets/cursors/gta6/',SHOW=32,KEY='vyral-cursor-gta',root=document.documentElement;
 let on=true;try{on=localStorage.getItem(KEY)!=='off'}catch(e){}
 let man=null,el=null,kind='pointer',frame=0,t0=0,x=-100,y=-100,inside=false,raf=0,ready={};
 const st=document.createElement('style');
 st.textContent='html.gtacur-on,html.gtacur-on *{cursor:none!important}#gtacur{position:fixed;left:0;top:0;width:'+SHOW+'px;height:'+SHOW+'px;pointer-events:none;z-index:2147483647;display:none;will-change:transform;background-repeat:no-repeat}';
 document.head.appendChild(st);
 const MAP={pointer:'link','text':'text','vertical-text':'text',wait:'busy',progress:'working',help:'help',crosshair:'precision',cell:'precision','not-allowed':'unavailable','no-drop':'unavailable',
  move:'move',grab:'move',grabbing:'move','all-scroll':'move','ew-resize':'resize-h','col-resize':'resize-h','e-resize':'resize-h','w-resize':'resize-h','ns-resize':'resize-v','row-resize':'resize-v','n-resize':'resize-v','s-resize':'resize-v',
  'nwse-resize':'resize-d1','nw-resize':'resize-d1','se-resize':'resize-d1','nesw-resize':'resize-d2','ne-resize':'resize-d2','sw-resize':'resize-d2'};
 const LINKS='a[href],button,select,summary,label,[role=button],[role=link],[role=tab],input[type=checkbox],input[type=radio],input[type=range],input[type=file],input[type=color],input[type=submit],input[type=button]';
 const TEXTS='textarea,[contenteditable=""],[contenteditable=true],input:not([type]),input[type=text],input[type=search],input[type=email],input[type=password],input[type=url],input[type=tel],input[type=number]';
 function kindOf(t){
  if(!t||t.nodeType!==1)return 'pointer';
  root.classList.remove('gtacur-on');let c='auto';try{c=getComputedStyle(t).cursor||'auto'}catch(e){}root.classList.add('gtacur-on');   // lê o cursor "de verdade" sem o nosso override
  c=c.split(',').pop().trim();
  if(c==='none')return null;
  if(MAP[c])return MAP[c];
  if(t.closest(':disabled,[aria-disabled=true]'))return 'unavailable';
  if(t.closest(TEXTS))return 'text';
  if(t.closest(LINKS))return 'link';
  return 'pointer';
 }
 function sheet(k){return new Promise(r=>{if(ready[k])return r(true);const i=new Image();i.onload=()=>{ready[k]=true;r(true)};i.onerror=()=>r(false);i.src=BASE+k+'.png'})}
 function setKind(k){
  if(k===null){el.style.display='none';kind=null;return}
  if(k===kind)return;
  sheet(k).then(ok=>{if(!ok)return;kind=k;frame=0;t0=performance.now();const m=man[k];el.style.backgroundImage='url('+BASE+k+'.png)';el.style.backgroundSize=(m.frames*SHOW)+'px '+SHOW+'px';paint();if(inside)el.style.display='block'})
 }
 function paint(){if(!man||!kind)return;const m=man[kind];el.style.backgroundPosition=(-frame*SHOW)+'px 0';el.style.transform='translate3d('+Math.round(x-m.hx*SHOW/m.size)+'px,'+Math.round(y-m.hy*SHOW/m.size)+'px,0)'}
 function tick(now){
  raf=requestAnimationFrame(tick);
  if(!kind||!inside)return;
  const m=man[kind];
  {let n=0;while(now-t0>=m.d[frame]&&n++<m.frames){t0+=m.d[frame];frame=(frame+1)%m.frames}}   // anima sempre: a opção "reduzir animações" do Windows deixava o cursor parado
  paint();
 }
 function start(){
  el=document.createElement('div');el.id='gtacur';document.body.appendChild(el);
  root.classList.add('gtacur-on');
  document.addEventListener('mousemove',e=>{x=e.clientX;y=e.clientY;if(!inside){inside=true;if(kind)el.style.display='block'}},{passive:true});
  document.addEventListener('mouseover',e=>setKind(kindOf(e.target)),{passive:true});
  document.documentElement.addEventListener('mouseleave',()=>{inside=false;el.style.display='none'});
  document.documentElement.addEventListener('mouseenter',()=>{inside=true;if(kind)el.style.display='block'});
  window.addEventListener('blur',()=>{inside=false;el.style.display='none'});
  sheet('pointer').then(()=>{kind=null;setKind('pointer')});
  raf=requestAnimationFrame(tick);
 }
 function stop(){cancelAnimationFrame(raf);root.classList.remove('gtacur-on');if(el){el.remove();el=null}kind=null}
 function setOn(v){on=v;try{localStorage.setItem(KEY,v?'on':'off')}catch(e){}
  const b=document.getElementById('curtog');if(b){b.textContent='Cursor GTA VI: '+(v?'ligado':'desligado');b.setAttribute('aria-pressed',v)}
  if(v&&man&&!el)start();else if(!v)stop()}
 document.addEventListener('DOMContentLoaded',()=>{const b=document.getElementById('curtog');if(b)b.onclick=()=>setOn(!on);setOn(on)});
 fetch(BASE+'manifest.json').then(r=>r.json()).then(j=>{if(!j||!j.pointer)return;man=j;if(on&&document.body&&!el)start()}).catch(()=>{});
})();
