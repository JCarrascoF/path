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
- **R1b:** `bump-version.sh --pre=<suffix>` crea una prerelease de la app:
  el tag es `vX.Y.Z-<suffix>` (p. ej. `--pre=beta.1` → `v0.2.0-beta.1`;
  el sufijo es literal, sin numeración automática).
  Las prerelease son inmutables y no mueven `latest`.
- **R2:** El tag git `vX.Y.Z` es inmutable: nunca se borra ni se mueve.
- **R3:** La versión en `package.json` es la única fuente de verdad y refleja
  la última release publicada (es decir, el tag más reciente en `main`).

## §2 Imagen Docker

- **R4:** Cada tag `vX.Y.Z` produce una imagen Docker
  `ghcr.io/<user>/path:vX.Y.Z` (inmutable) + `ghcr.io/<user>/path:latest`
  (re-etiquetado, apunta al último release **estable**).
- **R5:** La imagen se construye desde el tag `v*` (no desde `main`). No hay
  imágenes `main` en el registry.
- **R6:** El Dockerfile es multi-stage (build → runtime). El entrypoint
  ejecuta `prisma migrate deploy` antes de `node server.js` (servidor standalone de Next).
- **R6b:** El Dockerfile copia `public/` en la etapa de build y la propaga a
  la etapa de runtime (los assets estáticos deben servir en producción).
- **R18:** La imagen no se publica sin smoke del runtime. El workflow de
  release construye la imagen **sin pushearla**, levanta un Postgres efímero y
  la imagen contra él (`scripts/smoke.sh`), y espera a que `GET /api/health`
  responda 200. Si el smoke falla (entrypoint o app sin respuesta en el
  timeout), el job falla y la imagen **no se pushea**.

## §3 CI

- **R7:** `.github/workflows/release.yml` se dispara por `push tags: ['v*']`
  y por `workflow_call` (con input `tag`, por defecto `github.ref_name`).
  Ejecuta `docker build` → smoke del runtime → `docker push` de
  `ghcr.io/<owner>/path:<tag>`, y re-etiqueta `ghcr.io/<owner>/path:latest`
  solo si `<tag>` no es prerelease (no contiene `-`).
- **R8:** `.github/workflows/main.yml` se dispara por `push branches: [main]`
  y ejecuta:
  1. Job `quality`: `tsc --noEmit` + `npm run lint` (sin Playwright).
  2. Job `auto-tag` (`needs: quality`): lee `package.json` (`v<version>`).
     Si el tag **no** existe todavía en `origin`, crea y sube el tag
     inmutable en `HEAD` de `main`.
  3. Job `release` (`needs: auto-tag`, solo si se creó un tag `v*`):
     invoca `release.yml` vía `workflow_call` con el nuevo tag.
- **R9:** El CI no hace despliegue. El deploy es manual.

## §4 Despliegue

- **R10:** El deploy en un entorno es
  `IMAGE_TAG=vX.Y.Z docker compose -f docker-compose.<env>.yml up -d --force-recreate app`
  (`env` = `test` o `prod`). `docker compose up` hace `pull` de la imagen si
  no existe localmente. No hay wrapper de deploy.
- **R11:** El backup de datos es **manual** y usa la funcionalidad de la app:
  `GET /api/export` (o `scripts/export-data.sh` como wrapper) produce el JSON
  versionado; `POST /api/import` (o `scripts/import-data.sh`) lo restaura en
  modo merge. `scripts/backup.sh` (pg_dump) es un backup puntual de la BD, no
  el flujo preferido.
- **R12:** El entrypoint del container de la app ejecuta `prisma migrate
  deploy` antes de `node server.js` (servidor standalone de Next).
- **R13:** Cada compose file (`dev`, `test`, `prod`) define un healthcheck en
  el servicio `app` contra `GET /api/health` (endpoint que responde 200 con
  `{ ok: true }` cuando la BD responde, 500 en caso contrario). El
  healthcheck usa `wget` (busybox, ya presente en la imagen `node:26-alpine`).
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
- **X2:** No hay rollback automático. Rollback = re-deploy con
  `IMAGE_TAG=<versión anterior> docker compose -f docker-compose.<env>.yml
  up -d --force-recreate app`.
