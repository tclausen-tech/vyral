/* ---------- modelo BeeSports (m13, 1080×1080): faixa verde no topo (sirene + categoria + selo + título em até 2 linhas),
   2 fotos lado a lado separadas por um filete verde-limão e rodapé preto com o site. Medidas tiradas do PSD VYRAL_BEESPORTES. ---------- */
const C13={HD:200,FS:43.8,PITCH:56,W:860,X:187,LIME:'#DEFF54',CATFS:36.8};
const c13U=typeof d11Units==='function'?d11Units:require('./17a-diagramacao-texto.js').d11Units;
/* "O novo **HYPE** ou DECEPÇÃO?" → palavras [{t,b}] ; b = destaque (entre ** ou toda em maiúsculas com 2+ letras) */
function c13Words(txt){
 return String(txt).replace(/\s+$/,'').split(/\s+/).filter(Boolean).map(w=>{
  const mk=/\*\*/.test(w),t=w.replace(/\*\*/g,''),L=t.replace(/[^\p{L}]/gu,'');
  return {t,b:mk||(L.length>=2&&L===L.toUpperCase()&&L!==L.toLowerCase())};
 }).filter(w=>w.t);
}
/* quebra "gulosa": enche a 1ª linha até onde couber (como no exemplo) e empurra "o/de/te" soltos no fim para a linha de baixo */
const c13E=typeof d11End==='function'?d11End:require('./17a-diagramacao-texto.js').d11End;
function c13Greedy(U,wd,sp,W,maxL){
 const n=U.length,L=[];let a=0;
 while(a<n){
  let b=a,w=0;
  while(b<n&&(b===a||w+sp+wd[b]<=W)){w+=(b>a?sp:0)+wd[b];b++}
  if(b<n&&b-a>1&&c13E(U[b-1])===2){b--}                   // artigo/preposição não fica sozinho no fim da linha
  L.push([a,b]);a=b;
 }
 return L.length<=maxL?L:null;
}
function c13Fit(words,m){
 const U=c13U(words);
 // a fonte NÃO diminui: se passar de 2 linhas, o texto continua e a faixa verde cresce para baixo (como nos outros modelos)
 const wd=m.wd(U,1),sp=m.sp(1),br=c13Greedy(U,wd,sp,m.W,Infinity);
 return{lines:br.map(([a,b])=>[].concat(...U.slice(a,b).map(u=>u.ws))),sc:1};
}
function c13W(t,fs,b){let m=c13W.e;if(!m){m=c13W.e=document.createElement('div');m.style.cssText='position:absolute;left:-9999px;top:0;visibility:hidden;white-space:pre;font-family:Montserrat,Arial,sans-serif;line-height:1';document.body.appendChild(m)}
 m.style.fontSize=fs+'px';m.style.fontWeight=b?700:600;m.textContent=t;return m.getBoundingClientRect().width}
