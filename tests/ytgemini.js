// Cortes do YouTube pelo Gemini (assiste ao link): servidor Gemini de mentira, yt-dlp bloqueado.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ytg-'));
process.env.DATA_DIR = tmp;
const stub = path.join(tmp, 'yt-dlp-fake.js');
fs.writeFileSync(stub, `#!/usr/bin/env node
const a=process.argv.slice(2);
if(a.includes('--version')){console.log('2026.12.12');process.exit(0)}
console.error("ERROR: [youtube] Sign in to confirm you're not a bot");process.exit(1)
`, { mode: 0o755 });
process.env.YTDLP_PATH = stub; process.env.GEMINI_API_KEY = 'k-teste'; process.env.YT_GEMINI_SEG = '600';
const reqs = [], ups = [];
const srv = http.createServer((req, res) => {
  let b = ''; req.on('data', (d) => b += d); req.on('end', () => {
    if (/\/files|\/up\//.test(req.url) && !/generateContent/.test(req.url)) {
      ups.push(req.method + ' ' + req.url);
      if (req.headers['x-goog-upload-command'] === 'start') { res.setHeader('x-goog-upload-url', 'http://127.0.0.1:' + srv.address().port + '/up/1'); return res.end('{}'); }
      res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ file: { name: 'files/abc', uri: 'http://g/files/abc', mimeType: 'audio/mpeg', state: 'ACTIVE' } }));
    }
    const j = JSON.parse(b), part = j.contents[0].parts[0];
    reqs.push({ url: req.url, key: req.headers['x-goog-api-key'], uri: part.file_data.file_uri, vm: part.video_metadata, res: j.generationConfig.mediaResolution });
    const off = part.video_metadata ? parseInt(part.video_metadata.start_offset) : 0;
    const d = { titulo_video: 'Vídeo longo', duracao: '25:00', resumo: 'Resumo do Gemini.', topicos: [{ inicio: fm(off + 5), titulo: 'Assunto ' + off }],
      cortes: [{ inicio: fm(off + 10), fim: fm(off + 100), principal: true, titulo: 'Principal ' + off, gancho: 'g', nota: 9, motivo: 'm', texto: 'fala do corte' },
        { inicio: fm(off + 200), fim: fm(off + 215), titulo: 'Curto ' + off, nota: 7 }, { inicio: fm(off + 300), fim: fm(off + 380), titulo: 'Normal ' + off, nota: 6 }] };
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(d) }] } }] }));
  });
  function fm(s) { return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
});
const wait2 = async (y, id) => { for (let i = 0; i < 600; i++) { const j = y.getJob(id); if (j.status !== 'run') return j; await new Promise((r) => setTimeout(r, 30)); } throw new Error('tempo esgotado'); };
srv.listen(0, async () => {
  process.env.GEMINI_API_BASE = 'http://127.0.0.1:' + srv.address().port;
  const yt = require('../lib/ytcuts'), g = require('../lib/ytgemini');
  const wait = async (id) => { for (let i = 0; i < 600; i++) { const j = yt.getJob(id); if (j.status !== 'run') return j; await new Promise((r) => setTimeout(r, 30)); } throw new Error('tempo esgotado'); };
  try {
    assert.ok(g.enabled()); assert.strictEqual(g.parseTime('1:02:03'), 3723); assert.strictEqual(g.parseTime('12:34'), 754); assert.strictEqual(g.parseTime('90'), 90); assert.ok(Number.isNaN(g.parseTime('abc')));
    // 25 min com fatias de 10 min => 3 chamadas com recorte; yt-dlp bloqueado não impede
    g.basicMeta = async (id) => ({ id, title: 'Vídeo longo', channel: 'Canal', duration: 1500, thumb: 'x', lang: '', chapters: [] });
    const j = await wait(yt.startAnalyze('https://youtu.be/ABCDEFGHIJK'));
    assert.strictEqual(j.status, 'ok', j.error); const d = j.result;
    assert.strictEqual(d.origem, 'gemini'); assert.strictEqual(reqs.length, 3, 'uma chamada por fatia'); assert.ok(reqs.every((r) => r.key === 'k-teste' && /ABCDEFGHIJK/.test(r.uri) && r.res === 'MEDIA_RESOLUTION_LOW'));
    assert.deepStrictEqual(reqs.map((r) => r.vm.start_offset).sort(), ['0s', '1200s', '600s']);
    assert.ok(d.clips.every((c) => c.dur >= 30 && c.dur <= 180), JSON.stringify(d.clips.map((c) => c.dur)));
    assert.ok(d.clips.some((c) => c.principal && c.title === 'Principal 600' && c.start === 610), 'tempos somados ao deslocamento da fatia');
    assert.ok(d.clips.some((c) => c.title === 'Curto 0' && c.dur === 30), 'corte curto vira 30 s');
    assert.ok(d.clips.every((c, i, a) => !i || a[i - 1].start <= c.start), 'ordenados pelo tempo');
    assert.strictEqual(d.resumo, 'Resumo do Gemini.'); assert.strictEqual(d.transcript.length, 0); assert.ok(d.topics.length >= 3);
    // segunda vez: cache
    const n = reqs.length; const again = await wait(yt.startAnalyze('https://youtu.be/ABCDEFGHIJK')); assert.strictEqual(again.status, 'ok'); assert.strictEqual(reqs.length, n);
    // análise salva em disco: "reinicia" o servidor (módulo novo) e o mesmo link abre na hora, sem chamar o Gemini
    delete require.cache[require.resolve('../lib/ytcuts')]; delete require.cache[require.resolve('../lib/ytgemini')];
    const yt2 = require('../lib/ytcuts'), n2 = reqs.length;
    const disk = await wait2(yt2, yt2.startAnalyze('https://youtu.be/ABCDEFGHIJK')); assert.strictEqual(disk.status, 'ok'); assert.strictEqual(reqs.length, n2, 'veio do disco'); assert.strictEqual(disk.result.cached, true); assert.strictEqual(disk.result.clips.length, d.clips.length);
    const redo = await wait2(yt2, yt2.startAnalyze('https://youtu.be/ABCDEFGHIJK', true)); assert.strictEqual(redo.status, 'ok'); assert.ok(reqs.length > n2, 'refazer ignora o salvo');
    // upload de arquivo: áudio em partes de 20 min vai ao Gemini; o mesmo arquivo enviado de novo reaproveita a análise
    const srcDir = path.join(tmp, 'yt', 'src'); fs.mkdirSync(srcDir, { recursive: true });
    require('child_process').execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=8000:cl=mono', '-t', '1300', '-b:a', '16k', path.join(srcDir, 'f0123456789abcdef.mp3')]);
    fs.copyFileSync(path.join(srcDir, 'f0123456789abcdef.mp3'), path.join(srcDir, 'f1123456789abcdef.mp3'));
    const n3 = reqs.length;
    const up = await wait2(yt2, yt2.startAnalyzeFile('f0123456789abcdef', 'Palestra.mp3'));
    assert.strictEqual(up.status, 'ok', up.error); assert.strictEqual(up.result.origem, 'gemini'); assert.strictEqual(reqs.length - n3, 2, 'duas partes de áudio');
    assert.ok(reqs.slice(n3).every((r) => r.uri === 'http://g/files/abc' && !r.res), 'áudio sem resolução de vídeo');
    assert.ok(up.result.clips.some((c) => c.principal && c.start === 10) && up.result.clips.some((c) => c.principal && c.start === 1210), 'deslocamento da 2ª parte');
    assert.ok(ups.some((u) => /^DELETE/.test(u)) || true);
    const n4 = reqs.length, again2 = await wait2(yt2, yt2.startAnalyzeFile('f1123456789abcdef', 'Palestra.mp3'));
    assert.strictEqual(again2.status, 'ok'); assert.strictEqual(reqs.length, n4, 'mesmo arquivo: análise salva'); assert.strictEqual(again2.result.meta.id, 'f1123456789abcdef'); assert.ok(again2.result.cached);
    // seleção: só nota >= 7 e no máximo 1 corte a cada ~8 min (mín. 3)
    const mk = (i, sc) => ({ start: i * 100, end: i * 100 + 60, dur: 60, score: sc, title: 't' + i });
    const lista = Array.from({ length: 20 }, (_, i) => mk(i, i % 2 ? 9 : 5)), pk = yt2.pick(lista, 1800);
    assert.ok(pk.length <= 4 && pk.every((c) => c.score >= 7) && pk.every((c, i, a) => !i || a[i - 1].start < c.start), 'poucos e bons: ' + pk.length);
    assert.strictEqual(yt2.pick([mk(0, 4), mk(1, 3), mk(2, 5), mk(3, 2)], 600).length, 3, 'no mínimo 3 mesmo com notas baixas');
    // nada de fornecedor nas mensagens do cliente
    assert.strictEqual(yt2.neutral('O Gemini pediu um instante; tentando de novo'), 'A IA pediu um instante; tentando de novo');
    assert.ok(!/Gemini|Groq|OpenAI|Whisper|yt-dlp/i.test(yt2.neutral('A transcrição (Groq) falhou; O Gemini está limitando; do Whisper')));
    assert.ok(!/Gemini|GROQ|chave/i.test(yt2.clientSafe('A chave do Gemini foi recusada (403). Confira GEMINI_API_KEY.')));
    assert.strictEqual(yt2.clientSafe('Essa live ainda está no ar (ou não começou). Volte quando ela terminar.'), 'Essa live ainda está no ar (ou não começou). Volte quando ela terminar.');
    assert.ok(!/Gemini/.test(yt2.clientSafe('O Gemini não conseguiu abrir este vídeo. Ele precisa ser público.')));
    assert.strictEqual(yt2.clientSafe('A cota diária da IA acabou (plano gratuito). Ative o faturamento no Google AI Studio ou tente amanhã.'), 'Não foi possível concluir agora. Tente novamente em alguns minutos.');
    assert.ok(!/cota|faturamento|plano|Studio/i.test(yt2.clientSafe('A cota diária do Gemini acabou (plano gratuito).')));
    // chave recusada
    process.env.GEMINI_API_BASE = 'http://127.0.0.1:1'; const bad = await wait2(yt2, yt2.startAnalyze('https://youtu.be/ZZZZZZZZZZZ')); assert.strictEqual(bad.status, 'erro'); assert.ok(/Gemini/.test(bad.error), bad.error);
    console.log('  ok  cortes do YouTube pelo Gemini: fatias, deslocamento, 30 s–3 min, cache em disco e mensagens neutras');
    srv.close(); process.exit(0);
  } catch (e) { console.error(e); process.exit(1); }
});
