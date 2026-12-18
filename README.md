# VYRAL — Editor de vídeos e notícias (BeeTake, uso interno)

Gerador de cards da Uoow, agora dentro da plataforma VYRAL, com publicação e agendamento pela **Publer** (Instagram, TikTok, YouTube e outras redes).
Você termina o card ou o vídeo, clica em **Exportar e publicar…**, escolhe as redes e publica (ou agenda).
Não usa Metricool nem link copiado: o arquivo vai do navegador para o seu servidor, e o servidor posta em cada rede.

Não tem dependências: só o Node 18 ou mais novo.

> **Importante:** o código foi escrito seguindo a documentação oficial das três redes, mas **não foi testado com contas reais**
> (quem escreveu não tem acesso às suas contas). O servidor, o login, o envio, a conversão de vídeo, o agendamento e a tela
> foram testados em **modo simulação**. O primeiro teste real em cada rede precisa ser feito por você (veja "Primeiro teste").

## 1. Ver funcionando agora (modo simulação, sem contas)

```bash
APP_PASSWORD=minhasenha PUBLISH_MODE=mock node server.js
# abra http://localhost:3000  (usuário: uoow, senha: minhasenha)
```

No modo simulação nada é publicado de verdade. Serve para conhecer a tela Publicar.

## 2. Hospedar de verdade

Você precisa de:

* **Um endereço público com https** (ex.: `https://publicar.seudominio.com.br`), recomendado para proteger o login.
* **Um disco persistente** para a pasta `data/` (chave da Publer, histórico e uploads). Se o disco for apagado a cada deploy, você
  precisa colar a chave da Publer de novo.
* **ffmpeg** (recomendado). Com ele, todo vídeo é convertido para MP4 H.264 + AAC antes de publicar, que é o que Instagram
  e TikTok aceitam com mais segurança. Sem ele, só MP4 já compatível passa, e WebM é recusado pelo Instagram.

Passos:

1. Copie `.env.example` para `.env` e preencha (veja a tabela abaixo).
2. **Rode `npm run check`**: ele confere o `.env`, o https, o disco, o ffmpeg e mostra o que falta e quais endereços cadastrar em cada rede. O mesmo relatório aparece no log toda vez que o servidor inicia.
3. Inicie com `npm start` (ou `node server.js`; ou use o `Dockerfile`, que já instala o ffmpeg). O comando de início é `node server.js`; não há `npm install` a fazer, o projeto não tem dependências.
4. Aponte o seu domínio https para a porta do servidor (Render, Railway, Fly.io, VPS com Nginx/Caddy etc.).

| Variável | Para quê |
|---|---|
| `BASE_URL` | Endereço público, com https e sem barra no final. Usado nos avisos de configuração. |
| `SETUP_KEY` | Código pedido no primeiro acesso, na criação do administrador (se vazio, vale `APP_PASSWORD`). |
| `APP_USER`, `APP_PASSWORD` | Acesso de emergência pelo navegador (opcional). |
| `TOKEN_ENC_KEY` | Frase para criptografar os tokens no disco. Não perca: sem ela é preciso reconectar as redes. |
| `DATA_DIR`, `MAX_UPLOAD_MB`, `FFMPEG_PATH`, `PORT` | Pasta de dados, limite do arquivo, caminho do ffmpeg e porta. |
| `PUBLER_API_KEY`, `PUBLER_WORKSPACE_ID` | Opcionais: Publer já conectada ao iniciar. |

**Atenção com o proxy da hospedagem:** muitos limitam o tamanho do envio (Nginx: `client_max_body_size 500m;`; Cloudflare gratuito: 100 MB) e o tempo da conexão (use pelo menos 30 minutos para uploads e publicações de vídeo). O limite do servidor é `MAX_UPLOAD_MB`.

## 3. Conectar a Publer (uma vez)
A publicação é feita pela **Publer** (publer.com). O gerador não fala mais direto com Instagram, TikTok ou YouTube.
1. Na Publer, conecte as suas redes (Instagram, TikTok, YouTube, Facebook, LinkedIn, X...). Isso é feito no painel da Publer.
2. Na Publer, abra **Configurações > API** e crie uma chave de API. Marque os acessos: **workspaces, accounts, posts e media**.
   A API da Publer exige um plano que inclua acesso à API.
