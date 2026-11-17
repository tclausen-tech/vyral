/* ---------- P&B ---------- */
[0,1,2].forEach(n=>$('bw'+n).addEventListener('change',()=>drawAll()));
$('bwall').onclick=()=>{const all=[0,1,2].every(n=>$('bw'+n).checked);[0,1,2].forEach(n=>$('bw'+n).checked=!all);$('bwall').textContent=all?'Deixar todas as fotos em P&B':'Voltar todas as fotos para colorido';drawAll()};
