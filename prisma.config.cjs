const { spawn } = require('node:child_process')
const path = require('node:path')
require('dotenv').config()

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