3. No gerador, abra **Publicar**, cole a chave em "Publer" e clique em **Conectar**. Se houver mais de um espaço de trabalho, escolha um.
4. Marque as contas onde quer publicar. Se conectar uma rede nova na Publer, clique em **Atualizar contas**.
Opcional: defina `PUBLER_API_KEY` (e `PUBLER_WORKSPACE_ID`) no `.env` para o servidor já iniciar conectado.
Não é preciso domínio público nem https para a mídia: o arquivo é enviado direto para a Publer. O agendamento fica na Publer.

## 4. Primeiro teste (faça com cuidado)

1. Abra o gerador, vá em **Publicar** e clique em **Conectar** em cada rede.
2. Em cada rede, faça o primeiro envio como teste seguro: Instagram na sua própria conta (apague depois), TikTok com
   "Só eu" ou rascunho, YouTube como **Privado**.
3. Se algo falhar, a mensagem de erro da própria rede aparece no **Histórico**, com o botão **Tentar de novo**.

## 5. Como usar

* **Gerador de Cards → Exportar e publicar…** exporta o card (imagem JPG ou vídeo MP4, o que estiver montado) e abre a tela Publicar.
  Também dá para escolher um arquivo pronto na própria tela Publicar.
* Marque as redes, ajuste as opções de cada uma e escolha **Agora** ou **Agendar**. Agendamentos ficam no servidor e saem
  no horário mesmo com a página fechada (o servidor precisa estar ligado).
* O Instagram aceita post de imagem (JPG), Reel e Story. O TikTok aceita vídeo e foto. O YouTube aceita só vídeo.
* Não há carrossel nesta versão.

## 6. Segurança

* Use uma `APP_PASSWORD` longa e https. Quem entra no gerador pode publicar nas suas contas.
* Os tokens ficam em `data/accounts.json`, criptografados se `TOKEN_ENC_KEY` estiver definida. Nunca coloque chaves no HTML.
* Os links temporários de mídia (`/m/...`) são públicos de propósito, têm um código aleatório e expiram em até 2 horas ou
  quando o envio termina.
* Para tirar o acesso, use **Desconectar** na tela Publicar e também remova o app nas configurações de cada rede.

## Login por e-mail e senha

1. Abra o site: sem sessão você cai em `/login`. Na **primeira vez** a tela é de **Primeiro acesso**: informe nome, e-mail, senha (mínimo 8 caracteres) e o código de instalação (`SETUP_KEY`, ou `APP_PASSWORD` se `SETUP_KEY` estiver vazio). Essa conta é a administradora.
2. Depois do login, o botão **Sair** fica no canto superior direito de todas as telas. Ali também está **Alterar senha**.
3. O administrador cria as outras contas em **Equipe** (nome, e-mail, senha inicial e perfil), e pode trocar a senha, bloquear, tornar admin ou remover. Não há cadastro aberto: só entra quem o administrador criou.
4. As senhas ficam no servidor em hash (scrypt), nunca em texto. Cinco erros seguidos bloqueiam aquele e-mail por 10 minutos. A sessão dura 30 dias e é encerrada em todos os aparelhos quando a senha muda.
5. Se `APP_PASSWORD` continuar no `.env`, o acesso por usuário e senha do navegador segue valendo como acesso de emergência. Para desligar, apague `APP_PASSWORD`.
6. Esqueceu a senha do único administrador? Apague `DATA_DIR/users.json` (as contas somem, o resto não) e faça o primeiro acesso de novo.

## 7. Avisos e limites

* **Gerador de Conteúdo (IA):** agora usa a mesma IA do `.env` da captura de notícias (padrão Gemini; `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL`), pelo servidor. Não depende do Claude.
* **Endcard:** todo vídeo exportado termina com o `public/endcard.mp4` (3 s, 1080×1080, com áudio), nos formatos 1080×1080, 1080×1350 e 9:16. Nos formatos mais altos ele entra centralizado sobre fundo preto, sem esticar. Para trocar, ponha um `endcard.mp4` em `DATA_DIR` (ele vale no lugar do padrão). A caixa "Colocar o endcard no fim do vídeo" liga e desliga.
* A exportação do card precisa da internet no navegador (bibliotecas e fontes do Google).
* Vídeos exportados direto do navegador podem vir com formatos que o Instagram e o TikTok recusam; por isso o ffmpeg no
  servidor é recomendado.
