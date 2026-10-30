#!/usr/bin/env bash
# deploy.sh [version] [--env=test|prod]
#
# Despliega la versión exacta en el entorno dado (default: test).
# Si no se pasa version: lee IMAGE_TAG del .env.<env>; si no existe,
# usa la última tag publicada en el remoto.
#
# Flujo:
#   1. backup pg_dump → data/backup-<env>-<timestamp>.sql.gz (si db corre)
#   2. docker compose pull app (ghcr.io/...:${version})
#   3. docker compose up -d --force-recreate app
#      (el entrypoint del container ejecuta prisma migrate deploy)
#   4. health-check: curl -sf hasta 200 (máx. 30s)
#
# Uso:
#   scripts/deploy.sh                  # última tag publicada, env=test
#   scripts/deploy.sh v0.2.0           # versión concreta, env=test
#   scripts/deploy.sh v0.2.0 --env=prod
set -euo pipefail

VERSION=""
ENV="test"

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
  test|prod) ;;
  *) echo "ERROR: --env debe ser test|prod (recibido: $ENV)"; exit 1 ;;
esac

COMPOSE_FILE="docker-compose.${ENV}.yml"
ENV_FILE=".env.${ENV}"

# Puerto de app por entorno (ver docker-compose.*.yml)
case "$ENV" in
  prod) APP_PORT=3001 ;;
  test) APP_PORT=3002 ;;
esac

# --- Resolver versión ---
if [[ -z "$VERSION" && -f "$ENV_FILE" ]]; then
  IMAGE_TAG_LINE=$(grep '^IMAGE_TAG=' "$ENV_FILE" || true)
  if [[ -n "$IMAGE_TAG_LINE" ]]; then
    VERSION="${IMAGE_TAG_LINE#IMAGE_TAG=}"
  fi
fi
if [[ -z "$VERSION" ]]; then
  VERSION=$(git ls-remote --tags origin 'v*' --sort=-v:refname 2>/dev/null | head -1 | awk -F/ '{print $3}' || true)
fi
if [[ -z "$VERSION" ]]; then
  echo "ERROR: no se pudo resolver la versión. Pásala explícita: $0 v0.2.0"
  exit 1
fi
# Normaliza: "refs/tags/v0.2.0" o "v0.2.0" → "v0.2.0"
VERSION="${VERSION##*/}"

echo "→ entorno: ${ENV} (${COMPOSE_FILE})"
echo "→ versión: ${VERSION}"

# --- 1. Backup automático (si el container db corre) ---
if docker compose -f "$COMPOSE_FILE" ps -q db 2>/dev/null | grep -q .; then
  TS=$(date +%Y%m%d_%H%M%S)
  BACKUP="data/backup-${ENV}-${TS}.sql.gz"
  mkdir -p data
  echo "→ backup → ${BACKUP}"
  docker compose -f "$COMPOSE_FILE" exec -T db pg_dump -U ground ground | gzip > "$BACKUP"
else
  echo "⚠ container db no está corriendo: sin backup (el despliegue sigue si no hay datos)"
fi

# --- 2. Pull de la imagen taggeada ---
IMAGE_TAG="$VERSION" docker compose -f "$COMPOSE_FILE" pull app

# --- 3. Levantar / recrear la app (migrate deploy corre en el entrypoint) ---
IMAGE_TAG="$VERSION" docker compose -f "$COMPOSE_FILE" up -d --force-recreate app

# --- 4. Health-check: hasta 200 o 30s ---
URL="http://localhost:${APP_PORT}/"
DEADLINE=$((SECONDS + 30))
echo "→ health-check: ${URL} (máx. 30s)"
until curl -sf -o /dev/null "$URL"; do
  if (( SECONDS >= DEADLINE )); then
    echo "ERROR: health-check falló tras 30s en ${URL}"
    exit 1
  fi
  sleep 1
done

echo "→ OK: ${ENV} corriendo ${VERSION} (backup en data/)"
