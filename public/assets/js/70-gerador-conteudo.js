/* ---------- Gerador de Conteúdo ---------- */
const CT={subject:'',d:null,edit:null,busy:false};
const REGRAS='Você é editor de conteúdo para Instagram de uma página de notícias e entretenimento (estilo de grandes páginas como a Choquei). Regras de escrita, sempre: linguagem popular, direta e envolvente; textos curtos, objetivos e informativos; manchetes com impacto e potencial de viralização, sem sensacionalismo exagerado; tom adequado para notícias, celebridades, reality shows, fofocas, entretenimento e atualidades; evite linguagem formal; nunca invente informações nem acrescente fatos que não estejam no conteúdo enviado; não distorça declarações ou acontecimentos; mantenha neutralidade em assuntos políticos; em acusações ou investigações use atribuição como "segundo", "teria", "suposto". Responda em português do Brasil.';
const ESPEC={
 titulos:'Gere de 5 a 8 títulos diferentes. Cada título começa com um emoji. Linguagem direta, chamativa e natural, destacando o principal acontecimento, despertando curiosidade e engajamento. Evite títulos genéricos, repetitivos ou longos demais.',
 categorias:'Gere de 4 a 6 categorias, de preferência perguntas curtas de 2 a 4 palavras, relacionadas diretamente ao assunto, cada uma com um emoji no final.',
 resumo:'Escreva um único parágrafo, em linguagem jornalística, popular e fácil de entender. Comece direto pelo acontecimento, traga os detalhes mais importantes, sem enrolação nem repetição, conciso e informativo, e finalize com emojis.',
 favorita:'Escolha, entre os títulos já gerados, o de maior potencial de engajamento, considerando clareza, impacto, curiosidade e fidelidade à notícia. Devolva o texto do título exatamente como está na lista.',
 enquete:'Crie uma pergunta curta e relacionada ao assunto, com duas opções de resposta, em linguagem simples que estimule a participação dos seguidores.'
};
async function ask(p){
 let r;try{r=await fetch('/api/ai/content',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:p})})}catch(e){throw new Error('Sem conexão com o servidor.')}
 const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'Erro ao chamar a IA.');return j}
