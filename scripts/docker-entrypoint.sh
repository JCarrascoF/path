#!/bin/sh
# docker-entrypoint.sh
#
# Ejecuta prisma migrate deploy antes de arrancar el servidor standalone.
# El migrado se corre en el entrypoint del container, no en el CMD del compose:
# el compose solo levanta el container (R6, §R12).
set -e

echo "→ prisma migrate deploy ..."
/opt/prisma/node_modules/.bin/prisma migrate deploy

echo "→ starting server ..."
exec node server.js
