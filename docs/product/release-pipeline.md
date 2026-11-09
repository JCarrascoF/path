# Path — Pipeline de Release & Deployment

**Versión:** 1.0
**Objetivo:** Definir el "cómo" del ciclo de vida de una release: desde un tag git hasta un despliegue reproducible en cualquier máquina con Docker. Este documento es canónico para el pipeline de release.

**Alcance:** aplica a todo el repo (Ground hoy; Haze y Summit cuando lleguen). Es cross-sub-app: no vive en `docs/ground/` porque no le pertenece a una sub-app.

## 1. Modelo de versiones

### 1.1 Fuente de verdad

| Artefacto | Origen | Regla |
|---|---|---|
| Versión semver | `package.json.version` | Actualizada solo por `bump-version.sh` |
| Tag git | `vX.Y.Z` | Inmutable. Se crea con `bump-version.sh`. Nunca se borra ni se mueve |
| Imagen Docker | `ghcr.io/<user>/path:vX.Y.Z` | Se construye desde el tag, en CI. Imagen inmutable |
| `latest` | `ghcr.io/<user>/path:latest` | Se re-etiqueta en cada release. Apunta al último release |

**Relación 1:1:** tag git `vX.Y.Z` ⇔ image `:vX.Y.Z` ⇔ release en GitHub. Sin excepciones.

### 1.2 Ciclo de vida de una release

```
main (dev)
  │  npm run bump-version -- --minor
  │  → commit "chore(release): vX.Y.Z" + tag v0.2.0
  ▼
git push && git push origin vX.Y.Z
  │  GitHub: tag → "Releases" (auto, desde tag)
  ▼
CI (release.yml, on: push tags v*)
  │  docker build → push ghcr.io:latest + ghcr.io:vX.Y.Z
  ▼
Despliegue manual: scripts/deploy.sh vX.Y.Z
  │  docker compose pull → prisma migrate deploy → up
  ▼
Entorno con la versión exacta vX.Y.Z deployada
```

### 1.3 Reglas de versionado

- `patch` → fix de bug sin cambio de API/UX observable.
- `minor` → feature nueva, cambio de comportamiento observable.
- `major` → breaking change (schema migration destructiva, cambio de API).
- No se versiona por rama. `main` = "próxima release en desarrollo".

## 2. Scripts locales

### 2.1 `scripts/bump-version.sh [major|minor|patch]`

- **Input:** part del semver (`minor` por defecto).
- **Acciones:**
  1. `npm version <part> --no-git-tag-version` → actualiza `package.json` + `package-lock.json`.
  2. `git add package.json package-lock.json && git commit -m "chore(release): v<version>"`.
  3. `git tag v<version>`.
  4. **No hace `git push`** — el push es deliberado y manual (`git push && git push origin v<version>`), para que no se dispare la CI sin querer.
- **Post-condición:** working tree limpio, tag local creado, commit en `main`.

### 2.2 `scripts/deploy.sh [version]`

- **Input:** `version` opcional (`v0.2.0`). Default: lee `IMAGE_TAG` del `.env` del entorno; si no existe, última tag publicada (`git ls-remote --tags origin 'v*' --sort=-v:refname | head -1`).
- **Acciones:**
  1. **Backup automático:** `docker compose exec -T db pg_dump -U ground ground | gzip > data/backup-<env>-<timestamp>.sql.gz` (si el container `db` está corriendo; si no, warning).
  2. `docker compose -f docker-compose.<env>.yml pull app` (pull de `ghcr.io/...:${version}`).
  3. `docker compose up -d --force-recreate app`.
  4. El container ejecuta `prisma migrate deploy` en su entrypoint (idempotente).
  5. Health-check: `curl -sf http://localhost:<app-port>/` hasta 200 (máx. 30s) o error.
- **Post-condición:** entorno corriendo la versión exacta, backup en `data/`.
- **Envs conocidas:** `prod` (`docker-compose.prod.yml`), `test` (`docker-compose.test.yml`).

### 2.3 `scripts/rollback.sh [version]`

- Envolve `deploy.sh` con mensaje de confirmación. Útil como recordatorio de qué versión anterior es la que se va a desplegar.

### 2.4 `scripts/backup.sh [env]`

- `docker compose -f docker-compose.<env>.yml exec -T db pg_dump -U ground ground | gzip > data/backup-<env>-<timestamp>.sql.gz`.
- Ya existe; se deja tal cual y se referencia desde `deploy.sh`.

## 3. Compose por entorno

| Archivo | Puerto app | Puerto db | Volume | Imagen |
|---|---|---|---|---|
| `docker-compose.dev.yml` | 3000 | 5432 | `pgdata-dev` | build local (hot-reload) |
| `docker-compose.test.yml` | 3002 | 5434 | `pgdata-test` | `ghcr.io/<user>/path:${IMAGE_TAG}` |
| `docker-compose.prod.yml` | 3001 | 5433 | `pgdata-prod` | `ghcr.io/<user>/path:${IMAGE_TAG}` |

