# Operativa de Path

Guía operativa para correr, desplegar, respaldar y mantener Path en producción o en servidor propio. Para la presentación del producto ver el [README](../README.md).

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
| Corrección de bug en la app | `npm version patch --no-git-tag-version` | `v0.1.3 → v0.1.4` |
| Feature nueva | `npm version minor --no-git-tag-version` | `v0.1.4 → v0.2.0` |
| Ruptura (esquema DB, API incompat, UI radical) | `npm version major --no-git-tag-version` | `v1.0.0 → v2.0.0` |
| Prerelease | `npm version prerelease --preid=beta --no-git-tag-version` | `v0.2.0-beta.0` |

### Flujo de release

```bash
# 1. Desde main actualizado, crear rama dedicada de release:
git checkout -b chore/release-v0.1.5

# 2. Aplicar bump en package.json (sin tag) y validar:
npm version patch --no-git-tag-version   # o minor / major
npx tsc --noEmit && npm run lint
git add package.json package-lock.json
git commit -m "chore(version): bump to v0.1.5"

# 3. Abrir PR a main. Al hacer merge a main, GitHub Actions (main.yml → release.yml):
#    - ejecuta tsc --noEmit + npm run lint
#    - crea el tag v0.1.5 en main si no existe
#    - construye la imagen, la arranca contra Postgres efímero y verifica
#      GET /api/health (scripts/smoke.sh) — si falla, no se publica
#    - publica ghcr.io/<user>/path:v0.1.5 + :latest
#    - crea el GitHub Release del tag (notas autogeneradas; --prerelease
#      si el tag contiene `-`)

# 4. Despliegue (manual, en el destino)
IMAGE_TAG=v0.1.5 \
  docker compose -f docker-compose.prod.yml up -d --force-recreate app
```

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

Ver [`docs/product/spec/mcp-server.md`](product/spec/mcp-server.md) para el contrato completo (tools, autenticación, errores).

---

## IA local (`path_ia`)

Path incluye un sistema opcional de auto-etiquetado, sugerencia de color y auditoría de catálogo **100 % local** (sin APIs externas), gobernado por [`docs/haze/spec/auto-tagging.md`](haze/spec/auto-tagging.md) y [`docs/haze/spec/ai-models.md`](haze/spec/ai-models.md).

### Arquitectura (Router Mode con `llama.cpp`)

Los compose de **dev** (`docker-compose.dev.yml`) y **prod** (`docker-compose.prod.yml`) definen el servicio **`ai`** bajo el perfil opcional `ai` y montan `${MODELS_DIR:-./data/models}` en `/models` tanto en `app`/`dev-app` (`PATH_MODELS_DIR=/models`) como en `ai`:

- **`app` / `dev-app`:** gestiona la inspección de repositorios de Hugging Face, descarga atómica en segundo plano de `.gguf` hacia `PATH_MODELS_DIR` y borrado/asignación desde **Ajustes → IA** (sin descarga automática al arranque). Si el repo es privado o gated, admite `HF_TOKEN` (`PATH_HF_TOKEN`).
- **`ai`** (`ghcr.io/ggml-org/llama.cpp:server`): corre en **Router Mode** (`LLAMA_ARG_MODELS_DIR=/models`, `LLAMA_ARG_MODELS_MAX=1`) cargando como máximo **1 modelo en RAM a la vez** por LRU y sirviendo tanto `/v1/chat/completions` como `/v1/systemone` en el puerto interno `:8080` (en dev también expuesto en `127.0.0.1:18080`).

Si `COMPOSE_PROFILES` no incluye `ai` (valor por defecto vacío) y no se definen URLs externas (`PATH_JEV_URL` / `PATH_LLM_URL`), Path desactiva `path_ia` silenciosamente sin levantar contenedores extra ni mostrar controles de IA en la UI.

### Modos de ejecución: LLM unificado vs. Jev activable

1. **Modo LLM unificado (recomendado / por defecto al activar `ai`):**
   - Descarga un modelo GGUF multilingüe ES/EN desde **Ajustes → IA** y asígnalo como modelo LLM (o deja `PATH_JEV_MODEL` vacío y configura `PATH_LLM_MODEL`).
   - Al compartir `PATH_JEV_URL` y `PATH_LLM_URL` el mismo sidecar `http://ai:8080` sin modelo Jev configurado, Path desactiva automáticamente la etapa Jev para no hacer *swapping* de modelos ni llamar a `/v1/systemone` contra el LLM.
   - Una sola llamada con gramática JSON estricta selecciona tags existentes y/o propone hasta 2 tags nuevos (`isAutoGenerated = true`) con color `#RRGGBB`.

2. **Modo Jev activable (etapa 1 discriminativa + escalado LLM):**
   - Descarga y asigna un modelo Jev multilingüe ES/EN en **Ajustes → IA** (o define `PATH_JEV_MODEL` además de `PATH_LLM_MODEL`, o apunta `PATH_JEV_URL` a un sidecar dedicado).
   - **Etapa 1 (Jev):** evalúa los tags existentes del catálogo vía `PATH_JEV_PROTOCOL` (`systemone` por defecto en `/v1/systemone`, o `chat` en `/v1/chat/completions`). Los tags con probabilidad `>= PATH_AUTOTAG_THRESHOLD_AUTO` (`0.75`) se aplican automáticamente.
   - **Red de seguridad:** si Jev no supera el umbral o devuelve saturación anómala (`>= 5` positivos o `> 50%` de `>= 6` candidatos), Path descarta esa tanda y escala a la **Etapa 2 (LLM)**.

