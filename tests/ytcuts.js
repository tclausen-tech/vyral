// Cortes do YouTube: link, legenda json3, ajuste dos cortes e o fluxo inteiro com um "yt-dlp" de mentira (o YouTube não é acessado).
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ytc-'));
process.env.DATA_DIR = tmp;
const stub = path.join(tmp, 'yt-dlp-fake.js');
fs.writeFileSync(stub, `#!/usr/bin/env node
const fs=require('fs'),path=require('path'),{spawnSync}=require('child_process');
const a=process.argv.slice(2),url=a[a.length-1],id=url.split('v=')[1],o=a[a.indexOf('-o')+1];
if(a.includes('--version')){console.log('2026.12.12');process.exit(0)}
if(id==='BLOQUEADO11'){console.error("ERROR: [youtube] Sign in to confirm you're not a bot");process.exit(1)}
if(a.includes('--write-subs')||a.includes('--print')){
  if(id==='SEMLEGENDA1'){console.log(JSON.stringify({id,title:'Sem legenda',duration:300,live_status:'not_live'}));process.exit(0)}
  if(id==='AOVIVO00001'){console.log(JSON.stringify({id,title:'Live',duration:0,live_status:'is_live'}));process.exit(0)}
  const ev=[];for(let i=0;i<100;i++)ev.push({tStartMs:i*3000,dDurationMs:2800,segs:[{utf8:'Frase número '+i+(i%4===3?'.':'')+'\\n'}]});
  if(a.includes('--write-subs'))fs.writeFileSync(o.replace('%(ext)s','pt.json3').replace('%(id)s',id),JSON.stringify({events:ev}));
  console.log(JSON.stringify({id,title:'Vídeo de teste',duration:300,channel:'Canal',thumbnail:'https://x/t.jpg',live_status:'not_live',chapters:id==='COMCAPITULO'?[{start_time:0,title:'Abertura'},{start_time:120,title:'Debate'}]:null}));process.exit(0)}
if(a.includes('-x')){const r=spawnSync('ffmpeg',['-y','-f','lavfi','-i','sine=frequency=300:duration=70',o.replace('%(ext)s','mp3')]);process.exit(r.status)}\nconst r=spawnSync('ffmpeg',['-y','-f','lavfi','-i','testsrc=duration=2:size=320x180:rate=15','-pix_fmt','yuv420p',o]);process.exit(r.status)
`, { mode: 0o755 });
process.env.YTDLP_PATH = stub;
const yt = require('../lib/ytcuts'), ai = require('../lib/ai');
let iaCalls = 0;
ai.chatJSON = async ({ user }) => {
  iaCalls++;
  if (/"resumo"/.test(user)) return { data: { resumo: 'Resumo de teste.' } };
  return { data: { topicos: [{ inicio: 3, titulo: 'Abertura' }, { inicio: 10, titulo: 'Muito perto' }, { inicio: 150, titulo: 'Meio' }],
    cortes: [{ inicio: 9, fim: 51, titulo: 'Corte A', gancho: 'Gancho', nota: 9, motivo: 'm' }, { inicio: 20, fim: 60, titulo: 'Sobreposto', nota: 7 }, { inicio: 5, fim: 100, titulo: 'Principal', principal: true, nota: 8 },
      { inicio: 150, fim: 160, titulo: 'Curto demais', nota: 8 }, { inicio: 200, fim: 400, titulo: 'Longo demais', nota: 6 }] } };
};
const wait = async (id) => { for (let i = 0; i < 400; i++) { const j = yt.getJob(id); if (j.status !== 'run') return j; await new Promise((r) => setTimeout(r, 25)); } throw new Error('tempo esgotado'); };

