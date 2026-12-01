<p align="center">
  <img src="public/logo.png" alt="Path" width="240" />
</p>

# Path

Sistema operativo para el trabajo intelectual. Pipeline de tres sub-apps:

- **Ground** (Fase 1, ✅) — documentación Markdown/MDX jerárquica
- **Haze** (Fase 2, ✅) — captura rápida de ideas
- **Summit** (Fase 3, ✅) — tablero kanban para ejecución de tareas

**Flujo:** `Idea (Haze) → Documento (Ground) → Tareas (Summit)`. Ground primero porque es la base sobre la que aterrizan las ideas y de la que nacen las tareas.

Ver `docs/product/vision.md` para la visión completa del producto.

---

## Documentación

```
docs/
  product/
    vision.md        # Visión global del producto
    functional.md    # Comportamientos transversales
    technical.md     # Arquitectura cross-sub-app
    spec/            # Specs cross-sub-app (navigation, settings-i18n, design-system, mcp-server, …)
  definition-flow.md # Proceso canónico (entrada → spec → implementación → cierre)
  PLAN.md            # Registro de trabajo: specs activas + pendiente de especificar
  ideas.md           # Ideas sin evaluar; no se planifican
  ground/
    functional.md    # Alcance, flujos, casos del MVP
    technical.md     # Stack, modelo de datos, API, infra
    spec/            # Specs de capacidad (project-tree, mdx-editor, editor-persistence, doc-tasks, …)
  haze/
    functional.md
    technical.md
    spec/
  summit/
    functional.md
    technical.md
    spec/            # Specs de capacidad (board, card-detail, filtering)
```

## Flujo de definición

Cualquier funcionalidad nueva sigue `docs/definition-flow.md`. El estado de las specs vive en su frontmatter y `docs/PLAN.md` indexa las activas.

---

## Stack

- **Next.js 15** (App Router, React 18) + Tailwind CSS
- **PostgreSQL 16** via Docker Compose
- **Prisma 7** (ORM + migraciones, client en `src/generated/prisma`)
- **MDXEditor** (`@mdxeditor/editor`, editor Markdown/MDX)
- **TanStack Query v5** (cache + refetch)
- **dnd-kit** (drag-and-drop en Summit y árbol) + **Fuse.js** (búsqueda `⌘K`)
- **MCP SDK** (`@modelcontextprotocol/sdk`, servidor MCP en `/api/mcp`)
- **Playwright** (E2E, specs 1:1 con `docs/<sub-app>/spec/*.md`)

---

## Tres entornos, tres stacks

Path corre sobre **tres stacks Docker independientes** con bases de datos y puertos separados. El objetivo: **poder romper todo en dev sin tocar test ni prod**.

|  | Dev | Test | Prod |
|---|---|---|---|
| Compose file | `docker-compose.dev.yml` | `docker-compose.test.yml` | `docker-compose.prod.yml` |
| App | `node:22-alpine` + bind-mounts, hot reload | `ghcr.io/<user>/path:vX.Y.Z` (imagen congelada) | `ghcr.io/<user>/path:vX.Y.Z` (imagen congelada) |
| BD | `path-dev-db` (vol. `pgdata-dev`) | `path-test-db` (vol. `pgdata-test`) | `path-prod-db` (vol. `pgdata-prod`) |
| Puertos | app `:3000`, db `:5432`, adminer `:8080` | app `:3002`, db `:5434` | app `:${APP_PORT:-3001}`, db solo interna |
| Adminer | ✅ | ❌ | ❌ |
| Datos | Persisten; se borran solo con `down -v` | Persisten; se borran solo con `down -v` | Persisten; se borran solo con `down -v` |

### Primer arranque (dev local)

```bash
npm ci
docker compose -f docker-compose.dev.yml up -d
```

| URL | Qué es |
|---|---|
| http://localhost:3000 | App dev (hot reload) |
| http://localhost:8080 | Adminer (user/pw `path`/`path`, BD `path`) |
| `localhost:5432` | Postgres dev |