function renderC13(){
 const m=$('mdl').value;$('c13w').style.display=m==='m13'?'flex':'none';
 if(m!=='m13')return;
 const q=s=>document.querySelector('#card '+s),lay=$('lay').value;
 // categoria + selo verificado
 const cat=q('.c13cat'),cv=($('cat').value||'').trim();cat.textContent=cv;
 const cw=cv?c13W(cv,C13.CATFS,true):0;
 const vf=q('.c13vf');vf.style.display=cv?'':'none';vf.style.left=Math.round(255+cw+11)+'px';
 // título: até 2 linhas, quebra equilibrada (a mesma lógica do modelo itálico)
 const z=(Number($('c13s').value)||100)/100,fs0=C13.FS*z;
 const words=c13Words(curly($('ttl').value));
 const wd=(U,sc)=>U.map(u=>u.ws.reduce((a,w,i)=>a+(i?c13W(' ',fs0*sc,false):0)+c13W(w.t,fs0*sc,w.b),0));
 const box=q('.c13tt');box.innerHTML='';
 const r=words.length?c13Fit(words,{W:C13.W,maxL:99,wd,sp:sc=>c13W(' ',fs0*sc,false)}):{lines:[],sc:1},fs=fs0*r.sc,pitch=C13.PITCH*z*r.sc;
 r.lines.forEach((ws,i)=>{const d=document.createElement('div');d.className='c13l';d.style.cssText='top:'+(Math.round(C13.T0+i*pitch-0))+'px;font-size:'+fs.toFixed(2)+'px';
  ws.forEach((w,k)=>{const s=document.createElement('span');s.textContent=(k?' ':'')+w.t;if(w.b)s.className='b';d.appendChild(s)});box.appendChild(d)});
 // faixa verde: 200 px com até 2 linhas; cada linha a mais empurra tudo para baixo
 const HD=Math.max(200,Math.round(C13.T0+(r.lines.length-1)*pitch+68*z)),H=curH();C13.HD=HD;
 const hd=q('.c13hd');hd.style.height=HD+'px';const sv=q('.c13svg');sv.setAttribute('height',HD);sv.setAttribute('viewBox','0 0 1080 '+HD);
 const sh=sv.children;sh[0].setAttribute('height',HD);sh[1].setAttribute('points','1080,'+(HD-61)+' 1080,'+HD+' 486,'+HD);sh[2].setAttribute('points','0,0 200,0 '+(200-.3*HD).toFixed(1)+','+HD+' 0,'+HD);
 q('.c13logo').style.top=Math.round(41+(HD-200)/2)+'px';
 q('.c13ft').style.top=(H-72)+'px';
 // filete entre as fotos (só quando há 2 fotos)
 const dv=q('.c13div'),ah=H-HD-72;
 dv.style.cssText=lay==='one'?'display:none':lay==='stack'?'display:block;left:0;top:'+Math.round(HD+(ah-6)/2)+'px;width:1080px;height:6px':'display:block;left:537px;top:'+HD+'px;width:6px;height:'+ah+'px';
 q('.c13site').textContent=$('c13site').value.trim();
}
C13.T0=76;
if(typeof document!=='undefined'){
 ['ttl','cat','c13site','c13s'].forEach(i=>$(i).addEventListener('input',render));$('lay').addEventListener('change',render);
 C13.logo0=document.querySelector('#card .c13logo').getAttribute('src');
 $('c13lf').addEventListener('change',e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{document.querySelector('#card .c13logo').setAttribute('src',r.result);$('c13lr').style.display='';render()};r.readAsDataURL(f)});
 $('c13lr').onclick=()=>{document.querySelector('#card .c13logo').setAttribute('src',C13.logo0);$('c13lr').style.display='none';$('c13lf').value='';render()};
 /* igual ao modelo Tweet: cola o link, o texto do tweet vira o Título e as fotos/vídeo entram nos slots (1 = tela cheia, 2 = lado a lado) */
 $('c13go').onclick=async()=>{
  const st=$('c13st'),url=$('c13url').value.trim();if(!url){st.textContent='Cole o link do tweet.';return}
  st.textContent='Buscando…';$('c13go').disabled=true;
  try{
   const j=await tweetFetch(url);let msg='Pronto!';
   if(j.text){$('ttl').value=j.text.replace(/https?:\/\/\S+/g,'').replace(/\s*\n\s*/g,' ').replace(/\s{2,}/g,' ').trim();msg+=' Título preenchido com o texto do tweet.'}
   if($('c13au').checked&&(j.name||j.handle))$('cat').value=(j.name||j.handle).slice(0,40);
   const mm=await tweetMedia(j,st);msg+=mm||' Esse tweet não tem fotos nem vídeo: use as do passo "Fotos".';
   st.textContent=msg;render();
  }catch(e){st.textContent='Erro: '+e.message+' Você pode preencher à mão.'}
  $('c13go').disabled=false;
 };
 Promise.all([document.fonts.load('600 20px Montserrat'),document.fonts.load('700 20px Montserrat')]).then(()=>render()).catch(()=>{});
}
if(typeof module!=='undefined')module.exports={c13Words,c13Greedy};
