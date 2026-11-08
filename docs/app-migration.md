# Path — Migración de App + Contenido (Offline)

**Versión:** 1.0
**Objetivo:** Definir el "cómo" del flujo offline de migración: mover el sistema completo (app + contenido) entre máquinas sin acceso a registry remoto. Este documento es canónico para el camino offline de migración.

**Alcance:** cross-sub-app (infraestructura). No vive en `docs/ground/` porque no le pertenece a una sub-app. Complementa `docs/release-pipeline.md` (camino online, registry-based).

**Relación con `release-pipeline.md`:** `release-pipeline.md` cubre el camino estándar (con internet: tag → CI → GHCR → `deploy.sh`). Este doc cubre el camino alternativo (sin internet: export local → transporte manual → import). Los dos caminos comparten:
- El mismo nombre de imagen (`ghcr.io/<user>/path:<version>`).
- El mismo `IMAGE_TAG` en los compose files.
- El mismo mecanismo de migración de schema (`prisma migrate deploy` en el entrypoint).

## 1. Modelo del paquete

El sistema se exporta como **unidad autocontenida**: imagen de la app + contenido de la BD + metadatos de integridad.

| Componente | Origen | Formato |
|---|---|---|
| Imagen de la app | `docker save ghcr.io/<user>/path:<version>` | `app-<version>.tar` (~100–300 MB) |
| Contenido | `pg_dump -Fc` del entorno fuente | `ground.dump` (proporcional al contenido) |
| Integridad | generado por el export | `manifest.json` (KB) |

**Todo el contenido vive en Postgres** — no hay uploads ni volumen de contenido aparte (X4 de la spec). El dump cubre la migración completa.

### 1.1 `manifest.json`

```json
{
  "version": "0.1.1",
  "date": "2026-11-08T15:27:31Z",
  "sha256_dump": "2e4e83cf62e5...",
  "image_id": "sha256:248f8d55559c...",
  "compose_file": "docker-compose.prod.yml"
}
```

- `sha256_dump`: SHA-256 de `ground.dump`. El import verifica este hash **antes** de tocar nada.
- `image_id`: `docker image inspect` de la imagen (verifica que el `docker load` trae la imagen correcta).
- `compose_file`: el compose file usado por el entorno fuente (referencia).
- `version`: semver de la app.
- `date`: timestamp ISO 8601 UTC del export.

### 1.2 Estructura del directorio

```
data/exports/
  ground-<version>/
    app-<version>.tar
    ground.dump
    manifest.json
  ground-<version>.tar.gz   ← único artefacto para transporte (scp/rsync/USB)
```

## 2. Export (`scripts/export-app.sh`)

**Entorno fuente:** default `prod`. La BD debe estar corriendo; si no, el export falla con mensaje claro.

**Flujo:**
1. Verificar que la BD del entorno indicado está corriendo.
2. `docker build` local (si la imagen no existe) taggeada como `ghcr.io/<user>/path:<version>` **sin push**.
3. `docker save` → `app-<version>.tar`.
4. `pg_dump -U ground -Fc ground` → `ground.dump`.
5. Generar `manifest.json` (SHA-256 del dump, `image_id`, `version`, `date`, `compose_file`).
6. Empaquetar en `data/exports/ground-<version>.tar.gz`. Imprimir tamaño + SHA-256.

**Idempotencia:** re-ejecutar con la misma versión sobrescribe el paquete anterior. No se conservan paquetes viejos.

**No modifica el entorno fuente:** no toca la BD ni detiene contenedores.

## 3. Import (`scripts/import-app.sh`)

**Entorno destino:** `--env=prod|test` (default `test`). La BD destino debe estar vacía o usar `--force`.

**Flujo:**
1. Verificar `manifest.json` (SHA-256 del dump; si no coincide, **aborta antes de tocar nada**).
2. `docker load` de la imagen de la app.
3. Verificar que la imagen es accesible tras el `docker load`.
4. `docker compose up -d db` + esperar healthcheck (máx. 30s).
5. Verificar si la BD destino tiene datos:
   - **Sin datos:** continúa.
   - **Con datos + sin `--force`:** aborta.
   - **Con datos + `--force`:** avisa en stdout y continúa.
6. `pg_restore -c --if-exists` (restaura el dump; `-c` limpia estado previo, `--if-exists` evita errores si el objeto no existe).
7. `docker compose up -d app` (el entrypoint ejecuta `prisma migrate deploy`).
8. Health-check `curl` hasta HTTP 200 (máx. 60s).

**Idempotencia:** sobre un sistema ya importado con la misma versión, el import de nuevo restaura el contenido (gracias a `pg_restore -c --if-exists`).

**Protección R8:** si el volumen `pgdata-*` tiene datos de otra versión/instancia, el import detiene antes de borrar y pide `--force` + aviso.

## 4. Imagen local sin registry

El `Dockerfile` taggea localmente la imagen como `ghcr.io/<user>/path:<version>` **sin push**, de modo que el `image:` de los compose files es idéntico en el camino online (pull de GHCR) y el offline (`docker load`). Un solo nombre de imagen, dos orígenes.

## 5. Dump en formato custom (`-Fc`)

- Transaccional: el dump es consistente aunque la BD esté escribiendo.
- Restore rápido: `pg_restore` es más rápido que `psql < dump.sql`.
- Compatible con `pg_restore --clean --if-exists`: el import puede restaurar sobre una BD con estado previo.
- `backup.sh` (SQL+gzip) **no se modifica**: backup y migración son flujos distintos.

## 6. Transporte

Manual: `scp`, `rsync`, USB. Sin cifrado en el MVP (decisión de producto, X3 de la spec). Sin CDN ni transferencia automática (X1).

## 7. No sustituye a `deploy.sh`

`deploy.sh` (registry-based) sigue siendo el camino estándar con internet. Este flujo es el camino offline. No se ejecutan a la vez: uno o otro según el entorno.
