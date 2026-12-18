// Página de confirmação dos cards do ClickUp (/confirmar/<código>).
// Quem está logado no VYRAL confere arte, legenda, data e contas e clica em Confirmar ou Cancelar.
// Nada vai para a Publer antes do clique em Confirmar.
'use strict';
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isHttps = (u) => /^https:\/\//i.test(String(u || ''));

function shell(title, body) {
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<meta name="robots" content="noindex"><title>' + esc(title) + ' · VYRAL</title><style>'
    + 'body{margin:0;font:15px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#0d0d10;color:#eee}'
    + 'main{max-width:640px;margin:0 auto;padding:24px 16px 48px}h1{font-size:20px;margin:0 0 4px}'
    + '.sub{color:#aaa;margin:0 0 20px}.box{background:#18181d;border:1px solid #2a2a33;border-radius:12px;padding:16px;margin:0 0 14px}'
    + '.lbl{color:#999;font-size:12px;text-transform:uppercase;letter-spacing:.05em;margin:0 0 6px}'
    + '.cap{white-space:pre-wrap;word-break:break-word}.media{display:flex;gap:8px;overflow-x:auto}'
    + '.media img,.media video{height:220px;border-radius:8px;background:#000}.chip{display:inline-block;background:#26262e;border-radius:99px;padding:3px 10px;margin:0 6px 6px 0}'
    + '.row{display:flex;gap:10px;margin-top:18px}button{flex:1;border:0;border-radius:10px;padding:14px;font-size:16px;font-weight:600;cursor:pointer}'
    + '.ok{background:#ffcc00;color:#111}.no{background:#2a2a33;color:#eee}.warn{color:#ffb84d}.err{color:#ff7a7a;white-space:pre-wrap}'
    + '</style></head><body><main>' + body + '</main></body></html>';
}

function page(v, tok, fmtWhen) {
  if (v.error) return shell('Confirmação', '<h1>Não dá para confirmar</h1><p class="err">' + esc(v.error) + '</p>' + (v.card && v.card.url && isHttps(v.card.url) ? '<p><a style="color:#ffcc00" href="' + esc(v.card.url) + '">Abrir o card no ClickUp</a></p>' : ''));
  const P = v.plan, agendar = v.mode === 'agendar';
  const media = P.files.map((f) => isHttps(f.url)
    ? (f.isVideo ? '<video src="' + esc(f.url) + '" controls preload="metadata" muted></video>' : '<img src="' + esc(f.url) + '" alt="' + esc(f.title) + '" loading="lazy">')
    : '<span class="chip">' + esc(f.title) + '</span>').join('');
  const body = '<h1>' + (agendar ? 'Confirmar agendamento' : 'Confirmar publicação agora') + '</h1>'
    + '<p class="sub">' + esc(v.card.cliente) + ' · ' + esc(v.card.name) + (v.mock ? ' · <span class="warn">modo simulação</span>' : '') + '</p>'
    + '<div class="box"><p class="lbl">Quando</p><b>' + (agendar ? esc(fmtWhen(P.when)) : 'Assim que você confirmar') + '</b></div>'
    + '<div class="box"><p class="lbl">Onde</p>' + P.targets.map((t) => '<span class="chip">' + esc(t.label) + '</span>').join('') + '</div>'
    + '<div class="box"><p class="lbl">' + (P.carousel ? 'Carrossel (' + P.files.length + ')' : P.isVideo ? 'Vídeo' : 'Imagem') + '</p><div class="media">' + media + '</div></div>'
    + '<div class="box"><p class="lbl">Legenda</p><div class="cap">' + esc(P.caption) + '</div></div>'
    + '<form method="post" action="/confirmar/' + esc(tok) + '"><input type="hidden" name="fp" value="' + esc(v.fp) + '"><div class="row">'
    + '<button class="no" name="action" value="cancel" onclick="return confirm(\'Cancelar? O card volta para o status anterior e nada é enviado.\')">Cancelar</button>'
    + '<button class="ok" name="action" value="confirm">' + (agendar ? 'Confirmar agendamento' : 'Publicar agora') + '</button>'
    + '</div></form>';
  return shell('Confirmar', body);
}

function done(r, fmtWhen) {
  if (r.error) return shell('Confirmação', '<h1>Nada foi enviado</h1><p class="err">' + esc(r.error) + '</p>');
  if (r.cancelled) return shell('Cancelado', '<h1>Cancelado</h1><p>Nada foi enviado à Publer. O card voltou para o status anterior no ClickUp.</p>');
  return shell('Confirmado', '<h1>Confirmado</h1><p>' + (r.mode === 'agendar' ? 'Enviando o agendamento para ' + esc(fmtWhen(r.when)) + '.' : 'Publicando agora.') + ' O card no ClickUp é atualizado em instantes com o resultado.</p>');
}

module.exports = { page, done, esc };