### Desarrollo

```bash
docker compose -f docker-compose.dev.yml up -d    # si está apagado
# editar en src/ → hot reload en :3000
```

### Tests E2E

```bash
npx playwright test
```

La suite corre en paralelo: `globalSetup` levanta automáticamente un contenedor Postgres efímero (`path-pw-db` en el puerto `5435`, salvo que `PW_BASE_DATABASE_URL` esté definida) y ejecuta un único `next build` compartido. Cada worker de Playwright obtiene su propia base de datos (`path_test_<workerIndex>`) y su propio servidor standalone (`node .next-test/standalone/server.js`) en el puerto `3100 + workerIndex`. Al finalizar, `globalTeardown` elimina el contenedor efímero. La BD dev no se toca — no hace falta apagar ni levantar el stack de desarrollo.

Variables de entorno opcionales:

| Variable | Descripción |
|----------|-------------|
| `PW_WORKERS` | Número de workers de Playwright (por defecto `4`). |
| `PW_SKIP_BUILD` | `1` para saltar el `next build` al iterar localmente con tests (requiere que `.next/` ya exista). |
| `PW_BASE_DATABASE_URL` | URL base de un Postgres existente para las BDs de worker (si se define, no se levanta el contenedor efímero). |

> Solo requiere tener Docker disponible (salvo que uses `PW_BASE_DATABASE_URL`).

---

## Versionado

Path usa una **única versión de app** (`package.json` + tag git `vX.Y.Z`), que produce una imagen Docker `ghcr.io/<user>/path:vX.Y.Z` (inmutable) + `:latest` (re-etiquetado al último release estable).

### Reglas de bump (semver)

| Cambio | Bump | Ejemplo |
|---|---|---|
| Corrección de bug en la app | `npm run bump-version -- --patch` | `v0.1.3 → v0.1.4` |
| Feature nueva | `npm run bump-version` (minor) | `v0.1.4 → v0.2.0` |
| Ruptura (esquema DB, API incompat, UI radical) | `npm run bump-version -- --major` | `v1.0.0 → v2.0.0` |
| Prerelease | `npm run bump-version -- --minor --pre=beta.1` | `v0.2.0-beta.1` |

### Flujo de release

```bash
# 1. En la rama de la PR, hacer el bump en package.json (sin tag):
npm version patch --no-git-tag-version   # o minor / major
git add package.json package-lock.json
git commit -m "chore(version): bump to v0.1.5"

# 2. Al hacer merge a main, GitHub Actions (main.yml → release.yml):
#    - ejecuta tsc --noEmit + npm run lint
#    - crea el tag v0.1.5 en main si no existe
#    - construye la imagen, la arranca contra Postgres efímero y verifica
#      GET /api/health (scripts/smoke.sh) — si falla, no se publica
#    - publica ghcr.io/<user>/path:v0.1.5 + :latest

# 3. Despliegue (manual, en el destino)
IMAGE_TAG=v0.1.5 GITHUB_USER=<user> \
  docker compose -f docker-compose.prod.yml up -d --force-recreate app
```

*(Alternativa manual: `npm run bump-version` crea el commit y el tag local de forma directa. Ten en cuenta que **también crea el tag local**: si lo usas dentro de una rama (fuera de `main`), añade `--dry-run` o borra el tag después con `git tag -d <tag>`, porque un tag `v*` en una rama dispararía la CI si se pusheara.)*

**El CI no hace deploy.** El build de imagen se dispara automáticamente en GitHub Actions al crear un tag `v*` (automáticamente desde `main.yml` vía `workflow_call` o al hacer push manual de un tag `v*`). El deploy es `docker compose up -d --force-recreate app` con la `IMAGE_TAG` que se quiera servir; `docker compose up` hace `pull` de la imagen si no existe localmente. No hay wrapper de deploy.

### Rollback

```bash
# Re-deploy con la versión anterior
IMAGE_TAG=v0.1.2 docker compose -f docker-compose.prod.yml up -d --force-recreate app
```

