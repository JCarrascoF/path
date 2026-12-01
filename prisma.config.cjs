const { spawn } = require('node:child_process')
const path = require('node:path')
// Native .env loader (Node >= 20.6): avoids an undeclared dotenv dependency in the prod runtime.
// In prod, DATABASE_URL is injected by docker-compose; .env does not exist -> catch is expected.
try {
  process.loadEnvFile()
} catch {}

const schema = path.resolve(__dirname, 'prisma', 'schema.prisma')

// Fallback para `prisma generate` en entornos donde no hay base de datos
// (docker build, CI, etc.). Runtime usa el value real de .env / entorno.
const url = process.env.DATABASE_URL
  || 'postgresql://localhost:5432/placeholder?schema=public'

module.exports = {
  schema,
  datasource: {
    url,
  },
}
