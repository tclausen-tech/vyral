// Ponte ClickUp → Publer: assinatura do webhook, conferência do card e confirmação antes de enviar.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'vyral-cu-'));
process.env.CLICKUP_TOKEN = 'pk_teste';
process.env.CLICKUP_CLIENTES = JSON.stringify({ ABS: ['Foco Mercado'] });
process.env.CLICKUP_WEBHOOK_SECRET = 'segredo';
process.env.CLICKUP_FIELD_CONFIRMAR = 'f-confirmar';
process.env.CLICKUP_OPT_AGUARDANDO = 'opt-aguardando';
process.env.BASE_URL = 'http://localhost:3000';

const cards = {}, calls = [];
global.fetch = async (url, o = {}) => {
  const m = o.method || 'GET', u = String(url).replace(/^.*\/api\/v2/, ''), body = o.body ? JSON.parse(o.body) : null;
  calls.push({ m, u, body });
  const R = (st, j) => ({ status: st, ok: st < 400, headers: { get: () => null }, text: async () => JSON.stringify(j), json: async () => j });
  let mm;
  if (m === 'GET' && (mm = u.match(/^\/task\/(\w+)/))) return R(200, cards[mm[1]]);
  if ((mm = u.match(/^\/task\/(\w+)\/field\/([\w-]+)/))) {
    const t = cards[mm[1]]; let f = t.custom_fields.find((x) => x.id === mm[2]);
    if (!f) { f = { id: mm[2] }; t.custom_fields.push(f); }
    if (m === 'DELETE') delete f.value; else f.value = body.value;
    return R(200, {});
  }
  if (m === 'POST' && (mm = u.match(/^\/task\/(\w+)\/comment/))) { (cards[mm[1]].comments ||= []).push(body.comment_text); return R(200, { id: 'c' }); }
  if (m === 'PUT' && (mm = u.match(/^\/task\/(\w+)$/))) { cards[mm[1]].status = { status: body.status }; return R(200, {}); }
  return R(404, { err: 'rota não simulada ' + m + ' ' + u });
};
const cu = require('../lib/clickup');
const F = cu.F, PUB = cu.PUB;
cu.start({ MOCK: true, status: () => ({ accounts: [{ id: 'ig1', provider: 'instagram', name: 'Foco Mercado' }, { id: 'fb1', provider: 'facebook', name: 'Foco Mercado' }, { id: 'ig9', provider: 'instagram', name: 'Outro cliente' }] }) });

const field = (t, id) => (t.custom_fields.find((x) => x.id === id) || {}).value;
function card(id, status, extra = {}) {
  cards[id] = Object.assign({
    id, name: 'Post ' + id, url: 'https://app.clickup.com/t/' + id, status: { status },
    due_date: String(Date.now() + 3 * 3600e3),
    custom_fields: [
      { id: F.cliente, type: 'drop_down', value: 'abs', type_config: { options: [{ id: 'abs', name: 'ABS', orderindex: 0 }] } },
      { id: F.legenda, type: 'text', value: 'Legenda de teste do post' },
      { id: F.plataformas, type: 'labels', value: ['ig', 'fb'], type_config: { options: [{ id: 'ig', label: 'Instagram' }, { id: 'fb', label: 'Facebok' }] } },
      { id: F.publicacao, type: 'drop_down', type_config: { options: [] } },
    ],
    attachments: [{ id: 'a2', title: '02.png', url: 'https://x.test/02.png', extension: 'png', size: 1000 }, { id: 'a1', title: '01.png', url: 'https://x.test/01.png', extension: 'png', size: 1000 }],
  }, extra);
  return cards[id];
}
const tokenOf = (t) => String(field(t, 'f-confirmar') || '').split('/confirmar/')[1];
const wait = (ms = 30) => new Promise((r) => setTimeout(r, ms));

