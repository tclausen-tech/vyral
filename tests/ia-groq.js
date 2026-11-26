// Groq: usa os modelos que a chave realmente tem; erro mostra o motivo real; 429 não repete o mesmo modelo.
const http = require('http'), assert = require('assert');
const calls = [];
const srv = http.createServer((req, res) => {
  let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => {
    if (req.method === 'GET') return res.end(JSON.stringify({ data: [{ id: 'whisper-large-v3' }, { id: 'openai/gpt-oss-20b' }, { id: 'meta-llama/llama-guard-4-12b' }] }));
    const m = JSON.parse(b).model; calls.push(m);
    if (m === 'openai/gpt-oss-20b' && srv.mode === 'quota') { res.statusCode = 429; return res.end('{"error":{"message":"quota"}}'); }
    res.end(JSON.stringify({ choices: [{ message: { content: '{"de":"' + m + '"}' } }] }));
  });
}).listen(0, async () => {
  const port = srv.address().port;
  Object.assign(process.env, { AI_PROVIDER: 'custom', AI_BASE_URL: 'http://127.0.0.1:' + port + '/principal', AI_API_KEY: 'x', AI_MODEL: 'gem', AI_FALLBACK_MODELS: '', GROQ_API_KEY: 'g', GROQ_BASE_URL: 'http://127.0.0.1:' + port + '/groq' });
  const ai = require('../lib/ai');
  srv.mode = 'ok'; let r = await ai.chatJSON({ system: 's', user: 'u' });
  assert.strictEqual(r.model, 'groq:openai/gpt-oss-20b', 'escolheu o modelo que a chave tem: ' + r.model);
  assert.ok(!calls.includes('llama-3.3-70b-versatile'), 'não tentou modelo que a chave não lista');
  srv.mode = 'quota'; calls.length = 0;
  r = await ai.chatJSON({ system: 's', user: 'u' });
  assert.ok(/^custom:gem$/.test(r.model), 'com cota esgotada no Groq cai para o principal: ' + r.model);
  assert.strictEqual(calls.filter((m) => m === 'openai/gpt-oss-20b').length, 1, '429 não repete o mesmo modelo');
  console.log('  ok  ia: Groq descobre modelos da chave e 429 não gasta cota repetindo'); srv.close(); process.exit(0);
});