* As regras e os campos das APIs mudam. Se uma rede passar a recusar, o texto do erro costuma dizer o motivo.

## 8. Captura automática de notícias (perfis do X)

Menu **Notícias**. O servidor monitora os perfis do X que você cadastrar, e para cada publicação nova:

1. captura o texto, as métricas e a data;
2. baixa a foto ou o vídeo (até 4 arquivos);
3. manda para a IA, que identifica o assunto e reescreve no padrão editorial: **manchete** (mais 3 alternativas), **subtítulo**
   (o texto do card), **resumo**, **categoria**, **legenda** com hashtags e crédito da fonte;
4. coloca tudo na aba **Pendentes**, pronta para você revisar e editar.

**Nada é publicado sozinho.** Toda notícia nasce *pendente*. Só depois do seu **Aprovar** ela pode ser publicada, e o servidor
recusa a publicação de qualquer notícia ligada a um item que não foi aprovado. Em **Abrir no gerador**, o título, a categoria,
o subtítulo, a legenda e a mídia vão direto para o gerador de cards. Dali você exporta e publica pela tela Publicar.

Também dá para **colar o link** de uma publicação e importar na hora (fica na mesma fila).

Abas: **Pendentes**, **Mais virais (24h)** (ordenada por curtidas, reposts, respostas e visualizações), **Aprovadas** e **Rejeitadas**.
A IA também avisa quando algo **precisa ser checado** (boato, acusação, morte, saúde, menores), quando o post **não parece notícia**
(propaganda, opinião) e quando há **possível duplicata**.

### Como o servidor lê o X (escolha com `X_SOURCE`)

| Valor | Custo | Observações |
|---|---|---|
| `fxrss` (padrão) | grátis | Usa o feed e a API públicos do FxTwitter. É um projeto comunitário, **sem garantia de funcionamento** e fora das regras oficiais do X. Se ficar fora do ar, troque a fonte. |
| `twitterapi` | cerca de US$ 0,15 por 1.000 posts | Serviço de terceiros (twitterapi.io). Defina `TWITTERAPI_KEY`. O formato da resposta foi escrito com base na documentação e **não foi testado com a conta real**. |
| `xapi` | cerca de US$ 0,005 por post lido | API oficial do X, paga por uso (não existe mais plano grátis). Defina `X_BEARER_TOKEN`. Só paga pelo que vem de novo (usa `since_id`) e já pede para a API excluir respostas e reposts. |
| `mock` | grátis | Demonstração, sem internet. |

Os preços acima são os que as páginas de preço indicavam em 2026 e mudam; confirme antes de contar com eles.

### IA que reescreve (escolha com `AI_PROVIDER`)

Não depende do Claude. O servidor fala com qualquer serviço compatível com a API da OpenAI:
`gemini` (padrão, já vem com o modelo `gemini-3.5-flash-lite`), `openai`, `groq`, `deepseek`, `openrouter` ou `custom`
(com `AI_BASE_URL`). Para todos, exceto o Gemini, defina também `AI_MODEL` com o nome do modelo que você quer usar.
`AI_PROVIDER=mock` não chama IA nenhuma e serve só para ver a tela funcionando.

Custo aproximado com o Gemini 3.5 Flash-Lite: uma notícia usa em torno de mil tokens de entrada e meio mil de saída, o que dá
algo como um décimo de centavo de dólar por notícia (300 notícias por dia ficariam na casa de poucos dólares por mês). Há uma
camada gratuita com limite baixo de pedidos por dia. Confira a página de preços do Google.

O **padrão editorial** é um texto que você edita na própria tela (*Padrão editorial, categorias e filtros*): regras de tom,
tamanho da manchete, cuidado com afirmações categóricas, lista de categorias e filtros (ignorar respostas e reposts, idade
máxima do post). A versão que vem pronta é um ponto de partida e **não é o guia real da Uoow**: ajuste com as suas regras.

### Ajustes de monitoramento

