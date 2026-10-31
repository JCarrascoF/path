# Plan de sesión — app-migration

> **Spec:** `docs/spec/app-migration.md` (R0–R8, X1–X7, T1–T6)
> **Rama:** `feat/app-migration` (offline — sin push hasta tener internet)
> **Regras:** 1 unidad por vez; detener tras cada unidad; max 15 tool calls/unidad.

## Unidades

- [ ] **U1 — `scripts/export-app.sh`** (R1–R4, T1–T3)
  - Build local taggeado `ghcr.io/<user>/path:<version>` sin push
  - `docker save` → `app-<version>.tar`
  - `pg_dump -Fc` → `ground.dump`
  - `manifest.json` (version, date, sha256_dump, image_id, compose_file)
  - Tarball único `ground-<version>.tar.gz`
  - Idempotente por versión (sobrescribe)
- [ ] **U2 — `scripts/import-app.sh`** (R5–R8, T1, T4–T6)
  - Verificar `manifest.json` (SHA-256 del dump) antes de tocar nada
  - `docker load` de la imagen
  - `docker compose up -d db` + healthcheck
  - `prisma migrate deploy`
  - `pg_restore -c --if-exists` (abort sin `--force` si hay datos; aviso con `--force`)
  - `docker compose up -d app` + health-check `curl` (máx. 60s)
  - R8: `--force` + aviso en stdout si hay volumen con datos de otra instancia
- [ ] **U3 — `tests/e2e/26-app-migration.spec.ts` T1–T6**
  - T1: scripts existen, executables, contienen operaciones clave
  - T2–T6: ejecución real contra stack local (docker) — `fixme` si no
- [ ] **U4 — Cierre**
  - Suite verde
  - Doc alignment (verificar que `vision.md` §7 y `technical.md` §4 ya estén alineados — U-def)
  - Spec `done` en `docs/PLAN.md`; borrar `PLAN.md` raíz

## Notas

- `.env.prod` / `.env.test` pueden no existir en el destino; leer `IMAGE_TAG` del manifest, no del env.
- El compose file usa `ghcr.io/${GITHUB_USER:-j}/path:${IMAGE_TAG:-latest}` — el `docker load` deja la imagen local visible; no hay que tocar los compose files (DoD).
- `pg_dump -Fc` requiere `postgres:16-alpine` (ya en los compose files). `pg_restore` también.
- El stack prod local usa puerto 3001 (app) / 5433 (db). El test stack usa 3002 / 5434.
