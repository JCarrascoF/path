#!/usr/bin/env bash
# Export all Path data (Haze, Ground, Summit, Tags) as versioned JSON.
# Usage:
#   scripts/export-data.sh [output.json] [--url=http://localhost:3000]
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
  OUT="data/exports/path-data-${TS}.json"
fi

mkdir -p "$(dirname "$OUT")"

echo "Exporting data from ${BASE_URL}/api/export -> ${OUT}"
curl -fsS "${BASE_URL}/api/export" -o "$OUT"

SIZE=$(du -h "$OUT" | cut -f1)
echo "Done (${SIZE}): ${OUT}"