`NEWS_POLL_MINUTES` (padrão 1: confere os perfis a cada minuto), `NEWS_MAX_PER_CHECK` (8 novas por perfil por ciclo), `NEWS_MAX_VIDEO_MB` (150),
`NEWS_KEEP_DAYS` (14; notícias não aprovadas mais velhas são apagadas junto com a mídia).
Ao adicionar um perfil você escolhe quantas publicações antigas importar (0 a 20); as próximas chegam sozinhas.
**O servidor precisa ficar ligado 24 horas** para monitorar: planos grátis de hospedagem que "dormem" não servem.

### Avisos importantes

* **Direitos e regras:** texto reescrito não é o mesmo que ter autorização. As fotos e os vídeos baixados pertencem a quem postou, e ler
  perfis fora da API oficial pode contrariar os termos do X. Sempre dê o crédito da fonte (a legenda já inclui) e decida caso a caso o
  que publicar. É por isso que existe a aprovação.
* **A IA pode errar.** Ela é instruída a não inventar fatos, mas confira nomes, números e datas contra o post original (o texto
  original fica à mostra em cada cartão). Em assuntos sensíveis, confira com outra fonte.
* O texto das publicações é tratado como não confiável: a IA é instruída a ignorar instruções escritas dentro dele, e a mídia só é
  baixada dos servidores do X.

## Agendar pelo ClickUp (pasta Clientes)
Quando um card de cliente vai para **agendados**, o VYRAL agenda o post na Publer na data e hora do card. Em **publicar agora**, sai na hora.
Antes de enviar, o card recebe um link **Confirmar publicação**. Ele abre uma página do VYRAL (precisa estar logado) com a arte, a legenda,
a data e as contas. Só depois do clique em **Confirmar** o post vai para a Publer. **Cancelar** limpa o card e o devolve para "aprovado".

O que o card precisa ter: cliente, "16 - Legenda final", "14 - Plataformas" (Instagram e/ou Facebook), data de entrega (para agendar) e a arte anexada
(uma imagem, as imagens do carrossel com nomes 01, 02... ou um vídeo). Se faltar algo, o card vai para "corrigir" com o motivo no comentário.

Para ligar: no `.env`, `CLICKUP_TOKEN`, `CLICKUP_CLIENTES` (ex.: `{"ABS":["Foco Mercado"]}`, com o nome da conta como aparece na Publer)
e `BASE_URL` com https. O webhook do ClickUp é cadastrado sozinho ao iniciar. As contas do cliente precisam estar conectadas na Publer.
Só os clientes listados em `CLICKUP_CLIENTES` são tocados.

## 9. Arquivos
O mapa completo (onde mexer para cada coisa) está em **`docs/CEREBRO.md`**. Resumo:

```
server.js              servidor (login, API, entrega do site)
lib/                   regras do servidor (veja lib/README.md)
public/index.html      estrutura das telas
public/assets/css      aparência (tema Sunset GTA 6, tela cheia 16:9)
public/assets/js       comportamento, um arquivo por assunto
tests/                 npm test e testes e2e opcionais
docs/CEREBRO.md        mapa do projeto
```

## Gerador de Conteúdo: pesquisar na internet
Em **Gerador de Conteúdo → Pesquisar na internet**, escreva o assunto em alta. O Gemini pesquisa na internet na hora, o servidor abre as fontes, separa as imagens de capa e a IA monta manchete, categoria do card e legenda. Você confere, escolhe até 3 imagens e clica em **Montar card com isto**. Precisa de `AI_PROVIDER=gemini` e `AI_API_KEY`. Não precisa de nenhuma outra chave.

## Piloto automático inteligente
* Corta assinatura de outra página: no texto (crédito, @perfil, "via", links) e no rodapé da foto (a IA mede quanto cortar).
* Se a imagem estiver muito poluída, a notícia volta para **Pendentes** com o aviso "Revisar:" para você ajustar na mão. Dá para desligar em "Checar a imagem com IA".

## Rodar no seu computador (Windows)
`bash tools/empacotar-windows.sh` gera o `VYRAL-Windows.zip` (programa + Node.js + ffmpeg). Descompacte, dê dois cliques em `Iniciar-VYRAL.bat` e siga o `LEIA-ME.txt`. Os dados ficam na pasta `dados`, ao lado do programa.
