// Confere se o servidor está configurado para uso de verdade e imprime um resumo.
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const store = require('./store');
const E = process.env;

function ffmpegOk() {
  return new Promise((ok) => {
    try { const c = spawn(E.FFMPEG_PATH || 'ffmpeg', ['-version'], { stdio: 'ignore' }); c.on('error', () => ok(false)); c.on('exit', (x) => ok(x === 0)); }
    catch { ok(false); }
  });
}
async function run() {
  const out = [], add = (l, m) => out.push({ l, m });   // l: ok | aviso | erro | info
  const base = E.BASE_URL || '';
  // endereço
  if (/localhost|127\.0\.0\.1/.test(base)) add('aviso', `BASE_URL é ${base}. No servidor, use o endereço público com https (ex.: https://publicar.seusite.com.br). O Instagram e o TikTok não funcionam com localhost.`);
  else if (!/^https:\/\//.test(base)) add('erro', `BASE_URL (${base}) precisa começar com https://. Sem isso o cookie de login não é seguro e as redes recusam o redirecionamento.`);
  else add('ok', 'BASE_URL com https: ' + base);
  // login
  const hasUsers = (() => { try { return JSON.parse(fs.readFileSync(path.join(store.DIR, 'users.json'), 'utf8')).some((u) => u.hash); } catch { return false; } })();
  if (hasUsers) add('ok', 'Login por e-mail e senha: já existe pelo menos um usuário.');
  else if (E.SETUP_KEY || E.APP_PASSWORD) add('info', 'Ainda não há usuários: abra o site e crie o administrador. Será pedido o código de instalação (SETUP_KEY ou, se vazio, APP_PASSWORD).');
  else add('aviso', 'Ainda não há usuários e não há SETUP_KEY nem APP_PASSWORD: quem abrir o site primeiro cria o administrador. Defina SETUP_KEY no .env antes de divulgar o endereço.');
  if (E.APP_PASSWORD) add('info', 'APP_PASSWORD segue ativo como acesso de emergência (administrador).');
  if (E.APP_PASSWORD && E.APP_PASSWORD.length < 12) add('aviso', 'APP_PASSWORD tem menos de 12 caracteres. Use uma senha longa.');
  if (E.APP_PASSWORD === 'troque-por-uma-senha-longa') add('erro', 'APP_PASSWORD ainda é o valor de exemplo.');
  // criptografia e disco
  if (!E.TOKEN_ENC_KEY) add('aviso', 'TOKEN_ENC_KEY vazio: os tokens do Instagram/TikTok/YouTube ficam em texto puro no disco. Defina uma frase longa (e não a troque depois, ou será preciso reconectar as redes).');
  else if (E.TOKEN_ENC_KEY === 'troque-por-outra-frase-longa-e-aleatoria') add('erro', 'TOKEN_ENC_KEY ainda é o valor de exemplo.');
  else add('ok', 'Tokens das redes criptografados no disco.');
  try { const t = path.join(store.DIR, '.w'); fs.writeFileSync(t, '1'); fs.rmSync(t); add('ok', 'Pasta de dados gravável: ' + store.DIR); }
  catch (e) { add('erro', 'Não consigo gravar em ' + store.DIR + ' (' + e.code + '). Aponte DATA_DIR para uma pasta com permissão.'); }
  if (!E.DATA_DIR) add('aviso', 'DATA_DIR não definido: os dados ficam dentro da pasta do app e podem ser apagados quando você reenviar os arquivos ou a hospedagem reiniciar o disco. Use uma pasta persistente fora do app.');
  if (await ffmpegOk()) add('ok', 'ffmpeg encontrado (vídeos WebM/MOV são convertidos para MP4 antes de publicar).');
  else add('aviso', 'ffmpeg não encontrado: só vídeos já em MP4 H.264/AAC são aceitos para publicar. Instale o ffmpeg ou defina FFMPEG_PATH.');
  // redes
  add('info', 'Publicação: feita pela Publer. Conecte pela tela Publicar, colando a chave de API da Publer (não precisa de nada no .env).');
  // ClickUp → Publer
  if (E.CLICKUP_TOKEN) {
    let n = 0; try { n = Object.keys(JSON.parse(E.CLICKUP_CLIENTES || '{}')).length; } catch { add('erro', 'CLICKUP_CLIENTES não é um JSON válido. Exemplo: {"ABS":["Nome da conta na Publer"]}'); }
    if (!n) add('aviso', 'CLICKUP_TOKEN definido, mas CLICKUP_CLIENTES está vazio: nenhum card do ClickUp será publicado.');
    else add('ok', 'ClickUp ligado para ' + n + ' cliente(s). Cards em "agendados" ou "publicar agora" vão para a Publer.');
    if (!/^https:\/\//.test(base)) add('erro', 'Para o ClickUp avisar o servidor, BASE_URL precisa ser o endereço público com https.');
  } else add('info', 'Ponte com o ClickUp desligada (defina CLICKUP_TOKEN e CLICKUP_CLIENTES para ligar).');
  // IA e X
  const prov = (E.AI_PROVIDER || 'gemini').toLowerCase();
  if (prov === 'mock') add('aviso', 'AI_PROVIDER=mock: a IA está simulada. Defina AI_PROVIDER e AI_API_KEY (ex.: gemini).');
  else if (!E.AI_API_KEY) add('aviso', `IA (${prov}) sem AI_API_KEY: Gerador de Conteúdo e reescrita das notícias não vão funcionar.`);
  else add('ok', `IA configurada (${prov}).`);
  const xs = (E.X_SOURCE || 'fxrss').toLowerCase();
  if (xs === 'mock') add('aviso', 'X_SOURCE=mock: as notícias capturadas são de demonstração.');
  if (xs === 'xapi' && !E.X_BEARER_TOKEN) add('erro', 'X_SOURCE=xapi precisa de X_BEARER_TOKEN.');
  if (xs === 'twitterapi' && !E.TWITTERAPI_KEY) add('erro', 'X_SOURCE=twitterapi precisa de TWITTERAPI_KEY.');
  if (E.PUBLISH_MODE === 'mock') add('aviso', 'PUBLISH_MODE=mock: NADA é publicado de verdade. Apague essa variável para publicar.');
  return out;
}
const ICON = { ok: '[ok]   ', aviso: '[aviso]', erro: '[ERRO] ', info: '[info] ' };
const print = (r) => r.forEach((x) => console.log(ICON[x.l] + ' ' + x.m));
module.exports = { run, print };
