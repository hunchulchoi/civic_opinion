#!/usr/bin/env bash
# usage: DATABASE_URL=... scripts/restore.sh backup.dump
set -euo pipefail
DUMP="${1:?dump file path required}"
: "${DATABASE_URL:?DATABASE_URL required}"
pg_restore --clean --if-exists --dbname="$DATABASE_URL" "$DUMP"
echo "restored: $DUMP"
