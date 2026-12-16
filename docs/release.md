# Build Standalone, GitHub Releases e Execução no Notebook Linux

## Pré-requisitos no notebook Linux

- **Node.js `26.x` ou superior** acessível no `PATH` (o tarball não empacota o binário do Node.js e depende de `node:sqlite`).
- Utilitários padrão Linux (`tar`, `sha256sum`, `systemd --user`).

## Como gerar um pacote localmente

```bash
npm run build
npm run package:standalone
```

Resultado esperado:

- Bundle montado em `dist/finance/` com `server.js`, `node_modules/` enxuto, `.next/static/`, `public/` e `start.sh` executável.
- Tarball `dist/finance-standalone-<versão>.tar.gz` e arquivo `dist/SHA256SUMS.txt`.
- Conferência de integridade:

  ```bash
  (cd dist && sha256sum -c SHA256SUMS.txt)
  ```

- Validação HTTP no pacote montado:

  ```bash
  npm run smoke
  # ou apontando diretamente para o bundle empacotado:
  npm run smoke -- --server dist/finance/server.js --cwd dist/finance
  ```

## Como publicar via GitHub Releases (`.github/workflows/release.yml`)

O workflow é disparado por:

1. **Tag SemVer `v*.*.*`**:

   ```bash
   git tag v0.1.0
   git push origin v0.1.0
   ```

2. **Execução manual (`workflow_dispatch`)** na aba **Actions -> Release** (opcionalmente informando o input `tag`; quando vazio, usa `v<version>` do `package.json`).

Em ambos os casos, o workflow executa `lint`, `typecheck`, `test:coverage`, `build`, `package:standalone`, validação `sha256sum -c`, extração real do `.tar.gz` em diretório temporário fora do repositório com smoke HTTP via `./start.sh`, e publica `finance-standalone-<versão>.tar.gz` + `SHA256SUMS.txt` no GitHub Releases.

## Como baixar, instalar e atualizar no notebook sem perder o banco

O banco SQLite padrão do launcher `start.sh` fica em **`$HOME/.local/share/finance/finance.db`** — fora da pasta da aplicação — para preservar seus dados entre atualizações de versão.

### 1. Primeira instalação

```bash
mkdir -p ~/.local/opt
cd /tmp
# Baixe finance-standalone-<versão>.tar.gz e SHA256SUMS.txt do GitHub Releases
sha256sum -c SHA256SUMS.txt
tar -xzf finance-standalone-<versão>.tar.gz
rm -rf ~/.local/opt/finance
mv finance ~/.local/opt/finance
```

Teste manual rápido:

```bash
~/.local/opt/finance/start.sh
```

Em outro terminal, confirme que o serviço respondeu e criou o banco fora da pasta da release:

```bash
curl -fsS http://127.0.0.1:3000/api/health
# Esperado: {"status":"ok","db":"connected"}
ls -lh ~/.local/share/finance/finance.db
```

### 2. Atualização segura para uma nova versão

```bash
systemctl --user stop finance.service
cp ~/.local/share/finance/finance.db ~/.local/share/finance/finance.db.bak

cd /tmp
sha256sum -c SHA256SUMS.txt
tar -xzf finance-standalone-<nova-versão>.tar.gz
rm -rf ~/.local/opt/finance
mv finance ~/.local/opt/finance

systemctl --user start finance.service
curl -fsS http://127.0.0.1:3000/api/health
```

> Migrations pendentes são aplicadas automaticamente na inicialização do servidor sem sobrescrever os registros existentes em `~/.local/share/finance/finance.db`.

## Serviço automático com `systemd --user`

Crie o arquivo `~/.config/systemd/user/finance.service`:

```ini
[Unit]
Description=Finance Personal Web App (Next.js Standalone)
After=network.target

[Service]
Type=simple
WorkingDirectory=%h/.local/opt/finance
ExecStart=%h/.local/opt/finance/start.sh
Environment=PORT=3000
Environment=HOSTNAME=127.0.0.1
Environment=DATABASE_PATH=%h/.local/share/finance/finance.db
Restart=on-failure
RestartSec=3

[Install]
WantedBy=default.target
```

> Se o Node.js `26+` estiver instalado via `nvm`/`fnm`/`volta` fora do `PATH` padrão do systemd, adicione `Environment=PATH=%h/.nvm/versions/node/v26.x.x/bin:/usr/local/bin:/usr/bin:/bin` na seção `[Service]`.

Habilite e inicie o serviço:

```bash
systemctl --user daemon-reload
systemctl --user enable --now finance.service
systemctl --user status finance.service
journalctl --user -u finance.service -f
```

## Atalho no notebook e uso como PWA

1. Com o serviço ativo em `http://127.0.0.1:3000`, abra no **Google Chrome** ou **Microsoft Edge**.
2. Clique em **Instalar Finance** na barra de endereços (o app serve `/manifest.webmanifest` e `/icons/icon-192x192.png` a partir do bundle standalone).
3. Após instalado, o aplicativo abre em janela própria a partir do menu de aplicativos do Linux sem precisar manter terminal ou repositório aberto.

## Decisões e casos de borda

- **`next start` incompatível com `output: "standalone"`**: com `output: "standalone"` ativo em `next.config.ts`, `scripts/smoke-server.mjs` e o job `build-smoke` do CI executam diretamente `node .../server.js` sobre o bundle montado (com `.next/static` e `public/` copiados), nunca `next start`.
- **Cópia explícita de `.next/static` e `public/`**: `next build` não copia essas pastas para `.next/standalone/`; `scripts/package-standalone.mjs` e `scripts/smoke-server.mjs` fazem a cópia e validam tanto `/icons/icon-192x192.png` quanto assets `/_next/static/` no HTML de `/`.
- **Variável `HOSTNAME` no Bash**: o shell Bash define `$HOSTNAME` automaticamente com o nome da máquina sem exportá-la. Por isso `scripts/release/start.sh` lê `printenv HOSTNAME` para só sobrescrever `127.0.0.1` quando `HOSTNAME` for passado explicitamente no ambiente.
- **Validação de Node `< 26`**: se `node` estiver ausente ou em versão anterior à `26`, `start.sh` encerra imediatamente com erro explícito no `stderr`.
