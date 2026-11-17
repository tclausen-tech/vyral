// Limpa o texto capturado: corta a "assinatura" de outras marcas no final (crédito, @perfil, "via", "siga", hashtags, links).
const URL_RE = /https?:\/\/\S+|\bwww\.\S+|\b[\w-]+\.(?:com|net|org|com\.br|br|tv|app)\b\/?\S*/i;
const LEAD = /^\s*(?:[📸📷🎥📹🎬🎞️🖼️©Ⓒ🔗👉➡️▶️🔔📲]+\s*)?(?:fotos?|imagens?|v[ií]deos?|cr[eé]ditos?|fonte|via|reprodu[cç][aã]o|divulga[cç][aã]o|arte|siga|segue|seguir|acesse|veja mais|leia mais|saiba mais|mais em|inscreva-se|compartilhe|marque|publicidade|parceria|com informa[cç][oõ]es (?:de|do|da)|informa[cç][oõ]es (?:de|do|da)|reportagem (?:de|do|da)|cr[eé]dito)\b\s*[:\-–—|]?/i;
const ONLY_TAGS = /^[\s@#\w.\-_|·•,]*$/;
const hasOnlyHandlesOrTags = (l) => { const w = l.trim().split(/\s+/).filter(Boolean); return w.length > 0 && w.every((x) => /^[@#][\w.]+$/.test(x) || /^[|·•\-–—]$/.test(x)); };

function isSignatureLine(l) {
  const t = l.trim();
  if (!t) return true;
  if (hasOnlyHandlesOrTags(t)) return true;
  if (URL_RE.test(t) && t.split(/\s+/).length <= 8) return true;                   // linha curta com link
  if (LEAD.test(t) && t.length <= 140) return true;                                   // "Foto: ...", "Via ...", "Siga ..."
  if (/^[\s📸📷🎥📹🎬©Ⓒ🔗👉➡️▶️🔔📲]+\S{0,40}$/u.test(t) && /[@\w]/.test(t) && t.split(/\s+/).length <= 3) return true;
  return false;
}
// tira assinaturas coladas no fim da MESMA linha: "... texto — CNN Brasil", "... | @metropoles", "(Foto: X)"
function trimTail(t) {
  let s = String(t);
  for (let i = 0; i < 4; i++) {
    const before = s;
    s = s.replace(/[\s,;]*\((?:foto|imagem|v[ií]deo|cr[eé]dito|fonte|via|reprodu[cç][aã]o)s?[^)]*\)\s*$/i, '')
      .replace(/\s*(?:[|·•]|[-–—]{1,2})\s*(?:@[\w.]+|(?:[A-ZÀ-Ú][\wÀ-ú.]*\s?){1,4}|[\w.-]+\.(?:com|net|org|br|tv|app)\S*)\s*$/u, (m) => (/\s[-–—]\s|[|·•]/.test(m) ? '' : m))
      .replace(/(?:\s+(?:@[\w.]+|#[\wÀ-ú]+))+\s*$/u, '')
      .replace(/\s*(?:siga|segue|acesse|via|fonte|foto|cr[eé]dito)s?\s*[:\-–—]?\s*@?[\w.]+\s*$/i, '');
    if (s === before) break;
  }
  return s.trim();
}
function stripSignature(text) {
  let lines = String(text || '').replace(/\r/g, '').split('\n');
  while (lines.length > 1 && isSignatureLine(lines[lines.length - 1])) lines.pop();
  let out = lines.join('\n').trim();
  out = trimTail(out);
  return out || String(text || '').trim();
}
module.exports = { stripSignature, isSignatureLine };
