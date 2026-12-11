#!/usr/bin/env bash
set -euo pipefail

COMPOSE_FILE="docker-compose.dev.yml"
NEXT_PID=""
CLEANED_UP=0

cleanup() {
  if [ "$CLEANED_UP" -eq 1 ]; then
    return
  fi
  CLEANED_UP=1

  if [ -n "$NEXT_PID" ] && kill -0 "$NEXT_PID" 2>/dev/null; then
    kill -INT "$NEXT_PID" 2>/dev/null || true
    wait "$NEXT_PID" 2>/dev/null || true
  fi

  echo ""
  echo "Stopping dev stack..."
  docker compose -f "$COMPOSE_FILE" down
}

trap cleanup INT TERM EXIT

if [ -f .env ]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

echo "Starting dev database..."
docker compose -f "$COMPOSE_FILE" up -d --wait db

if [[ ",${COMPOSE_PROFILES:-}," == *",ai,"* ]]; then
  echo "Checking/downloading AI models (ai-init)..."
  docker compose -f "$COMPOSE_FILE" up --remove-orphans ai-init
  echo "Starting AI sidecar (ai router mode)..."
  docker compose -f "$COMPOSE_FILE" up -d --remove-orphans ai
  export PATH_JEV_URL="${PATH_JEV_URL:-http://127.0.0.1:18080}"
  export PATH_LLM_URL="${PATH_LLM_URL:-http://127.0.0.1:18080}"
fi

echo "Applying Prisma migrations..."
export DATABASE_URL="${DATABASE_URL:-postgresql://path:path@localhost:5432/path?schema=public}"
npx prisma migrate deploy

echo "Starting Next.js dev server..."
LAN_IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true)
if [ -n "$LAN_IP" ]; then
  echo "Mobile / LAN URL: http://${LAN_IP}:3000"
fi
npx next dev -H 0.0.0.0 &
NEXT_PID=$!
wait "$NEXT_PID"