### Activar `path_ia` en dev o prod

En `.env`:

```env
COMPOSE_PROFILES=ai
MODELS_DIR=./data/models
LLAMA_THREADS=4
```

Y levantar el stack normalmente:

```bash
# Dev (expone además el sidecar en 127.0.0.1:18080 para npm run dev local)
docker compose -f docker-compose.dev.yml up -d

# Prod
docker compose -f docker-compose.prod.yml up -d
```

> En desarrollo local fuera de contenedor (`npm run dev`), `scripts/dev.sh` resuelve los sidecars automáticamente si el perfil `ai` está activo (`http://localhost:18080`).

### Variables de entorno de `path_ia`

| Variable | Default | Descripción |
|---|---|---|
| `COMPOSE_PROFILES` | `""` | Incluir `ai` para levantar el sidecar `ai`. |
| `MODELS_DIR` | `./data/models` | Carpeta local de modelos `.gguf` compartida con `/models`. |
| `HF_TOKEN` | `""` | Token opcional de Hugging Face (`PATH_HF_TOKEN`) para repos privados/gated. |
| `LLAMA_THREADS` | `4` | Hilos CPU para `llama.cpp`. |
| `AI_CTX_SIZE` | `8192` | Tamaño de contexto del servidor `ai`. |
| `LLAMA_SERVER_IMAGE` | `ghcr.io/ggml-org/llama.cpp:server` | Imagen del sidecar `ai`. |
| `PATH_JEV_URL` / `PATH_LLM_URL` | `http://ai:8080` | Overrides si usas sidecars externos al compose. |
| `PATH_JEV_MODEL` / `PATH_LLM_MODEL` | *(derivado del `*_HF_REPO`)* | Override explícito del nombre de modelo enviado a `/v1/*`. |
| `PATH_JEV_PROTOCOL` | `systemone` | Protocolo del decisor Jev: `systemone` o `chat`. |
| `PATH_JEV_API_KEY` / `PATH_LLM_API_KEY` | `""` | Token Bearer opcional enviado a los sidecars Jev/LLM cuando requieren autenticación. |
| `PATH_AUTOTAG_THRESHOLD_AUTO` | `0.75` | Umbral de probabilidad para auto-asignar tag en Jev. |
| `PATH_AUTOTAG_THRESHOLD_SUGGEST` | `0.45` | Umbral informativo de sugerencia en trazas de Jev. |
| `PATH_AUTOTAG_MAX_TAGS` | `3` | Máximo de tags auto-asignados por haze. |
| `PATH_AUTOTAG_REVIEW_INTERVAL_MIN` | `0` | Intervalo en minutos del revisor periódico (`0` = desactivado). |
| `PATH_AI_TIMEOUT_MS` | `180000` | Timeout en ms de las peticiones HTTP a los sidecars Jev/LLM (se ajusta al rango 5000–600000). |
| `PATH_AI_DEBUG` | *(desactivado)* | Opt-in de diagnóstico (`1`, `true` o `yes`): emite por stdout líneas JSON estructuradas `[path_ia]` con las peticiones/respuestas crudas de los sidecars Jev/LLM (incluyen el contenido de los hazes; nunca las API keys). Desactivado por defecto. |

### Arranque en prod con backlog sin tags y tuning en vivo

- **Sin carga en el arranque:** Path **no** lanza auto-etiquetado al arrancar el servidor ni al abrir `/haze`. El scheduler periódico también está apagado por defecto (`PATH_AUTOTAG_REVIEW_INTERVAL_MIN=0`).
- **Backfill seguro en cola (`concurrency = 1`):** desde **Gestionar tags → Revisar / Re-etiquetar sin tags** (`POST /api/auto-tag/review` con `includeUntagged: true, asyncHazeQueue: true`), todas las cards sin tags se encolan en memoria y se procesan **secuencialmente de una en una** sin saturar la CPU ni el sidecar `ai`.
- **Recomendación para lotes grandes:** antes de lanzar el backfill sobre muchas notas sin tags, crea o asigna 8–15 tags troncales manualmente; así el LLM reutilizará tu taxonomía desde la primera card y generará menos sinónimos que luego unificar en la bandeja de propuestas.
- **Tuning en caliente e inspector:** activando el botón de logs IA en **Ajustes → IA** (`inspectorEnabled`), Haze Overview muestra un botón toggle junto a `Reordenar` (panel cerrado por defecto en cada carga) que abre el inspector en vivo conectado por SSE (`/api/auto-tag/stream`) con las últimas ejecuciones, scores del decisor y salida del LLM sin reiniciar la app. La variable `PATH_AI_INSPECTOR` se eliminó: el inspector se controla solo desde Ajustes → IA (`inspectorEnabled`, desactivado por defecto).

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
- **`.env`**: `IMAGE_TAG`, `APP_PORT`, `APP_BIND`, `POSTGRES_PASSWORD`, `DATABASE_URL`, `PATH_MCP_TOKEN` (opcional). Ver `.env.example`.
- **`data/`**: backups `.sql.gz` y paquetes de export. Está en `.dockerignore` y `.gitignore`.
- **`main` solo se mueve vía merge de ramas.** No se hace push directo a `main`.
- **Tags inmutables**: `vX.Y.Z` nunca se borra ni se mueve.
- **`wip/*`**: tags de trabajo en curso; no son releases.
