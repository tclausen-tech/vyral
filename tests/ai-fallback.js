// Testa: modelo principal com 503 -> usa o reserva; "castigo" faz a próxima chamada ir direto ao reserva.
const http = require('http'), assert = require('assert');
const calls = [];
const srv = http.createServer((req, res) => {
  let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => {
    const m = JSON.parse(b).model; calls.push(m);
    if (m === 'principal') { res.statusCode = 503; return res.end('{"error":{"code":503,"status":"UNAVAILABLE"}}'); }
    res.end(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }], usage: null }));
  });
}).listen(0, async () => {
  Object.assign(process.env, { AI_PROVIDER: 'custom', AI_BASE_URL: 'http://127.0.0.1:' + srv.address().port, AI_API_KEY: 'x', AI_MODEL: 'principal', AI_FALLBACK_MODELS: 'reserva' });
  const ai = require('../lib/ai');
  const a = await ai.chatJSON({ system: 's', user: 'u' });
  assert.strictEqual(a.model, 'reserva'); assert.ok(a.data.ok);
  const n1 = calls.length; const b = await ai.chatJSON({ system: 's', user: 'u' });
  assert.strictEqual(b.model, 'reserva'); assert.strictEqual(calls.length - n1, 1, 'segunda chamada deve ir direto ao reserva');
  console.log('  ok  ia: 503 no principal usa o modelo reserva (' + calls.join(',') + ')'); srv.close();
});
