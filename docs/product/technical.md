# Path — Técnico Cross-App

**Objetivo:** Definir el *cómo* de la aplicación como unidad: decisiones técnicas **transversales** a la app (tema, estructura de rutas, datos compartidos, despliegue, migración).

**Alcance:** este documento es el paso 2 del [flujo de definición](../definition-flow.md) para decisiones **transversales**. Las decisiones internas a una sub-app viven en `docs/<sub-app>/technical.md` y no se repiten aquí.

## 1. Localización de decisiones transversales

Regla de frontera (idéntica a la de [`functional.md §1`](functional.md#1-localización-de-decisiones-transversales)): `docs/product/` para decisiones transversales de la app; `docs/<sub-app>/` para decisiones internas.

Las *convenciones de repo* (flujo de definición, registro de specs, etc.) siguen en la raíz: `docs/definition-flow.md`, `docs/PLAN.md`.

## 2. Stack y estructura global

- **Framework:** Next.js (App Router) + React + TypeScript.
- **Styling:** Tailwind CSS, `darkMode: "class"` (ver §3).
- **DB:** PostgreSQL vía Prisma. El schema vive en `prisma/schema.prisma` y es compartido por todas las sub-apps (los modelos `Project` / `Document` de Ground están hoy ahí; Haze y Summit añadirán los suyos en el mismo archivo).
- **Tests E2E:** Playwright en `tests/e2e/NN-*.spec.ts`, 1:1 con specs `T#`.

## 3. Tema

**Reparto (sin duplicación):**

- **Ground — señal y paleta:** `darkMode: "class"` en `tailwind.config.ts`; la clase `.dark`/`.light` se aplica en `<html>` por `usePrefersDark()` en `src/app/providers.tsx`; los tokens de color son variables CSS en `src/app/globals.css` (`:root` y `:root.dark`). Canon en [`ground/spec/theme.md`](../ground/spec/theme.md) y [`ground/spec/theme-class.md`](../ground/spec/theme-class.md).
- **Product — bootstrap antes del primer pintado:** evitar el flash de tema incorrecto en la primera carga es una decisión transversal, no de Ground. Canon en la spec transversal `spec/theme-initial-render.md` (se incorpora al repo junto con la integración de Haze; hasta entonces el reparto queda fijado aquí y la spec no existe en `main`).

## 4. Release & Deployment

Aplica a todo el repo (Ground hoy; Haze y Summit cuando lleguen). Es cross-sub-app: no vive en `docs/ground/` porque no le pertenece a una sub-app. La aceptación (`R#`/`X#`/`T#`) está en [`spec/release-pipeline.md`](spec/release-pipeline.md).

### 4.1 Modelo de versiones

#### 4.1.1 Fuente de verdad

| Artefacto | Origen | Regla |
|---|---|---|
| Versión semver | `package.json.version` | Actualizada solo por `bump-version.sh` |
| Tag git | `vX.Y.Z` | Inmutable. Se crea con `bump-version.sh`. Nunca se borra ni se mueve |
| Imagen Docker | `ghcr.io/<user>/path:vX.Y.Z` | Se construye desde el tag, en CI. Imagen inmutable |
| `latest` | `ghcr.io/<user>/path:latest` | Se re-etiqueta en cada release. Apunta al último release |

**Relación 1:1:** tag git `vX.Y.Z` ⇔ image `:vX.Y.Z` ⇔ release en GitHub. Sin excepciones.

#### 4.1.2 Ciclo de vida de una release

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

#### 4.1.3 Reglas de versionado

- `patch` → fix de bug sin cambio de API/UX observable.
- `minor` → feature nueva, cambio de comportamiento observable.
- `major` → breaking change (schema migration destructiva, cambio de API).
- No se versiona por rama. `main` = "próxima release en desarrollo".

### 4.2 Scripts locales

#### 4.2.1 `scripts/bump-version.sh [major|minor|patch]`

- **Input:** part del semver (`minor` por defecto).
- **Acciones:**
  1. `npm version <part> --no-git-tag-version` → actualiza `package.json` + `package-lock.json`.
  2. `git add package.json package-lock.json && git commit -m "chore(release): v<version>"`.
  3. `git tag v<version>`.
  4. **No hace `git push`** — el push es deliberado y manual (`git push && git push origin v<version>`), para que no se dispare la CI sin querer.
- **Post-condición:** working tree limpio, tag local creado, commit en `main`.

#### 4.2.2 `scripts/deploy.sh [version]`

- **Input:** `version` opcional (`v0.2.0`). Default: lee `IMAGE_TAG` del `.env` del entorno; si no existe, última tag publicada (`git ls-remote --tags origin 'v*' --sort=-v:refname | head -1`).
- **Acciones:**
  1. **Backup automático:** `docker compose exec -T db pg_dump -U ground ground | gzip > data/backup-<env>-<timestamp>.sql.gz` (si el container `db` está corriendo; si no, warning).
  2. `docker compose -f docker-compose.<env>.yml pull app` (pull de `ghcr.io/...:${version}`).
  3. `docker compose up -d --force-recreate app`.
  4. El container ejecuta `prisma migrate deploy` en su entrypoint (idempotente).
  5. Health-check: `curl -sf http://localhost:<app-port>/` hasta 200 (máx. 30s) o error.
- **Post-condición:** entorno corriendo la versión exacta, backup en `data/`.
- **Envs conocidas:** `prod` (`docker-compose.prod.yml`), `test` (`docker-compose.test.yml`).

#### 4.2.3 `scripts/rollback.sh [version]`

- Envolve `deploy.sh` con mensaje de confirmación. Útil como recordatorio de qué versión anterior es la que se va a desplegar.

#### 4.2.4 `scripts/backup.sh [env]`

- `docker compose -f docker-compose.<env>.yml exec -T db pg_dump -U ground ground | gzip > data/backup-<env>-<timestamp>.sql.gz`.
- Se referencia desde `deploy.sh`.

### 4.3 Compose por entorno

| Archivo | Puerto app | Puerto db | Volume | Imagen |
|---|---|---|---|---|
| `docker-compose.dev.yml` | 3000 | 5432 | `pgdata-dev` | build local (hot-reload) |
| `docker-compose.test.yml` | 3002 | 5434 | `pgdata-test` | `ghcr.io/<user>/path:${IMAGE_TAG}` |
| `docker-compose.prod.yml` | 3001 | 5433 | `pgdata-prod` | `ghcr.io/<user>/path:${IMAGE_TAG}` |

- `test` = stack para el entorno de pruebas. Mismo schema que `prod`, puertos distintos.
- **Regla:** cada entorno tiene su `.env` (`.env.test`, `.env.prod`) en la raíz, fuera del repo, con `IMAGE_TAG` y credenciales. `.env.example` documenta las variables.
- **Regla:** el puerto de la BD no se expone a internet en `prod`. En `test` puede estar expuesto localmente.

### 4.4 CI (GitHub Actions)

#### 4.4.1 `release.yml` — build + push de imagen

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

#### 4.4.2 `main.yml` — CI de calidad (sin build de imagen)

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

#### 4.4.3 Reglas

- **Solo se sube `v*` de `main`.** No hay tags de ramas.
- **La imagen solo se construye desde el tag.** No hay `main` → `latest` (evita imágenes "borrador" en el registry).
- **GHCR privado:** el repo debe ser privado (o la imagen privada). Se accede con `docker login ghcr.io` (token `GITHUB_TOKEN` o personal).

### 4.5 Dockerfile

- Multi-stage: `node:20-alpine` (build) → `node:20-alpine` (runtime, Next standalone).
- **Entrypoint:** `node .next/standalone/server.js` con `prisma migrate deploy` ejecutado antes (en el entrypoint, no en el CMD del compose; el compose solo levanta el container).
- `.dockerignore` debe excluir `node_modules`, `.next`, `data`, `.git`, `.env*`.
- **Regla:** el Dockerfile no cambia entre releases; el cambio es el código del repo.

### 4.6 Repo hygiene (estado → git)

#### 4.6.1 Lo que está bajo versionamiento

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

#### 4.6.2 Lo que NO está bajo versionamiento

| Elemento | Razón |
|---|---|
| `.env*` (excepto `.env.example`) | Credenciales y config de entorno |
| `data/` | State runtime (BD, backups) |
| `node_modules/`, `.next/` | Build artifacts |
| `playwright-report/`, `test-results/` | Output de tests |
| `tsconfig.tsbuildinfo` | Build artifact |

#### 4.6.3 Invariant de reproducibilidad

**Con `git clone <repo>` + `docker compose -f docker-compose.<env>.yml up` + una BD Postgres 16 vacía, la app debe levantarse completa y funcional.**

- Si un deploy requiere un step manual que no está en el Dockerfile/entrypoint/CI, es un bug del pipeline.
- Si una migración Prisma no es idempotente, es un bug.

### 4.7 Apuntar a una versión concreta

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

### 4.8 Out of scope (release pipeline)

- **Multi-servidor / multi-tenant:** single-user, single-node.
- **CD automático:** el deploy es manual. CI solo construye.
- **Rollback automático:** rollback = `deploy.sh vX.Y.Z` (versión anterior).
- **Secrets management:** GitHub Actions secrets + `.env` local.
- **Load testing / staging:** el entorno `test` es un entorno de pruebas, no de staging de carga.
- **Release notes automatizados:** se escriben manualmente en "Releases" de GitHub.

## 5. Migración de App + Contenido

**Objetivo:** exportar e importar la aplicación junto con su contenido entre entornos o máquinas.

**Alcance:** cross-sub-app (infraestructura). Complementa §4, que define el despliegue de la aplicación. La aceptación (`R#`/`X#`/`T#`) está en [`spec/app-migration.md`](spec/app-migration.md).

### 5.1 Objetivo y relación con el release pipeline

El flujo de migración debe permitir generar una exportación verificable y restaurarla en un destino, protegiendo los datos existentes frente a sobrescrituras accidentales.

- El objetivo es exportar y restaurar la app junto con su contenido; ese es el contrato. La implementación concreta no lo limita.
- §4 cubre el camino estándar con acceso a registry (tag → CI → GHCR → `deploy.sh`). La migración cubre también el caso sin registry en destino (export local → transporte manual → import).
- Ambos caminos comparten el nombre de imagen (`ghcr.io/<user>/path:<version>`), el `IMAGE_TAG` de los compose files y el mecanismo de migración de schema (`prisma migrate deploy` en el entrypoint).

### 5.2 Variante offline (mecanismo actual)

- **Qué es:** un paquete offline autocontenido (imagen Docker + dump de Postgres) que transporta el sistema completo sin depender de un registry en destino.
- **Estatus:** es una decisión de implementación vigente cubierta por los `T#` de la spec, no un requisito conceptual de que toda futura variante de export/import sea offline.
- **Transporte:** manual (`scp`/`rsync`/USB) y sin cifrado del paquete (single-user, canal de transporte confiable). Esos detalles pertenecen a la variante, no al objetivo general.

## 6. Convenciones de código transversales

- **Idioma:** código, commits, PRs, logs y errores en inglés. Documentación de diseño (`docs/`) puede estar en español.
- **Nomenclatura de ramas:** `feat/<scope>`, `fix/<scope>`, `docs/<scope>`, `chore/<scope>` — ver `AGENTS.md`.
- **Commits atómicos:** `<type>(<scope>): <desc>`, ~50 chars, imperativo, minúsculas, sin punto final.
