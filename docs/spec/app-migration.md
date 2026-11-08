---
status: done
owner: TBD
started: 2026-11-02
closed: 2026-11-08
---

# Path — Spec de migración de app + contenido (offline)

> **Relación con la spec previa:** complementa `docs/spec/release-pipeline.md`
> (versionado, imagen, CI, deploy desde registry). Esta spec cubre el caso
> en el que **no hay acceso a registry/internet** en el origen o en el
> destino: la imagen y el contenido viajan juntos en un paquete local.
>
> **Alcance:** cross-sub-app (infraestructura), mismo criterio que
> `release-pipeline.md`.

Convenciones: `R#` = requisito, `X#` = no-requisito, `T#` = test de
aceptación (Playwright en modo `testCommand`, 1:1 con
`tests/e2e/26-app-migration.spec.ts`).

**Nota sobre los tests:** como en `release-pipeline.md`, la "E2E" es el
flujo `export → transporte → import` verificado contra artefactos y, donde
es seguro, ejecución real contra el stack local (docker disponible en el
entorno de pruebas).

## §1 Contexto y objetivo

- **R0:** El sistema puede exportarse y re-levantarse como unidad
  (app + contenido generado) sin acceso a ningún registry remoto, en una
  máquina destino con Docker + Docker Compose y nada más.
  - **El contenido** = todo el estado de la base de datos
    (`Projects`/`Documents`/`Notes`/`Tasks`, i.e. todo el trabajo
    intelectual del usuario). No hay archivos fuera de la BD
    (ver `X4`).

## §2 Export (máquina origen, local)

- **R1:** `scripts/export-app.sh [version]` produce un paquete de
  migración autocontenido en `data/exports/ground-<version>/`:
  - `app-<version>.tar` — imagen de la app (`docker save` de la imagen
    local buildtaggeada como `ghcr.io/<user>/path:<version>`; el
    build local usa `Dockerfile` existente, sin push a registry).
  - `ground.dump` — `pg_dump -Fc` de la BD del entorno indicado
    (`--env=prod|dev`, default `prod`).
  - `manifest.json` — versión, fecha, hash SHA-256 del dump, `docker
    inspect` (hash de la imagen), y el `compose` file usado.
- **R2:** El export **no modifica** el entorno fuente: no toca la BD ni
  detiene contenedores. Si la BD no está corriendo, el export falla con
  mensaje claro.
- **R3:** Tras el export, el directorio se empaqueta en
  `data/exports/ground-<version>.tar.gz` (único artefacto para
  transporte, p.ej. `scp`) y se imprime su tamaño y su SHA-256.
- **R4:** Re-ejecutar el export con la misma versión sobrescribe el
  paquete anterior (idempotente). No se conservan paquetes viejos de la
  misma versión.

## §3 Import (máquina destino, servidor)

- **R5:** `scripts/import-app.sh <paquete|directorio> [--env=prod|test]`
  levanta el sistema completo en el destino:
  1. Verifica el `manifest.json` (SHA-256 del dump; si no coincide,
     aborta antes de tocar nada).
  2. `docker load` de la imagen de la app.
  3. `docker compose up -d db` y espera healthcheck.
  4. Restauración del dump en la BD (`pg_restore` en BD vacía; si la BD
     tiene datos, aborta a menos que `--force` borre la BD primero y lo
     avise).
  5. `docker compose up -d app` (el entrypoint ejecuta `prisma migrate
     deploy`) + health-check `curl` hasta 200 (máx. 60s).
- **R6:** Tras un import exitoso, el sistema queda idéntico en contenido
  al exportado: misma versión de app + mismo dump de datos.
- **R7:** El import es re-ejecutable: sobre un sistema ya importado con
  la misma versión, el import de nuevo restaura el contenido (idempotente
  gracias a `--force` implícito solo cuando el manifest de la BD
  coincida; ver §6 de la decisión técnica).
- **R8:** Si la máquina destino tiene un volumen `pgdata-*` con datos de
  otra versión/instancia, el import debe detenerse antes de borrar nada
  y pedir confirmación explicita (`--force` + aviso en stdout).

## §4 No-requisitos (out of scope)

