/* ---------- modelo Clean (m8): foto + degradê + título + etiqueta com contorno ---------- */
const C8={logo:''};
function renderClean(){
 const m=$('mdl').value;$('c8w').style.display=m==='m8'?'flex':'none';
 if(m!=='m8')return;
 const col=$('c8col').value||'#ff6200',box=document.querySelector('.c8box'),lab=document.querySelector('.c8lab');
 box.style.borderColor=col;
 const v=($('cat').value||'').trim(),i=v.indexOf('.'),a=i<0?v:v.slice(0,i),b=i<0?'':v.slice(i);
 lab.firstChild.textContent=a;lab.lastChild.textContent=b;
 box.style.width=Math.round(lab.offsetWidth+147)+'px';        // texto + 93+17 de recuo + 37 de respiro (medidas do PSD)
 const im=$('c8img');im.style.display=C8.logo?'block':'none';if(C8.logo&&im.getAttribute('src')!==C8.logo)im.src=C8.logo;
 $('c8lr').style.display=C8.logo?'':'none';
}
$('c8col').addEventListener('input',render);$('cat').addEventListener('input',render);
$('c8logo').addEventListener('change',e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{C8.logo=r.result;render()};r.readAsDataURL(f)});
$('c8lr').onclick=()=>{C8.logo='';$('c8logo').value='';$('c8img').removeAttribute('src');render()};
Promise.all(["700 20px Poppins","400 20px Poppins"].map(f=>document.fonts.load(f))).then(()=>render()).catch(()=>{});
