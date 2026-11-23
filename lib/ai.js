// Cliente de IA "compatível com OpenAI" (chat/completions). Funciona com Gemini, OpenAI, Groq,
// DeepSeek, OpenRouter ou qualquer serviço que siga esse formato. Nada depende do Claude.
const { sleep } = require('./http');

const PRESETS = {
  gemini: { base: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-3.5-flash-lite', fallbacks: 'gemini-2.5-flash-lite,gemini-2.5-flash', keyEnv: 'GEMINI_API_KEY' },
  openai: { base: 'https://api.openai.com/v1', keyEnv: 'OPENAI_API_KEY' },
  groq: { base: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile', fallbacks: 'llama-3.1-8b-instant', keyEnv: 'GROQ_API_KEY' },
  deepseek: { base: 'https://api.deepseek.com/v1', keyEnv: 'DEEPSEEK_API_KEY' },
  openrouter: { base: 'https://openrouter.ai/api/v1', keyEnv: 'OPENROUTER_API_KEY' },
  custom: { base: null, keyEnv: 'AI_API_KEY' },
};

function cfg() {
  const p = (process.env.AI_PROVIDER || 'gemini').toLowerCase();
  if (p === 'mock') return { provider: 'mock' };
  const pr = PRESETS[p];
  if (!pr) throw new Error('AI_PROVIDER desconhecido: ' + p + '. Use gemini, openai, groq, deepseek, openrouter, custom ou mock.');
  return {
    provider: p,
    base: (process.env.AI_BASE_URL || pr.base || '').replace(/\/+$/, ''),
    key: process.env.AI_API_KEY || process.env[pr.keyEnv],
    model: process.env.AI_MODEL || pr.model,
    fallbacks: String(process.env.AI_FALLBACK_MODELS || pr.fallbacks || '').split(',').map((x) => x.trim()).filter(Boolean),
  };
}
function info() {
  try {
    const c = cfg();
    return { provider: c.provider, model: c.model || null, configured: c.provider === 'mock' || !!(c.key && c.base && c.model) };
  } catch (e) { return { provider: null, model: null, configured: false, error: e.message }; }
}

function parseJSON(txt) {
  let t = String(txt).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try { return JSON.parse(t); } catch {}
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch {} }
  throw new Error('A IA não devolveu um JSON válido.');
}

// Modo de demonstração: não chama nenhuma IA, só monta algo simples a partir do texto
function mockAI(user) {
  if (/FONTES_DO_NICHO/.test(user)) return { data: { x: [{ handle: 'g1', nome: 'G1' }, { handle: 'metropoles', nome: 'Metrópoles' }], sites: [{ nome: 'Demo', feed: 'https://exemplo.test/feed' }], youtube: [], reddit: [{ sub: 'brasil', nome: 'r/brasil' }], buscas: [{ nome: 'Busca demo', termos: 'famosos' }] }, usage: null, model: 'demonstração' };
  const m = /"""\n([\s\S]*?)\n"""/.exec(user);
  const text = (m ? m[1] : user).replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim();
  const first = text.split(/(?<=[.!?])\s/)[0] || text;
  const head = first.length > 88 ? first.slice(0, 85).replace(/\s+\S*$/, '') : first;
  const cats = /CATEGORIAS PERMITIDAS: ([^\n]*)/.exec(user);
  const category = cats ? cats[1].split(',')[0].trim() : 'Geral';
  return {
    data: {
      manchete: head, categoria_card: 'Olha só isso!', manchetes_alternativas: [head + ' (v2)', head + ' (v3)', head + ' (v4)'],
      subtitulo: text.slice(0, 140), resumo: text.slice(0, 380), categoria: category, assunto: head.slice(0, 40),
      tags: ['demo'], legenda: text.slice(0, 200) + '\n\n#uoow', emoji: '📰', e_noticia: true, motivo_nao_noticia: '',
      precisa_checar: false, motivo_checar: '', confianca: 'média',
    }, usage: null, model: 'demonstração',
  };
}

// images: [{ mime, b64 }] (opcional) para modelos que enxergam imagem (Gemini, GPT-4o...)
// modo demonstração para a leitura de imagem: use AI_MOCK_VISION='{"watermark":true,"cropBottom":12,"polluted":false}' para testar
function mockVision() {
  let d = {}; try { d = JSON.parse(process.env.AI_MOCK_VISION || '{}'); } catch {}
  return { data: { watermark: false, cropBottom: 0, polluted: false, reason: '', ...d }, usage: null, model: 'demonstração' };
}
// modelos que acabaram de falhar por sobrecarga ficam "de castigo" por 90 s: as próximas chamadas já vão direto ao próximo (mais rápido)
const down = new Map();
const list = (t) => { const now = Date.now(), k = (x) => t.base + '|' + x; return [...t.models.filter((m) => !(down.get(k(m)) > now)), ...t.models.filter((m) => down.get(k(m)) > now)].map((model) => ({ ...t, model, dk: k(model) })); };

// Ordem de tentativa: (1) Groq, se houver GROQ_API_KEY (o mais rápido); (2) o provedor principal (Gemini, por padrão) com os modelos reserva.
function targets(c, hasImages) {
  const out = [];
  const gq = PRESETS.groq, gkey = process.env.GROQ_API_KEY;
  if (gkey && c.provider !== 'groq' && !hasImages && process.env.AI_FAST !== 'off') {
    const gm = String(process.env.GROQ_MODEL || gq.model).split(',').concat(gq.fallbacks.split(',')).map((x) => x.trim()).filter(Boolean);
    out.push(...list({ label: 'groq', base: process.env.GROQ_BASE_URL || gq.base, key: gkey, models: [...new Set(gm)] }));
  }
  out.push(...list({ label: c.provider, base: c.base, key: c.key, models: [c.model, ...c.fallbacks.filter((m) => m !== c.model)] }));
  return out;
}

async function chatJSON({ system, user, maxTokens = 1000, temperature = 0.4, images, _again }) {
  const c = cfg();
  if (c.provider === 'mock') return images && images.length ? mockVision() : mockAI(user);
  if (!c.key || !c.base || !c.model) throw new Error('IA não configurada: defina AI_PROVIDER, AI_API_KEY e AI_MODEL no .env.');
  let last, tried = 0;
  for (const tg of targets(c, !!(images && images.length))) {
    const { model } = tg; let useFmt = true;
    for (let i = 0; i < 2; i++) {                                    // 2 tentativas por modelo; depois troca para o próximo
      const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 30000);
      try {
        const body = { model, temperature, max_tokens: maxTokens, messages: [{ role: 'system', content: system }, { role: 'user', content: images && images.length ? [{ type: 'text', text: user }, ...images.map((im) => ({ type: 'image_url', image_url: { url: 'data:' + im.mime + ';base64,' + im.b64 } }))] : user }] };
        if (useFmt) body.response_format = { type: 'json_object' };
        const r = await fetch(tg.base + '/chat/completions', {
          method: 'POST', signal: ctrl.signal, body: JSON.stringify(body),
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tg.key },
        });
        const txt = await r.text();
        if (!r.ok) {
          if (r.status === 400 && useFmt && /response_format|json/i.test(txt)) { useFmt = false; i--; continue; }
          if (r.status === 404 || r.status === 400 && /model/i.test(txt)) { last = new Error('IA ' + r.status + ' (modelo ' + model + ' indisponível)'); down.set(tg.dk, Date.now() + 600e3); break; }
          if (r.status === 429 || r.status >= 500) { last = new Error('IA ' + r.status + ': ' + txt.slice(0, 200)); down.set(tg.dk, Date.now() + 90e3); if (i === 0) await sleep(500 + Math.random() * 500); continue; }
          if ((r.status === 401 || r.status === 403) && tg.label === 'groq') { last = new Error('IA 401 (chave do Groq recusada)'); down.set(tg.dk, Date.now() + 600e3); break; }
          throw Object.assign(new Error('IA ' + r.status + ': ' + txt.slice(0, 300)), { fatal: true });
        }
        const j = JSON.parse(txt);
        const content = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
        if (!content) throw new Error('A IA devolveu uma resposta vazia.');
        let data; try { data = parseJSON(content); } catch (e) { last = e; break; }   // JSON ruim: tenta o próximo modelo
        down.delete(tg.dk);
        return { data, usage: j.usage || null, model: tg.label + ':' + model };
      } catch (e) {
        if (e.fatal) throw e;
        last = e.name === 'AbortError' ? new Error('A IA demorou demais para responder.') : e;
        if (e.name === 'AbortError') down.set(tg.dk, Date.now() + 90e3);
        if (i === 0) await sleep(400);
      } finally { clearTimeout(t); }
    }
    tried++;
  }
  if (last && /IA (429|5\d\d)/.test(last.message) && !_again) { await sleep(4000); return chatJSON({ system, user, maxTokens, temperature, images, _again: true }); }
  throw new Error((last && /IA (429|5\d\d)/.test(last.message) ? 'As IAs estão sobrecarregadas agora (' + tried + ' modelo(s) tentado(s)). Tente de novo em instantes. ' : '') + (last ? last.message : 'Falha ao chamar a IA.'));
}
module.exports = { chatJSON, info, parseJSON };