const ctxTxt=()=>CT.d?'\n\nConteúdo já gerado (preserve o que não for pedido):\n'+JSON.stringify(CT.d):'';
function normSec(sec,v){
 if(sec==='titulos'||sec==='categorias')return (Array.isArray(v)?v:[]).map(x=>String(x).trim()).filter(Boolean);
 if(sec==='enquete')return {pergunta:String(v&&v.pergunta||''),opcoes:[String(v&&v.opcoes&&v.opcoes[0]||''),String(v&&v.opcoes&&v.opcoes[1]||'')]};
 return String(v||'').trim();
}
async function genAll(){
 const p=`${REGRAS}\n\nAssunto enviado pelo usuário:\n"""${CT.subject}"""\n\nGere os cinco elementos:\n- titulos: ${ESPEC.titulos}\n- categorias: ${ESPEC.categorias}\n- resumo: ${ESPEC.resumo}\n- favorita: ${ESPEC.favorita}\n- enquete: ${ESPEC.enquete}\n\nResponda SOMENTE com JSON válido neste formato: {"titulos":["..."],"categorias":["..."],"resumo":"...","favorita":"...","enquete":{"pergunta":"...","opcoes":["...","..."]}}`;
 const r=await ask(p);
 CT.d={titulos:normSec('titulos',r.titulos),categorias:normSec('categorias',r.categorias),resumo:normSec('resumo',r.resumo),favorita:normSec('favorita',r.favorita),enquete:normSec('enquete',r.enquete)};
}
async function genSec(sec,extra,acao){
 const form=sec==='enquete'?'{"conteudo":{"pergunta":"...","opcoes":["...","..."]}}':(sec==='titulos'||sec==='categorias')?'{"conteudo":["..."]}':'{"conteudo":"..."}';
 const p=`${REGRAS}\n\nAssunto original:\n"""${CT.subject}"""${ctxTxt()}\n\nRefaça somente a seção "${sec}". ${ESPEC[sec]}${extra?'\nInstrução adicional do usuário: '+extra:''}${acao==='acrescentar'?'\nGere opções NOVAS, diferentes das que já existem.':''}\n\nResponda SOMENTE com JSON válido: ${form}`;
 const r=await ask(p);const v=normSec(sec,r.conteudo);
 if(acao==='acrescentar'&&Array.isArray(v))CT.d[sec]=CT.d[sec].concat(v);else CT.d[sec]=v;
 if(sec==='titulos'&&!CT.d.titulos.includes(CT.d.favorita)&&acao!=='acrescentar'){}
}
async function runCmd(text){
 const p=`${REGRAS}\n\nAssunto original:\n"""${CT.subject}"""${ctxTxt()}\n\nO usuário enviou este comando: "${text}"\nIdentifique qual seção ele quer (titulos, categorias, resumo, favorita ou enquete) e gere SOMENTE essa seção, preservando o assunto original. Regras da seção: titulos: ${ESPEC.titulos} | categorias: ${ESPEC.categorias} | resumo: ${ESPEC.resumo} | favorita: ${ESPEC.favorita} | enquete: ${ESPEC.enquete}\nUse "acrescentar" quando o usuário pedir mais opções (por exemplo "mais títulos"); caso contrário use "substituir". Se pedir um tamanho (por exemplo "faça com 7 palavras" ou "títulos maiores"), aplique-o aos títulos.\nResponda SOMENTE com JSON válido: {"secao":"titulos|categorias|resumo|favorita|enquete","acao":"substituir|acrescentar","conteudo": <array de strings para titulos/categorias, string para resumo/favorita, {"pergunta":"...","opcoes":["...","..."]} para enquete>}`;
 const r=await ask(p);const sec=r.secao;if(!ESPEC[sec])throw new Error('Não entendi qual seção alterar. Tente de outra forma.');
 const v=normSec(sec,r.conteudo);
 if(r.acao==='acrescentar'&&Array.isArray(v))CT.d[sec]=CT.d[sec].concat(v);else CT.d[sec]=v;
 return sec;
}
const emo=/^\s*(?:\p{Extended_Pictographic}[\uFE0F\u200D]*)+\s*/u,emoEnd=/\s*(?:\p{Extended_Pictographic}[\uFE0F\u200D]*)+\s*$/u;
function usarNoCard(title,cat){
 if(title!=null)$('ttl').value=title.replace(emo,'').trim();
 if(cat!=null){const ct=cat.replace(emoEnd,'').trim();$('cat').value=ct}
 show('cards');render();
}
async function copyTxt(t,btn){
 try{await navigator.clipboard.writeText(t)}catch(e){const ta=document.createElement('textarea');ta.value=t;document.body.appendChild(ta);ta.select();try{document.execCommand('copy')}catch(_){}ta.remove()}
 if(btn){const o=btn.textContent;btn.textContent='Copiado!';setTimeout(()=>btn.textContent=o,1200)}
}
const polTxt=e=>e.pergunta+'\nA) '+e.opcoes[0]+'\nB) '+e.opcoes[1];
function itemRow(sec,i,txt,extra){
 const ed=CT.edit&&CT.edit.sec===sec&&CT.edit.i===i;
 return `<div class="it"><div class="tx">${ed?`<textarea class="ed" data-ed="1">${esc(txt)}</textarea>`:esc(txt)}</div><div class="bt">`+
 (ed?`<button class="mini" data-act="save" data-sec="${sec}" data-i="${i}">Salvar</button>`:`<button class="mini sec" data-act="copy" data-sec="${sec}" data-i="${i}">Copiar</button><button class="mini sec" data-act="edit" data-sec="${sec}" data-i="${i}">Editar</button>`)+(extra||'')+`</div></div>`;
}
function drawContent(){
 const d=CT.d,el=$('cres');$('ccmdw').hidden=!d;
 if(!d){el.innerHTML='';return}
 const useT=(sec,i)=>`<button class="mini sec" data-act="use" data-sec="${sec}" data-i="${i}">Usar no card</button>`;
 const b=(h,tools,body,cls)=>`<div class="blk ${cls||''}"><div class="bh"><h3>${h}</h3><div class="bt">${tools}</div></div>${body}</div>`;
 const g=(sec,label,extra)=>`<button class="mini sec" data-act="regen" data-sec="${sec}" data-extra="${extra||''}">${label}</button>`;
 let h='';
 h+=b('1. Títulos',g('titulos','Mais títulos','mais')+g('titulos','Maiores','maiores')+g('titulos','Menores','menores')+g('titulos','Gerar de novo',''),d.titulos.map((t,i)=>itemRow('titulos',i,t,useT('titulos',i))).join(''));
 h+=b('2. Categorias',g('categorias','Gerar de novo',''),d.categorias.map((t,i)=>itemRow('categorias',i,t,useT('categorias',i))).join(''));
 h+=b('3. Resumo',g('resumo','Mais curto','curto')+g('resumo','Gerar de novo',''),itemRow('resumo',0,d.resumo));
 h+=b('4. Minha favorita',g('favorita','Escolher de novo',''),itemRow('favorita',0,d.favorita,useT('favorita',0)),'fav');
 const ed=CT.edit&&CT.edit.sec==='enquete';
 h+=b('5. Enquete',g('enquete','Outra enquete',''),`<div class="it"><div class="tx">${ed?`<textarea class="ed" data-ed="1">${esc(polTxt(d.enquete))}</textarea>`:esc(polTxt(d.enquete)).replace(/\n/g,'<br>')}</div><div class="bt">`+(ed?`<button class="mini" data-act="save" data-sec="enquete" data-i="0">Salvar</button>`:`<button class="mini sec" data-act="copy" data-sec="enquete" data-i="0">Copiar</button><button class="mini sec" data-act="edit" data-sec="enquete" data-i="0">Editar</button>`)+`</div></div>`);
 el.innerHTML=h;
}
function getTxt(sec,i){const d=CT.d;return sec==='enquete'?polTxt(d.enquete):(sec==='titulos'||sec==='categorias')?d[sec][i]:d[sec]}
function setTxt(sec,i,v){const d=CT.d;
 if(sec==='enquete'){const l=v.split('\n').map(s=>s.trim()).filter(Boolean);d.enquete={pergunta:l[0]||'',opcoes:[(l[1]||'').replace(/^[AB]\)\s*/,''),(l[2]||'').replace(/^[AB]\)\s*/,'')]}}
 else if(sec==='titulos'||sec==='categorias')d[sec][i]=v.trim();else d[sec]=v.trim()}
