---
status: done
owner: TBD
---

# Path — Spec del pipeline de release & deployment

> **Relación con [`technical.md §4`](../technical.md):** esta spec es la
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
- **R1a:** `bump-version.sh --app=<sub> [major|minor|patch]` actualiza
  `src/app/<sub>/version.json`, hace commit con mensaje
  `chore(release): <sub> v<version>` y crea tag git `<sub>/vX.Y.Z`.
  **No hace `git push`.**
- **R1b:** `bump-version.sh --pre=<label>` crea una prerelease:
  el tag se marca con sufijo `vX.Y.Z-<pre>.N` (p. ej. `v0.2.0-beta.1`).
  Las prerelease son inmutables y no mueven `latest`.
- **R2:** El tag git es inmutable: nunca se borra ni se mueve.
  Aplica tanto a tags de app (`vX.Y.Z`) como a tags de sub-app (`<sub>/vX.Y.Z`).
- **R3:** La versión en `package.json` refleja la última release publicada
  (es decir, el tag más reciente en `main`).

## §2 Imagen Docker

- **R4:** Cada tag `vX.Y.Z` produce una imagen Docker
  `ghcr.io/<user>/path:vX.Y.Z` (inmutable) + `ghcr.io/<user>/path:latest`
  (re-etiquetado, apunta al último release **estable**).
- **R4a:** Los tags de sub-app (`<sub>/vX.Y.Z`) **no** producen imagen Docker
  ni release de GitHub. Se apoyan en el tag de app del mismo commit.
- **R5:** La imagen se construye desde el tag `v*` (no desde `main`, no desde
  tags de sub-app). No hay imágenes `main` en el registry.
- **R6:** El Dockerfile es multi-stage (build → runtime). El entrypoint
  ejecuta `prisma migrate deploy` antes de `next start`.

## §3 CI

- **R7:** `.github/workflows/release.yml` se dispara por `push tags: ['v*']`
  y ejecuta `docker build` + `docker push` de `ghcr.io:latest` y
  `ghcr.io:vX.Y.Z`. **No** se dispara por tags de sub-app (`<sub>/v*`).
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
- **X7:** No hay imágenes Docker ni releases de GitHub para tags de sub-app
  (`<sub>/vX.Y.Z`). El artefacto desplegable es siempre la app.

## §7 Tests de aceptación

Cada `T#` es un test en `tests/e2e/25-release-pipeline.spec.ts`.
Verifican artefactos del pipeline (ficheros, scripts, imágenes, tags).

- **T1:** `bump-version.sh` (dry-run con `--dry-run` flag, o inspección del
  script) produce: `package.json.version` incrementado y tag git creado,
  **sin commit** (en dry-run no se commitan los ficheros bumpados).
  Verificar con `git tag -l 'v*'` y que HEAD no cambie.
- **T1a:** `bump-version.sh --app=<sub>` (inspección del script) produce:
  `src/app/<sub>/version.json` actualizado, commit con mensaje
  `chore(release): <sub> v<version>`, tag git `<sub>/vX.Y.Z` creado.
  Verificar con `git tag -l '<sub>/*'`.
- **T1b:** `bump-version.sh --pre=<label>` (inspección del script) produce
  tag con sufijo `vX.Y.Z-<pre>.N`. Verificar formato con regex.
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

## §8 Notas

- **Dry-run de `bump-version.sh`:** en modo `--dry-run` el script actualiza
  la versión y crea el tag, pero **no hace commit ni push**; el test de T1
  restaura los ficheros después.
- **Verificación de CI (T3, T4):** los tests inspeccionan el YAML del workflow
  (string matching), no lo ejecutan. La ejecución de CI se verifica manualmente
  en GitHub tras el primer push.
- **Deploy end-to-end (T5):** el test inspecciona el contenido del script, no
  lo ejecuta (no hay BD de test en el entorno del test). La ejecución real se
  verifica manualmente al primer deploy.
