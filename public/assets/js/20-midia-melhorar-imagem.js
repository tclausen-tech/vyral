/* ---------- melhorar imagem (Adobe Firefly) ---------- */
fetch('/api/upscale/info').then(r=>r.json()).then(j=>{UP.on=!!j.enabled;render()}).catch(()=>{});
async function upPrep(f){
 const url=URL.createObjectURL(f),i=await new Promise((ok,no)=>{const m=new Image();m.onload=()=>ok(m);m.onerror=()=>no(new Error('Não consegui ler a imagem.'));m.src=url});
 const big=Math.max(i.naturalWidth,i.naturalHeight);
 if(f.size<7e6&&big<=3000&&/^image\/(jpeg|png|webp)$/.test(f.type)){URL.revokeObjectURL(url);return await new Promise(r=>{const fr=new FileReader();fr.onload=()=>r(fr.result);fr.readAsDataURL(f)})}
 const k=Math.min(1,2500/big),c=document.createElement('canvas');c.width=Math.round(i.naturalWidth*k);c.height=Math.round(i.naturalHeight*k);c.getContext('2d').drawImage(i,0,0,c.width,c.height);URL.revokeObjectURL(url);return c.toDataURL('image/jpeg',.92)}
async function upWait(id,say){
 const T0=Date.now(),L={ENVIADO:'Enviando…',CREATED:'Na fila da Adobe…',IN_PROGRESS:'Melhorando a imagem…'};
 for(;;){await new Promise(r=>setTimeout(r,2500));
  if(Date.now()-T0>6*60e3)throw new Error('Demorou demais. Tente de novo.');
  const j=await PJ('/api/upscale/'+id);
  if(j.status==='ERRO')throw new Error(j.error||'Falha ao melhorar a imagem.');
  if(j.status==='PRONTO')return;say(L[j.status]||'Processando…')}}
async function upCard(n){
 if(UP.busy||!S[n].file)return;UP.busy=true;const say=t=>{$('upm'+n).textContent=t};$('upb'+n).disabled=true;
 try{say('Preparando…');const image=await upPrep(S[n].file);
  say('Enviando…');const {id}=await PJ('/api/upscale',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({image,scale:$('ups'+n).value,flavor:$('upf'+n).value})});
  await upWait(id,say);
  const r=await fetch('/api/upscale/'+id+'/image');if(!r.ok)throw new Error('Não consegui baixar a imagem pronta.');
  const bl=await r.blob();load(n,new File([bl],'foto-hd-'+n+'.'+(bl.type.split('/')[1]||'png'),{type:bl.type}));
  say('Pronto! Imagem melhorada e aplicada no card.')
 }catch(e){say('Erro: '+e.message)}finally{UP.busy=false;render()}}
[0,1,2].forEach(n=>$('upb'+n).onclick=()=>upCard(n));
async function newsUp(it){
 const ps=(it.media||[]).map((m,i)=>[m,i]).filter(([m])=>m.type==='photo'&&!m.hd);
 if(!ps.length){nmsg('As fotos desta notícia já foram melhoradas.');return}
 if(!UP.on){nmsg('Faltam as chaves do Adobe Firefly no servidor (FIREFLY_CLIENT_ID / FIREFLY_CLIENT_SECRET).',true);return}
 try{let k=0;for(const [m,i] of ps){k++;const say=t=>nmsg('Foto '+k+' de '+ps.length+': '+t);say('enviando…');
   const {id}=await nJ('/api/upscale','POST',{newsId:it.id,index:i,scale:2,flavor:'photo'});await upWait(id,say);
   await nJ('/api/upscale/'+id+'/apply','POST',{newsId:it.id,index:i})}
  nmsg('Fotos melhoradas.');newsLoadItems(true)}catch(e){nmsg(e.message,true)}}
