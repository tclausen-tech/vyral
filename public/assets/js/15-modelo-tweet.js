/* ---------- modelo Tweet (m9): bloco de tweet + fotos + logo do Uoow no centro ---------- */
const TW9={h:260,avatar:''};
const tw9fmt=(ms)=>{const d=new Date(ms);return String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0')+'/'+d.getFullYear()};
function renderTweet(){
 const m=$('mdl').value;$('c9w').style.display=m==='m9'?'flex':'none';
 if(m!=='m9')return;
 const q=(s)=>document.querySelector('#card '+s);
 q('.c9n').textContent=$('c9nm').value.trim()||'Nome';
 q('.c9vfi').style.display=$('c9vf').checked?'':'none';
 const dt=$('c9dton').checked&&$('c9dt').value.trim();$('c9dt').style.display=$('c9dton').checked?'':'none';
 const hd=($('c9hd').value||'').trim().replace(/^@/,'');
 q('.c9h').textContent=(hd?'@'+hd:'')+(dt?' · '+dt:'');
 q('.c9t').textContent=$('c9tx').value;
 const im=q('.c9av');if(TW9.avatar){if(im.getAttribute('src')!==TW9.avatar)im.src=TW9.avatar;im.style.display='block'}else{im.removeAttribute('src');im.style.display='none'}
 const lg=q('.c9logo'),src=(document.querySelector('#card .circ')||{getAttribute(){return ''}}).getAttribute('src');if(src&&lg.getAttribute('src')!==src)lg.setAttribute('src',src);
 const tw=q('.c9tw');TW9.h=Math.max(200,Math.ceil(tw.offsetHeight));            // altura real do bloco: as fotos começam logo abaixo
 const H=curH(),lay=$('lay').value,A=H-TW9.h,sz=+$('c9ls').value||147;
 lg.style.setProperty('--d',lay==='one'?'none':'block');                                 // 1 tela = sem logo
 lg.style.width=lg.style.height=sz+'px';
 lg.style.left=Math.round(540-sz/2+(+$('c9lx').value||0))+'px';
 lg.style.top=Math.round(TW9.h+A/2-sz/2+(+$('c9ly').value||0))+'px';
}
['c9nm','c9hd','c9tx','c9dt','c9lx','c9ly','c9ls'].forEach(i=>$(i).addEventListener('input',render));
$('c9lr').onclick=()=>{$('c9lx').value=0;$('c9ly').value=0;$('c9ls').value=147;render()};
['c9vf','c9dton'].forEach(i=>$(i).addEventListener('change',render));
$('lay').addEventListener('change',render);
$('c9avf').addEventListener('change',e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{TW9.avatar=r.result;render()};r.readAsDataURL(f)});
$('c9go').onclick=async()=>{
 const st=$('c9st'),url=$('c9url').value.trim();if(!url){st.textContent='Cole o link do tweet.';return}
 st.textContent='Buscando…';$('c9go').disabled=true;
 try{
  const r=await fetch('/api/tweet',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url})}),j=await r.json();
  if(!r.ok)throw new Error(j.error||'Não consegui ler o tweet.');
  $('c9nm').value=j.name||j.handle;$('c9hd').value=j.handle||'';$('c9tx').value=j.text||'';$('c9vf').checked=!!j.verified;
  $('c9dt').value=j.createdAt?tw9fmt(j.createdAt):'';TW9.avatar=j.avatar||'';
  let msg=j.avatar?'Pronto! Confira o texto e a data antes de publicar.':'Pronto, mas sem a foto do perfil: envie uma em "Foto do perfil".';
  const MP='/api/tweet/media?u=',mk=(bl,k)=>new File([bl],'tweet-'+k+'.'+((bl.type.split('/')[1]||'jpg').replace('quicktime','mov')),{type:bl.type});
  const vids=j.videos||[],urls=j.photoUrls||[],nph=Math.max((j.photos||[]).length,urls.length),tot=nph+Math.min(vids.length,1);
  if(tot){                                                                      // fotos/vídeo do tweet entram nos slots do card
   [0,1,2].forEach(n=>{if(S[n].el&&S[n].video)S[n].el.pause();S[n]={el:null,video:false};$('f'+n).value='';$('z'+n).value=100;$('x'+n).value=50;$('y'+n).value=50});
   $('lay').value=tot>=2?'side':'one';$('lay').dispatchEvent(new Event('change'));
   let ok=0,k=0,fail=[];
   if(vids.length){
    st.textContent='Baixando o vídeo do tweet…';
    try{const r2=await fetch(MP+encodeURIComponent(vids[0].url));if(!r2.ok)throw new Error((await r2.json().catch(()=>({}))).error||('erro '+r2.status));const bl=await r2.blob();load(k++,mk(bl,0));ok++}
    catch(e){fail.push('vídeo ('+(/maior que o limite/.test(e.message)?'muito grande: use um vídeo menor ou suba à mão':e.message)+')');if(vids[0].thumb){try{const r3=await fetch(MP+encodeURIComponent(vids[0].thumb));if(r3.ok){load(k++,mk(await r3.blob(),0));msg+=' (usei a capa do vídeo)'}}catch(_){}}}
   }
   for(let i=0;i<nph&&k<3;i++){
    try{
     let bl;
     if(j.photos&&j.photos[i])bl=await (await fetch(j.photos[i])).blob();
     else{const r2=await fetch(MP+encodeURIComponent(urls[i]));if(!r2.ok)throw new Error('erro '+r2.status);bl=await r2.blob()}
     load(k++,mk(bl,i));ok++;
    }catch(e){fail.push('foto '+(i+1))}
   }
   msg+=ok?(' Mídia do tweet colocada no card ('+ok+(vids.length?', com vídeo':'')+').'):' Não consegui baixar a mídia do tweet.';
   if(fail.length)msg+=' Falhou: '+fail.join(', ')+' — suba à mão no passo "Fotos".';
   if(k<tot)$('lay').value=k>=2?'side':'one',$('lay').dispatchEvent(new Event('change'));
  }
  st.textContent=msg;render();
 }catch(e){st.textContent='Erro: '+e.message+' Você pode preencher os campos à mão.'}
 $('c9go').disabled=false;
};
document.fonts.load('600 20px Poppins').then(()=>document.fonts.load('400 20px Poppins')).then(()=>render()).catch(()=>{});
