# Setup local, SQLite e PWA

## Como começar e conferir

1. Verifique a versão do Node.js (`v26.x` recomendada) e instale dependências:

   ```bash
   node -v
   npm install
   ```

2. Execute a suíte de validação local:

   ```bash
   npm run lint && npm run typecheck && npm test && npm run build
   ```

3. Suba a aplicação (`npm run dev` ou `npm run start`) e confira a saúde do banco:

   ```bash
   curl -i http://localhost:3000/api/health
   ```

   Resultado esperado: HTTP `200` com `{"status":"ok","db":"connected"}` e criação automática do arquivo `./data/finance.db` (com tabelas `schema_migrations` e `settings`).

## Variáveis de ambiente

- `DATABASE_PATH`: caminho opcional para o arquivo SQLite.
  - Padrão: `./data/finance.db` (resolvido a partir da raiz do projeto).
  - Aceita `:memory:` ou caminhos relativos/absolutos; diretórios pais ausentes são criados automaticamente em conexões baseadas em arquivo.

## Decisões arquiteturais

- **SQLite nativo com `node:sqlite` (`DatabaseSync`)**: escolhido no lugar de `better-sqlite3` para evitar compilação nativa C++ (`node-gyp`) no Node 26 e manter zero infraestrutura externa.
- **Isolamento servidor-only no Next.js**: `next.config.ts` declara `serverExternalPackages: ["node:sqlite"]` e rotas que acessam o banco usam `export const runtime = "nodejs"` e `export const dynamic = "force-dynamic"` para impedir empacotamento no cliente ou pré-renderização estática no build.
- **Singleton com reabertura controlada**: `src/lib/db.ts` mantém a conexão em `globalThis` durante HMR, mas fecha e reabre automaticamente caso `DATABASE_PATH` mude entre execuções/testes.
- **Migrations idempotentes**: `src/lib/migrations.ts` cria `schema_migrations` e executa cada versão pendente dentro de transação explícita (`BEGIN`/`COMMIT`/`ROLLBACK`).

## Casos de borda conhecidos

- **Falha de abertura do banco em `/api/health`**: se `DATABASE_PATH` apontar para um caminho inválido (ex.: um diretório existente), o endpoint responde HTTP `500` com `{"status":"error","db":"disconnected","message":"..."}`.
- **Rollback de migration**: se uma migration lançar erro durante `runMigrations`, a transação sofre `ROLLBACK` e a versão não é registrada em `schema_migrations`.
- **PWA sem Service Worker offline**: o manifesto (`/manifest.webmanifest`) e os ícones PNG (`192x192` e `512x512` em `public/icons/`) permitem instalação no Chromium/Edge enquanto o servidor local estiver ativo.
