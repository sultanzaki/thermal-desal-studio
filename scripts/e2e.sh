#!/usr/bin/env bash
# Full browser E2E against a throwaway LOCAL database. Usage: scripts/e2e.sh
set -euo pipefail
ADMIN_URL=${E2E_ADMIN_URL:-postgresql://postgres@127.0.0.1:54329/postgres}
DB_URL=${E2E_DB_URL:-postgresql://postgres@127.0.0.1:54329/tds_e2e}
PORT=${E2E_PORT:-3100}
export SETUP_TOKEN=e2e-setup-token-0123456789-abcdefghijklmnopqrstuvwxyz
case "$DB_URL" in *127.0.0.1*|*localhost*) ;; *) echo "refusing non-local database" >&2; exit 1;; esac
pkill -f next-server 2>/dev/null || true; pkill -f "next start" 2>/dev/null || true; sleep 1
psql "$ADMIN_URL" -qc "drop database if exists tds_e2e with (force)" -c "create database tds_e2e"
DATABASE_URL=$DB_URL npm run -s db:migrate
npm run -s build >/dev/null
DATABASE_URL=$DB_URL npx next start -p "$PORT" >/tmp/ro-e2e-server.log 2>&1 &
SERVER=$!; trap 'kill $SERVER 2>/dev/null || true' EXIT
for i in $(seq 1 30); do curl -sf "localhost:$PORT/login" >/dev/null && break; sleep 1; done
BASE_URL=http://localhost:$PORT node tests/e2e.cjs
