#!/usr/bin/env bash
# rollback.sh [version] [--env=test|prod]
#
# Rollback = deploy.sh con confirmación explícita.
# Muestra la versión a desplegar y pide confirmación antes de continuar.
#
# Uso:
#   scripts/rollback.sh v0.1.0              # test
#   scripts/rollback.sh v0.1.0 --env=prod
set -euo pipefail

ARGS=("$@")

echo "→ ROLLBACK: se va a desplegar ${ARGS[*]:-<versión actual>} con deploy.sh"
echo "→ Asegúrate de que es la versión anterior que quieres servir."
read -r -p "¿Continuar? [y/N] " ANSWER
case "$ANSWER" in
  y|Y|yes|YES) ;;
  *) echo "Cancelado."; exit 1 ;;
esac

bash "$(cd "$(dirname "$0")" && pwd)/deploy.sh" "${ARGS[@]}"
