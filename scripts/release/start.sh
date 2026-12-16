#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if ! command -v node >/dev/null 2>&1; then
  echo "Erro: Node.js >= 26 não encontrado no PATH." >&2
  exit 1
fi

NODE_VERSION_RAW="$(node -v)"
NODE_MAJOR="${NODE_VERSION_RAW#v}"
NODE_MAJOR="${NODE_MAJOR%%.*}"

if ! [[ "$NODE_MAJOR" =~ ^[0-9]+$ ]] || [ "$NODE_MAJOR" -lt 26 ]; then
  echo "Erro: Node.js >= 26 é obrigatório (versão encontrada: ${NODE_VERSION_RAW})." >&2
  exit 1
fi

ENV_HOSTNAME="$(printenv HOSTNAME 2>/dev/null || true)"

export PORT="${PORT:-3000}"
export HOSTNAME="${ENV_HOSTNAME:-127.0.0.1}"
export DATABASE_PATH="${DATABASE_PATH:-$HOME/.local/share/finance/finance.db}"
export NODE_ENV="${NODE_ENV:-production}"

if [[ "$DATABASE_PATH" != /* && "$DATABASE_PATH" != ":memory:" && "$DATABASE_PATH" != file:* ]]; then
  DATABASE_PATH="$(pwd)/$DATABASE_PATH"
  export DATABASE_PATH
fi

if [[ "$DATABASE_PATH" != ":memory:" && "$DATABASE_PATH" != file:* ]]; then
  mkdir -p "$(dirname "$DATABASE_PATH")"
fi

if [[ ! -f "$SCRIPT_DIR/server.js" ]]; then
  echo "Erro: server.js não encontrado em $SCRIPT_DIR." >&2
  exit 1
fi

cd "$SCRIPT_DIR"
exec node server.js
