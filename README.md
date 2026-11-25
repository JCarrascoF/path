# Path

Sistema operativo para el trabajo intelectual. Pipeline de tres sub-apps:

- **Ground** (Fase 1, ✅) — documentación Markdown jerárquica
- **Haze** (Fase 2, ✅) — captura rápida de ideas
- **Summit** (Fase 3, ⏳) — ejecución de tareas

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
    spec/            # Specs cross-sub-app (navigation, app-migration, release-pipeline)
  definition-flow.md # Proceso canónico (entrada → spec → implementación → cierre)
  PLAN.md            # Registro de trabajo: specs activas + pendiente de especificar
  ideas.md           # Ideas sin evaluar; no se planifican
  ground/
    functional.md    # Alcance, flujos, casos del MVP
    technical.md     # Stack, modelo de datos, API, infra
    spec/            # Specs de capacidad (project-tree, mdx-editor, editor-persistence, …)
  haze/
    functional.md
    technical.md
    spec/
  summit/            # Fase 3: pendiente de definir
```

## Flujo de definición

Cualquier funcionalidad nueva sigue `docs/definition-flow.md`. El estado de las specs vive en su frontmatter y `docs/PLAN.md` indexa las activas.

---

## Stack

- **Next.js 15** (App Router) + Tailwind CSS
- **PostgreSQL 16** via Docker Compose
- **Prisma 7** (ORM + migraciones, client en `src/generated/prisma`)
- **CodeMirror 6** (editor Markdown) + marked + DOMPurify
- **TanStack Query v5** (cache + refetch)
- **Playwright** (E2E, specs 1:1 con `docs/<sub-app>/spec/*.md`)

---

## Tres entornos, tres stacks

Path corre sobre **tres stacks Docker independientes** con bases de datos y puertos separados. El objetivo: **poder romper todo en dev sin tocar test ni prod**.

|  | Dev | Test | Prod |
|---|---|---|---|
| Compose file | `docker-compose.dev.yml` | `docker-compose.test.yml` | `docker-compose.prod.yml` |
| App | `node:22-alpine` + bind-mounts, hot reload | `ghcr.io/<user>/path:vX.Y.Z` (imagen congelada) | `ghcr.io/<user>/path:vX.Y.Z` (imagen congelada) |
| BD | `path-dev-db` (vol. `pgdata-dev`) | `path-test-db` (vol. `pgdata-test`) | `path-prod-db` (vol. `pgdata-prod`) |
| Puertos | app `:3000`, db `:5432`, adminer `:8080` | app `:3002`, db `:5434` | app `:3001`, db `:5433` |
| Adminer | ✅ | ❌ | ❌ |
| Datos | Se resetea por `npx playwright test` | Persisten; se borran solo con `down -v` | Persisten; se borran solo con `down -v` |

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

La suite corre en paralelo: cada worker de Playwright obtiene su propia base de datos (`ground_test_<workerIndex>`) y su propio servidor `next start` en el puerto `3100 + workerIndex`, tras un único `next build` compartido en `globalSetup`. La BD dev no se toca — no hace falta apagar el contenedor de desarrollo.

Variables de entorno opcionales:

| Variable | Descripción |
|----------|-------------|
| `PW_WORKERS` | Número de workers de Playwright (por defecto `4`). |
| `PW_SKIP_BUILD` | `1` para saltar el `next build` al iterar localmente con tests (requiere que `.next/` ya exista). |
| `PW_BASE_DATABASE_URL` | URL base del Postgres para las BDs de worker (por defecto `localhost:5432`, como `DATABASE_URL`). |

⚠️ El único requisito es que la BD del stack dev esté levantada (`docker compose -f docker-compose.dev.yml up -d db`); los tests crean y migran sus propias BDs aisladas.

---

## Versionado

### Dos niveles de tag

Path usa **dos niveles de versionamiento** independientes:

**App (release completa):** `vX.Y.Z` — una git tag `vX.Y.Z` produce una imagen Docker `ghcr.io/<user>/path:vX.Y.Z` (inmutable) + `:latest` (re-etiquetado al último release estable). Es el artefacto desplegable.

**Sub-app (ground / haze / summit):** `<sub>/vX.Y.Z` — taggit anclada al mismo commit que una release de app. No produce imagen Docker ni release de GitHub; es un marcador de la versión de la sub-app incluida en esa release. La versión vive en `src/app/<sub>/version.json`.

```
main ──────────────────────────────────────────────────────────
│
├─ v0.1.2  (app release → imagen ghcr.io/.../path:v0.1.2)
│    ├─ ground/v0.1.0   (mismo commit: ground 0.1.0)
│    └─ haze/v0.1.0     (mismo commit: haze 0.1.0)
│
└─ v0.2.0  (app release → imagen ghcr.io/.../path:v0.2.0)
     ├─ ground/v0.1.0   (sin cambio)
     ├─ haze/v0.2.0     (haze bump → 0.2.0)
     └─ summit/v0.1.0   (primera release de summit)
```

### Reglas de bump (semver)

| Cambio | Bump | Ejemplo |
|---|---|---|
| Corrección de bug en la app | `npm run bump-version -- --patch` | `v0.1.2 → v0.1.3` |
| Feature nueva (app o sub-app) | `npm run bump-version` (minor) | `v0.1.3 → v0.2.0` |
| Ruptura (esquema DB, API incompat, UI radical) | `npm run bump-version -- --major` | `v1.0.0 → v2.0.0` |
| Bump de sub-app | `npm run bump-version -- --app=haze --minor` | `haze 0.1.0 → 0.2.0` |
| Prerelease de sub-app | `npm run bump-version -- --app=haze --minor --pre=beta` | `haze/v0.2.0-beta.1` |

### Flujo de release

```bash
# 1. Bump de sub-app (si aplica) — sin imagen, solo tag git
npm run bump-version -- --app=haze --minor
git push && git push origin haze/v0.2.0

# 2. Bump de app — commit + tag; dispara GitHub Actions (release.yml)
npm run bump-version              # minor (default)
# npm run bump-version -- --patch  # bugfix
git push && git push origin v0.2.0

# 3. (GitHub Actions) build + push de ghcr.io/<user>/path:v0.2.0 + :latest
#    → verificar en Actions antes de desplegar

# 4. Despliegue (manual, en el destino)
IMAGE_TAG=v0.2.0 GITHUB_USER=<user> \
  docker compose -f docker-compose.prod.yml up -d --force-recreate app
```

**El CI no hace deploy.** El build de imagen se dispara automáticamente en GitHub Actions al push de `v*` (ver `.github/workflows/release.yml`). El deploy es `docker compose up -d --force-recreate app` con la `IMAGE_TAG` que se quiera servir; `docker compose up` hace `pull` de la imagen si no existe localmente. No hay wrapper de deploy.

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
# Imagen a desplegar (formato: v<semver>, igual que la tag git)
IMAGE_TAG=v0.1.2

# Versiones de sub-app fijas en este release (metadata de auditoría;
# visibles en el container vía `docker inspect`)
GROUND_VERSION=0.1.0
HAZE_VERSION=0.1.0

# Usuario del repo privado (para resolver ghcr.io/<user>/path)
GITHUB_USER=JCarrascoF

# Conexión BD (solo dev local; en test/prod el compose define DATABASE_URL)
DATABASE_URL=
```

### Levantar en el servidor

```bash
# Test (puertos 3002 / 5434)
docker compose -f docker-compose.test.yml up -d

# Prod (puertos 3001 / 5433)
docker compose -f docker-compose.prod.yml up -d
```

El container de la app ejecuta `prisma migrate deploy` en el arranque (entrypoint) antes de `next start`. Las migraciones se aplican sobre el volumen persistente; los datos no se pierden.

### Health-check

```bash
# Manual
curl -sf http://localhost:3002/api/health   # test
curl -sf http://localhost:3001/api/health   # prod

# Vía docker compose (el healthcheck está definido en el compose file)
docker compose -f docker-compose.prod.yml ps   # columna "Health" → "healthy"
```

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
| `docker compose -f docker-compose.prod.yml up -d` | Levanta stack prod (app + db, puertos 3001/5433) |
| `docker compose -f <file> down` | Detiene (no borra datos) |
| `docker compose -f <file> down -v` | Detiene + **borra volúmenes** (cuidado) |
| `npm run dev` | Next.js dev sin Docker (requiere db dev levantada) |
| `npm test` | Playwright E2E (resetea la BD dev antes) |
| `npm run bump-version` | Bump minor app → commit + tag `vX.Y.Z` |
| `npm run bump-version -- --patch` | Bump patch app |
| `npm run bump-version -- --major` | Bump major app |
| `npm run bump-version -- --app=haze --minor` | Bump minor sub-app → tag `haze/vX.Y.Z` |
| `npm run backup -- <dev\|prod>` | Dump `.sql.gz` a `data/` |
| `npm run sync-data <src> <dst>` | Copia BD de un stack a otro |
| `scripts/export-app.sh` | Exporta app + BD a `data/exports/` |
| `scripts/import-app.sh <paquete> [--env] [--force]` | Importa paquete en otro entorno |

---

## Notas técnicas

- **Prisma 7**: la URL de conexión vive en `prisma.config.cjs`, no en `schema.prisma`. Hay un fallback para `prisma generate` en entornos sin base de datos (Docker build, CI).
- **`src/generated/prisma/`**: contiene el client generado por Prisma 7.
- **`Dockerfile`** multi-stage: builder (node_modules + prisma + next build) → runtime (`.next` + `node_modules`). Entrypoint: `prisma migrate deploy && next start`.
- **`docker-compose.dev.yml`** usa `node:22-alpine` + bind-mounts directos (workaround de un bug de Docker Desktop 29.x en macOS con el Dockerfile multi-stage).
- **`.env`**: `IMAGE_TAG`, `GITHUB_USER`, `GROUND_VERSION`, `HAZE_VERSION`, `DATABASE_URL`. Ver `.env.example`.
- **`data/`**: backups `.sql.gz` y paquetes de export. Está en `.dockerignore` y `.gitignore`.
- **`main` solo se mueve vía merge de ramas.** No se hace push directo a `main`.
- **Tags inmutables**: `vX.Y.Z` y `<sub>/vX.Y.Z` nunca se borran ni se mueven.
- **`wip/*`**: tags de trabajo en curso; no son releases.
