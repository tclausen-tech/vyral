# VYRAL na hospedagem — passo a passo

Funciona em hospedagem com **Node.js 18 ou mais novo** (cPanel "Setup Node.js App", Hostinger, Locaweb, KingHost, HostGator, Railway, Render, VPS). O projeto **não precisa de `npm install`** (não tem dependências).

## 1. Antes de subir
1. Crie um **subdomínio** para a VYRAL (ex.: `vyral.seudominio.com.br`) com **https/SSL** ativo. Use a raiz do subdomínio, não uma subpasta.
2. Copie `.env.example` para `.env` (se o gerenciador de arquivos esconder arquivos com ponto, crie `config.env`, que também é lido) e preencha:
   - `BASE_URL=https://vyral.seudominio.com.br` (sem barra no final)
   - `SETUP_KEY` (código que você vai digitar uma vez, no primeiro acesso, para criar o administrador)
   - `TOKEN_ENC_KEY` (frase longa e aleatória) e `CRON_KEY` (chave longa e aleatória)
   - `DATA_DIR` apontando para uma pasta **fora** de `public_html`, por exemplo `/home/SEUUSUARIO/vyral-dados`
   - `AI_API_KEY` (Gemini), e as chaves das redes que for usar
3. Abra o site, crie o administrador no primeiro acesso e cadastre os redirecionamentos das outras redes, conforme o README.

## 2. cPanel / Hostinger / Locaweb (Node.js App)
1. Envie o conteúdo desta pasta (zip + extrair) para uma pasta fora do `public_html`, por exemplo `/home/SEUUSUARIO/vyral`.
2. Em **Setup Node.js App** (ou "Aplicativos Node.js") clique em **Create Application**:
   - Node.js version: 18, 20 ou 22
   - Application mode: Production
   - Application root: `vyral`
   - Application URL: o subdomínio
   - Application startup file: `app.js`
3. Se o painel tiver campo de variáveis de ambiente, pode preenchê-las ali em vez do `.env`.
4. Clique em **Run/Restart**. Abra o endereço: deve aparecer a tela de login.
5. Teste `https://SEU-SUBDOMINIO/healthz`: deve responder `{"ok":true}`.

## 3. Se a hospedagem "dorme" o app
Hospedagem compartilhada costuma desligar o app quando ninguém acessa, e aí as postagens agendadas e a captura de notícias param. Resolva com um cron externo gratuito (cron-job.org ou UptimeRobot) chamando, **a cada 5 minutos**:

`https://SEU-SUBDOMINIO/cron/SUA_CRON_KEY`

Cada chamada acorda o app, publica o que estiver agendado e verifica os perfis do X. Se a hospedagem tiver "sempre ligado" ou você usar VPS, isso é opcional.

## 4. Limites comuns de hospedagem compartilhada
- **Tamanho de envio:** muitas limitam o upload (30–100 MB). Ajuste `MAX_UPLOAD_MB` para o que o seu plano aceita. Vídeos grandes podem falhar.
- **ffmpeg:** geralmente não existe. Sem ele o servidor não converte vídeo e a exportação rápida de vídeo fica desligada (o gerador grava pelo navegador, em tempo real, e pode engasgar). Para a exportação rápida e sem buffering, use a VPS/Docker (o `Dockerfile` já traz o ffmpeg). Instagram só aceita MP4.
- **Memória e processos:** se o painel mostrar "memory limit", peça ao suporte para subir o limite do app Node.
- **Disco:** `DATA_DIR` guarda contas conectadas, usuários e notícias. Faça backup dessa pasta.
- Para o uso **sério e 24 h** (monitoramento contínuo, vídeos grandes), prefira uma VPS pequena com o `Dockerfile` incluso.

## 4b. O que precisa de internet no servidor
O site em si não usa CDN (o html2canvas vem dentro de `public/assets/vendor`; só as fontes vêm do Google Fonts). O **servidor** precisa sair para a internet para: Publer, Gemini (IA e pesquisa), X/FxTwitter, Freepik e para abrir as páginas das fontes na pesquisa do Gerador de Conteúdo. Se a hospedagem bloqueia saída, essas partes falham.
As imagens da pesquisa ficam em `DATA_DIR/research-media` e são apagadas sozinhas depois de 24 h.

## 5. Atualizar a versão
Envie os arquivos novos por cima (**não apague `.env` nem `DATA_DIR`**) e reinicie o app no painel.

## Railway (passo a passo)
1. O repositório do GitHub precisa ter, na raiz: `server.js`, `package.json`, `Dockerfile` e as pastas **`lib`** e **`public`**. Se a pasta `lib` ou `public` faltar no GitHub, o app não inicia ("Cannot find module './lib/store'").
2. Na Railway, em **Variables**, coloque as chaves do `.env` (não precisa do arquivo `.env`). Mínimo: `APP_PASSWORD`, `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL`.
3. Em **Settings > Volumes**, crie um volume montado em `/data` e defina a variável `DATA_DIR=/data`. Sem isso, as notícias, o login e a chave da Publer somem a cada deploy. Enquanto não houver volume, as contas podem ser mantidas pela variável `USERS_BACKUP`: em Equipe > "Manter as contas a cada deploy", copie o texto e cole na variável (copie de novo depois de criar ou mudar contas).
4. Em **Settings > Networking**, gere o domínio público. A Railway define a porta sozinha (`PORT`).

## IA rápida com reserva (Groq + Gemini)
No Railway, em **Variables**, adicione `GROQ_API_KEY` (chave grátis em console.groq.com). Mantenha o Gemini como está. A reescrita passa a usar o Groq primeiro e, se ele estiver fora ou limitado, cai sozinha para o Gemini (e para os modelos reserva dele). A pesquisa na internet continua usando o Gemini. Para desligar: `AI_FAST=off`.

## Memória do ffmpeg (exportação rápida)
O ffmpeg decide sozinho quantas threads usar pelo número de núcleos que enxerga, e em nuvem enxerga os da máquina inteira (cada thread guarda quadros na memória; num vídeo 4K simulando 32 núcleos chegou a 2,7 GB). O sistema agora limita: 2 threads por vídeo de entrada (`FF_DEC_THREADS`) e 4 na codificação (`FF_ENC_THREADS`). Uso típico medido: ~380 MB com 1 vídeo e ~490 MB com 2 vídeos 4K. Se o plano do Railway tiver menos de 1 GB e ainda faltar memória, use `FF_DEC_THREADS=1` ou aumente a memória do serviço.
