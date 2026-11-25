/* ---------- conta e equipe ---------- */
async function teamLoad(){
 const box=$('tlist');
 try{const us=await PJ('/api/users');box.innerHTML='';
  for(const u of us){
   const d=document.createElement('div');d.className='urow';
   d.innerHTML='<div class="av">'+esc((u.name||'?')[0])+'</div><div class="ui"><b>'+esc(u.name)+'</b><span>'+esc(u.email)+' · '+(u.role==='admin'?'administrador':'membro')+' · '+(u.lastLogin?'último acesso '+ago(u.lastLogin):'nunca entrou')+'</span></div><span class="ntag '+(u.status==='ativo'?'g':'e')+'">'+esc(u.status)+'</span>';
   const bar=document.createElement('div');bar.className='ua';
   const act=async(a,body)=>{try{await PJ('/api/users/'+u.id+'/'+a,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body||{})});teamLoad()}catch(e){alert(e.message)}};
   const add=(t,fn,conf)=>{const b=document.createElement('button');b.type='button';b.textContent=t;b.className='mini sec';b.onclick=()=>{if(conf&&!confirm(conf))return;fn()};bar.appendChild(b)};
   add('Nova senha',()=>{const pw=prompt('Nova senha para '+u.name+' (mínimo 8 caracteres):');if(pw)act('password',{password:pw})});
   if(u.id!==ME.id){
    if(u.status==='ativo')add('Bloquear',()=>act('block'),'Bloquear '+u.name+'?');else add('Desbloquear',()=>act('unblock'));
    if(u.role!=='admin')add('Tornar admin',()=>act('admin'));else add('Tirar admin',()=>act('member'));
    add('Remover',()=>act('delete'),'Remover '+u.name+' da equipe?')}
   d.appendChild(bar);box.appendChild(d)}
 }catch(e){box.innerHTML='<div class="err">'+esc(e.message)+'</div>'}}
$('tform').onsubmit=async e=>{e.preventDefault();$('terr').textContent='';
 try{await PJ('/api/users',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:$('tn').value,email:$('te').value,password:$('tp').value,role:$('tr').value})});$('tform').reset();teamLoad()}catch(err){$('terr').textContent=err.message}};
let ME={};
(async()=>{try{ME=await PJ('/api/me');
 $('me').hidden=false;$('mename').textContent=ME.name;$('merole').textContent=ME.role==='admin'?'Administrador':'Membro';$('meav').textContent=(ME.name||'?')[0];
 $('who').textContent=ME.name+(ME.email?' · '+ME.email:'');
 $('n-team').hidden=ME.role!=='admin'||!!ME.viaPassword;
 $('pw').hidden=!!ME.viaPassword;
}catch(e){}})();
$('pw').onclick=async()=>{const cur=prompt('Senha atual:');if(!cur)return;const nw=prompt('Nova senha (mínimo 8 caracteres):');if(!nw)return;
 try{await PJ('/api/me/password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({current:cur,next:nw})});alert('Senha alterada.')}catch(e){alert(e.message)}};
$('logout').onclick=async()=>{try{await fetch('/logout',{method:'POST'})}catch(e){}location.href='/login'};


$('tbk').onclick=async()=>{const st=$('tbkst');try{const r=await PJ('/api/users/backup');
 try{await navigator.clipboard.writeText(r.backup);st.textContent='Copiado ('+r.backup.length+' caracteres). Cole em Variables › USERS_BACKUP no Railway e salve.'}
 catch(e){prompt('Copie este texto e cole em USERS_BACKUP:',r.backup)}
 }catch(e){st.textContent='Erro: '+e.message}};
