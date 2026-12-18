# Cérebro do projeto VYRAL

Mapa para saber **onde mexer** sem quebrar o resto. Regra de ouro: cada pasta tem uma função, cada arquivo tem uma função.

## Visão geral
```
server.js           porta de entrada: login, rotas /api/*, entrega do site e de /assets/*
app.js              atalho que o painel de hospedagem executa (só chama server.js)
lib/                regras do servidor (Node, sem dependências)
public/             o site que o navegador abre
  index.html        só a ESTRUTURA (telas e campos). Sem CSS e sem JS dentro.
  login.html        tela de login
  assets/css/       aparência
  assets/js/        comportamento (um arquivo por assunto, na ordem do nome)
  assets/vendor/    bibliotecas de terceiros hospedadas aqui (html2canvas)
tests/              testes automáticos (unit.js e e2e/)
docs/               este mapa
data/               (criada sozinha) dados do sistema. Em hospedagem, use DATA_DIR em volume persistente.
```

## Quero mudar... → mexo em
| Quero mudar | Arquivo |
|---|---|
| Cores, tema Sunset | `public/assets/css/app.css` (`:root` no topo) e `layout.css` |
| Posição das telas, tela cheia 16:9 | `public/assets/css/layout.css` |
| Artes/medidas dos modelos de card (m1–m10) | `app.css` (regras `#card…`) + `js/10-cards-modelos.js` |
| Exportar JPG/MP4 | `js/11-cards-exportacao.js` (modo rápido no servidor + gravação como reserva) e `lib/render.js` (ffmpeg) |
| Modelo Foco Mercado / Rosa Neon / JAMAP | `js/12-…`, `js/13-…` e `js/17-modelo-foco-manchete.js` (JAMAP = m11, 1080×1350, medidas do PSD; `**trecho**` do título vira bloco amarelo) e `js/15-modelo-tweet.js` (Tweet = m9; dados via `POST /api/tweet`, `lib/tweet.js`) e `js/16-modelo-foco-azul.js` (Foco Mercado Azul = m10, 1080×1350: foto no topo até 960 px, degradê azul-marinho, colunista, chapéu = campo Categoria) |
| Publicar (Publer) | `js/30-publicar.js` + `lib/publer.js` + `lib/jobs.js` |
| Agendar pelo ClickUp (pasta Clientes) | `lib/clickup.js` (webhook, conferência do card, envio à Publer) + `lib/clickup-page.js` (página `/confirmar/<código>`); teste em `tests/clickup.js` |
| Notícias capturadas, aprovação | `js/40-noticias.js` + `lib/news.js` + `lib/xsource.js` (posts do X) + `lib/articles.js` (links de notícia colados) |
| Avisos (som e alerta) | `js/41-avisos.js` |
| Piloto automático | `js/50-piloto-automatico.js` (+ `lib/vision.js`, `lib/clean.js`) |
| Equipe / login | `js/60-equipe.js` + `lib/auth.js` |
| Gerador de Conteúdo e pesquisa na internet | `js/70-gerador-conteudo.js` + `lib/research.js` |
| Regras de manchete (7–16 palavras, destaque) | `lib/editorial.js` (vale para notícias e pesquisa) |
| Padrão editorial / categorias | tela Notícias → "Padrão editorial" (fica em `data/`) |
| Qual IA usar | `.env` (`AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL`) e `lib/ai.js` |

## Ordem de carregamento dos scripts (importante)
Os `.js` de `assets/js` são scripts clássicos que **compartilham as mesmas variáveis**. Eles carregam na ordem do número no nome (`00`, `10`, `11`…). Um arquivo só pode **chamar na hora de carregar** o que está em arquivo de número menor. Funções chamadas depois (cliques, timers) podem estar em qualquer arquivo. Ao criar um arquivo novo, use um número que respeite isso e adicione a linha `<script src>` em `index.html`.

## Fluxos principais
1. **Notícia → card → rede**: `xsource` captura → `news` baixa mídia, `clean` tira assinatura do texto, IA reescreve → você aprova → (manual) card → Publicar, ou (piloto) `apOne` monta o card sozinho e publica.
2. **Piloto inteligente**: antes de montar, `vision` olha a foto. Assinatura de outra página no rodapé → corta de baixo. Imagem poluída → a notícia volta para **Pendentes** com o aviso "Revisar:" e o piloto segue para a próxima.
3. **Pesquisa na internet**: Gemini pesquisa (Google Search) → `research` abre as fontes (via `safefetch`, protegido contra SSRF), pega `og:image` ≥ 500 px → IA escreve manchete/categoria/legenda → você confere → "Montar card".
4. **ClickUp → Publer**: card vai para "agendados" ou "publicar agora" → webhook `POST /webhooks/clickup` (assinatura conferida) → `clickup.prepare` confere legenda, data, anexos e contas e põe no card um link `/confirmar/<código>` → alguém logado confere e clica em Confirmar → `clickup.execute` envia à Publer e atualiza o card (Na fila / Publicado / Erro, link, comentário). Cancelar limpa o card e volta para "aprovado". Nada vai para a Publer sem o clique.

## Exportação de vídeo (duas rotas)
1. **Rápida (padrão)**: o navegador manda as camadas do card (PNG) e os vídeos; `lib/render.js` monta o MP4 com ffmpeg, mais rápido que o tempo do vídeo, sem buffering e sem precisar da aba aberta. Precisa de ffmpeg no servidor (o `Dockerfile` já instala).
2. **Gravação (reserva)**: se o servidor não tiver ffmpeg ou a montagem falhar, o navegador grava em tempo real (`exportVideoRec`). Ela pausa sozinha se algum vídeo engasgar ou se você sair da aba.

## Segurança (não remover)
* `lib/safefetch.js`: toda busca de página/imagem externa passa por ele (bloqueia localhost e IP interno).
* `news.assertApproved`: só publica notícia aprovada.
* O texto de terceiros vai à IA marcado como não confiável.
* `/assets/*` só serve css/js/imagens dentro de `public/assets` e só para quem está logado.

## Hospedagem
Tudo roda no servidor. Nada usa `localhost`. Defina `BASE_URL` (https), `DATA_DIR` (volume persistente), `SETUP_KEY`, `TOKEN_ENC_KEY`, `CRON_KEY` e as chaves (`AI_API_KEY`). Veja `HOSPEDAGEM.md`.

## Antes de publicar uma mudança
1. `npm run check` (confere se os arquivos subiram)
2. `npm test` (testes sem dependências)
3. Opcional: `python3 tests/e2e/smoke.py` (precisa de Python + Playwright; abre todas as telas e procura erros)
