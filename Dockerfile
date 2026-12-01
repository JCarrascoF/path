FROM node:26-alpine AS builder
WORKDIR /app
RUN apk add --no-cache git

# Dependencies
COPY package.json package-lock.json ./
RUN npm ci

# Prisma schema + migrations (migrations bajo versionamiento: R17)
COPY prisma ./prisma
COPY prisma.config.cjs ./

# Generate Prisma client (no DATABASE_URL needed — fallback en prisma.config.cjs)
RUN npx prisma generate

# App sources + Next build
COPY next.config.mjs tsconfig.json tailwind.config.ts postcss.config.mjs ./
COPY src ./src
COPY public ./public
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# Minimal Prisma CLI + dotenv for `prisma migrate deploy` in the standalone runtime
RUN mkdir -p /opt/prisma && npm install --prefix /opt/prisma --no-save prisma@7.10.1 dotenv
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma

# --- Runtime ---
FROM node:26-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
ENV PORT=3000

COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public      ./public
COPY --from=builder /app/prisma      ./prisma
COPY --from=builder /app/prisma.config.cjs ./prisma.config.cjs
COPY --from=builder /opt/prisma      /opt/prisma
COPY scripts/docker-entrypoint.sh ./docker-entrypoint.sh
RUN chmod +x ./docker-entrypoint.sh

EXPOSE 3000
# Entrypoint: prisma migrate deploy (idempotente) + node server.js (R6)
ENTRYPOINT ["./docker-entrypoint.sh"]
