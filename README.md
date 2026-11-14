# Path

Sistema operativo para el trabajo intelectual. Pipeline de tres sub-apps:

- **Ground** (Fase 1, ✅) — documentación Markdown jerárquica
- **Haze** (Fase 2, ⏳) — captura rápida de ideas
- **Summit** (Fase 3, ⏳) — ejecución de tareas

**Flujo:** `Idea (Haze) → Documento (Ground) → Tareas (Summit)`. Ground primero porque es la base sobre la que aterrizan las ideas y de la que nacen las tareas.

Ver `docs/product/vision.md` para la visión completa del producto.

---

## Documentación

```
docs/
  product/vision.md      # Visión global del producto
  ground/                # Fase 1: Documentación
    functional.md        # Alcance, flujos, casos del MVP
    technical.md         # Stack, modelo de datos, API, infra
    spec/doc-tree.md     # R#/X#/T# 1:1 con tests E2E
  haze/                  # Fase 2: Captura (pendiente de definir)
  summit/                # Fase 3: Ejecución (pendiente de definir)
```

## Flujo de definición

Cualquier funcionalidad nueva sigue `docs/definition-flow.md`. El estado de las specs vive en su frontmatter y `docs/PLAN.md` indexa las activas.

- `docs/definition-flow.md` — proceso canónico (entrada → definición → spec → implementación → verificación → cierre)
- `docs/PLAN.md` — registro de trabajo comprometido: specs activas (estado en el frontmatter) y pendiente de especificar
- `docs/ideas.md` — ideas sin evaluar; no son specs y no se planifican

## Stack

- **Next.js 15** (App Router) + Tailwind CSS
- **PostgreSQL 16** via Docker Compose
- **Prisma 7** (ORM + migraciones, client en `src/generated/prisma`)
- **CodeMirror 6** (editor Markdown) + marked + DOMPurify
- **TanStack Query v5** (cache + refetch)
- **Playwright** (E2E, specs 1:1 con `docs/ground/spec/doc-tree.md`)

---

## Dos stacks, dos mundos

Path corre sobre **dos stacks Docker independientes** con bases de datos y puertos separados. El objetivo: **poder romperlo todo en dev sin tocar prod**.

|  | Dev | Prod |
|---|---|---|
| Compose file | `docker-compose.dev.yml` | `docker-compose.prod.yml` |
| App | `node:22-alpine` + bind-mounts, hot reload | `path/ground:<tag>` (imagen congelada) |
| BD | `ground-dev-db` (vol. `pgdata-dev`) | `ground-prod-db` (vol. `pgdata-prod`) |
| Puertos | app `:3000`, db `:5432`, adminer `:8080` | app `:3001`, db `:5433` |
| Adminer | ✅ | ❌ |
| Datos | Se resetea por `npx playwright test` | Persisten siempre; se borran solo con `down -v` |

```
┌─────────────────────┐      ┌─────────────────────┐
│  DEV (rompible)     │      │  PROD (estable)     │
│  :3000  :5432       │      │  :3001  :5433       │
│  vol: pgdata-dev    │      │  vol: pgdata-prod   │
│  node:22-alpine +   │      │  path/ground:vX.Y.Z │
│  bind-mounts        │      │                     │
└─────────────────────┘      └─────────────────────┘
         │                              ▲
         │  npm run sync-data dev prod  │   (una vez, o cuando quieras)
         └──────────────────────────────┘
```

### Primer arranque

```bash
# 1. Dependencias locales (el dev-app monta node_modules desde el host)
npm ci

# 2. Levanta ambos stacks
docker compose -f docker-compose.dev.yml  up -d
docker compose -f docker-compose.prod.yml up -d
```

| URL | Qué es |
|---|---|
| http://localhost:3000 | App dev (hot reload) |
| http://localhost:3001 | App prod (imagen congelada) |
| http://localhost:8080 | Adminer (solo dev; user/pw `ground`/`ground`, BD `ground`) |
| `localhost:5432` / `:5433` | Postgres dev / prod |

