---
status: in-progress
owner: TBD
---

# Path — Spec de adjuntos: imágenes y archivos (attachments)

> **Relación con [`docs/product/functional.md §2.9`](../functional.md#29-adjuntos-imágenes-y-archivos) y [`docs/product/technical.md §8`](../technical.md#8-adjuntos-y-almacenamiento-de-binarios):**
> contrato de aceptación para adjuntar, previsualizar, descargar, eliminar, migrar y exportar/importar imágenes y archivos completos en **Haze**, **Ground** y **Summit**.

Convenciones: `R#` = requisito, `X#` = no-requisito, `T#` = test de aceptación (Playwright, 1:1 con `tests/e2e/42-attachments.spec.ts`).

**E2E:** [`tests/e2e/42-attachments.spec.ts`](../../../tests/e2e/42-attachments.spec.ts)

## §1 Modelo de datos y almacenamiento

- **R1:** El esquema Prisma incorpora el modelo `Attachment` (`id`, `filename`, `mimeType`, `size`, `storageKey`, `hazeId?`, `documentId?`, `cardId?`, `createdAt`) con índices sobre las claves foráneas opcionales (`hazeId`, `documentId`, `cardId`). Un adjunto pertenece exactamente a una entidad origen (`haze`, `document` o `card`). *(Verificado por T1, T2, T3, T5).*
- **R2:** Los binarios se almacenan en filesystem local bajo el directorio configurado en `ATTACHMENTS_DIR` (por defecto `./data/uploads` en desarrollo y `/app/data/uploads` en contenedores Docker, respaldado por volumen persistente en `docker-compose.dev.yml`, `docker-compose.prod.yml` y `docker-compose.test.yml`). *(Verificado por T1, T5, T6 + inspección de `docker-compose.*.yml`).*
- **R3:** El tamaño máximo por archivo es configurable mediante `MAX_ATTACHMENT_SIZE_MB` (por defecto `25` MB) o desde **Ajustes → General** (`maxAttachmentMb`, persistido en BD con precedencia `BD > .env > default`); si `MAX_ATTACHMENT_SIZE_MB` está definido en `.env`, el control se renderiza bloqueado (`disabled`, etiqueta «Definido en .env» / «Set via .env»). Cualquier intento de subir un archivo que supere el límite se rechaza con HTTP `413` y un mensaje de error visible en UI sin crear registro ni archivo en disco. *(Verificado por T4 y T7).*

## §2 API de subida, descarga y borrado

- **R4:** `POST /api/attachments` acepta `multipart/form-data` con `file`, `entityType` (`haze` | `document` | `card`) y `entityId`:
  - Valida existencia de la entidad destino (`404` si no existe) y límite de tamaño (`R3`).
  - Genera un `storageKey` único e independiente del nombre original del archivo (sin posibilidad de *path traversal*).
  - Escribe el binario en `ATTACHMENTS_DIR` y crea el registro `Attachment` en BD; si falla la escritura en disco o en BD, no deja residuos huérfanos.
  - Devuelve HTTP `201` con los metadatos del adjunto y su URL relativa (`/api/attachments/<id>`). *(Verificado por T1, T2, T3, T4).*
- **R5:** `GET /api/attachments/[id]` hace *streaming* del binario desde `ATTACHMENTS_DIR`:
  - Responde `404` si el registro o el archivo no existen.
  - Incluye `Content-Type`, `Content-Length`, `Cache-Control` y `X-Content-Type-Options: nosniff`.
  - Aplica `Content-Disposition: inline` únicamente a imágenes raster seguras (`image/png`, `image/jpeg`, `image/gif`, `image/webp`, `image/avif`) y `application/pdf`; para cualquier otro tipo MIME (incluidos `image/svg+xml`, `text/html`, scripts o binarios ejecutables) fuerza `Content-Disposition: attachment` con el nombre de archivo sanitizado. *(Verificado por T1, T2, T4).*
- **R6:** `GET /api/attachments?entityType=...&entityId=...` devuelve la lista de adjuntos asociados a la entidad ordenada por `createdAt` ascendente. *(Verificado por T2, T3).*
- **R7:** `DELETE /api/attachments/[id]` elimina el registro en BD y el archivo en disco. Además, al eliminar un `Haze`, `Document`, `Project` o `Card`, se eliminan en cascada sus registros `Attachment` y los binarios correspondientes en `ATTACHMENTS_DIR`. *(Verificado por T2, T5).*

## §3 Experiencia híbrida en Haze, Ground y Summit

- **R8 — Inline en el editor MDX:**
  - `MarkdownEditor` (Ground y Summit) y `HazeEditor` (Haze) habilitan `imagePlugin` de `@mdxeditor/editor` conectado a `POST /api/attachments`.
  - Pegar (`Cmd/Ctrl+V`) o arrastrar una imagen en el editor sube el archivo y lo inserta como `![alt](/api/attachments/<id>)` en `contentMdx` / `descriptionMdx`.
  - En Ground y Summit el toolbar ofrece además un botón para adjuntar archivo/imagen desde el selector del sistema; si es imagen se inserta inline y si es otro archivo se inserta como enlace `[filename](/api/attachments/<id>)` además de quedar en la bandeja de adjuntos (`R9`).
  - En Haze, arrastrar/soltar o seleccionar un archivo desde el control de captura permite adjuntarlo sin romper el flujo rápido de captura ni añadir toolbar pesada al editor. *(Verificado por T1, T2, T3).*
  - Pegar imágenes **fuera** del editor (en la card de Haze, en el panel del documento de Ground o en el panel de card de Summit) sube las imágenes directamente a la bandeja de adjuntos de la entidad — sin insertarlas en el Markdown — y actualiza la bandeja. *(Sin T# dedicado aún.)*
- **R9 — Bandeja/lista de adjuntos e indicadores:**
  - **Ground** (cabecera o sección colapsable bajo el título del documento), **Summit** (`CardPanel`) y **Haze** (`HazeCapture`) muestran la lista de adjuntos vinculados a la entidad con nombre, tamaño legible, miniatura/icono por tipo, enlace de apertura/descarga y botón de eliminar.
  - En **Summit**, `CardIndicators` en la tarjeta del tablero muestra un indicador compacto con icono y número de adjuntos cuando la card tiene al menos uno.
  - En **Haze Overview**, `HazeCard` muestra un indicador compacto de adjuntos (y/o miniatura si tiene imagen) respetando el tamaño uniforme de las cards. *(Verificado por T2, T3).*
- **R10 — Flujos entre sub-apps:**
  - Al hacer *ground* de un Haze (individual o batch/merge hacia `Document`), los `Attachment` del Haze se reasignan al `Document` destino (`hazeId = null`, `documentId = <targetDocId>`) y las URLs `/api/attachments/<id>` en su Markdown siguen funcionando sin duplicar binarios.
  - Al crear una `Card` desde un `Document` (`<Task>`), los adjuntos del documento permanecen en el documento (la card referencia al documento, no copia sus adjuntos). *(Verificado por T3).*

## §4 Portabilidad (`.zip`) y migración

- **R11:** `GET /api/export` (invocado desde `SettingsModal` y desde `scripts/export-data.sh`) genera un archivo `.zip` (`path-export-YYYY-MM-DD.zip`) que contiene:
  - `data.json` con `schemaVersion: 2` y todas las colecciones de BD, incluyendo `attachments` (metadatos + `storageKey`).
  - `attachments/<storageKey>` con los binarios referenciados por el payload que existen en `ATTACHMENTS_DIR` (los huérfanos en disco no se incluyen). *(Verificado por T6).*
- **R12:** `POST /api/import` (invocado desde `SettingsModal` y desde `scripts/import-data.sh`) acepta tanto paquetes `.zip` (`schemaVersion: 2`) como archivos `.json` (`schemaVersion: 1`, retrocompatibilidad):
  - Ejecuta el merge transaccional de metadatos en BD sin sobrescribir entidades existentes e importa en `ATTACHMENTS_DIR` los binarios cuyo `storageKey` no exista todavía.
  - Si un binario referenciado en el `.zip` falta o el paquete está corrupto, rechaza la importación con HTTP `400` sin dejar estado parcial en BD. *(Verificado por T6).*
- **R13:** Los scripts de migración/backup (`scripts/backup.sh`, `scripts/sync-data.sh` y los descritos en `app-migration.md`) incluyen el directorio/volumen de adjuntos junto al dump de Postgres. *(Verificado por inspección de scripts y prueba manual de migración).*

## §5 Exclusiones (`X#`)

- **X1:** Almacenamiento externo en S3 o *object storage* remoto (solo filesystem local self-hosted).
- **X2:** Edición/recorte de imágenes integrada o transcodificación de vídeo/audio.
- **X3:** Versionado de adjuntos o indexación/OCR del contenido interno de PDFs y binarios.
- **X4:** Subida o descarga de binarios a través del servidor MCP (`/api/mcp`).

## §6 Tests de aceptación (`T#`)

- **T1** (`upload-image-inline-ground`): en Ground, subir/pegar una imagen en el editor inserta `![…](/api/attachments/…)`, renderiza la imagen (`200`), aparece en la bandeja de adjuntos del documento y persiste tras recargar.
- **T2** (`upload-file-tray-and-download-summit`): en Summit (`CardPanel`), adjuntar un archivo genérico lo muestra en la bandeja de la card, actualiza el contador en `CardIndicators` del tablero, permite descargarlo y eliminarlo (`404` tras borrar).
- **T3** (`haze-attachment-and-grounding`): en Haze, adjuntar una imagen/archivo, verificar el indicador en `HazeCard` dentro de Overview, hacer *ground* hacia un proyecto de Ground y comprobar que el adjunto queda vinculado al `Document` resultante y accesible.
- **T4** (`security-headers-and-size-limit`): intentar subir un archivo superior al límite devuelve `413` y mensaje de error en UI; solicitar un archivo `.svg` o `.html` vía `GET /api/attachments/[id]` devuelve `Content-Disposition: attachment` y `X-Content-Type-Options: nosniff`.
- **T5** (`cascade-delete-cleanup`): eliminar un documento, haze o card con adjuntos elimina los registros y sus archivos asociados (`GET /api/attachments/[id]` responde `404`).
- **T6** (`zip-export-import-roundtrip`): desde Ajustes, exportar datos descarga un `.zip` válido; tras limpiar BD y uploads e importar el `.zip`, las entidades y binarios quedan restaurados; importar un `.json` `schemaVersion: 1` sigue funcionando por retrocompatibilidad.
- **T7** (`max-attachment-mb-ui-config`): con `maxAttachmentMb` reducido a `1` vía `PATCH /api/auto-tag/config`, subir un archivo de 2 MB devuelve `413`; tras `DELETE /api/auto-tag/config` (default `25` MB), el mismo archivo se acepta con `201`.
