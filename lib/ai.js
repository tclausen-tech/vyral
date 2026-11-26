// Cliente de IA "compatível com OpenAI" (chat/completions). Funciona com Gemini, OpenAI, Groq,
// DeepSeek, OpenRouter ou qualquer serviço que siga esse formato. Nada depende do Claude.
const { sleep } = require('./http');

const PRESETS = {
  gemini: { base: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-3.5-flash-lite', fallbacks: 'gemini-flash-lite-latest,gemini-flash-latest', keyEnv: 'GEMINI_API_KEY' },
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
// Gemini: pergunta à própria chave quais modelos existem e usa só esses (nome errado ou aposentado não causa mais erro 404).
const availC = new Map();
async function available(c) {
  const ck = c.key + '|' + c.base, hit = availC.get(ck);
  if (hit && hit.ids && Date.now() - hit.at < 3600e3) return hit.ids;
  try {
    const r = await fetch(c.base + '/models?pageSize=200', { headers: { Authorization: 'Bearer ' + c.key }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return hit && hit.ids;
    const j = await r.json(), ids = (j.data || j.models || []).map((m) => String(m.id || m.name || '').replace(/^models\//, '')).filter(Boolean);
    if (ids.length) availC.set(ck, { at: Date.now(), ids });
    return ids.length ? ids : hit && hit.ids;
  } catch { return hit && hit.ids; }
}
const ver = (id) => { const m = /gemini-(\d+(?:\.\d+)?)/.exec(id); return m ? parseFloat(m[1]) : 0; };
const autoFlash = (ids) => ids.filter((id) => /^gemini-/.test(id) && /flash/.test(id) && !/(image|tts|live|embed|audio|thinking|exp|vision|robotics|computer|native|dialog|preview|latest)/.test(id))
  .sort((a, b) => ver(b) - ver(a) || (/lite/.test(a) ? 1 : 0) - (/lite/.test(b) ? 1 : 0));
async function geminiModels(c) {
  const wanted = [c.model, ...c.fallbacks.filter((m) => m !== c.model)], ids = await available(c);
  if (!ids) return wanted;                                                      // não deu para listar: usa o que está configurado
  const ok = wanted.filter((m) => ids.includes(m)), extra = autoFlash(ids).filter((m) => !ok.includes(m)).slice(0, 3);
  return [...ok, ...extra].length ? [...ok, ...extra] : wanted;
}

// Groq troca/aposenta modelos com frequência: pergunta à chave o que existe e usa os melhores para reescrever texto
const GROQ_PREF = [/^llama-3\.3-70b/, /^openai\/gpt-oss-120b/, /^openai\/gpt-oss-20b/, /^meta-llama\/llama-4-(maverick|scout)/, /^llama-3\.1-8b-instant/, /^qwen\/qwen3-32b/, /^llama-3\.1-70b/];
async function groqModels(base, key, wanted) {
  const ids = await available({ base, key });
  if (!ids) return wanted;
  const chat = ids.filter((id) => !/(whisper|guard|tts|playai|orpheus|embed|distil|vision|compound|safeguard|allam)/i.test(id));
  const ok = wanted.filter((m) => ids.includes(m)), extra = [];
  for (const re of GROQ_PREF) for (const id of chat) if (re.test(id) && !ok.includes(id) && !extra.includes(id)) extra.push(id);
  const all = [...ok, ...extra].slice(0, 4);
  return all.length ? all : wanted;
}

// modelos que acabaram de falhar por sobrecarga ficam "de castigo" por 90 s: as próximas chamadas já vão direto ao próximo (mais rápido)
const down = new Map();
const list = (t) => { const now = Date.now(), k = (x) => t.base + '|' + x; return [...t.models.filter((m) => !(down.get(k(m)) > now)), ...t.models.filter((m) => down.get(k(m)) > now)].map((model) => ({ ...t, model, dk: k(model) })); };

// Ordem de tentativa: (1) Groq, se houver GROQ_API_KEY (o mais rápido); (2) o provedor principal (Gemini, por padrão) com os modelos reserva.
async function targets(c, hasImages) {
  const out = [];
  const gq = PRESETS.groq, gkey = process.env.GROQ_API_KEY;
  if (gkey && c.provider !== 'groq' && !hasImages && process.env.AI_FAST !== 'off') {
    const gm = String(process.env.GROQ_MODEL || gq.model).split(',').concat(gq.fallbacks.split(',')).map((x) => x.trim()).filter(Boolean);
    const gb = process.env.GROQ_BASE_URL || gq.base;
    out.push(...list({ label: 'groq', base: gb, key: gkey, models: await groqModels(gb, gkey, [...new Set(gm)]) }));
  }
  out.push(...list({ label: c.provider, base: c.base, key: c.key, models: c.provider === 'gemini' ? await geminiModels(c) : [c.model, ...c.fallbacks.filter((m) => m !== c.model)] }));
  return out;
}

const why = (txt) => { try { const j = JSON.parse(txt), e = Array.isArray(j) ? j[0] : j; return String((e.error && (e.error.message || e.error)) || e.message || txt).replace(/\s+/g, ' ').slice(0, 110); } catch { return String(txt).replace(/\s+/g, ' ').slice(0, 110); } };
async function chatJSON({ system, user, maxTokens = 1000, temperature = 0.4, images, _again }) {
  const c = cfg();
  if (c.provider === 'mock') return images && images.length ? mockVision() : mockAI(user);
  if (!c.key || !c.base || !c.model) throw new Error('IA não configurada: defina AI_PROVIDER, AI_API_KEY e AI_MODEL no .env.');
  let last, tried = 0;
  const fails = [];
  for (const tg of await targets(c, !!(images && images.length))) {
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
          if (r.status === 404 || r.status === 400 && /model/i.test(txt)) {
            if (!last) last = new Error('IA ' + r.status + ' (modelo ' + model + ' indisponível)');
            fails.push(tg.label + ':' + model + ' (' + r.status + ': ' + why(txt) + ')'); down.set(tg.dk, Date.now() + 600e3); break;
          }
          if (r.status === 429 || r.status >= 500) { last = new Error('IA ' + r.status + ': ' + txt.slice(0, 200)); if (i === 1 || r.status === 429) fails.push(tg.label + ':' + model + ' (' + (r.status === 429 ? 'limite de uso' : 'sobrecarregado ' + r.status) + ')'); down.set(tg.dk, Date.now() + (r.status === 429 ? 120e3 : 90e3)); if (r.status === 429) break; if (i === 0) await sleep(500 + Math.random() * 500); continue; }   // 429 = limite de uso: repetir o mesmo modelo só gasta mais cota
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
  const over = last && /IA (429|5\d\d)|demorou/.test(last.message);
  throw new Error((over ? 'As IAs estão sobrecarregadas agora. Tente de novo em instantes.' : (last ? last.message : 'Falha ao chamar a IA.')) + (fails.length ? ' [Tentei: ' + [...new Set(fails)].join('; ') + ']' : ''));
}

module.exports = { chatJSON, info, parseJSON };