### Desarrollo

```bash
docker compose -f docker-compose.dev.yml up -d    # si está apagado
# editar en src/ → hot reload en :3000
```

### "Romper todo" en dev

```bash
# Borrar la BD dev (vuelve a estado inicial)
docker compose -f docker-compose.dev.yml exec db \
  sh -c 'PGPASSWORD=ground psql -U ground -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public; GRANT ALL ON SCHEMA public TO ground;"'
docker compose -f docker-compose.dev.yml exec app \
  npx prisma migrate deploy

# Borrar el volumen dev completo (incluye migraciones aplicadas)
docker compose -f docker-compose.dev.yml down -v

# Relevar
docker compose -f docker-compose.dev.yml up -d
```

Nada de esto toca prod.

### Tests E2E

```bash
npx playwright test            # 28 specs, ~1 min
```

⚠️ **Los tests resetean la BD dev** (`prisma migrate reset --force` en `tests/global-setup.ts`). Si tienes datos de trabajo en dev, haz `npm run backup -- dev` antes.

---

## Versionado y releases

**Un release = 1 git tag = 1 imagen Docker.** El tag de imagen se deriva del `version` de `package.json`.

```
package.json  "version": "0.1.0"
        │
        │  npm run bump-version          (o -- --patch / -- --major)
        ▼
git tag  v0.1.0
        │
        │  npm run build-and-push
        ▼
Docker   path/ground:v0.1.0  +  path/ground:latest
        │
        │  npm run deploy-prod
        ▼
Prod     ground-prod-app  →  :3001
```

### Reglas de bump (semver)

| Cambio | Bump | Ejemplo |
|---|---|---|
| Corrección de bug | `--patch` | `0.1.0 → 0.1.1` |
| Feature nueva (Haze, Summit, editor, API…) | `--minor` (default) | `0.1.0 → 0.2.0` |
| Ruptura (esquema DB, API incompat, UI radical) | `--major` | `0.1.0 → 1.0.0` |

### Flujo de release (3 pasos)

```bash
# 1. Bump + commit + git tag (si el repo tiene remoto, push después)
npm run bump-version                # minor
# npm run bump-version -- --patch   # bugfix
# npm run bump-version -- --major   # ruptura

# 2. Build imagen (con tag + latest) y actualizar .env
npm run build-and-push

# 3. Desplegar prod con --force-recreate (no borra el volumen de datos)
npm run deploy-prod
```

### Qué NO se toca en un release

- **Volumen `pgdata-prod`** — los datos persisten siempre.
- **Stack dev** — sigue corriendo con su versión anterior (o la que quieras).
- **Tag `latest`** — se actualiza, pero el tag fijo (`v0.2.0`) queda en el registro local.

### Rollback

```bash
# Ver versiones disponibles
docker images path/ground

# Volver a la anterior (no pierde datos)
npm run deploy-prod v0.1.0
# o
IMAGE_TAG=v0.1.0 docker compose -f docker-compose.prod.yml up -d --force-recreate
```

`git show v0.1.0` te da exactamente el código que produjo esa imagen.

### Migraciones de BD

```bash
# Después de cambiar prisma/schema.prisma
npx prisma migrate dev --name <nombre>   # genera + aplica la migración en dev
```

Cuando haces release, el contenedor prod ejecuta `prisma migrate deploy` en el arranque — aplica las migraciones acumuladas sobre el volumen existente. **Siempre haz un `npm run backup -- prod` antes de un release que incluya migraciones.**

---

## Datos

### Backup

```bash
npm run backup -- prod        # data/ground-prod-YYYY-MM-DD_HHMM.sql.gz
npm run backup -- dev         # data/ground-dev-YYYY-MM-DD_HHMM.sql.gz
```

### Restore

```bash
# Reemplaza la BD prod con el backup indicado
gunzip -c data/ground-prod-2026-10-27_1900.sql.gz \
  | docker compose -f docker-compose.prod.yml exec -T db \
    psql -U ground -v ON_ERROR_STOP=1 ground
```