(async () => {
  // links
  const id = 'dQw4w9WgXcQ';
  for (const u of ['https://www.youtube.com/watch?v=' + id, 'https://youtu.be/' + id + '?t=5', 'https://m.youtube.com/watch?v=' + id + '&list=x', 'https://www.youtube.com/live/' + id, 'https://youtube.com/shorts/' + id])
    assert.strictEqual(yt.videoId(u), id, u);
  for (const u of ['', 'texto', 'https://vimeo.com/123456789', 'https://www.youtube.com/watch?v=curto', 'https://evil.com/?v=' + id, 'https://www.youtube.com.evil.com/watch?v=' + id]) assert.strictEqual(yt.videoId(u), null, u);
  // legenda json3
  const c = yt.parseJson3({ events: [{ tStartMs: 0, dDurationMs: 5000, segs: [{ utf8: 'oi\n' }] }, { tStartMs: 2000, dDurationMs: 3000, segs: [{ utf8: 'tudo' }, { utf8: ' bem' }] }, { tStartMs: 9000, aAppend: 1 }, { tStartMs: 9000, dDurationMs: 1000, segs: [{ utf8: '\n' }] }] });
  assert.deepStrictEqual(c.map((x) => x.t), ['oi', 'tudo bem']); assert.ok(c[0].e <= c[1].s + 1e-9, 'legenda sobreposta é cortada');
  // fluxo: analisar
  const j1 = await wait(yt.startAnalyze('https://youtu.be/ABCDEFGHIJK'));
  assert.strictEqual(j1.status, 'ok', j1.error); const d = j1.result;
  assert.strictEqual(d.origem, 'ia'); assert.strictEqual(d.resumo, 'Resumo de teste.'); assert.strictEqual(d.meta.title, 'Vídeo de teste');
  assert.ok(d.clips.length >= 2 && d.clips.every((x) => x.dur >= 30 && x.dur <= 180), 'cortes entre 30 s e 3 min: ' + JSON.stringify(d.clips.map((x) => x.dur)));
  assert.ok(!d.clips.some((x) => x.title === 'Sobreposto'), 'corte sobreposto descartado'); assert.ok(d.clips.some((x) => x.title === 'Corte A'));
  assert.ok(d.clips.every((x) => d.transcript.some((t) => Math.abs(t[0] - x.start) < 0.11)), 'começa no início de uma fala');
  assert.ok(d.topics.length === 2 && d.topics[0].title === 'Abertura', 'tópicos próximos demais são unidos');
  const pc = d.clips.find((x) => x.title === 'Principal'); assert.ok(pc && pc.principal && pc.dur >= 90, 'corte principal marcado e longo'); assert.ok(d.clips.filter((x) => !x.principal).length >= 2);
  assert.strictEqual(d.transcript.length, 100); const calls = iaCalls;
  const again = await wait(yt.startAnalyze('https://youtu.be/ABCDEFGHIJK')); assert.strictEqual(again.status, 'ok'); assert.strictEqual(iaCalls, calls, 'segunda vez vem do cache');
  // capítulos do YouTube viram os tópicos
  const j2 = await wait(yt.startAnalyze('https://youtu.be/COMCAPITULO')); assert.deepStrictEqual(j2.result.topics.map((t) => t.title), ['Abertura', 'Debate']);
  // IA fora do ar: cortes pelas pausas
  const orig = ai.chatJSON; ai.chatJSON = async () => { throw new Error('IA fora'); };
  const j3 = await wait(yt.startAnalyze('https://youtu.be/SEMIA0000AA')); assert.strictEqual(j3.result.origem, 'pausas'); assert.ok(j3.result.clips.length >= 1 && j3.result.iaErro); ai.chatJSON = orig;
  // erros amigáveis
  const e1 = await wait(yt.startAnalyze('https://youtu.be/SEMLEGENDA1')); assert.strictEqual(e1.status, 'erro'); assert.ok(e1.semLegenda && /GROQ_API_KEY/.test(e1.error));
  const e2 = await wait(yt.startAnalyze('https://youtu.be/AOVIVO00001')); assert.ok(/ainda está no ar/.test(e2.error));
  const e3 = await wait(yt.startAnalyze('https://youtu.be/BLOQUEADO11')); assert.ok(/bloqueou este servidor/.test(e3.error));
  // sem legenda + chave de transcrição: baixa o áudio, manda ao Whisper (simulado) e analisa como qualquer outro vídeo
  process.env.GROQ_API_KEY = 'gsk_teste'; const realFetch = global.fetch; let wcalls = 0, wlang = '';
  global.fetch = async (u, o) => { if (!/\/audio\/transcriptions$/.test(String(u))) return realFetch(u, o); wcalls++; wlang = o.body.get('language'); assert.ok(o.body.get('file').size > 1000, 'áudio enviado'); assert.strictEqual(o.body.get('model'), 'whisper-large-v3-turbo');
    const seg = []; for (let i = 0; i < 14; i++) seg.push({ start: i * 5, end: i * 5 + 4.5, text: ' Fala transcrita número ' + i + '. ', no_speech_prob: 0.01 }); seg.push({ start: 70, end: 71, text: '', no_speech_prob: 0.9 });
    return new Response(JSON.stringify({ segments: seg }), { status: 200, headers: { 'Content-Type': 'application/json' } }); };
  const w = await wait(yt.startAnalyze('https://youtu.be/SEMLEGENDA1')); global.fetch = realFetch; delete process.env.GROQ_API_KEY;
  assert.strictEqual(w.status, 'ok', w.error); assert.strictEqual(wcalls, 1); assert.strictEqual(wlang, 'pt'); assert.strictEqual(w.result.meta.lang, 'transcrito do áudio');
  assert.strictEqual(w.result.transcript.length, 14); assert.ok(w.result.clips.length >= 1);
  // arquivo enviado: grava, transcreve (Whisper simulado), analisa e corta direto do arquivo
  const mp4 = path.join(tmp, 'live.mp4');
  assert.strictEqual(spawnSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'testsrc=duration=75:size=320x180:rate=10', '-f', 'lavfi', '-i', 'sine=frequency=300:duration=75', '-pix_fmt', 'yuv420p', '-shortest', mp4]).status, 0);
  const mkReq = (hdr) => { const r = fs.createReadStream(mp4); r.headers = hdr; return r; };
  await assert.rejects(yt.saveUpload(mkReq({ 'content-type': 'application/pdf' }), 'x.pdf', 1e9), /Formato não suportado/);
  await assert.rejects(yt.saveUpload(mkReq({ 'content-type': 'video/mp4', 'content-length': '999999999' }), 'x.mp4', 1000), /passa de/);
  const up = await yt.saveUpload(mkReq({ 'content-type': 'video/mp4' }), 'Live do pastor.mp4', 1e9); assert.ok(/^f[a-f0-9]{16}$/.test(up.id) && yt.srcFile(up.id));
  assert.strictEqual(yt.srcFile('../../etc/passwd'), null); assert.ok(Math.abs((await yt.probeDuration(yt.srcFile(up.id))) - 75) < 1.5);
  process.env.GROQ_API_KEY = 'gsk_teste'; const rf2 = global.fetch;
  global.fetch = async (u, o) => { if (!/\/audio\/transcriptions$/.test(String(u))) return rf2(u, o); const seg = []; for (let i = 0; i < 14; i++) seg.push({ start: i * 5, end: i * 5 + 4.5, text: ' Trecho ' + i + '. ', no_speech_prob: 0.01 }); return new Response(JSON.stringify({ segments: seg }), { status: 200 }); };
  const fa = await wait(yt.startAnalyzeFile(up.id, 'Live do pastor.mp4')); global.fetch = rf2; delete process.env.GROQ_API_KEY;
  assert.strictEqual(fa.status, 'ok', fa.error); assert.strictEqual(fa.result.meta.source, 'file'); assert.strictEqual(fa.result.meta.title, 'Live do pastor'); assert.ok(fa.result.meta.duration > 70 && fa.result.clips.length >= 1);
  const fc = await wait(yt.startClip(up.id, 10, 50)); assert.strictEqual(fc.status, 'ok', fc.error);
  const pr = spawnSync('ffmpeg', ['-i', yt.clipFile(fc.file), '-f', 'null', '-'], { encoding: 'utf8' }); assert.ok(/Video: h264/.test(pr.stderr) && /Audio: aac/.test(pr.stderr) && /Duration: 00:00:(39|40)/.test(pr.stderr), 'corte de ~40 s com áudio');
  assert.throws(() => yt.startClip('fffffffffffffffff', 0, 50), /expirou/);
  // transcrição enviada pela extensão do Chrome
  const cuesX = []; for (let i = 0; i < 40; i++) cuesX.push([i * 4, i * 4 + 5, 'Trecho da extensão ' + i + '.']);   // fim sobreposto é ajustado
  const im = await wait(yt.startImport({ id: 'EXTENSAO001', title: 'Vídeo da extensão', channel: 'Canal X', duration: 160, cues: cuesX }));
  assert.strictEqual(im.status, 'ok', im.error); assert.strictEqual(im.result.meta.thumb, 'https://i.ytimg.com/vi/EXTENSAO001/hqdefault.jpg'); assert.strictEqual(im.result.transcript.length, 40); assert.ok(im.result.transcript[0][1] <= 4.001);
  assert.ok(im.result.clips.length >= 1 && im.result.clips.every((x) => x.dur >= 30 && x.dur <= 180));
  assert.throws(() => yt.startImport({ id: 'curto', cues: cuesX }), /inválido/); assert.throws(() => yt.startImport({ id: 'EXTENSAO002', cues: [[0, 1, 'a']] }), /não trouxe a transcrição/);
  assert.throws(() => yt.startAnalyze('https://exemplo.com/x'), /link do YouTube/);
  // gerar corte (baixa só o trecho, converte com ffmpeg)
  assert.throws(() => yt.startClip('id inválido!', 0, 50), /inválido/); assert.throws(() => yt.startClip('ABCDEFGHIJK', 0, 1000), /entre 3 e 300/);
  const k = await wait(yt.startClip('ABCDEFGHIJK', 5, 40)); assert.strictEqual(k.status, 'ok', k.error);
  const f = yt.clipFile(k.file); assert.ok(f && fs.statSync(f).size > 1000, 'arquivo do corte existe');
  assert.strictEqual(yt.clipFile('../../etc/passwd'), null);
  const probe = spawnSync(process.env.FFMPEG_PATH || 'ffmpeg', ['-i', f, '-f', 'null', '-'], { encoding: 'utf8' }); assert.ok(/Video: h264/.test(probe.stderr), 'vídeo H.264');
  assert.ok((await yt.info()).ytdlp);
  console.log('  ok  cortes do YouTube: links, legenda, ajuste 30 s–3 min, cache, erros amigáveis e corte baixado');
  fs.rmSync(tmp, { recursive: true, force: true }); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
