#!/usr/bin/env bash
# import-app.sh <paquete|directorio> [--env=test|prod] [--force]
#
# Levanta el sistema completo en el destino a partir de un paquete de
# migración autocontenido (ver scripts/export-app.sh).
#
# Flujo:
#   1. Verificar manifest.json (SHA-256 del dump; aborta si no coincide)
#   2. docker load de la imagen de la app
#   3. docker compose up -d db + espera healthcheck
#   4. prisma migrate deploy (en el container app)
#   5. pg_restore -c --if-exists (aborta sin --force si la BD tiene datos)
#   6. docker compose up -d app + health-check curl (máx. 60s)
#
# Uso:
#   scripts/import-app.sh data/exports/ground-0.2.0.tar.gz --env=test
#   scripts/import-app.sh data/exports/ground-0.2.0 --env=test
#   scripts/import-app.sh data/exports/ground-0.2.0.tar.gz --env=test --force
set -euo pipefail

PACKAGE=""
ENV="test"
FORCE=false

for arg in "$@"; do
  case "$arg" in
    --env=*) ENV="${arg#--env=}" ;;
    --force) FORCE=true ;;
    -h|--help)
      grep '^#' "$0" | sed 's/^# \{0,1\}//'
      exit 0 ;;
    *)
      if [[ -n "$PACKAGE" ]]; then
        echo "ERROR: paquete ya dado ($PACKAGE), argumento extra: $arg"
        exit 1
      fi
      PACKAGE="$arg" ;;
  esac
done

case "$ENV" in
  prod|test) ;;
  *) echo "ERROR: --env debe ser test|prod (recibido: $ENV)"; exit 1 ;;
esac

if [[ -z "$PACKAGE" ]]; then
  echo "ERROR: falta el paquete (tar.gz o directorio)."
  echo "Uso: $0 <paquete|directorio> [--env=test|prod] [--force]"
  exit 1
fi

COMPOSE_FILE="docker-compose.${ENV}.yml"
WORKDIR=$(mktemp -d)
trap 'rm -rf "$WORKDIR"' EXIT

echo "→ import: paquete ${PACKAGE}, entorno ${ENV}"

# --- Resolver si es tar.gz o directorio ---
if [[ "$PACKAGE" == *.tar.gz ]]; then
  echo "→ extrayendo tarball → ${WORKDIR}"
  tar -xzf "$PACKAGE" -C "$WORKDIR"
  # El tarball contiene path-<version>/ (o ground-<version>/ en bundles previos)
  DIR=$(find "$WORKDIR" -maxdepth 1 -type d \( -name 'path-*' -o -name 'ground-*' \) | head -1)
elif [[ -d "$PACKAGE" ]]; then
  DIR="$PACKAGE"
else
  echo "ERROR: ${PACKAGE} no es un tar.gz ni un directorio"
  exit 1
fi

if [[ -z "${DIR:-}" || ! -f "${DIR}/manifest.json" ]]; then
  echo "ERROR: no se encuentra manifest.json en ${PACKAGE}"
  exit 1
fi

# --- 1. Verificar manifest.json (SHA-256 del dump) ---
echo "→ verificando manifest.json"
MANIFEST="${DIR}/manifest.json"
VERSION=$(jq -r '.version' "$MANIFEST")
EXPECTED_SHA=$(jq -r '.sha256_dump' "$MANIFEST")
DUMP="${DIR}/path.dump"
if [[ ! -f "$DUMP" && -f "${DIR}/ground.dump" ]]; then
  DUMP="${DIR}/ground.dump"
fi
IMAGE_TAR="${DIR}/app-${VERSION}.tar"

if [[ ! -f "$DUMP" ]]; then
  echo "ERROR: path.dump no encontrado en ${DIR}"
  exit 1
fi
if [[ ! -f "$IMAGE_TAR" ]]; then
  echo "ERROR: app-${VERSION}.tar no encontrado en ${DIR}"
  exit 1
fi

ACTUAL_SHA=$(sha256sum "$DUMP" | awk '{print $1}')
if [[ "$ACTUAL_SHA" != "$EXPECTED_SHA" ]]; then
  echo "ERROR: SHA-256 del dump no coincide."
  echo "  esperado: ${EXPECTED_SHA}"
  echo "  actual:   ${ACTUAL_SHA}"
  echo "→ abortando antes de tocar nada."
  exit 1
fi
echo "→ SHA-256 del dump: OK"
echo "→ versión: ${VERSION}"

# --- Determinar el nombre de imagen (igual que el compose file) ---
GITHUB_USER=""
if [[ -f ".env.${ENV}" ]]; then
  GITHUB_USER=$(grep '^GITHUB_USER=' ".env.${ENV}" 2>/dev/null | cut -d= -f2 || true)
