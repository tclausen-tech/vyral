/* ---------- UOOW Azul Claro (m3) e Azul Escuro (m4): o retângulo do título cresce junto com o texto (como no Rosa Neon) ---------- */
/* O quadro é uma imagem fixa. Para crescer, o cabeçalho é recomposto num canvas: uma linha "lisa" do meio do cabeçalho é esticada
   e a borda de baixo desce junto; o resto do quadro (laterais, rodapé) fica no lugar. A área das fotos acompanha (ver areaOf). */
const AZC={A3:150,B3:195,A4:215,H4:236,k3:'',k4:''};
function azImg(el){if(!el._o){el._o=el.getAttribute('src');el._im=new Image();el._im.onload=()=>{AZC.k3=AZC.k4='';render()};el._im.src=el._o}return el._im}
function renderAz(){
 const m=$('mdl').value;AZ.d=0;if(m!=='m3'&&m!=='m4')return;
 const q=s=>document.querySelector('#card '+s);
 if(m==='m3'){const need=76+Math.ceil(q('.azttl').offsetHeight)+17;AZ.d=Math.max(0,Math.min(Math.round(need-195),280));azFrame3(q('.azfull'))}
 else{const need=115+Math.ceil(q('.esttl').offsetHeight)+13;AZ.d=Math.max(0,Math.min(Math.round(need-236),300));azFrame4(q('.eshdr'),q('.esovl'))}
}
function azFrame3(el){
 const im=azImg(el),d=AZ.d,k='3|'+d;if(!im.naturalWidth||AZC.k3===k)return;AZC.k3=k;
 if(!d){el.src=el._o;return}
 const A=AZC.A3,B=AZC.B3,c=document.createElement('canvas');c.width=c.height=1080;const x=c.getContext('2d');x.imageSmoothingEnabled=false;
 x.drawImage(im,0,B,1080,1080-B,0,B,1080,1080-B);          // laterais + rodapé (não mexem)
 x.drawImage(im,0,A,1080,1,0,A,1080,d);                    // miolo do cabeçalho esticado
 x.drawImage(im,0,0,1080,A,0,0,1080,A);                    // topo: logo, sirene, botão
 x.drawImage(im,0,A,1080,B-A,0,A+d,1080,B-A);              // borda de baixo do cabeçalho, deslocada
 el.src=c.toDataURL('image/png')}
function azFrame4(hd,ov){
 const imh=azImg(hd),imo=azImg(ov),d=AZ.d,k='4|'+d;if(!imh.naturalWidth||!imo.naturalWidth||AZC.k4===k)return;AZC.k4=k;
 if(!d){hd.src=hd._o;ov.src=ov._o;hd.style.height=ov.style.height=ov.style.top='';return}
 const A=AZC.A4,H=AZC.H4,c=document.createElement('canvas');c.width=1080;c.height=H+d;let x=c.getContext('2d');x.imageSmoothingEnabled=false;
 x.drawImage(imh,0,0,1080,A,0,0,1080,A);x.drawImage(imh,0,A,1080,1,0,A,1080,d);x.drawImage(imh,0,A,1080,H-A,0,A+d,1080,H-A);
 hd.src=c.toDataURL('image/png');hd.style.height=(H+d)+'px';
 const c2=document.createElement('canvas');c2.width=1080;c2.height=844-d;x=c2.getContext('2d');x.drawImage(imo,0,d,1080,844-d,0,0,1080,844-d);
 ov.src=c2.toDataURL('image/png');ov.style.top=(H+d)+'px';ov.style.height=(844-d)+'px'}
