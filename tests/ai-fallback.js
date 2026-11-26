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
  assert.strictEqual(a.model, 'custom:reserva'); assert.ok(a.data.ok);
  const n1 = calls.length; const b = await ai.chatJSON({ system: 's', user: 'u' });
  assert.strictEqual(b.model, 'custom:reserva'); assert.strictEqual(calls.length - n1, 1, 'segunda chamada deve ir direto ao reserva');
  console.log('  ok  ia: 503 no principal usa o modelo reserva (' + calls.join(',') + ')'); srv.close(); part2();
});

// Groq (rápido) primeiro; se falhar, cai para o provedor principal
function part2() {
const srv2 = http.createServer((req, res) => {
  let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => {
    if (req.method === 'GET') { res.statusCode = 404; return res.end('{}'); }   // listagem de modelos não suportada neste servidor de teste
    const m = JSON.parse(b).model, mode = srv2.mode;
    if (mode === 'down') { res.statusCode = 503; return res.end('{"error":"x"}'); }
    res.end(JSON.stringify({ choices: [{ message: { content: '{"de":"' + m + '"}' } }] }));
  });
}).listen(0, async () => {
  const port = srv2.address().port;
  Object.assign(process.env, { AI_PROVIDER: 'custom', AI_BASE_URL: 'http://127.0.0.1:' + port + '/principal', AI_API_KEY: 'x', AI_MODEL: 'gem', AI_FALLBACK_MODELS: '', GROQ_API_KEY: 'g', GROQ_BASE_URL: 'http://127.0.0.1:' + port + '/groq' });
  delete require.cache[require.resolve('../lib/ai')]; const ai = require('../lib/ai');
  srv2.mode = 'ok'; let r = await ai.chatJSON({ system: 's', user: 'u' });
  assert.ok(/^groq:/.test(r.model), 'usa o Groq primeiro: ' + r.model);
  srv2.mode = 'down'; delete require.cache[require.resolve('../lib/ai')]; const ai2 = require('../lib/ai');
  srv2.mode = 'ok-after'; // groq cai, principal responde
  const orig = srv2.listeners('request')[0]; srv2.removeAllListeners('request');
  srv2.on('request', (req, res) => { let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => { if (req.method === 'GET') { res.statusCode = 404; return res.end('{}'); } if (req.url.startsWith('/groq')) { res.statusCode = 503; return res.end('{}'); } res.end(JSON.stringify({ choices: [{ message: { content: '{"ok":1}' } }] })); }); });
  r = await ai2.chatJSON({ system: 's', user: 'u' });
  assert.ok(/^custom:gem$/.test(r.model), 'cai para o principal: ' + r.model);
  console.log('  ok  ia: Groq primeiro e Gemini/principal como reserva'); srv2.close(); part3();
});
}

// Gemini: modelo configurado não existe (404) -> descobre os modelos da chave e usa só os que existem
function part3() {
  const LIST = ['gemini-3-flash', 'gemini-3-flash-lite', 'gemini-3-pro', 'gemini-3-flash-image'], hit = [];
  const srv3 = http.createServer((req, res) => {
    let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => {
      if (req.url.startsWith('/g/models')) return res.end(JSON.stringify({ data: LIST.map((id) => ({ id: 'models/' + id })) }));
      const m = JSON.parse(b).model; hit.push(m);
      if (!LIST.includes(m)) { res.statusCode = 404; return res.end('{"error":{"message":"model not found"}}'); }
      res.end(JSON.stringify({ choices: [{ message: { content: '{"m":"' + m + '"}' } }] }));
    });
  }).listen(0, async () => {
    for (const k of ['GROQ_API_KEY', 'GROQ_BASE_URL']) delete process.env[k];
    Object.assign(process.env, { AI_PROVIDER: 'gemini', AI_BASE_URL: 'http://127.0.0.1:' + srv3.address().port + '/g', AI_API_KEY: 'x', AI_MODEL: 'gemini-9-inexistente', AI_FALLBACK_MODELS: 'gemini-2.5-flash' });
    delete require.cache[require.resolve('../lib/ai')]; const ai = require('../lib/ai');
    const r = await ai.chatJSON({ system: 's', user: 'u' });
    assert.strictEqual(r.model, 'gemini:gemini-3-flash', 'escolheu o flash mais novo que existe: ' + r.model);
    assert.ok(!hit.includes('gemini-9-inexistente') && !hit.includes('gemini-2.5-flash'), 'não chamou modelos inexistentes: ' + hit);
    console.log('  ok  ia: modelo inexistente é ignorado e o Gemini escolhe um que a chave tem (' + hit.join(',') + ')'); srv3.close();
  });
}
