#!/usr/bin/env bash
# Export all Path data (Haze, Ground, Summit, Tags, Attachments) as versioned ZIP (or JSON with --format=json).
# Usage:
#   scripts/export-data.sh [output.zip] [--url=http://localhost:3000]
set -euo pipefail

BASE_URL="${PATH_URL:-http://localhost:3000}"
OUT=""

for arg in "$@"; do
  case "$arg" in
    --url=*)
      BASE_URL="${arg#--url=}"
      ;;
    *)
      if [[ -z "$OUT" ]]; then
        OUT="$arg"
      fi
      ;;
  esac
done

if [[ -z "$OUT" ]]; then
  TS=$(date +%Y-%m-%d_%H%M)
  OUT="data/exports/path-data-${TS}.zip"
fi

mkdir -p "$(dirname "$OUT")"

ENDPOINT="${BASE_URL}/api/export"
if [[ "$OUT" == *.json ]]; then
  ENDPOINT="${ENDPOINT}?format=json"
fi

echo "Exporting data from ${ENDPOINT} -> ${OUT}"
curl -fsS "${ENDPOINT}" -o "$OUT"

SIZE=$(du -h "$OUT" | cut -f1)
echo "Done (${SIZE}): ${OUT}"
