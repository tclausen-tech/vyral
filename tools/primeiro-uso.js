// Cria o config.env no primeiro uso local (Windows): copia o modelo, define porta, endereço só deste computador e chaves aleatórias.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..'), dest = path.join(root, 'config.env');
if (fs.existsSync(dest)) process.exit(0);
let t = fs.readFileSync(path.join(root, 'config.env.example'), 'utf8');
const set = (k, v) => { const re = new RegExp('^#?\\s*' + k + '=.*$', 'm'); t = re.test(t) ? t.replace(re, k + '=' + v) : t + '\n' + k + '=' + v; };
set('BASE_URL', 'http://localhost:3000'); set('PORT', '3000'); set('HOST', '127.0.0.1');
set('TOKEN_ENC_KEY', crypto.randomBytes(24).toString('hex'));
t = t.replace(/^APP_USER=.*$/m, '# APP_USER=').replace(/^APP_PASSWORD=.*$/m, '# APP_PASSWORD=');   // acesso de emergência desligado: só o login que você criar
t = t.replace(/^DATA_DIR=.*$/m, '# DATA_DIR (o Iniciar-VYRAL.bat usa a pasta "dados" ao lado do programa)');
t = t.replace(/^FFMPEG_PATH=.*$/m, '# FFMPEG_PATH (o Iniciar-VYRAL.bat já aponta para o ffmpeg que vem no pacote)');
fs.writeFileSync(dest, '# VYRAL local: edite com o Bloco de Notas. Preencha AI_API_KEY (Gemini) e, se quiser, GROQ_API_KEY. Salve e reinicie o programa.\n' + t);
console.log('Criei o config.env. Abra-o no Bloco de Notas para colocar as chaves de IA.');
