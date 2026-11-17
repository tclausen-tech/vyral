# tests/
* `npm test` roda `unit.js` (sem dependências): limpeza de assinatura, proteção SSRF, leitura de imagem/página, IA em demonstração.
* `e2e/` (opcional; precisa de Python + Playwright): abre o site de verdade com Publer e site de notícias **falsos**.
  * `python3 tests/e2e/smoke.py` abre todas as telas e procura erros.
  * `python3 tests/e2e/research.py` pesquisa → escolhe imagens → monta o card.
  * `python3 tests/e2e/autopilot.py` captura, aprova e deixa o piloto publicar (use `VIS='{"polluted":true,"reason":"x"}'` para testar a devolução à revisão).
Nada daqui publica de verdade.
