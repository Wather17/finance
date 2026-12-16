# Finance

Sistema pessoal de organização financeira focado em despesas fixas, reserva de emergência e caixinhas, executado localmente como Web App Next.js instalável (PWA) com persistência SQLite via `node:sqlite`.

## Pré-requisitos

- **Node.js `26.x`** (com suporte nativo a `node:sqlite` sem flags experimentais)
- **npm**

## Como rodar localmente

1. Instale as dependências:

   ```bash
   npm install
   ```

2. Inicie o servidor de desenvolvimento:

   ```bash
   npm run dev
   ```

3. Acesse `http://localhost:3000`:
   - `/` — Resumo consolidado (renda líquida mensal e margem livre após custos fixos, custo fixo em BRL, próximos vencimentos em 30 dias, termômetro da reserva e caixinhas)
   - `/despesas` — Despesas Fixas, assinaturas e taxas de câmbio locais (`USD` / `EUR`)
   - `/metas` — Reserva de emergência (valor fixo ou meses de custo fixo), caixinhas e aportes/resgates
   - `/api/health` — Verificação do banco SQLite (retorna HTTP `200` com `{"status":"ok","db":"connected"}`)

## Configuração do banco de dados (`DATABASE_PATH`)

Por padrão, o banco SQLite é criado automaticamente em `./data/finance.db` (com diretórios pais criados sob demanda, `PRAGMA foreign_keys = ON` e `PRAGMA journal_mode = WAL`).

Para usar outro caminho (ou `:memory:` em testes):

```bash
DATABASE_PATH=/caminho/personalizado/finance.db npm run dev
```

Os arquivos de banco (`data/` e `*.db*`) são ignorados pelo Git.

## Instalação como PWA no notebook (Chromium / Edge)

1. Com a aplicação rodando em `http://localhost:3000` (via `npm run dev` ou `npm run build && npm run start`), abra no Google Chrome ou Microsoft Edge.
2. O navegador carregará o manifesto em `/manifest.webmanifest` e os ícones em `/icons/`.
3. Clique no ícone de instalação na barra de endereços (ou no menu do navegador em **Instalar Finance**) para abrir como aplicativo standalone no notebook.

## Scripts de validação e CI

```bash
npm run lint
npm run typecheck
npm test
npm run test:coverage
npm run build
npm run smoke
```

- `npm run test:coverage`: executa o Vitest com `@vitest/coverage-v8` e exige mínimo de `80%` em `lines`, `functions` e `statements` para `src/lib/**/*.ts` e `src/app/api/**/*.ts`.
- `npm run smoke`: executa `scripts/smoke-server.mjs` após `npm run build`, subindo o servidor em porta livre com `DATABASE_PATH` temporário isolado e validando HTTP `200` em `/api/health`, `/`, `/despesas`, `/metas`, `/manifest.webmanifest` e `/icons/icon-192x192.png`.
- No GitHub Actions (`.github/workflows/ci.yml`), PRs e pushes para `main` rodam 3 jobs paralelos: `lint-typecheck`, `test-coverage` (com resumo em `$GITHUB_STEP_SUMMARY` e artifact `coverage`) e `build-smoke`.

## Documentação adicional

Consulte o índice em [docs/README.md](docs/README.md) para detalhes de setup, arquitetura SQLite/Next.js e casos de borda.
