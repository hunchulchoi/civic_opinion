#!/usr/bin/env bash
# usage: DATABASE_URL=... scripts/backup.sh [출력경로]
set -euo pipefail
OUT="${1:-backup_$(date +%Y%m%d_%H%M%S).dump}"
: "${DATABASE_URL:?DATABASE_URL required}"
pg_dump --format=custom --file="$OUT" "$DATABASE_URL"
echo "backup written: $OUT"
