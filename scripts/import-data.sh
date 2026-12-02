#!/usr/bin/env bash
# Import Path ZIP or JSON data in merge mode via /api/import.
# Usage:
#   scripts/import-data.sh <file.zip|file.json> [--url=http://localhost:3000]
set -euo pipefail

BASE_URL="${PATH_URL:-http://localhost:3000}"
FILE=""

for arg in "$@"; do
  case "$arg" in
    --url=*)
      BASE_URL="${arg#--url=}"
      ;;
    *)
      if [[ -z "$FILE" ]]; then
        FILE="$arg"
      fi
      ;;
  esac
done

if [[ -z "$FILE" || ! -f "$FILE" ]]; then
  echo "Usage: $0 <file.zip|file.json> [--url=http://localhost:3000]" >&2
  exit 1
fi

CONTENT_TYPE="application/json"
if [[ "$FILE" == *.zip ]]; then
  CONTENT_TYPE="application/zip"
elif command -v node >/dev/null 2>&1; then
  node -e '
    const fs = require("fs");
    let parsed;
    try {
      parsed = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    } catch {
      console.error("Invalid JSON payload in " + process.argv[1]);
      process.exit(1);
    }
    if (!parsed || typeof parsed !== "object" || (parsed.schemaVersion !== 1 && parsed.schemaVersion !== 2) || !parsed.data || typeof parsed.data !== "object") {
      console.error("Invalid import payload: schemaVersion must be 1 or 2 and data must be an object");
      process.exit(1);
    }
  ' "$FILE"
fi

echo "Importing data from ${FILE} -> ${BASE_URL}/api/import"
RESP=$(curl -sS -w "\n%{http_code}" -X POST \
  -H "Content-Type: ${CONTENT_TYPE}" \
  --data-binary "@${FILE}" \
  "${BASE_URL}/api/import")

HTTP_CODE=$(printf "%s" "$RESP" | tail -n1)
BODY=$(printf "%s" "$RESP" | sed '$d')

if [[ "$HTTP_CODE" -ne 200 ]]; then
  ERR_MSG="$BODY"
  if command -v node >/dev/null 2>&1; then
    PARSED_ERR=$(node -e 'try{const d=JSON.parse(process.argv[1]);if(d&&typeof d.error==="string")console.log(d.error);}catch{}' "$BODY" 2>/dev/null || true)
    if [[ -n "$PARSED_ERR" ]]; then
      ERR_MSG="$PARSED_ERR"
    fi
  fi
  echo "Import failed (HTTP ${HTTP_CODE}): ${ERR_MSG}" >&2
  exit 1
fi

echo "Import complete: ${BODY}"
