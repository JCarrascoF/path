FROM node:20-alpine AS builder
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
COPY next.config.mjs tsconfig.json next-env.d.ts tailwind.config.ts postcss.config.mjs ./
COPY public ./public
COPY src ./src
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# --- Runtime ---
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next        ./.next
COPY --from=builder /app/public      ./public
COPY --from=builder /app/prisma      ./prisma
COPY --from=builder /app/prisma.config.cjs ./prisma.config.cjs
COPY --from=builder /app/next.config.mjs   ./next.config.mjs
COPY --from=builder /app/package.json      ./package.json
COPY --from=builder /app/scripts/docker-entrypoint.sh ./docker-entrypoint.sh
RUN chmod +x ./docker-entrypoint.sh

EXPOSE 3000
# Entrypoint: prisma migrate deploy (idempotente) + next start (R6)
ENTRYPOINT ["./docker-entrypoint.sh"]
