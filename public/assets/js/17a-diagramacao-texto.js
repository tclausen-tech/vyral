/* ---------- diagramação inteligente do título (modelo JAMAP) ----------
   Recebe as palavras do título e devolve as linhas já quebradas: um trecho em negrito (o "assunto") e o resto leve,
   sem linha terminando em artigo/preposição ("da", "de", "na"…), sem palavra sozinha na última linha, números colados
   à unidade ("60%", "R$ 2 bilhões") e emoji colado à palavra anterior. Função pura: quem mede a largura é quem chama. */
const D11_HARD=new Set('a o as os um uma uns umas de da do das dos em no na nos nas ao aos à às e ou se que'.split(' '));     // nunca terminam uma linha
const D11_SOFT=new Set('com sem por para pra pro após até sob sobre entre ante contra perante desde mais como'.split(' '));    // evitar terminar uma linha
const D11_MAG=/^(mil|milh[ãa]o|milh[õo]es|bilh[ãa]o|bilh[õo]es|mi|bi|reais|real|anos?|dias?|meses|m[êe]s|horas?|km|kg|%|mil[ée]simos?)$/i;
const d11Low=t=>String(t||'').toLowerCase().replace(/[.,;:!?…"”“')\]]+$/,'').replace(/^[("“'\[]+/,'');
const d11Sym=t=>!/[\p{L}\p{N}]/u.test(t);                      // só emoji/pontuação
function d11Units(words){
 const U=[];
 for(const w of words){
  const last=U[U.length-1];
  if(last&&(d11Sym(w.t)||D11_MAG.test(w.t)&&/\d/.test(last.ws[last.ws.length-1].t)||/^R\$$/i.test(last.ws[last.ws.length-1].t)&&/\d/.test(w.t)))last.ws.push(w);
  else U.push({ws:[w],p:w.p||0});
 }
 return U;
}
const d11End=u=>{const t=u.ws[u.ws.length-1].t;return D11_HARD.has(d11Low(t))?2:D11_SOFT.has(d11Low(t))?1:0};
const d11Pause=u=>/[:;,–—-]$/.test(u.ws[u.ws.length-1].t);        // pausa natural (boa para terminar o negrito)
/* melhor quebra de U[a..b) em linhas de largura ≤ W (programação dinâmica) → {cost, br:[fim de cada linha]} */
function d11Block(U,a,b,W,wd,sp,bold){
 const n=b-a;if(n<=0)return{cost:0,br:[]};
 const f=Array(n+1).fill(Infinity),from=Array(n+1).fill(0);f[0]=0;
 for(let j=1;j<=n;j++){
  let w=0;
  for(let i=j-1;i>=0;i--){
   w+=wd[a+i]+(i<j-1?sp:0);
   if(w>W&&i<j-1)break;
   const last=j===n,slack=Math.max(0,(W-w)/W);
   let c=slack*slack*(last?120:bold?3000:1000)+260;       // negrito: buraco no fim da linha é bem pior                     // 260 = custo por linha (menos linhas é melhor)
   if(w>W)c+=1e7;                                             // palavra maior que a linha (não há o que fazer)
   if(last&&w<.32*W&&n>1&&j-i<n)c+=1400;                      // palavra/frase órfã na última linha
   if(!last){const e=d11End(U[a+j-1]);c+=e===2?(bold?250:1e5):e===1?50:0}      // no negrito, "da" no fim da linha é melhor que um buraco
   if(f[i]+c<f[j]){f[j]=f[i]+c;from[j]=i}
  }
 }
 const br=[];for(let j=n;j>0;j=from[j])br.unshift(a+j);
 return{cost:f[n],br};
}
/* words: [{t,h,p}]; m: {W, w0, cat, wd(units,bold)->[largura de cada unidade], sp(bold)} → linhas [{ws,b}] */
function c11Diag(words,m){
 const out=[];let U=d11Units(words);if(!U.length)return[{ws:[],b:true}];
 /* adornos do começo ("5.", 🚨) ficam ao lado da etiqueta; o texto começa na linha de baixo */
 let pre=[];
 if(m.cat){let k=0;while(k<U.length-1&&U[k].ws.every(w=>/^\d{1,2}[.)]$/.test(w.t)||d11Sym(w.t)))k++;
  if(k){const ws=[].concat(...U.slice(0,k).map(u=>u.ws));if(m.wd([{ws}],true)[0]<=m.w0){pre=ws;U=U.slice(k)}}}
 if(m.cat)out.push({ws:pre,b:true});                          // etiqueta sozinha (ou só com o adorno) na 1ª linha
 if(!U.length)return out;
 const n=U.length,W=m.W*.93,wB=m.wd(U,true),wL=m.wd(U,false),spB=m.sp(true),spL=m.sp(false);
 /* trecho em negrito: começa no início e termina numa fronteira boa */
 let best=null;
 /* se o texto começa com **destaque**, o negrito acompanha o destaque */
 let hl=0;while(hl<n&&U[hl].ws.every(w=>w.h))hl++;
 for(let k=1;k<=n;k++){
  const bb=d11Block(U,0,k,W,wB,spB,true);
  const nb=bb.br.length;if(nb>2)break;
  let c=bb.cost+(nb===2?450:0);
  if(nb===1){const w=U.slice(0,k).reduce((s,u,i)=>s+wB[i]+(i?spB:0),0);if(k<n)c+=Math.max(0,.5-w/W)*5000}   // negrito curto demais
  if(k<n){
   const e=d11End(U[k-1]);c+=e===2?1e5:e===1?500:0;           // negrito não termina em "da"/"de"…
   if(D11_HARD.has(d11Low(U[k].ws[0].t)))c+=1100;             // o leve não começa com "da"/"de"… (continua a frase do negrito)
   if(d11Pause(U[k-1]))c-=900;
   if(U[k].p!==U[k-1].p)c-=600;                               // o usuário já tinha separado em parágrafos
   if(hl&&k===hl)c-=1200;
   const lb=d11Block(U,k,n,W,wL,spL,false);c+=lb.cost;
   const share=k/n;c+=Math.abs(share-.4)*500;                 // negrito ≈ 40% das palavras
   c+=(nb+lb.br.length-3)*260;
   if(!best||c<best.c)best={c,k,bb,lb};
  }else{c+=600+(n>3?900:0);if(!best||c<best.c)best={c,k,bb,lb:{br:[]}}}   // tudo em negrito só se for muito curto
 }
 if(!best){const lb=d11Block(U,0,n,W,wL,spL,false);best={k:0,bb:{br:[]},lb}}
 const push=(br,from,bold)=>{let s=from;br.forEach(e=>{out.push({ws:[].concat(...U.slice(s,e).map(u=>u.ws)),b:bold});s=e})};
 push(best.bb.br,0,true);push(best.lb.br,best.k,false);
 return out;
}
if(typeof module!=='undefined')module.exports={c11Diag,d11Units,d11End};
