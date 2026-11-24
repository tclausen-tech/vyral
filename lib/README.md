# lib/ — regras do servidor (Node, sem dependências)

| Arquivo | Função |
|---|---|
| `store.js` | Lê/grava JSON em `DATA_DIR`, criptografia de chaves |
| `auth.js` | Login por e-mail/senha, sessões, equipe |
| `http.js` | Utilidades de rede (sleep, etc.) |
| `publer.js` | Conector da Publer (publicar, agendar, conferir) |
| `jobs.js` | Fila, agendamento e histórico de publicações |
| `media.js` | Conversão de vídeo com ffmpeg |
| `render.js` | Monta o MP4 do card no servidor (ffmpeg), sem gravar em tempo real |
| `xsource.js` | Leitura de perfis do X e download de mídia |
| `articles.js` | Lê uma página de notícia a partir do link (título, texto, data, imagens) e baixa as imagens com proteção SSRF |
| `news.js` | Captura, IA, fila de aprovação, duplicatas, leitura das fotos |
| `editorial.js` | Regras de manchete (compartilhadas) |
| `clean.js` | Tira assinatura de outras marcas do texto |
| `vision.js` | IA olha a foto: assinatura no rodapé e imagem poluída |
| `research.js` | Pesquisa na internet → manchete, legenda e imagens |
| `safefetch.js` | Busca externa segura (anti-SSRF) |
| `ai.js` | Cliente de IA compatível com OpenAI (Gemini etc.) |
| `freepik.js` | Melhora de imagem (upscale) |
| `check.js` | Diagnóstico de `.env` (`npm run check`) |