function setBusyC(b,msg){CT.busy=b;['cgen','csend'].forEach(i=>$(i).disabled=b);document.querySelectorAll('#cres button').forEach(x=>x.disabled=b);$('cstat').textContent=msg||''}
async function wrap(fn,msg){setBusyC(true,msg||'Gerando…');try{await fn();$('cstat').textContent='Pronto. Revise, edite e copie o que for usar.'}catch(e){$('cstat').innerHTML='<span class="err">'+esc(e&&e.message||'Erro ao gerar.')+'</span>'}finally{CT.busy=false;['cgen','csend'].forEach(i=>$(i).disabled=false);drawContent()}}
$('cgen').onclick=()=>{const s=$('csub').value.trim();if(!s){$('cstat').textContent='Escreva ou cole o assunto primeiro.';return}CT.subject=s;CT.edit=null;wrap(genAll,'Gerando títulos, categorias, resumo, favorita e enquete…')};
$('csend').onclick=()=>{const t=$('ccmd').value.trim();if(!t||!CT.d)return;wrap(async()=>{await runCmd(t);$('ccmd').value=''},'Atendendo seu pedido…')};
$('ccmd').addEventListener('keydown',e=>{if(e.key==='Enter')$('csend').click()});
$('cres').addEventListener('click',e=>{
 const b=e.target.closest('button[data-act]');if(!b||CT.busy||!CT.d)return;
 const act=b.dataset.act,sec=b.dataset.sec,i=+b.dataset.i||0;
 if(act==='copy')copyTxt(getTxt(sec,i),b);
 else if(act==='edit'){CT.edit={sec,i};drawContent()}
 else if(act==='save'){const ta=$('cres').querySelector('textarea[data-ed]');if(ta)setTxt(sec,i,ta.value);CT.edit=null;drawContent()}
 else if(act==='use'){const t=getTxt(sec,i);if(sec==='categorias')usarNoCard(null,t);else usarNoCard(t,null)}
 else if(act==='regen'){const x=b.dataset.extra;
  const extra=x==='mais'?'':x==='maiores'?'Faça títulos um pouco maiores e mais detalhados.':x==='menores'?'Faça títulos mais curtos e diretos.':x==='curto'?'Faça um resumo mais curto.':'';
  wrap(()=>genSec(sec,extra,x==='mais'?'acrescentar':'substituir'),'Gerando…')}
});