fi
GITHUB_USER="${GITHUB_USER:-j}"
IMAGE="ghcr.io/${GITHUB_USER}/path:${VERSION}"

# --- 2. docker load de la imagen ---
echo "→ docker load → ${IMAGE_TAR}"
docker load -i "$IMAGE_TAR"
# Verificar que la imagen está disponible
if ! docker image inspect "$IMAGE" &>/dev/null; then
  # Buscar el nombre real de la imagen tras el load (puede variar)
  LOADED_IMAGE=$(docker image inspect "$IMAGE" --format '{{.Id}}' 2>/dev/null || \
    jq -r '.image_id' "$MANIFEST" | sed 's/sha256://')
  # Intentar tag con el nombre esperado
  if [[ -n "${LOADED_IMAGE:-}" ]]; then
    docker tag "${LOADED_IMAGE}" "$IMAGE" 2>/dev/null || true
  fi
  if ! docker image inspect "$IMAGE" &>/dev/null; then
    echo "ERROR: imagen ${IMAGE} no disponible tras docker load"
    exit 1
  fi
fi
echo "→ imagen ${IMAGE} cargada"

# --- 3. docker compose up -d db + healthcheck ---
echo "→ docker compose up -d db"
IMAGE_TAG="$VERSION" docker compose -f "$COMPOSE_FILE" up -d db

echo "→ esperando healthcheck db (máx. 30s)"
DB_DEADLINE=$((SECONDS + 30))
until docker compose -f "$COMPOSE_FILE" ps -q db 2>/dev/null | grep -q .; do
  if (( SECONDS >= DB_DEADLINE )); then
    echo "ERROR: db no quedó saludable tras 30s"
    exit 1
  fi
  sleep 1
done
# Esperar que el socket local esté disponible (pg_restore lo necesita)
until docker compose -f "$COMPOSE_FILE" exec -T db pg_isready -h /var/run/postgresql &>/dev/null; do
  if (( SECONDS >= DB_DEADLINE )); then
    echo "ERROR: socket db no disponible tras 30s"
    exit 1
  fi
  sleep 1
done
echo "→ db corriendo (socket listo)"

# --- 4. Verificar si la BD tiene datos (antes de restaurar) ---
DB_HAS_DATA=false
ROW_COUNT=$(docker compose -f "$COMPOSE_FILE" exec -T db \
  psql -U path -t -c "SELECT count(*) FROM projects" 2>/dev/null | tr -d '[:space:]' || echo "")
if [[ -n "$ROW_COUNT" && "$ROW_COUNT" != "0" ]]; then
  DB_HAS_DATA=true
  if [[ "$FORCE" != "true" ]]; then
    echo "ERROR: la BD destino tiene datos (${ROW_COUNT} proyectos)."
    echo "→ abortando. Usa --force para borrar la BD y restaurar el dump."
    exit 1
  fi
  echo "⚠ BD destino tiene datos (${ROW_COUNT} proyectos): se van a borrar (--force)"
fi

# --- R8: verificar volumen con datos de otra instancia ---
if [[ "$DB_HAS_DATA" == "true" && "$FORCE" == "true" ]]; then
  echo "⚠ R8: el volumen pgdata-${ENV} tiene datos previos. Se van a borrar con --force."
fi

# --- 5. Limpiar el schema destino y restaurar el dump ---
# La BD destino se reemplaza entera. `pg_restore -c` no basta: si el destino
# tiene tablas con dependientes que el dump no incluye (drift de migraciones),
# Postgres no puede soltar las tablas del dump. Es lo que exige R5.4 («--force
# borre la BD primero») y lo que hace re-ejecutable el import (R7).
echo "→ vaciando schema public"
docker compose -f "$COMPOSE_FILE" exec -T db \
  psql -U path -d path -c "DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;" >/dev/null

# --- 6. pg_restore -c --if-exists ---
echo "→ pg_restore -c --if-exists"
docker compose -f "$COMPOSE_FILE" exec -T db \
  pg_restore -U path -d path -h /var/run/postgresql -c --if-exists < "$DUMP"

# --- 7. docker compose up -d app + health-check curl ---
echo "→ docker compose up -d app"
IMAGE_TAG="$VERSION" docker compose -f "$COMPOSE_FILE" up -d --force-recreate app

# Health-check
case "$ENV" in
  prod) APP_PORT=3001 ;;
  test) APP_PORT=3002 ;;
esac
URL="http://localhost:${APP_PORT}/"
DEADLINE=$((SECONDS + 60))
echo "→ health-check: ${URL} (máx. 60s)"
until curl -sf -o /dev/null "$URL"; do
  if (( SECONDS >= DEADLINE )); then
    echo "ERROR: health-check falló tras 60s en ${URL}"
    exit 1
  fi
  sleep 1
done

echo "→ OK: ${ENV} corriendo ${VERSION} (import completo)"