`git show v0.1.2` te da exactamente el código que produjo esa imagen. El volumen de datos no se toca.

---

## Despliegue en servidor propio

Para desplegar Path en un servidor remoto (test o prod), se necesita:

1. El compose file (`docker-compose.prod.yml` o `docker-compose.test.yml`) y un `.env` con `IMAGE_TAG`.
2. Acceso a `ghcr.io` con credenciales del usuario/owner del repo (`docker login ghcr.io`), **o** un paquete autocontenido de `scripts/export-app.sh` (ver *Datos → Export/Import app*) para `docker load` sin acceso al registry.

### `.env` mínimo

```env
# Imagen a desplegar (v<semver> o latest)
IMAGE_TAG=v0.2.0

# Usuario del repo privado (para resolver ghcr.io/<user>/path)
GITHUB_USER=<tu-usuario-github>

# Conexión BD (solo dev local; en test/prod el compose define DATABASE_URL)
DATABASE_URL=

# Opcional: puerto e IP de escucha en prod (por defecto 127.0.0.1:3001)
APP_PORT=3001
APP_BIND=127.0.0.1

# Opcional: password de Postgres en prod (por defecto: path)
POSTGRES_PASSWORD=

# Opcional: token Bearer para habilitar el servidor MCP (/api/mcp)
PATH_MCP_TOKEN=
```

### Levantar en el servidor

```bash
# Test (puertos 3002 / 5434)
docker compose -f docker-compose.test.yml up -d

# Prod (puerto APP_PORT o 3001 por defecto; BD solo interna)
docker compose -f docker-compose.prod.yml up -d
```

El container de la app ejecuta `prisma migrate deploy` en el arranque (entrypoint) antes de `node server.js` (servidor standalone de Next). Las migraciones se aplican sobre el volumen persistente; los datos no se pierden.

### Health-check

```bash
# Manual
curl -sf http://localhost:3002/api/health   # test
curl -sf http://localhost:3001/api/health   # prod

# Vía docker compose (el healthcheck está definido en el compose file)
docker compose -f docker-compose.prod.yml ps   # columna "Health" → "healthy"
```

### Servidor MCP (opcional)

Path expone un servidor MCP embebido en `/api/mcp` para que clientes externos (Claude Desktop, Cursor, etc.) lean y escriban Haze, Ground y Summit. Está **deshabilitado por defecto**: para activarlo define `PATH_MCP_TOKEN` con un token largo y aleatorio; sin token el endpoint responde `503`.

Ver [`docs/product/spec/mcp-server.md`](docs/product/spec/mcp-server.md) para el contrato completo (tools, autenticación, errores).

---

## Datos

### Backup / Restore (flujo preferido: export/import de la app)

La app expone un flujo de portabilidad de datos vía API:

```bash
# Backup → JSON versionado
npm run export-data -- data/exports/path-data.json   # GET /api/export

# Restore → merge idempotente
npm run import-data -- data/exports/path-data.json   # POST /api/import
```

El JSON incluye `schemaVersion` y el contenido completo (Haze, Ground, Summit, Tags). Es portable entre instancias.

### Backup puntual de la BD (pg_dump)

```bash
npm run backup -- prod    # data/path-prod-YYYY-MM-DD_HHMM.sql.gz
npm run backup -- dev     # data/path-dev-YYYY-MM-DD_HHMM.sql.gz
```

### Restore

```bash
# Reemplaza la BD prod con el backup indicado
gunzip -c data/path-prod-2026-10-27_1900.sql.gz \
  | docker compose -f docker-compose.prod.yml exec -T db \
    psql -U path -v ON_ERROR_STOP=1 path
```

**Antes de hacer restore**, haz otro backup de la BD actual: `npm run backup -- prod`.

### Mover datos (dev → prod)

```bash
npm run sync-data dev prod     # dumps dev, lo carga en prod (truncate + load)
npm run sync-data prod dev
```

### Exportar e importar la app con su contenido