- **X1:** No hay CDN/transferencia automática: el transporte del
  paquete es manual (`scp`/`rsync`/USB). Nada de rsync incremental ni
  dedup.
- **X2:** No hay migración incremental de datos entre versiones: el
  dump es snapshot completo. La migración de *schema* sigue siendo
  `prisma migrate deploy` en el entrypoint (ya existente, R12 de
  `release-pipeline.md`).
- **X3:** No hay cifrado del paquete. No hay secrets management.
  (Aceptado: single-user, transporte sobre canal confiable.)
- **X4:** No hay archivos fuera de la BD (no hay uploads/volumen de
  content). Si en una fase futura se añade, esta spec debe revisarse.
- **X5:** No hay HA / failover / multi-nodo.
- **X6:** No hay UI para export/import: solo scripts de shell.
- **X7:** No se sustituye a `deploy.sh` (registry-based): `deploy.sh`
  sigue siendo el camino estándar con internet; esta spec es el camino
  offline.

## §5 Tests de aceptación

Cada `T#` es un test en `tests/e2e/26-app-migration.spec.ts`
(inspección de artefactos + ejecución real contra el stack local cuando
docker esté disponible; si no hay docker, el test se marca `fixme` como
en la suite existente).

- **T1:** `scripts/export-app.sh` y `scripts/import-app.sh` existen, son
  executables y contienen las operaciones clave (`docker save`,
  `pg_dump -Fc`, `manifest.json` / `docker load`, `pg_restore`,
  `prisma migrate deploy`, health-check `curl`).
- **T2:** Ejecutar `export-app.sh` contra el stack prod local produce
  `data/exports/ground-<v>/` con `app-<v>.tar`, `ground.dump`,
  `manifest.json` (SHA-256 presente y consistente con el dump) y
  `ground-<v>.tar.gz`. (Requiere docker + stack prod corriendo; `fixme`
  si no.)
- **T3:** El `manifest.json` contiene: `version`, `date`, `sha256_dump`,
  `image_id` y `compose_file`. El SHA-256 recalculado de `ground.dump`
  coincide.
- **T4:** `import-app.sh` sobre un stack destino (stack test local, BD
  vacía) restaura el contenido: tras el import, una query
  `SELECT count(*) FROM "Project"` iguala a la del origen. (Requiere
  docker; `fixme` si no.)
- **T5:** `import-app.sh` con un dump corrupto (SHA-256 alterado) aborta
  antes de tocar la BD (BD destino intacta, mensaje de error claro).
- **T6:** `import-app.sh` sobre una BD destino **con datos** aborta sin
  `--force` (BD destino intacta). Con `--force` restaura y avisa en
  stdout.

## §6 DoD (Definition of Done)

- [ ] `scripts/export-app.sh` y `scripts/import-app.sh` existen y son
      executables.
- [ ] `docker-compose.prod.yml` / `test.yml` no requieren cambios
      (la imagen se resuelve ya desde `IMAGE_TAG`; el `docker load`
      deja la imagen local visible para compose).
- [ ] `docs/product/vision.md` §7 y `docs/ground/technical.md` §4
      alineados con el flujo offline.
- [ ] `tests/e2e/26-app-migration.spec.ts` T1–T6 pasan (los que
      requieren docker pasan con docker; el resto inspecciona
      artefactos).
- [ ] `docs/PLAN.md` actualizado.

## §7 Notas

- **Imagen local sin registry:** el `Dockerfile` taggea localmente la
  imagen como `ghcr.io/<user>/path:<version>` sin push, de modo que
  `docker save` y el `image:` de los compose files siguen sin cambios.
  Esto mantiene un único nombre de imagen entre el camino online y el
  offline.
- **Dump `-Fc`:** formato custom de Postgres: transaccional, restaura
  rápido, soporta `pg_restore --clean --if-exists`. Reemplaza al
  SQL+gzip de `backup.sh` para el caso de migración (el backup queda
  como está; no se toca).
- **Idempotencia del import:** el restore se hace sobre la BD **después**
  de `migrate deploy`; `pg_restore -c --if-exists` limpia el estado
  previo. `R8` protege contra borrar datos de otra instancia por error.
