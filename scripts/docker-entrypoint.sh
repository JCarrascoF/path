#!/bin/sh
# docker-entrypoint.sh
#
# Ejecuta prisma migrate deploy antes de next start.
# El migrado se corre en el entrypoint del container, no en el CMD del compose:
# el compose solo levanta el container (R6, §R12).
set -e

echo "→ prisma migrate deploy ..."
if [ -x /opt/prisma/node_modules/.bin/prisma ]; then
  /opt/prisma/node_modules/.bin/prisma migrate deploy
else
  npx prisma migrate deploy
fi

echo "→ starting server ..."
if [ -f ./server.js ]; then
  exec node server.js
else
  exec npx next start -H 0.0.0.0 -p 3000
fi
