/* ---------- modelo Pr. Ezequias Silva (m14), só vertical 1080 × 1920 ----------
   Medidas tiradas do PSD: título 32 px / linhas a cada 35 px, em MAIÚSCULAS, centralizado na coluna esquerda (x = 313,7),
   1ª linha com a base em y = 1387,3 (cabem 4 linhas até o logo; com mais, o bloco inteiro sobe); tarja vermelha (categoria) em y = 1274,5
   com 60,4 px de altura e texto de 28 px; "@" no meio da tela e rodapé em texto vivo. A fonte do PSD (Acumin) é paga: Montserrat ExtraBold
   inclinada no título/tarja e Barlow Black Itálico no rodapé ficam com as mesmas larguras.
   A quebra é balanceada (mesma lógica do modelo Manchete itálica): linhas parecidas, sem "o/de/da" sozinho no fim e sem palavra órfã. */
const C14={CX:313.7,B0:1387.3,FS:33,PITCH:35,W:556,PY:1274.5,PCX:313.2,PFS:29,PAD:28,ASC:.968,DESC:.251,KEEP:4};
function c14W(t,fs){let m=c14W.e;if(!m){m=c14W.e=document.createElement('div');m.style.cssText='position:absolute;left:-9999px;top:0;visibility:hidden;white-space:pre;font-family:Montserrat,Arial,sans-serif;font-weight:800;font-style:italic';document.body.appendChild(m)}
 m.style.fontSize=fs+'px';m.textContent=t;return m.getBoundingClientRect().width}
/* quebra os parágrafos em linhas (≤ W px); se uma palavra sozinha não couber, reduz só aquele caso */
function c14Lines(paras,fs0,W,measure){
 const U0=typeof c12U==='function'?c12U:require('./17a-diagramacao-texto.js').d11Units,BR=typeof c12Break==='function'?c12Break:require('./18-modelo-manchete-italico.js').c12Break;
 let fs=fs0;
 for(let k=0;k<14;k++){
  const L=[];let ok=true;
  for(const ws of paras){const U=U0(ws);if(!U.length)continue;
   const wd=U.map(u=>measure(u.ws.map(w=>w.t).join(' '),fs)),sp=measure('a a',fs)-measure('aa',fs),br=BR(U,wd,sp,W,16);
   if(!br){ok=false;break}
   br.forEach(([a,b])=>L.push([].concat(...U.slice(a,b).map(u=>u.ws))))}
  if(ok)return{lines:L.length?L:[[]],fs,sc:fs/fs0};
  fs*=.94;
 }
 return{lines:[[]],fs,sc:fs/fs0};
}
function renderC14(){
 const m=$('mdl').value;$('c14w').style.display=m==='m14'?'flex':'none';const ew=$('endcw');if(ew)ew.style.display=m==='m14'?'none':'flex';
 if(m!=='m14'){C14.last=m;return}
 if(C14.last!=='m14'){C14.last='m14';$('lay').value='one';$('lay').dispatchEvent(new Event('change'));return}   // ao escolher o modelo: foto de fundo única
 const card=$('card'),$q=s=>card.querySelector(s);
 const hd=$q('.c14hd'),fh=$q('.c14fh');
 hd.textContent=($('c14hd').value||'').trim().toUpperCase();hd.style.visibility=hd.textContent?'visible':'hidden';
 fh.textContent=($('c14rd').value||'').trim().toUpperCase();
 const z=(Number($('c14s').value)||100)/100;
 const paras=curly($('ttl').value).replace(/\*\*/g,'').replace(/\s+$/,'').toUpperCase().split('\n').map(p=>p.split(/\s+/).filter(Boolean).map(t=>({t})));
 const {lines,fs,sc}=c14Lines(paras,C14.FS*z,C14.W,c14W),pitch=C14.PITCH*z*sc,n=lines.length;
 const first=n>C14.KEEP?C14.B0-(n-C14.KEEP)*pitch:C14.B0,up=first-C14.B0;   // sobe quando passa de 4 linhas
 const box=$q('.c14tt');box.innerHTML='';
 lines.forEach((ws,i)=>{const d=document.createElement('div');d.className='c14l';
  const top=first+i*pitch-((pitch-(C14.ASC+C14.DESC)*fs)/2+C14.ASC*fs);
  d.style.cssText='left:'+(C14.CX-600).toFixed(1)+'px;width:1200px;top:'+top.toFixed(1)+'px;font-size:'+fs.toFixed(2)+'px;line-height:'+pitch.toFixed(2)+'px';
  d.textContent=ws.map(w=>w.t).join(' ');box.appendChild(d)});
 const pill=$q('.c14pill'),cat=($('cat').value||'').trim().toUpperCase();
 pill.textContent=cat;pill.style.visibility=cat?'visible':'hidden';
 if(cat){pill.style.width='auto';pill.style.padding='0 '+C14.PAD+'px';pill.style.boxSizing='border-box';pill.style.minWidth='120px';pill.style.left='0px';pill.style.top=(C14.PY+up).toFixed(1)+'px';const w=pill.offsetWidth||(c14W(cat,C14.PFS)+2*C14.PAD);pill.style.left=(C14.PCX-w/2).toFixed(1)+'px'}
}
if(typeof document!=='undefined'){['ttl','cat','c14hd','c14rd','c14s'].forEach(id=>{const e=$(id);e&&e.addEventListener('input',render)});
 Promise.all([document.fonts.load('italic 800 20px Montserrat'),document.fonts.load('italic 900 20px BarlowEz')]).then(()=>render()).catch(()=>{})}
if(typeof module!=='undefined')module.exports={c14Lines};
