#!/bin/bash
# smoke.sh — boot the production image against an ephemeral Postgres and
# verify GET /api/health responds 200.
#
# Used by CI (release.yml, before the image push) and locally before opening
# a PR. Expects the image to already exist locally.
#
# Usage: scripts/smoke.sh <image>   e.g. scripts/smoke.sh path:smoke
set -euo pipefail

IMAGE="${1:?usage: smoke.sh <image>}"
SUFFIX="$$"
NET="smoke-net-$SUFFIX"
DB="smoke-db-$SUFFIX"
APP="smoke-app-$SUFFIX"
PORT=$(( (RANDOM % 20000) + 20000 ))

cleanup() {
  docker rm -f "$APP" "$DB" >/dev/null 2>&1 || true
  docker network rm "$NET" >/dev/null 2>&1 || true
}
trap cleanup EXIT

docker network create "$NET" >/dev/null

docker run -d --name "$DB" --network "$NET" \
  -e POSTGRES_USER=path -e POSTGRES_PASSWORD=path -e POSTGRES_DB=path \
  postgres:16-alpine >/dev/null

ready=0
for i in $(seq 1 30); do
  if docker exec "$DB" pg_isready -U path -q; then ready=1; break; fi
  sleep 2
done
if [ "$ready" != "1" ]; then
  echo "smoke: postgres did not become ready" >&2
  exit 1
fi

docker run -d --name "$APP" --network "$NET" -p "$PORT:3000" \
  -e DATABASE_URL="postgresql://path:path@$DB:5432/path?schema=public" \
  "$IMAGE" >/dev/null

healthy=0
for i in $(seq 1 45); do
  if curl -fsS "http://localhost:$PORT/api/health" >/dev/null 2>&1; then healthy=1; break; fi
  sleep 2
done

if [ "$healthy" != "1" ]; then
  docker logs "$APP" >&2 || true
  echo "smoke: /api/health did not respond 200" >&2
  exit 1
fi

echo "smoke: /api/health responded 200"
