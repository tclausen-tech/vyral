// Diagramação inteligente do título (JAMAP): regras de quebra, com medida simulada (largura por letra).
const assert = require('assert');
const { c11Diag } = require('../public/assets/js/17a-diagramacao-texto.js');
const FB = 79.2, FL = 67.2, W = 904;
const cw = (ws, bold) => ws.map((w) => w.t).join(' ').length * (bold ? FB * .56 : FL * .54);
const meas = { W, w0: 445, cat: true, wd: (U, b) => U.map((u) => cw(u.ws, b)), sp: (b) => (b ? FB : FL) * .27 };
const words = (s) => s.split(/\s+/).map((t) => ({ t, h: false, p: 0 }));
const txt = (l) => l.ws.map((w) => w.t).join(' ');
const HARD = new Set('a o as os um uma de da do das dos em no na nos nas ao aos e ou se que'.split(' '));
function check(s, label) {
  const L = c11Diag(words(s), meas), body = L.filter((l) => l.ws.length || false).filter((l, i) => !(i === 0 && l.b && L[0].ws.length && /^\d/.test(txt(l))));
  assert.strictEqual(L[0].ws.length === 0 || /^\d|\p{Extended_Pictographic}/u.test(txt(L[0])), true, label + ': 1ª linha é só da etiqueta');
  const rows = L.slice(1).filter((l) => l.ws.length);
  assert.ok(rows.length >= 1, label + ': sem linhas de texto');
  rows.forEach((l, i) => { if (i < rows.length - 1 && !l.b) assert.ok(!HARD.has(txt(l).split(' ').pop().toLowerCase()), label + ': linha termina em "' + txt(l).split(' ').pop() + '"'); });
  assert.ok(rows.length < 2 || txt(rows[rows.length - 1]).length > 7, label + ': palavra órfã na última linha: ' + txt(rows[rows.length - 1]));
  assert.ok(rows[0].b, label + ': começa em negrito'); assert.ok(rows.some((l) => !l.b) || rows.length <= 2, label + ': tem trecho leve');
  assert.ok(L.every((l) => l.ws.length === 0 || cw(l.ws, l.b) <= W), label + ': linha passa da largura');
  return rows;
}
check('Suspensão da licitação ocorre após aumento de 60% na passagem', 'licitação');
check('Metrô de São Paulo retoma licitação com nova disputa em 4/2', 'metrô');
check('Governo federal anuncia pacote de R$ 2 bilhões para obras de mobilidade urbana em capitais', 'governo');
check('Prefeitura de Manaus abre licitação para a compra de merenda escolar', 'prefeitura');
// "R$ 2 bilhões" e "60%" ficam juntos; emoji não fica sozinho
const g = c11Diag(words('Governo anuncia pacote de R$ 2 bilhões para obras de mobilidade urbana'), meas).map(txt);
assert.ok(g.some((l) => l.includes('R$ 2 bilhões')), 'R$ 2 bilhões na mesma linha: ' + JSON.stringify(g));
// adorno "5. 🚨" fica na linha da etiqueta
const a = c11Diag(words('5. 🚨 Suspensão da licitação ocorre após aumento de 60% na passagem'), meas);
assert.strictEqual(txt(a[0]), '5. 🚨', 'adorno ao lado da etiqueta'); assert.ok(a[1].b);
// destaque no começo (**Metrô de São Paulo**) vira o negrito
const ws = words('Metrô de São Paulo retoma licitação com nova disputa em 4/2').map((w, i) => ({ ...w, h: i < 4 }));
const m = c11Diag(ws, meas).slice(1); assert.strictEqual(txt(m[0]), 'Metrô de São Paulo'); assert.ok(m[0].b && !m[1].b);
// sem etiqueta: não cria linha vazia
const n = c11Diag(words('Prefeitura abre licitação'), { ...meas, cat: false }); assert.ok(n[0].ws.length);
assert.deepStrictEqual(c11Diag([], meas), [{ ws: [], b: true }]);
console.log('  ok  diagramação JAMAP: sem preposição no fim, sem órfã, números colados e destaque vira negrito');
