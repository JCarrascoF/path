#!/usr/bin/env bash
# backup <dev|prod>
#
# Dump SQL + gzip de la base de datos elegida → data/<db>-YYYY-MM-DD_HHMM.sql.gz
# Uso:
#   npm run backup -- prod
#   npm run backup -- dev
set -euo pipefail

ENV="${1:-prod}"
TS=$(date +%Y-%m-%d_%H%M)
OUT="data/ground-${ENV}-${TS}.sql.gz"

mkdir -p data

echo "→ backing up ${ENV} → ${OUT}"
docker compose -f "docker-compose.${ENV}.yml" exec -T db \
  pg_dump -U ground ground | gzip > "${OUT}"

SIZE=$(du -h "${OUT}" | cut -f1)
echo "→ done (${SIZE})"
