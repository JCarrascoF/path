#!/usr/bin/env bash
# export-app.sh [version]
#
# Exporta la app + contenido como paquete de migración autocontenido
# (sin acceso a registry remoto).
#
# Flujo:
#   1. Verificar que la BD del entorno indicado está corriendo
#   2. docker build (si la imagen no existe localmente) con tag local
#   3. docker save → app-<version>.tar
#   4. pg_dump -Fc → ground.dump
#   5. manifest.json (version, date, sha256_dump, image_id, compose_file)
#   6. Tarball único data/exports/ground-<version>.tar.gz
#
# Output:
#   data/exports/ground-<version>/
#     app-<version>.tar
#     ground.dump
#     manifest.json
#   data/exports/ground-<version>.tar.gz   ← único artefacto para transporte
#
# Uso:
#   scripts/export-app.sh                  # versión de package.json, env=prod
#   scripts/export-app.sh v0.2.0           # versión concreta, env=prod
#   scripts/export-app.sh v0.2.0 --env=dev # contra el stack dev
set -euo pipefail

VERSION=""
ENV="prod"

for arg in "$@"; do
  case "$arg" in
    --env=*) ENV="${arg#--env=}" ;;
    -h|--help)
      grep '^#' "$0" | sed 's/^# \{0,1\}//'
      exit 0 ;;
    *)
      if [[ -n "$VERSION" ]]; then
        echo "ERROR: versión ya dada ($VERSION), argumento extra: $arg"
        exit 1
      fi
      VERSION="$arg" ;;
  esac
done

case "$ENV" in
  prod|test|dev) ;;
  *) echo "ERROR: --env debe ser prod|test|dev (recibido: $ENV)"; exit 1 ;;
esac

COMPOSE_FILE="docker-compose.${ENV}.yml"

# --- Resolver versión ---
if [[ -z "$VERSION" ]]; then
  VERSION=$(node -e "console.log(require('./package.json').version)")
fi
# Normaliza: "v0.2.0" → "0.2.0"
VERSION="${VERSION#v}"

echo "→ export: versión ${VERSION}, entorno ${ENV}"

# --- Resolver GITHUB_USER (para el nombre de imagen) ---
GITHUB_USER=""
if [[ -f ".env.${ENV}" ]]; then
  GITHUB_USER=$(grep '^GITHUB_USER=' ".env.${ENV}" 2>/dev/null | cut -d= -f2 || true)
fi
if [[ -z "$GITHUB_USER" && -f ".env" ]]; then
  GITHUB_USER=$(grep '^GITHUB_USER=' ".env" 2>/dev/null | cut -d= -f2 || true)
fi
# No es crítico: el compose file usa ${GITHUB_USER:-j} por defecto
GITHUB_USER="${GITHUB_USER:-j}"

IMAGE="ghcr.io/${GITHUB_USER}/path:${VERSION}"

# --- 1. Verificar que la BD corre (R2: no toca nada, solo verifica) ---
if ! docker compose -f "$COMPOSE_FILE" ps -q db 2>/dev/null | grep -q .; then
  echo "ERROR: la BD del entorno ${ENV} no está corriendo."
  echo "  → Levantar: docker compose -f ${COMPOSE_FILE} up -d db"
  exit 1
fi
echo "→ BD ${ENV} corriendo: OK"

# --- 2. Build local de la imagen si no existe ---
if ! docker image inspect "$IMAGE" &>/dev/null; then
  echo "→ imagen ${IMAGE} no existe localmente: build local (sin push)"
  docker build -t "$IMAGE" .
else
  echo "→ imagen ${IMAGE} ya existe localmente"
fi

# --- 3. docker save → app-<version>.tar ---
EXPORT_DIR="data/exports/ground-${VERSION}"
mkdir -p "$EXPORT_DIR"
# Idempotente (R4): borrar artefactos previos de la misma versión
rm -f "${EXPORT_DIR}/app-${VERSION}.tar" "${EXPORT_DIR}/ground.dump" "${EXPORT_DIR}/manifest.json" \
      "data/exports/ground-${VERSION}.tar.gz"

echo "→ docker save → ${EXPORT_DIR}/app-${VERSION}.tar"
docker save -o "${EXPORT_DIR}/app-${VERSION}.tar" "$IMAGE"

# --- 4. pg_dump -Fc → ground.dump ---
echo "→ pg_dump -Fc → ${EXPORT_DIR}/ground.dump"
docker compose -f "$COMPOSE_FILE" exec -T db \
  pg_dump -U ground -Fc ground > "${EXPORT_DIR}/ground.dump"

# --- 5. manifest.json ---
SHA256_DUMP=$(sha256sum "${EXPORT_DIR}/ground.dump" | awk '{print $1}')
IMAGE_ID=$(docker image inspect "$IMAGE" --format '{{.Id}}')
DATE_ISO=$(date -u +%Y-%m-%dT%H:%M:%SZ)

jq -n \
  --arg version "$VERSION" \
  --arg date "$DATE_ISO" \
  --arg sha256_dump "$SHA256_DUMP" \
  --arg image_id "$IMAGE_ID" \
  --arg compose_file "$COMPOSE_FILE" \
  '{version: $version, date: $date, sha256_dump: $sha256_dump, image_id: $image_id, compose_file: $compose_file}' \
  > "${EXPORT_DIR}/manifest.json"

echo "→ manifest.json: ${EXPORT_DIR}/manifest.json"
cat "${EXPORT_DIR}/manifest.json"

# --- 6. Tarball único ---
TARBALL="data/exports/ground-${VERSION}.tar.gz"
echo "→ tarball → ${TARBALL}"
tar -czf "$TARBALL" -C data/exports "ground-${VERSION}"

SIZE=$(du -h "$TARBALL" | cut -f1)
SHA256_TARBALL=$(sha256sum "$TARBALL" | awk '{print $1}')

echo ""
echo "→ export completo"
echo "  directorio: ${EXPORT_DIR}/"
echo "  tarball:    ${TARBALL} (${SIZE})"
echo "  sha256:     ${SHA256_TARBALL}"