(async () => {
  // assinatura do webhook
  const raw = Buffer.from(JSON.stringify({ event: 'taskStatusUpdated', task_id: 'zz', history_items: [{ field: 'status', after: { status: 'em edição' } }] }));
  const sig = crypto.createHmac('sha256', 'segredo').update(raw).digest('hex');
  assert.strictEqual(cu.webhook(raw, 'errada').code, 401, 'assinatura errada é recusada');
  assert.strictEqual(cu.webhook(raw, sig).code, 200, 'assinatura certa é aceita');
  console.log('  ok  clickup: assinatura do webhook');

  // conferência do card
  const c0 = cu.readCard(card('t0', 'agendados'));
  assert.deepStrictEqual(c0.files.map((f) => f.title), ['01.png', '02.png'], 'anexos em ordem numérica');
  assert.ok(c0.instagram && c0.facebook, 'lê as plataformas (inclusive "Facebok")');
  const acc = [{ id: 'ig1', provider: 'instagram', name: 'Foco Mercado' }, { id: 'fb1', provider: 'facebook', name: 'Foco Mercado' }];
  const cl = { name: 'ABS', accounts: ['Foco Mercado'] };
  assert.ok(cu.plan({ ...c0, caption: '' }, 'agendar', cl, acc).errors.some((e) => /Legenda/.test(e)), 'legenda vazia vira erro');
  assert.ok(cu.plan({ ...c0, when: Date.now() - 60e3 }, 'agendar', cl, acc).errors.some((e) => /passaram/.test(e)), 'data passada vira erro');
  assert.ok(cu.plan({ ...c0, files: [] }, 'agendar', cl, acc).errors.some((e) => /arte/.test(e)), 'sem anexo vira erro');
  const p0 = cu.plan(c0, 'agendar', cl, acc).plan;
  assert.ok(p0.carousel && p0.targets.length === 2, 'carrossel para Instagram e Facebook do cliente');
  console.log('  ok  clickup: conferência do card');

  // agendar: pede confirmação e nada vai para a Publer antes do clique
  const t1 = card('t1', 'agendados');
  await cu.prepare('t1');
  assert.strictEqual(field(t1, F.publicacao), 'opt-aguardando', 'card fica "Aguardando confirmação"');
  const tok = tokenOf(t1);
  assert.ok(/^[a-f0-9]{32}$/.test(tok), 'card recebe o link de confirmação');
  assert.ok(/Nada é enviado à Publer sem a confirmação/.test(t1.comments[0]), 'comentário avisa que precisa confirmar');
  const v = await cu.preview(tok);
  assert.ok(!v.error && v.plan.targets.length === 2, 'página mostra o plano');
  assert.ok((await cu.preview('0'.repeat(32))).error, 'código desconhecido não abre');
  t1.custom_fields.find((x) => x.id === F.legenda).value = 'Legenda trocada depois';
  assert.ok(/mudou/.test((await cu.confirm(tok, v.fp, 'Th')).error || ''), 'card mudou depois de abrir a página: não envia');
  const v2 = await cu.preview(tok);
  const r = await cu.confirm(tok, v2.fp, 'Th');
  assert.ok(r.ok, 'confirmação aceita');
  await wait();
  assert.strictEqual(field(t1, F.publicacao), PUB.fila, 'depois de confirmar fica "Na fila"');
  assert.strictEqual(field(t1, 'f-confirmar'), undefined, 'link de confirmação some do card');
  assert.ok(/Agendado na Publer.*confirmado por Th/s.test(t1.comments.at(-1)), 'comentário diz quem confirmou');
  assert.ok((await cu.preview(tok)).error, 'o mesmo link não serve duas vezes');
  console.log('  ok  clickup: agendar só depois de confirmar');

  // publicar agora
  const t2 = card('t2', 'publicar agora', { due_date: null });
  await cu.prepare('t2');
  const tok2 = tokenOf(t2);
  await cu.confirm(tok2, (await cu.preview(tok2)).fp, 'Th');
  await wait();
  assert.strictEqual(field(t2, F.publicacao), PUB.ok, 'fica "Publicado"');
  assert.strictEqual(t2.status.status, 'agendados', 'volta para agendados');
  const before = t2.comments.length;
  await cu.prepare('t2');
  assert.strictEqual(t2.comments.length, before, 'já publicado não pede confirmação de novo');
  console.log('  ok  clickup: publicar agora depois de confirmar');

  // cancelar
  const t3 = card('t3', 'agendados');
  await cu.prepare('t3');
  const tok3 = tokenOf(t3);
  assert.ok((await cu.cancel(tok3, 'Th')).ok);
  assert.strictEqual(field(t3, F.publicacao), undefined, 'cancelar limpa "Publicação Meta"');
  assert.strictEqual(t3.status.status, 'aprovado', 'cancelar volta para aprovado');
  assert.ok((await cu.preview(tok3)).error, 'link cancelado não abre mais');
  console.log('  ok  clickup: cancelar não envia nada');

  // erros e clientes fora do piloto
  const t4 = card('t4', 'agendados'); t4.attachments = [];
  await cu.prepare('t4');
  assert.strictEqual(field(t4, F.publicacao), PUB.erro, 'card sem arte vira Erro');
  assert.strictEqual(t4.status.status, 'corrigir', 'e vai para corrigir');
  const t5 = card('t5', 'agendados'); t5.custom_fields[0].type_config.options[0].name = 'Jamap';
  await cu.prepare('t5');
  assert.ok(!t5.comments && field(t5, F.publicacao) === undefined, 'cliente fora do piloto não é tocado');
  console.log('  ok  clickup: erros e clientes fora do piloto');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
