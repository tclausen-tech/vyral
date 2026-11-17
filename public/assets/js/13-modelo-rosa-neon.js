/* ---------- modelo UOOW Rosa Neon (m7): categoria com degradê + selo ---------- */
const GT={badge:new Image(),key:''};GT.badge.onload=()=>{GT.key='';render()};GT.badge.src='data:image/png;base64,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';
function renderGt(){
 if($('mdl').value!=='m7')return;
 const t=($('cat').value||'').toUpperCase(),key=t+'|'+(GT.badge.naturalWidth?1:0)+'|'+document.fonts.check('700 36px Montserrat');
 if(key===GT.key)return;GT.key=key;
 const F='700 36.8px Montserrat,Arial,sans-serif',K=2,m=document.createElement('canvas').getContext('2d');m.font=F;
 const tw=Math.ceil(m.measureText(t).width),W=tw+3+(GT.badge.naturalWidth?38:0)+6,Hh=56,c=document.createElement('canvas');c.width=W*K;c.height=Hh*K;
 const x=c.getContext('2d');x.scale(K,K);x.font=F;x.textBaseline='middle';
 const g=x.createLinearGradient(3,0,3+Math.max(tw,1),0);g.addColorStop(0,'#ffab6e');g.addColorStop(1,'#c043c0');x.fillStyle=g;x.fillText(t,3,29);
 if(GT.badge.naturalWidth)x.drawImage(GT.badge,3+tw+8,14,28,28);
 const im=$('gtcat');im.style.width=W+'px';im.style.height=Hh+'px';im.src=c.toDataURL('image/png')}
if(document.fonts&&document.fonts.load)document.fonts.load('700 36px Montserrat').then(()=>{GT.key='';render()}).catch(()=>{});
$('cat').addEventListener('input',renderGt);


renderGt();