/* ----- pesquisar na internet e montar o card ----- */
const CW={r:null,sel:[],busy:false};
function cwShow(r){
 CW.r=r;CW.sel=r.images.slice(0,Math.min(2,r.images.length)).map(i=>i.n);
 $('cqres').hidden=false;$('cqh').value=r.headline;$('cqc').value=r.cardCategory||r.category||'';$('cqp').value=r.caption||'';
 const a=$('cqa');a.innerHTML='<option value="">Trocar por outra manchete…</option>'+(r.alts||[]).map(x=>'<option>'+esc(x)+'</option>').join('');a.onchange=()=>{if(a.value){$('cqh').value=a.value;a.value=''}};
 const w=$('cqw');const msg=r.warning||(r.confidence==='baixa'?'Poucas fontes confirmam isso. Confira antes de publicar.':'');w.hidden=!msg;w.textContent=msg;
 cwImgs();
 $('cqsrc').innerHTML=(r.sources.length?'Fontes: '+r.sources.map(s=>'<a href="'+esc(s.url)+'" target="_blank" rel="noopener noreferrer">'+esc(s.site)+'</a>').join(' · '):'Nenhuma fonte aberta.')+(r.images.length?'':' · Nenhuma imagem utilizável foi encontrada: você pode subir a sua no card.')}
function cwImgs(){
 const box=$('cqi');box.innerHTML='';
 CW.r.images.forEach(im=>{const d=document.createElement('div');const k=CW.sel.indexOf(im.n);d.className='cqimg'+(k>=0?' on':'');
  d.innerHTML='<img src="'+esc(im.url)+'" alt=""><b>'+(k+1)+'</b><small>'+esc(im.site)+' · '+im.w+'×'+im.h+'</small>';
  d.onclick=()=>{const j=CW.sel.indexOf(im.n);if(j>=0)CW.sel.splice(j,1);else{if(CW.sel.length>=3)CW.sel.shift();CW.sel.push(im.n)}cwImgs()};box.appendChild(d)})}
async function cwSearch(){
 if(CW.busy)return;const q=$('cq').value.trim();if(q.length<3){$('cqs').textContent='Escreva o assunto que você quer pesquisar.';return}
 CW.busy=true;$('cgo').disabled=true;$('cqr').disabled=true;$('cqres').hidden=true;$('cqs').textContent='Pesquisando na internet, abrindo as fontes e separando as imagens… (leva de 15 a 40 segundos)';
 try{const r=await PJ('/api/research',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({topic:q})});cwShow(r);
  $('cqs').textContent='Pronto. Confira a manchete e as imagens e clique em "Montar card com isto".';try{notify(true,'Pesquisa pronta',r.headline.replace(/\*\*/g,''))}catch{}}
 catch(e){$('cqs').textContent='Erro: '+e.message}
 finally{CW.busy=false;$('cgo').disabled=false;$('cqr').disabled=false}}
async function cwMount(){
 const r=CW.r;if(!r)return;$('cqm').disabled=true;
 try{
  show('cards');st('Montando o card com a pesquisa…');
  [0,1,2].forEach(n=>{if(S[n].el&&S[n].video)S[n].el.pause();S[n]={el:null,video:false};$('f'+n).value='';$('z'+n).value=100;$('x'+n).value=50;$('y'+n).value=50});
  $('ttl').value=$('cqh').value.trim();$('cat').value=$('cqc').value.trim();$('pcap').value=$('cqp').value;P.title=$('cqh').value.replace(/\*\*/g,'').slice(0,100);P.inboxId=null;renderNets();
  const pick=CW.sel.slice(0,3);$('lay').value=pick.length>=2?'side':'one';$('lay').dispatchEvent(new Event('change'));
  for(let k=0;k<pick.length;k++){const im=r.images.find(x=>x.n===pick[k]);if(!im)continue;const rs=await fetch(im.url);if(!rs.ok)continue;const bl=await rs.blob();load(k,new File([bl],'pesquisa-'+k+'.'+(bl.type.split('/')[1]||'jpg'),{type:bl.type}))}
  render();st(pick.length?'Card montado com a pesquisa. Ajuste, exporte e publique.':'Textos prontos. Nenhuma imagem escolhida: suba a sua no card.')
 }catch(e){st('Erro ao montar: '+e.message)}finally{$('cqm').disabled=false}}
$('cgo').onclick=cwSearch;$('cqr').onclick=cwSearch;$('cqm').onclick=cwMount;$('cq').addEventListener('keydown',e=>{if(e.key==='Enter')cwSearch()});
