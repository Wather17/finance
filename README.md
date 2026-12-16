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

1. Com a aplicação rodando em `http://127.0.0.1:3000` (via `npm run dev`, pacote standalone `./start.sh` ou serviço `systemd --user`), abra no Google Chrome ou Microsoft Edge.
2. O navegador carregará o manifesto em `/manifest.webmanifest` e os ícones em `/icons/`.
3. Clique no ícone de instalação na barra de endereços (ou no menu do navegador em **Instalar Finance**) para abrir como aplicativo standalone no notebook.

## Build standalone e Release para Notebook Linux

Com `output: "standalone"` habilitado em `next.config.ts`, é possível gerar um pacote autossuficiente (`.tar.gz` + `SHA256SUMS.txt`) para rodar no notebook sem `npm install` de desenvolvimento:

```bash
npm run build
npm run package:standalone
```

Os artefatos são gerados em `dist/` (`dist/finance-standalone-<versão>.tar.gz` e `dist/SHA256SUMS.txt`). O launcher `start.sh` exige Node.js `>= 26`, escuta em `127.0.0.1:3000` por padrão e persiste o banco fora da pasta da versão em `$HOME/.local/share/finance/finance.db`.

Consulte o guia completo de publicação via GitHub Releases (`.github/workflows/release.yml`), atualização segura sem perda do banco e unit `systemd --user` em [docs/release.md](docs/release.md).

## Scripts de validação e CI

```bash
npm run lint
npm run typecheck
npm test
npm run test:coverage
npm run build
npm run package:standalone
npm run smoke
```

- `npm run test:coverage`: executa o Vitest com `@vitest/coverage-v8` e exige mínimo de `80%` em `lines`, `functions` e `statements` para `src/lib/**/*.ts` e `src/app/api/**/*.ts`.
- `npm run package:standalone`: monta `dist/finance/` (`.next/standalone` + `.next/static` + `public/` + `start.sh`) e gera `dist/finance-standalone-<versão>.tar.gz` e `dist/SHA256SUMS.txt`.
- `npm run smoke`: executa `scripts/smoke-server.mjs` após `npm run build`, subindo o servidor standalone montado em porta livre com `DATABASE_PATH` temporário isolado e validando HTTP `200` em `/api/health`, `/`, `/despesas`, `/metas`, `/manifest.webmanifest`, `/icons/icon-192x192.png` e assets `/_next/static/`.
- No GitHub Actions (`.github/workflows/ci.yml`), PRs e pushes para `main` rodam 3 jobs paralelos: `lint-typecheck`, `test-coverage` (com resumo em `$GITHUB_STEP_SUMMARY` e artifact `coverage`) e `build-smoke`. Tags `v*.*.*` (ou `workflow_dispatch`) disparam `.github/workflows/release.yml`.

## Documentação adicional

Consulte o índice em [docs/README.md](docs/README.md) para detalhes de setup, arquitetura SQLite/Next.js e casos de borda.
