---
status: done
owner: TBD
---

# Path — Spec de portabilidad de datos (data-portability)

> **Relación con [`docs/product/functional.md §2.7`](../functional.md#27-portabilidad-de-datos-export--import-json) y [`docs/product/technical.md §5.3`](../technical.md#53-portabilidad-lógica-de-datos-json):**
> contrato de aceptación para exportar e importar todos los datos de usuario de las tres sub-apps (**Haze**, **Ground**, **Summit**, **Tags** compartidos y **Adjuntos**) en un paquete portable, desde la UI (modal de Ajustes) y desde CLI. Ampliado por [`spec/attachments.md`](attachments.md) (R11/R12) para incluir binarios en `.zip`.

Convenciones: `R#` = requisito, `X#` = no-requisito, `T#` = test de aceptación (Playwright, 1:1 con `tests/e2e/38-data-portability.spec.ts`).

**E2E:** [`tests/e2e/38-data-portability.spec.ts`](../../../tests/e2e/38-data-portability.spec.ts)

## §1 Formato y alcance del export

- **R1:** Por defecto, `GET /api/export` genera un archivo `.zip` (`path-export-YYYY-MM-DD.zip`) que contiene:
  - `data.json`: JSON UTF-8 con estructura versionada — `schemaVersion: 2`, `exportedAt` (timestamp ISO 8601 UTC), `appVersion` (versión leída de `package.json`) y `data` con las colecciones completas de BD: `projects`, `documents`, `hazes`, `tags`, `hazeTags`, `documentTags`, `columns`, `cards`, `cardTags`, `comments`, `savedViews` y `attachments` (metadatos + `storageKey`).
  - `attachments/<storageKey>`: todos los binarios presentes en `ATTACHMENTS_DIR` referenciados por el payload.
  - Retrocompatibilidad: `GET /api/export?format=json` devuelve el formato JSON v1 único (`schemaVersion: 1`, sin adjuntos, `path-export-YYYY-MM-DD.json`).
- **R2:** Todos los campos necesarios para reconstruir el estado y las relaciones se preservan íntegros (IDs originales, `contentMdx`, `descriptionMdx`, `parentId`, `sortOrder`, `priority`, `dueDate`, `completedAt`, `archivedAt`, `sourceDocumentId`, `Tag.color`, `SavedView.criteria`, timestamps `createdAt`/`updatedAt`).
- **R3:** El export es de solo lectura: no modifica ni bloquea datos en la BD.

## §2 Importación en modo merge y resolución de colisiones

- **R4:** `POST /api/import` valida el payload antes de escribir nada en BD:
  - Acepta paquetes `.zip` (`schemaVersion: 2`) y archivos `.json` (`schemaVersion: 1`). Rechaza JSON malformado, `schemaVersion` ausente o no soportada (`!= 1` y `!= 2`), falta de `data`, binarios de adjuntos faltantes o paquete corrupto con HTTP `400` y mensaje de error estructurado, sin tocar la BD.
- **R5:** La importación se ejecuta en una única transacción atómica (`prisma.$transaction`). Si falla cualquier paso, se revierte todo sin dejar datos parciales.
- **R6:** Reglas deterministas de merge sobre una BD con datos existentes (sin borrar ni sobrescribir entidades ya presentes):
  1. **Tags (`Tag`):** se emparejan primero por `id` y después por `name` case-insensitive. Si existe coincidencia, se reutiliza el `Tag` existente (manteniendo su `id` y `color`, o adoptando el `color` importado si el existente es `null`) y se remapean las referencias en `hazeTags`, `documentTags` y `cardTags`.
  2. **Columnas (`Column`):** se emparejan primero por `id` y después por `name` case-insensitive (para evitar duplicar columnas semilla como *Todo* / *In Progress* / *Done*). Si existe coincidencia, se reutiliza la columna existente y se remapean las `Card.columnId`.
  3. **Proyectos (`Project`), Hazes (`Haze`), Vistas (`SavedView`):** si el `id` ya existe en BD, se omite (se conserva el existente); si no existe, se crea conservando su `id`.
  4. **Documentos (`Document`):** se insertan en orden topológico (padres antes que hijos respecto a `parentId`). Si un `id` ya existe, se omite. Si `projectId` o `parentId` referencian un registro inexistente tras el mapeo, la validación/transacción falla (HTTP `400`/`422`).
  5. **Cards (`Card`) y Comentarios (`Comment`):** si el `id` ya existe, se omite. Si `Card.sourceDocumentId` apunta a un `Document` que existe en BD (previo o recién importado), se conserva el vínculo; si no existe, queda `null`.
  6. **Pivotes (`HazeTag`, `DocumentTag`, `CardTag`):** se insertan usando los IDs resueltos, ignorando duplicados (`skipDuplicates`).
- **R7:** La respuesta de `POST /api/import` devuelve HTTP `200` con un resumen cuantitativo por entidad (`created` y `skipped` / `merged`) para mostrar feedback claro al usuario.

## §3 Interfaz en Ajustes (UI)

- **R8:** El modal de Ajustes ([`SettingsModal.tsx`](../../../src/components/SettingsModal.tsx)) incorpora una sección de **Datos** / **Data** (respetando el sistema de i18n `es`/`en` de [`settings-i18n.md`](settings-i18n.md)) con:
  - **Botón "Exportar datos" / "Export data":** dispara la descarga de `path-export-YYYY-MM-DD.zip` desde `GET /api/export`. Muestra estado de carga y error si falla.
  - **Acción "Importar datos" / "Import data":** permite seleccionar un archivo `.zip` o `.json`, ejecuta `POST /api/import` y muestra el resumen de entidades importadas/omitidas (o un mensaje de error claro si el archivo es inválido).
- **R9:** Tras un import exitoso desde la UI, la vista activa refleja los datos importados (refrescando los datos o recargando el router sin perder el modal ni romper el estado).

## §4 Interfaz CLI

- **R10:** Existen scripts CLI `scripts/export-data.sh` y `scripts/import-data.sh` (y scripts `npm run export-data` / `npm run import-data`) que producen y consumen el mismo paquete definido en §1 y aplican las mismas reglas de merge de §2.
  - `export-data.sh [ruta-salida.zip]` escribe el `.zip` (default en `data/exports/path-data-YYYY-MM-DD_HHMM.zip`).
  - `import-data.sh <archivo.zip|archivo.json>` valida e importa el paquete en modo merge e imprime el resumen en stdout (código de salida distinto de `0` ante error de validación o conexión).

## §5 Out of scope

- **X1:** Preferencias de interfaz en `localStorage` (`path.locale`, `path.theme`).
- **X2:** Exportación en formato ZIP con archivos `.mdx` separados o Markdown plano (cubierto como post-MVP en `vision.md`). El `.zip` de R1 contiene `data.json` + binarios de adjuntos, no documentos `.mdx` sueltos.
- **X3:** Modo "reemplazar todo / wipe" desde la UI (el modo soportado en esta spec es merge; para reemplazo completo de entorno sigue existiendo `app-migration.md`).
- **X4:** Cifrado del archivo JSON o sincronización automática con nube externa.
- **X5:** Importación selectiva por sub-app o por proyecto individual desde UI.

## Tests

- **T1** (export-json-all-subapps): con datos creados en Haze (haze + tag), Ground (proyecto + documento + subdocumento + tag) y Summit (columna + card vinculada al doc + comentario + tag + vista guardada), `GET /api/export?format=json` devuelve HTTP `200`, `schemaVersion: 1` y todas las entidades y relaciones íntegras (la variante `.zip` por defecto está cubierta por `attachments.md` T6).
- **T2** (import-merge-empty-and-reload): tras limpiar la BD e importar el JSON exportado vía `POST /api/import`, todas las entidades de Haze, Ground y Summit quedan restauradas con sus IDs, jerarquía `parentId`, `sourceDocumentId`, tags y comentarios intactos.
- **T3** (import-merge-collisions): importando sobre una BD que ya tiene datos (incluyendo un `Tag` con el mismo nombre en distinto case, columnas por defecto con el mismo nombre y un `Haze` con el mismo `id`), no se duplican tags ni columnas, se conserva el `Haze` existente y se añaden las entidades nuevas; el resumen reporta `created` y `skipped`.
- **T4** (import-invalid-payload-atomic): enviar a `POST /api/import` un JSON malformado o con `schemaVersion` no soportada devuelve HTTP `400` y deja la BD intacta.
- **T5** (ui-settings-export-import): desde `/ground`, abrir Ajustes, pulsar "Exportar datos" descarga un `.zip` válido; limpiar/crear estado e importar ese archivo desde Ajustes muestra el resumen de éxito y los datos aparecen en la UI sin error.
- **T6** (cli-scripts-export-import): `scripts/export-data.sh` y `scripts/import-data.sh` existen, son ejecutables y realizan un ciclo export → merge import válido contra la BD de pruebas.
