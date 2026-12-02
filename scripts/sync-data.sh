#!/usr/bin/env bash
# sync-data <dev|prod> [dest: dev|prod]
#
# Copia el contenido de la BD origen y los adjuntos (/app/data/uploads) a destino.
# Default: sync-data dev prod  (dev → prod, el flujo más común)
#
# ATENCIÓN: sobrescribe la BD destino (truncate + load).
# Asegúrate de tener un backup del destino antes.
set -euo pipefail

SRC="${1:-dev}"
DST="${2:-prod}"

if [[ "$SRC" == "$DST" ]]; then
  echo "ERROR: origen y destino son el mismo ($SRC)"
  exit 1
fi

SRC_APP="app"
DST_APP="app"
[[ "$SRC" == "dev" ]] && SRC_APP="dev-app"
[[ "$DST" == "dev" ]] && DST_APP="dev-app"

echo "→ syncing DB ${SRC} → ${DST} (overwrites ${DST})"
docker compose -f "docker-compose.${SRC}.yml" exec -T db pg_dump -U path path \
  | docker compose -f "docker-compose.${DST}.yml" exec -T db \
    psql -U path -v ON_ERROR_STOP=1 path

if [[ -n "$(docker compose -f "docker-compose.${SRC}.yml" ps -q "$SRC_APP" 2>/dev/null || true)" && \
      -n "$(docker compose -f "docker-compose.${DST}.yml" ps -q "$DST_APP" 2>/dev/null || true)" ]]; then
  echo "→ syncing uploads ${SRC} → ${DST}"
  docker compose -f "docker-compose.${SRC}.yml" exec -T "$SRC_APP" \
    sh -c 'mkdir -p /app/data/uploads && tar -cf - -C /app/data/uploads .' \
    | docker compose -f "docker-compose.${DST}.yml" exec -T "$DST_APP" \
      sh -c 'mkdir -p /app/data/uploads && rm -rf /app/data/uploads/* && tar -xf - -C /app/data/uploads'
fi

echo "→ done"
