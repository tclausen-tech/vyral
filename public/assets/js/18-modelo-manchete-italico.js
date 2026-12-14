/* ---------- modelo Manchete Itálica (m12): foto total + degradê preto embaixo + título centralizado em Poppins SemiBold Itálico ----------
   Medidas tiradas do exemplo: fonte 64 px, espaçamento entre letras −4,2 px, linhas a cada 76 px, bloco centrado em y = 1166,
   largura útil ≈1010 px (margem de ~35 px). A quebra é balanceada: linhas parecidas, sem "o/de/da" sozinho no fim e sem palavra órfã. */
const c12U=typeof d11Units==='function'?d11Units:require('./17a-diagramacao-texto.js').d11Units,c12E=typeof d11End==='function'?d11End:require('./17a-diagramacao-texto.js').d11End;
const C12={FS:64,LS:-4.2,PITCH:76,CY:1166,W:1010};
/* melhor quebra de U (unidades com larguras wd) em ≤ maxL linhas de largura ≤ W → [[ini,fim),…] ; null se não couber */
function c12Break(U,wd,sp,W,maxL){
 const n=U.length;if(!n)return[];
 const cost=Array.from({length:n+1},()=>Array(maxL+1).fill(Infinity)),from=Array.from({length:n+1},()=>Array(maxL+1).fill(0));
 cost[0][0]=0;
 for(let j=1;j<=n;j++)for(let l=1;l<=maxL;l++){
  let w=0;
  for(let i=j-1;i>=0;i--){
   w+=wd[i]+(i<j-1?sp:0);if(w>W)break;
   if(cost[i][l-1]===Infinity)continue;
   const slack=(W-w)/W,last=j===n;
   let c=slack*slack*(last?500:1000)+400;                                    // 400 = custo por linha
   if(!last){const e=c12E(U[j-1]),one=U[j-1].ws[U[j-1].ws.length-1].t.replace(/[^\p{L}]/gu,'').length<2;c+=e===2?(one?0:200):e===1?40:0}                  // "o/de/da" no fim da linha: leve preferência contra (o exemplo de referência termina linha em "o")
   if(last&&l>1&&w<.3*W)c+=1500;                                              // palavra órfã na última linha
   if(cost[i][l-1]+c<cost[j][l]){cost[j][l]=cost[i][l-1]+c;from[j][l]=i}
  }
 }
 let bl=0,bc=Infinity;for(let l=1;l<=maxL;l++)if(cost[n][l]<bc){bc=cost[n][l];bl=l}
 if(bc===Infinity)return null;
 const out=[];for(let j=n,l=bl;j>0;l--){const i=from[j][l];out.unshift([i,j]);j=i}
 return out;
}
/* words: [{t}] por parágrafo → linhas [[palavras]] e escala da fonte (reduz se não couber em 4 linhas) */
function c12Lines(paras,m){
 for(const sc of [1,.92,.84,.76,.68]){
  const L=[];let ok=true;
  for(const ws of paras){const U=c12U(ws);if(!U.length)continue;
   const wd=m.wd(U,sc),sp=m.sp(sc),br=c12Break(U,wd,sp,m.W,m.maxL);
   if(!br){ok=false;break}
   br.forEach(([a,b])=>L.push([].concat(...U.slice(a,b).map(u=>u.ws))))}
  if(ok&&L.length<=m.maxL)return{lines:L,sc};
  if(sc===.68)return{lines:L.length?L:[[]],sc};
 }
}
function c12W(t,fs,ls){let m=c12W.e;if(!m){m=c12W.e=document.createElement('div');m.style.cssText='position:absolute;left:-9999px;top:0;visibility:hidden;white-space:pre;font-family:Poppins,Montserrat,Arial,sans-serif;font-weight:600;font-style:italic;line-height:1';document.body.appendChild(m)}
 m.style.fontSize=fs+'px';m.style.letterSpacing=ls+'px';m.textContent=t;return m.getBoundingClientRect().width}
function renderC12(){
 const m=$('mdl').value;$('c12w').style.display=m==='m12'?'flex':'none';
 if(m!=='m12')return;
 const box=document.querySelector('.c12tt');box.innerHTML='';
 const z=(Number($('c12s').value)||100)/100,fs0=C12.FS*z,ls0=C12.LS*z;
 const paras=curly($('ttl').value).replace(/\*\*/g,'').replace(/\s+$/,'').split('\n').map(p=>p.split(/\s+/).filter(Boolean).map(t=>({t})));
 const mm={W:C12.W,maxL:4,
  wd:(U,sc)=>U.map(u=>c12W(u.ws.map(w=>w.t).join(' '),fs0*sc,ls0*sc)),
  sp:sc=>c12W('a a',fs0*sc,ls0*sc)-c12W('aa',fs0*sc,ls0*sc)};
 const {lines,sc}=c12Lines(paras,mm),fs=fs0*sc,pitch=C12.PITCH*z*sc,n=lines.length;
 let cy=C12.CY-(n-1)*pitch/2;
 lines.forEach(ws=>{const d=document.createElement('div');d.className='c12l';d.style.cssText='top:'+(cy-fs/2).toFixed(1)+'px;font-size:'+fs.toFixed(2)+'px;letter-spacing:'+(ls0*sc).toFixed(2)+'px';d.textContent=ws.map(w=>w.t).join(' ');box.appendChild(d);cy+=pitch});
}
if(typeof document!=='undefined'){$('ttl').addEventListener('input',render);$('c12s').addEventListener('input',render);
document.fonts.load('italic 600 20px Poppins').then(()=>render()).catch(()=>{})}
if(typeof module!=='undefined')module.exports={c12Lines,c12Break};
