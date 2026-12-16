# CI de Pull Requests, Cobertura e Smoke HTTP

## Como começar e conferir

1. Execute a verificação de cobertura de testes localmente (exige Node.js `26.x` e dependências instaladas):

   ```bash
   npm run test:coverage
   ```

   Resultado esperado: todos os testes passam e `lines`, `functions` e `statements` ficam `>= 80%` para `src/lib/**/*.ts` e `src/app/api/**/*.ts` (excluindo arquivos de teste), gerando saída no terminal (`text`) e relatórios em `coverage/coverage-summary.json` e `coverage/lcov.info` (diretório ignorado pelo Git).

2. Compile o bundle de produção e execute o smoke check HTTP:

   ```bash
   npm run build && npm run smoke
   ```

   Resultado esperado: o script `scripts/smoke-server.mjs` aloca uma porta livre em `127.0.0.1`, cria um banco SQLite temporário isolado em `os.tmpdir()`, sobe o servidor standalone montado (`node .../server.js`), aguarda `GET /api/health` responder HTTP `200` (`{"status":"ok","db":"connected"}`), confirma HTTP `200` em `/`, `/despesas`, `/metas`, `/manifest.webmanifest`, `/icons/icon-192x192.png` e assets `/_next/static/`, e encerra o processo e diretório temporário ao final.

   > Para apontar o smoke check para um bundle ou launcher específico (como na extração do tarball de release), `scripts/smoke-server.mjs` aceita `--server <caminho>` / `SMOKE_SERVER_PATH`, `--launcher <caminho>` / `SMOKE_LAUNCHER_PATH` e `--cwd <diretório>` / `SMOKE_CWD`.

## Pipeline no GitHub Actions (`.github/workflows/ci.yml`)

Em `push` e `pull_request` para `main`, o workflow executa **3 jobs paralelos** em `ubuntu-latest` com Node `26`:

1. **`lint-typecheck`**: executa `npm ci`, `npm run lint` e `npm run typecheck`.
2. **`test-coverage`**: executa `npm ci`, `npm run test:coverage`, escreve a tabela resumida de cobertura em `$GITHUB_STEP_SUMMARY` a partir de `coverage/coverage-summary.json` e envia `coverage/` como artifact (`coverage`, com `if: always()`).
3. **`build-smoke`**: executa `npm ci`, `npm run build`, `npm run package:standalone`, valida `dist/SHA256SUMS.txt` (`sha256sum -c`) e executa `npm run smoke -- --server dist/finance/server.js --cwd dist/finance`.

## Decisões e casos de borda

- **Thresholds em `vitest.config.mts`**: configurados com `@vitest/coverage-v8` (`provider: "v8"`) em `lines: 80`, `functions: 80` e `statements: 80` sobre `src/lib/**/*.ts` e `src/app/api/**/*.ts`. O comando falha com código diferente de zero se qualquer métrica cair abaixo de `80%`.
- **Resumo nativo sem actions externas**: a publicação da tabela de cobertura no PR/run usa `node -e` escrevendo em `$GITHUB_STEP_SUMMARY`, evitando dependência de permissões de escrita de comentário em PRs ou actions de terceiros.
- **Isolamento do smoke check**: `scripts/smoke-server.mjs` descobre uma porta livre via `node:net` e usa `fs.mkdtempSync` para `DATABASE_PATH`, evitando conflito com a porta `3000` eventualmente ocupada e preservando `./data/finance.db`.
- **Cleanup em falha**: mesmo se o servidor encerrar prematuramente, `GET /api/health` estourar timeout (`30s`) ou uma rota responder status diferente de `200`, o bloco `finally` envia `SIGTERM` (com fallback para `SIGKILL` após `5s`) e remove o diretório temporário.