- **X3:** No hay multi-servidor / multi-tenant.
- **X4:** No hay secrets management (Vault, etc.).
- **X5:** No hay `main` → `latest` en el registry.
- **X6:** No hay release notes automátados.
- **X7:** No hay versionado ni despliegue por sub-app. Path se versiona y
  despliega como una única unidad (`vX.Y.Z`): `package.json` + tag git `vX.Y.Z`

## §7 Tests de aceptación

Cada `T#` es un test en `tests/e2e/25-release-pipeline.spec.ts`.
Verifican artefactos del pipeline (ficheros, scripts, imágenes, tags).

- **T1:** `bump-version.sh` (dry-run con `--dry-run` flag, o inspección del
  script) produce: `package.json.version` incrementado y tag git creado,
  **sin commit** (en dry-run no se commitan los ficheros bumpados).
  Verificar con `git tag -l 'v*'` y que HEAD no cambie.
- **T1b:** `bump-version.sh --pre=<suffix>` (inspección del script) produce
  tag `vX.Y.Z-<suffix>`: el sufijo es el valor literal de `--pre` (sin
  numeración automática). Verificar el formato con regex.
- **T2:** `Dockerfile` es multi-stage (`FROM ... AS build` + `FROM ... AS
  runtime`). El entrypoint incluye `prisma migrate deploy`. Copia `public`
  en la etapa de build y `public` desde el builder en la etapa de runtime
- **T3:** `.github/workflows/release.yml` existe, tiene `on.push.tags: ['v*']`
  y `on.workflow_call` (input `tag`), y los steps incluyen
  `docker/build-push-action` con `ghcr.io/...` para el tag efectivo y
  `:latest` (condicionado a releases estables).
- **T4:** `.github/workflows/main.yml` existe, tiene `on.push.branches: [main]`,
  ejecuta `tsc --noEmit` y `npm run lint` sin Playwright, incluye el job
  `auto-tag` (`needs: quality`) que verifica y crea el tag ausente de
  `package.json` (`v<version>`), y encadena `release.yml` vía `workflow_call`
  cuando se crea el tag.
- **T5:** `docker-compose.dev.yml`, `docker-compose.test.yml` y
  `docker-compose.prod.yml` definen un healthcheck en el servicio `app`
  apuntando a `GET /api/health`. `src/app/api/health/route.ts` existe. No
  existe `scripts/deploy.sh` ni `scripts/rollback.sh` (legacy scripts
  ausentes).
- **T6:** `docker-compose.test.yml` existe, tiene puertos `3002:3000` y
  `5434:5432`, volume `pgdata-test`, imagen con `${IMAGE_TAG}`.
- **T7:** `.gitignore` excluye `.env*` (excepto `.env.example`), `data/`,
  `node_modules/`, `.next/`, `playwright-report/`, `test-results/`.
- **T8:** `.env.example` existe y contiene `IMAGE_TAG=` y `DATABASE_URL=`.
- **T9:** `prisma/migrations/` existe y tiene al menos una carpeta de
  migración con un `.sql`.
- **T10:** `src/app/api/export/route.ts` y `src/app/api/import/route.ts`
  existen y definen `GET` / `POST`. `scripts/export-data.sh` y
  `scripts/import-data.sh` existen (wrappers `curl` de la app). `scripts/backup.sh`
  existe (pg_dump, backup puntual).
- **T11:** `.github/workflows/release.yml` contiene un paso de smoke que,
  antes del push de la imagen, construye la imagen localmente (sin push),
  levanta un Postgres efímero y la imagen contra él (`scripts/smoke.sh`) y
  falla si `GET /api/health` no responde 200. Verificar por string matching
  sobre el YAML (igual que T3/T4); la ejecución real del smoke se verifica
  manualmente al primer release.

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