**Antes de hacer restore**, haz otro backup de la BD actual: `npm run backup -- prod`.

### Mover datos (dev → prod)

```bash
npm run sync-data dev prod     # copy: dumps dev, lo carga en prod (truncate + load)
# o inverso:
npm run sync-data prod dev
```

### Exportar e importar la app con su contenido

El flujo permite mover el sistema completo entre entornos. La implementación actual empaqueta la imagen y la BD para permitir transporte offline; el transporte del paquete es manual (`scp`, `rsync` o USB).

```bash
# Origen: exportar (BD prod debe estar corriendo)
scripts/export-app.sh              # → data/exports/ground-<version>.tar.gz

# Transporte: scp, rsync, USB

# Destino: importar (máquina con Docker + Docker Compose)
scripts/import-app.sh data/exports/ground-<version>.tar.gz --env=test
scripts/import-app.sh data/exports/ground-<version>.tar.gz --env=prod   # con BD vacía
scripts/import-app.sh data/exports/ground-<version>.tar.gz --env=prod --force  # con datos existentes
```

Ver `docs/product/technical.md` §5 para la definición técnica y `docs/product/spec/app-migration.md` para la spec de aceptación.

### Borrar datos

```bash
# Solo la BD dev (re-aplica migraciones)
docker compose -f docker-compose.dev.yml exec db \
  sh -c 'PGPASSWORD=ground psql -U ground -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"'

# Borrar el volumen completo (dev o prod) — IRREVERSIBLE
npm run backup -- prod                # siempre antes
docker compose -f docker-compose.prod.yml down -v
```

---

## Comandos

| Comando | Qué hace |
|---|---|
| `docker compose -f docker-compose.dev.yml  up -d` | Levanta stack dev (app + db + adminer) |
| `docker compose -f docker-compose.prod.yml up -d` | Levanta stack prod (app + db) |
| `docker compose -f docker-compose.dev.yml  down` | Detiene dev (no borra datos) |
| `docker compose -f docker-compose.prod.yml down` | Detiene prod (no borra datos) |
| `npm run dev` | Next.js dev sin Docker (requiere `docker compose -f dev up -d db`) |
| `npm run test` | Playwright E2E (resetea la BD dev antes) |
| `npm run bump-version [-- --patch\|--major]` | Bump `package.json` + commit + git tag |
| `npm run build-and-push` | Build imagen `path/ground:vX.Y.Z` + `:latest`, actualiza `.env` |
| `npm run deploy-prod [tag]` | Deploy/recarga prod (default: `IMAGE_TAG` de `.env`) |
| `npm run backup -- <dev\|prod>` | Dump `.sql.gz` a `data/` |
| `npm run sync-data <src> <dst>` | Copia BD de un stack a otro |
| `scripts/export-app.sh` | Exporta app + BD a `data/exports/ground-<version>.tar.gz` |
| `scripts/import-app.sh <paquete> [--env] [--force]` | Importa paquete en otro entorno |

---

## Notas

- **Prisma 7**: la URL de conexión vive en `prisma.config.cjs`, no en `schema.prisma`. Hay un fallback para `prisma generate` en entornos sin base de datos (Docker build, CI).
- **`src/generated/prisma/`** contiene el client generado por Prisma 7 (dentro del bind-mount).
- **`Dockerfile`** multi-stage: builder (node_modules + prisma + next build) → runtime (solo `.next` + `node_modules`). CMD: `prisma migrate deploy && next start`.
- **Workaround bind-mount**: el dev-app usa `node:22-alpine` + bind-mounts directos (workaround de un bug de Docker Desktop 29.x en macOS con el Dockerfile multi-stage).
- **`.env`**: `IMAGE_TAG=latest` por defecto. `build-and-push` lo actualiza al tag de cada release.
- **`data/`**: backups `.sql.gz`. Está en `.dockerignore`.
