#!/usr/bin/env bash
# sync-data <dev|prod> [dest: dev|prod]
#
# Copia el contenido de la BD origen a la BD destino.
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

echo "→ syncing ${SRC} → ${DST} (overwrites ${DST})"
docker compose -f "docker-compose.${SRC}.yml" exec -T db pg_dump -U ground ground \
  | docker compose -f "docker-compose.${DST}.yml" exec -T db \
    psql -U ground -v ON_ERROR_STOP=1 ground

echo "→ done"
