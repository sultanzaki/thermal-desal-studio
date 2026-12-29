#!/bin/sh
set -e
: "${DATABASE_URL:?DATABASE_URL is required}"
# Apply pending migrations (safe to repeat). Set RUN_MIGRATIONS=false to skip.
if [ "${RUN_MIGRATIONS:-true}" != "false" ]; then
  node --experimental-strip-types scripts/migrate.ts
fi
exec node server.js