- `test` = nuevo stack para el entorno de pruebas. Mismo schema que `prod`, puertos distintos.
- **Regla:** cada entorno tiene su `.env` (`.env.test`, `.env.prod`) en la raíz, fuera del repo, con `IMAGE_TAG` y credenciales. `.env.example` documenta las variables.
- **Regla:** el puerto de la BD no se expone a internet en `prod`. En `test` puede estar expuesto localmente.

## 4. CI (GitHub Actions)

### 4.1 `release.yml` — build + push de imagen

```yaml
name: release
on:
  push:
    tags: ['v*']
jobs:
  build-push:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write
    steps:
      - uses: actions/checkout@v4
      - uses: docker/setup-buildx-action@v3
      - uses: docker/login-action@v3
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}
      - uses: docker/build-push-action@v6
        with:
          push: true
          context: .
          tags: |
            ghcr.io/${{ github.repository_owner }}/path:latest
            ghcr.io/${{ github.repository_owner }}/path:${{ github.ref_name }}
```

### 4.2 `main.yml` — CI de calidad (sin build de imagen)

```yaml
name: main
on:
  push:
    branches: [main]
jobs:
  quality:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npm ci
      - run: npx tsc --noEmit
      - run: npm run lint
```

- Sin Playwright en CI (resetearía la BD; el E2E se corre en local antes de `bump-version`).

### 4.3 Reglas

- **Solo se sube `v*` de `main`.** No hay tags de ramas.
- **La imagen solo se construye desde el tag.** No hay `main` → `latest` (evita imágenes "borrador" en el registry).
- **GHCR privado:** el repo debe ser privado (o la imagen privada). Se accede con `docker login ghcr.io` (token `GITHUB_TOKEN` o personal).

## 5. Dockerfile

- Multi-stage: `node:20-alpine` (build) → `node:20-alpine` (runtime, Next standalone).
- **Entrypoint:** `node .next/standalone/server.js` con `prisma migrate deploy` ejecutado antes (en el entrypoint, no en el CMD del compose; el compose solo levanta el container).
- `.dockerignore` debe excluir `node_modules`, `.next`, `data`, `.git`, `.env*`.
- **Regla:** el Dockerfile no cambia entre releases; el cambio es el código del repo.

## 6. Repo hygiene (estado → git)

### 6.1 Lo que está bajo versionamiento

| Elemento | Ruta |
|---|---|
| Código | `src/`, `tests/` |
| Schema + migrations | `prisma/` |
| Docker | `Dockerfile`, `.dockerignore`, `docker-compose.*.yml` |
| Scripts de release | `scripts/` |
| CI | `.github/workflows/` |
| Docs | `docs/`, `README.md`, `AGENTS.md` |
| Version | `package.json`, `package-lock.json` |
| Config | `tsconfig.json`, `next.config.mjs`, `tailwind.config.ts`, `.eslintrc.json` |

### 6.2 Lo que NO está bajo versionamiento

| Elemento | Razón |
|---|---|
| `.env*` (excepto `.env.example`) | Credenciales y config de entorno |
| `data/` | State runtime (BD, backups) |
| `node_modules/`, `.next/` | Build artifacts |
| `playwright-report/`, `test-results/` | Output de tests |
| `tsconfig.tsbuildinfo` | Build artifact |

### 6.3 Invariant de reproducibilidad

**Con `git clone <repo>` + `docker compose -f docker-compose.<env>.yml up` + una BD Postgres 16 vacía, la app debe levantarse completa y funcional.**

- Si un deploy requiere un step manual que no está en el Dockerfile/entrypoint/CI, es un bug del pipeline.
- Si una migración Prisma no es idempotente, es un bug.

## 7. Flujo de "apuntar a una versión concreta en GitHub"

```bash
# Listar releases disponibles
git ls-remote --tags origin 'v*' --sort=-v:refname | awk -F/ '{print $3}' | head -20

# Ver el código de una versión
git checkout v0.2.0          # detached HEAD

# Desplegar una versión concreta
scripts/deploy.sh v0.2.0     # test
scripts/deploy.sh v0.2.0 --env=prod   # prod (con confirmación)

# Inspeccionar la imagen
docker inspect ghcr.io/<user>/path:v0.2.0
```

## 8. Out of scope

- **Multi-servidor / multi-tenant:** single-user, single-node.
- **CD automático:** el deploy es manual. CI solo construye.
- **Rollback automático:** rollback = `deploy.sh vX.Y.Z` (versión anterior).
- **Secrets management:** GitHub Actions secrets + `.env` local.
- **Load testing / staging:** el entorno `test` es un entorno de pruebas, no de staging de carga.
- **Release notes automátados:** se escriben manualmente en el "Releases" de GitHub.
