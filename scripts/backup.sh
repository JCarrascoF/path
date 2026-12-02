#!/usr/bin/env bash
# backup <dev|prod>
#
# Dump SQL + gzip de la base de datos elegida → data/<db>-YYYY-MM-DD_HHMM.sql.gz
# y archivo tar.gz de adjuntos (/app/data/uploads) si el contenedor app está activo.
# Uso:
#   npm run backup -- prod
#   npm run backup -- dev
set -euo pipefail

ENV="${1:-prod}"
TS=$(date +%Y-%m-%d_%H%M)
OUT="data/path-${ENV}-${TS}.sql.gz"
UPLOADS_OUT="data/path-${ENV}-${TS}-uploads.tar.gz"
APP_SVC="app"
if [[ "$ENV" == "dev" ]]; then
  APP_SVC="dev-app"
fi

mkdir -p data

echo "→ backing up ${ENV} DB → ${OUT}"
docker compose -f "docker-compose.${ENV}.yml" exec -T db \
  pg_dump -U path path | gzip > "${OUT}"

SIZE=$(du -h "${OUT}" | cut -f1)
echo "→ DB done (${SIZE})"

if [[ -n "$(docker compose -f "docker-compose.${ENV}.yml" ps -q "$APP_SVC" 2>/dev/null || true)" ]]; then
  echo "→ backing up ${ENV} uploads → ${UPLOADS_OUT}"
  docker compose -f "docker-compose.${ENV}.yml" exec -T "$APP_SVC" \
    sh -c 'mkdir -p /app/data/uploads && tar -czf - -C /app/data/uploads .' > "${UPLOADS_OUT}"
  USIZE=$(du -h "${UPLOADS_OUT}" | cut -f1)
  echo "→ uploads done (${USIZE})"
fi