Empaqueta imagen + BD para transporte offline (`scp`, `rsync` o USB):

```bash
# Origen (BD debe estar corriendo)
scripts/export-app.sh              # → data/exports/path-<version>.tar.gz

# Destino
scripts/import-app.sh data/exports/path-<version>.tar.gz --env=test
scripts/import-app.sh data/exports/path-<version>.tar.gz --env=prod
scripts/import-app.sh data/exports/path-<version>.tar.gz --env=prod --force  # con datos existentes
```

Ver `docs/product/technical.md` §5 y `docs/product/spec/app-migration.md`.

### Borrar datos

```bash
# Solo la BD (re-aplica migraciones al relevar)
docker compose -f docker-compose.dev.yml exec db \
  sh -c 'PGPASSWORD=path psql -U path -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"'

# Borrar el volumen completo — IRREVERSIBLE
npm run backup -- prod                # siempre antes
docker compose -f docker-compose.prod.yml down -v
```

---

## Comandos

| Comando | Qué hace |
|---|---|
| `docker compose -f docker-compose.dev.yml up -d` | Levanta stack dev (app + db + adminer) |
| `docker compose -f docker-compose.test.yml up -d` | Levanta stack test (app + db, puertos 3002/5434) |
| `docker compose -f docker-compose.prod.yml up -d` | Levanta stack prod (app + db, puerto `APP_PORT` o `3001`) |
| `docker compose -f <file> down` | Detiene (no borra datos) |
| `docker compose -f <file> down -v` | Detiene + **borra volúmenes** (cuidado) |
| `npm run dev` | Levanta `db` dev en Docker, aplica migraciones y corre `next dev` en local (`Ctrl+C` detiene todo) |
| `npm test` | Playwright E2E (contenedor Postgres efímero, no toca la BD dev) |
| `npm run lint` | Lint de código fuente (`next lint`) |
| `npm run bump-version` | Bump minor app → commit + tag `vX.Y.Z` |
| `npm run bump-version -- --patch` | Bump patch app |
| `npm run bump-version -- --major` | Bump major app |
| `npm run export-data -- <ruta>` | Exporta contenido completo a JSON versionado |
| `npm run import-data -- <ruta>` | Importa JSON versionado (merge idempotente) |
| `npm run backup -- <dev\|prod>` | Dump `.sql.gz` a `data/` |
| `npm run sync-data <src> <dst>` | Copia BD de un stack a otro |
| `scripts/export-app.sh` | Exporta app + BD a `data/exports/` |
| `scripts/import-app.sh <paquete> [--env] [--force]` | Importa paquete en otro entorno |

---

## Notas técnicas

- **Prisma 7**: la URL de conexión vive en `prisma.config.cjs`, no en `schema.prisma`. Hay un fallback para `prisma generate` en entornos sin base de datos (Docker build, CI).
- **`src/generated/prisma/`**: contiene el client generado por Prisma 7.
- **`Dockerfile`** multi-stage (`node:26-alpine`): builder (node_modules + prisma + next build standalone) → runtime (`.next/standalone` + CLI de Prisma en `/opt/prisma`, sin `node_modules` de la app). Entrypoint: `prisma migrate deploy && node server.js`.
- **`docker-compose.dev.yml`** usa `node:22-alpine` + bind-mounts directos (workaround de un bug de Docker Desktop 29.x en macOS con el Dockerfile multi-stage).
- **`.env`**: `IMAGE_TAG`, `GITHUB_USER`, `APP_PORT`, `APP_BIND`, `POSTGRES_PASSWORD`, `DATABASE_URL`, `PATH_MCP_TOKEN` (opcional). Ver `.env.example`.
- **`data/`**: backups `.sql.gz` y paquetes de export. Está en `.dockerignore` y `.gitignore`.
- **`main` solo se mueve vía merge de ramas.** No se hace push directo a `main`.
- **Tags inmutables**: `vX.Y.Z` nunca se borra ni se mueve.
- **`wip/*`**: tags de trabajo en curso; no son releases.
