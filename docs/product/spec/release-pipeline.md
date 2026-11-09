---
status: done
owner: TBD
started: 2026-10-30
---

# Path — Spec del pipeline de release & deployment

> **Relación con [`release-pipeline.md`](../release-pipeline.md):** esta spec es la
> spec de aceptación (R#/X#/T#) de la definición técnica.
>
> **Alcance:** cross-sub-app. No pertenece a Ground, Haze ni Summit. Vive en
> `docs/product/spec/` (ver `docs/product/functional.md §1`).

Convenciones: `R#` = requisito, `X#` = no-requisito, `T#` = test de aceptación
(Playwright, 1:1 con `tests/e2e/25-release-pipeline.spec.ts`).

**Nota sobre los tests:** esta spec no es una spec de UI de la app, sino de
infraestructura. Los `T#` verifican artefactos del pipeline (ficheros,
scripts, imágenes Docker, tags) con Playwright en modo `testCommand` (bash).
No hay UI que testar; la "E2E" es el flujo completo `bump → build → deploy`.

## §1 Versionado

- **R1:** `bump-version.sh [major|minor|patch]` actualiza `package.json`
  (versión semver), hace commit con mensaje `chore(release): vX.Y.Z` y crea
  tag git `vX.Y.Z`. **No hace `git push`.**
- **R2:** El tag git es inmutable: nunca se borra ni se mueve.
- **R3:** La versión en `package.json` refleja la última release publicada
  (es decir, el tag más reciente en `main`).

## §2 Imagen Docker

- **R4:** Cada tag `vX.Y.Z` produce una imagen Docker
  `ghcr.io/<user>/path:vX.Y.Z` (inmutable) + `ghcr.io/<user>/path:latest`
  (re-etiquetado, apunta al último release).
- **R5:** La imagen se construye desde el tag (no desde `main`). No hay
  imágenes `main` en el registry.
- **R6:** El Dockerfile es multi-stage (build → runtime). El entrypoint
  ejecuta `prisma migrate deploy` antes de `next start`.

## §3 CI

- **R7:** `.github/workflows/release.yml` se dispara por `push tags: ['v*']`
  y ejecuta `docker build` + `docker push` de `ghcr.io:latest` y
  `ghcr.io:vX.Y.Z`.
- **R8:** `.github/workflows/main.yml` se dispara por `push branches: [main]`
  y ejecuta `tsc --noEmit` + `npm run lint`. No ejecuta Playwright.
- **R9:** El CI no hace despliegue. El deploy es manual.

## §4 Despliegue

- **R10:** `scripts/deploy.sh [version]` despliega la versión exacta en el
  entorno dado (`--env=test|prod`, default `test`). La versión por defecto es
  la última tag publicada.
- **R11:** `deploy.sh` hace un backup `pg_dump` antes de desplegar (si el
  container `db` está corriendo). El backup va a `data/backup-<env>-<ts>.sql.gz`.
- **R12:** `deploy.sh` ejecuta `prisma migrate deploy` (vía el entrypoint del
  container) antes de servir la app.
- **R13:** `deploy.sh` hace health-check `curl` al puerto de la app hasta
  HTTP 200 (máx. 30s) o error.
- **R14:** `docker-compose.test.yml` existe con puertos 3002 (app) y 5434
  (db), volume `pgdata-test`, imagen `ghcr.io/...:${IMAGE_TAG}`.

## §5 Repo hygiene

- **R15:** `.gitignore` excluye `.env*` (excepto `.env.example`), `data/`,
  `node_modules/`, `.next/`, `playwright-report/`, `test-results/`,
  `tsconfig.tsbuildinfo`.
- **R16:** `.env.example` existe y documenta las variables: `IMAGE_TAG`,
  `DATABASE_URL`.
- **R17:** `prisma/migrations/` está bajo versionamiento (no se genera en
  build).

## §6 No-requisitos (out of scope)

- **X1:** No hay CD automático. El deploy es manual.
- **X2:** No hay rollback automático. Rollback = `deploy.sh vX.Y.Z`.
- **X3:** No hay multi-servidor / multi-tenant.
- **X4:** No hay secrets management (Vault, etc.).
- **X5:** No hay `main` → `latest` en el registry.
- **X6:** No hay release notes automátados.

## §7 Tests de aceptación

Cada `T#` es un test en `tests/e2e/25-release-pipeline.spec.ts`.
Verifican artefactos del pipeline (ficheros, scripts, imágenes, tags).

- **T1:** `bump-version.sh` (dry-run con `--dry-run` flag, o inspección del
  script) produce: `package.json.version` incrementado, commit con mensaje
  correcto, tag git creado. Verificar con `git tag -l 'v*'`.
- **T2:** `Dockerfile` es multi-stage (`FROM ... AS build` + `FROM ... AS
  runtime`). El entrypoint incluye `prisma migrate deploy`.
- **T3:** `.github/workflows/release.yml` existe, tiene `on.push.tags: ['v*']`,
  y los steps incluyen `docker/build-push-action` con `tags:` incluyendo
  `ghcr.io/...:latest` y `ghcr.io/...:${{ github.ref_name }}`.
- **T4:** `.github/workflows/main.yml` existe, tiene `on.push.branches: [main]`,
  y los steps incluyen `tsc --noEmit` y `npm run lint`. No incluye Playwright.
- **T5:** `scripts/deploy.sh` existe, es executable, y contiene: backup
  `pg_dump`, `docker compose pull`, `docker compose up`, health-check `curl`.
- **T6:** `docker-compose.test.yml` existe, tiene puertos `3002:3000` y
  `5434:5432`, volume `pgdata-test`, imagen con `${IMAGE_TAG}`.
- **T7:** `.gitignore` excluye `.env*` (excepto `.env.example`), `data/`,
  `node_modules/`, `.next/`, `playwright-report/`, `test-results/`.
- **T8:** `.env.example` existe y contiene `IMAGE_TAG=` y `DATABASE_URL=`.
- **T9:** `prisma/migrations/` existe y tiene al menos una carpeta de
  migración con un `.sql`.

## §8 DoD (Definition of Done)

- [ ] `bump-version.sh` funciona end-to-end: `package.json` + commit + tag.
- [ ] `scripts/deploy.sh` existe y es executable.
- [ ] `docker-compose.test.yml` existe.
- [ ] `.github/workflows/release.yml` y `main.yml` existen.
- [ ] `.env.example` existe.
- [ ] `.gitignore` actualizado.
- [ ] `tests/e2e/25-release-pipeline.spec.ts` T1–T9 pasan.
- [ ] `docs/PLAN.md` actualizado.

## §9 Notas

- **Dry-run de `bump-version.sh`:** para T1 sin hacer push, el test puede
  hacer `npm version minor --no-git-tag-version` + `git tag -d` para limpiar.
  Alternativa: `--dry-run` flag en el script.
- **Verificación de CI (T3, T4):** los tests inspeccionan el YAML del workflow
  (string matching), no lo ejecutan. La ejecución de CI se verifica manualmente
  en GitHub tras el primer push.
- **Deploy end-to-end (T5):** el test inspecciona el contenido del script, no
  lo ejecuta (no hay BD de test en el entorno del test). La ejecución real se
  verifica manualmente al primer deploy.
