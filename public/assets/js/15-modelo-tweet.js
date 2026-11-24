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
  if(j.photos&&j.photos.length){                                                // fotos do tweet entram nos slots do card
   [0,1,2].forEach(n=>{if(S[n].el&&S[n].video)S[n].el.pause();S[n]={el:null,video:false};$('f'+n).value='';$('z'+n).value=100;$('x'+n).value=50;$('y'+n).value=50});
   $('lay').value=j.photos.length>=2?'side':'one';$('lay').dispatchEvent(new Event('change'));
   for(let k=0;k<j.photos.length;k++){const bl=await (await fetch(j.photos[k])).blob();load(k,new File([bl],'tweet-'+k+'.'+(bl.type.split('/')[1]||'jpg'),{type:bl.type}))}
   msg+=' '+j.photos.length+(j.photos.length>1?' fotos do tweet foram colocadas':' foto do tweet foi colocada')+' no card.';
  }else if(j.hasVideo)msg+=' O tweet tem vídeo: suba o vídeo à mão no passo "Fotos".';
  st.textContent=msg;render();
 }catch(e){st.textContent='Erro: '+e.message+' Você pode preencher os campos à mão.'}
 $('c9go').disabled=false;
};
document.fonts.load('600 20px Poppins').then(()=>document.fonts.load('400 20px Poppins')).then(()=>render()).catch(()=>{});
