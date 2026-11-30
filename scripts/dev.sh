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

echo "Starting dev database..."
docker compose -f "$COMPOSE_FILE" up -d --wait db

echo "Applying Prisma migrations..."
npx prisma migrate deploy

echo "Starting Next.js dev server..."
LAN_IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true)
if [ -n "$LAN_IP" ]; then
  echo "Mobile / LAN URL: http://${LAN_IP}:3000"
fi
npx next dev -H 0.0.0.0 &
NEXT_PID=$!
wait "$NEXT_PID"
