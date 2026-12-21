/* ---------- conta e equipe ---------- */
async function teamLoad(){
 const box=$('tlist');
 try{const us=await PJ('/api/users');box.innerHTML='';
  for(const u of us){
   const d=document.createElement('div');d.className='urow';
   d.innerHTML='<div class="av">'+esc((u.name||'?')[0])+'</div><div class="ui"><b>'+esc(u.name)+'</b><span>'+esc(u.email)+' · '+(u.role==='admin'?'administrador':u.menus?'cliente (acesso restrito)':'membro')+' · '+(u.lastLogin?'último acesso '+ago(u.lastLogin):'nunca entrou')+'</span></div><span class="ntag '+(u.status==='ativo'?'g':'e')+'">'+esc(u.status)+'</span>';
   const bar=document.createElement('div');bar.className='ua';
   const act=async(a,body)=>{try{await PJ('/api/users/'+u.id+'/'+a,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body||{})});teamLoad()}catch(e){alert(e.message)}};
   const add=(t,fn,conf)=>{const b=document.createElement('button');b.type='button';b.textContent=t;b.className='mini sec';b.onclick=()=>{if(conf&&!confirm(conf))return;fn()};bar.appendChild(b)};
   if(u.role!=='admin')add('Acessos',()=>teamAccess(u,d,act));
   add('Nova senha',()=>{const pw=prompt('Nova senha para '+u.name+' (mínimo 8 caracteres):');if(pw)act('password',{password:pw})});
   if(u.id!==ME.id){
    if(u.status==='ativo')add('Bloquear',()=>act('block'),'Bloquear '+u.name+'?');else add('Desbloquear',()=>act('unblock'));
    if(u.role!=='admin')add('Tornar admin',()=>act('admin'));else add('Tirar admin',()=>act('member'));
    add('Remover',()=>act('delete'),'Remover '+u.name+' da equipe?')}
   d.appendChild(bar);box.appendChild(d)}
 }catch(e){box.innerHTML='<div class="err">'+esc(e.message)+'</div>'}}
$('tform').onsubmit=async e=>{e.preventDefault();$('terr').textContent='';
 try{await PJ('/api/users',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:$('tn').value,email:$('te').value,password:$('tp').value,role:$('tr').value})});const cli=$('tr').value==='cliente',em=$('te').value.trim().toLowerCase();$('tform').reset();await teamLoad();if(cli){const r=[...document.querySelectorAll('#tlist .urow')].find(x=>x.textContent.toLowerCase().includes(em));const bt=r&&[...r.querySelectorAll('button')].find(x=>x.textContent==='Acessos');if(bt)bt.click()}}catch(err){$('terr').textContent=err.message}};
const MENUS=[['cards','Gerador de Cards'],['content','Gerador de Conteúdo'],['yt','Cortes do YouTube'],['news','Notícias'],['pub','Publicar']];
// catálogo de modelos (antes de qualquer restrição): valor → nome
const allModels=new Map([...$('mdl').options].map(o=>[o.value,o.textContent.trim()]));
function teamAccess(u,row,act){
 const old=row.querySelector('.acc');if(old){old.remove();return}
 const box=document.createElement('div');box.className='acc';
 const mm=new Set(u.menus||MENUS.map(x=>x[0])),md=new Set(u.menus?(u.models||[]):[...allModels.keys()]);
 const sect=(t,items,set,cls)=>'<div class="accs"><b>'+t+'</b><div class="accg">'+items.map(([v,n])=>'<label><input type="checkbox" class="'+cls+'" value="'+esc(v)+'"'+(set.has(v)?' checked':'')+'> '+esc(n)+'</label>').join('')+'</div></div>';
 box.innerHTML='<div class="hint">Marque o que esta conta pode usar. Os modelos desmarcados somem do Gerador de Cards dela.</div>'+sect('Menus liberados',MENUS,mm,'am')+sect('Modelos liberados',[...allModels],md,'ad')
  +'<div class="ua"><button type="button" class="mini" id="accsave">Salvar acessos</button><button type="button" class="mini sec" id="accall">Liberar tudo (sem restrição)</button></div>';
 row.appendChild(box);
 box.querySelector('#accsave').onclick=()=>act('access',{menus:[...box.querySelectorAll('.am:checked')].map(x=>x.value),models:[...box.querySelectorAll('.ad:checked')].map(x=>x.value)});
 box.querySelector('#accall').onclick=()=>act('access',{all:true})}
function applyAccess(me){
 if(!me.menus)return;
 const ok=new Set(me.menus),md=new Set(me.models||[]);
 MENUS.forEach(([k])=>{const b=$('n-'+k);if(b)b.hidden=!ok.has(k)});
 [...$('mdl').options].forEach(o=>{if(!md.has(o.value))o.remove()});
 if(!$('mdl').options.length){$('mdl').innerHTML='<option value="">(nenhum modelo liberado)</option>';alert('Sua conta ainda não tem modelos liberados. Fale com o administrador.')}
 else $('mdl').dispatchEvent(new Event('change'));
 const first=MENUS.map(x=>x[0]).find(k=>ok.has(k));if(first&&first!=='cards')show(first)}
let ME={};
(async()=>{try{ME=await PJ('/api/me');
 $('me').hidden=false;$('mename').textContent=ME.name;$('merole').textContent=ME.role==='admin'?'Administrador':'Membro';$('meav').textContent=(ME.name||'?')[0];
 $('who').textContent=ME.name+(ME.email?' · '+ME.email:'');
 $('n-team').hidden=ME.role!=='admin'||!!ME.viaPassword;applyAccess(ME);
 $('pw').hidden=!!ME.viaPassword;
}catch(e){}finally{document.documentElement.classList.remove('pend')}})();
$('pw').onclick=async()=>{const cur=prompt('Senha atual:');if(!cur)return;const nw=prompt('Nova senha (mínimo 8 caracteres):');if(!nw)return;
 try{await PJ('/api/me/password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({current:cur,next:nw})});alert('Senha alterada.')}catch(e){alert(e.message)}};
$('logout').onclick=async()=>{try{await fetch('/logout',{method:'POST'})}catch(e){}location.href='/login'};


$('tbk').onclick=async()=>{const st=$('tbkst');try{const r=await PJ('/api/users/backup');
 try{await navigator.clipboard.writeText(r.backup);st.textContent='Copiado ('+r.backup.length+' caracteres). Cole em Variables › USERS_BACKUP no Railway e salve.'}
 catch(e){prompt('Copie este texto e cole em USERS_BACKUP:',r.backup)}
 }catch(e){st.textContent='Erro: '+e.message}};
