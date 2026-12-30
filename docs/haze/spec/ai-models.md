---
status: done
owner: TBD
---

# Haze — Spec de Gestión local de modelos IA (ai-models)

> **Capacidad:** inspección de repositorios en Hugging Face, descarga en segundo
> plano de archivos `.gguf` con progreso y cancelación hacia el almacenamiento local
> (`PATH_MODELS_DIR`), listado/borrado de modelos locales y asignación directa en
> **Ajustes → IA** (`SettingsModal`), centralizando el ciclo de vida de modelos en
> la app sin servicio `ai-init`.
> La configuración del pipeline de auto-etiquetado vive en
> [`auto-tagging.md`](auto-tagging.md).

Convenciones: `R#` = requisito, `X#` = no-requisito (out of scope), `T#` = test de aceptación (E2E Playwright, 1:1 con `tests/e2e/48-ai-models.spec.ts`).

**E2E:** [`tests/e2e/48-ai-models.spec.ts`](../../../tests/e2e/48-ai-models.spec.ts) — un archivo por spec; cada `T#` de abajo es un `test()` de ese archivo.

## §1 Inspección de repositorios en Hugging Face

- **R1 (Inspección previa y validación de formato):** Desde **Ajustes → IA**, el usuario puede introducir un identificador de repositorio de Hugging Face (`<org>/<repo>` o `<org>/<repo>:<quant_or_filename>`) y consultar sus archivos mediante `POST /api/auto-tag/hf/inspect` (`{ repo }`).
  - Valida el formato `<org>/<repo>` (400 si es inválido o contiene segmentos inseguros).
  - Consulta la API de Hugging Face (`<hfBaseUrl>/api/models/<repo>?blobs=true`, por defecto `https://huggingface.co`), usando `hfToken` si está definido; ambos se configuran desde **Ajustes → IA** (persistidos en BD) o, si están definidos en `.env` (`PATH_HF_BASE_URL` / `PATH_HF_TOKEN`), quedan bloqueados en la UI y prevalecen sobre la BD.
  - Devuelve los archivos `.gguf` encontrados (`filename`, `basename`, `sizeBytes`, `alreadyDownloaded`) ordenados de forma legible.
  - Si el repositorio existe pero no contiene ningún `.gguf` (p. ej. modelos MLX/`safetensors`), devuelve una advertencia clara indicando que no es compatible con `llama-server` local (GGUF).
  - Si el repositorio no existe, es privado sin token válido o falla la red, devuelve un error descriptivo sin bloquear la UI.

## §2 Descarga en segundo plano hacia `PATH_MODELS_DIR`

- **R2 (Cola/descarga atómica en segundo plano):** El usuario puede iniciar la descarga de un `.gguf` concreto mediante `POST /api/auto-tag/hf/download` (`{ repo, filename }`).
  - Verifica que `filename` termine en `.gguf` y sanitiza el nombre con `path.basename` para impedir *path traversal* (400 en caso contrario).
  - Si el archivo ya existe en `PATH_MODELS_DIR` con tamaño > 0 o ya está descargándose en ese momento, no duplica la descarga.
  - Descarga mediante streaming hacia `<PATH_MODELS_DIR>/<basename>.part` y realiza rename atómico a `<PATH_MODELS_DIR>/<basename>` al completarse; la descarga usa el `hfBaseUrl`/`hfToken` efectivos (BD > `.env` > default) cargando los overrides de BD al arrancar la descarga.
  - Devuelve `202 Accepted` inmediatamente con el identificador/estado de la descarga sin bloquear la UI ni el resto de la app.
- **R3 (Progreso en vivo y cancelación):** El backend expone el estado de descargas activas y recientes (`downloadedBytes`, `totalBytes`, `percent`, `status`: `queued | downloading | completed | cancelled | error`, `error?`) en `GET /api/auto-tag/local-models` y emite eventos en vivo por `/api/auto-tag/stream` (y `GET /api/auto-tag/status`).
  - `DELETE /api/auto-tag/hf/download?filename=<basename>` cancela una descarga activa (aborta el `AbortController`), elimina el archivo temporal `.part` y actualiza el estado a `cancelled`.
- **R4 (Asignación directa a Decisor / LLM):** Al completarse una descarga (o sobre cualquier `.gguf` ya presente en `PATH_MODELS_DIR`), la UI permite asignarlo con un clic como modelo de **Decisor** o **LLM** en **Ajustes → IA** y refrescar la lista `/v1/models` del sidecar correspondiente.

## §3 Gestión de modelos locales

- **R5 (Listado y borrado en `PATH_MODELS_DIR`):** `GET /api/auto-tag/local-models` lista los archivos `.gguf` presentes en `PATH_MODELS_DIR` (`filename`, `sizeBytes`, `updatedAt`) junto con las descargas activas/recientes.
  - `DELETE /api/auto-tag/local-models?filename=<basename>` valida el nombre (sin rutas relativas, solo `.gguf` dentro de `PATH_MODELS_DIR`) y elimina el archivo del disco. Si el archivo está descargándose activamente, rechaza con `409` (debe cancelarse primero).

## §4 Infraestructura sin `ai-init`

- **R6 (Centralización en `app` y retirada de `ai-init`):** Se elimina el servicio `ai-init` (y su `depends_on`) de `docker-compose.dev.yml` y `docker-compose.prod.yml`, así como `scripts/download-models.mjs` (y su copia en `Dockerfile`).
  - El servicio `app` monta `${MODELS_DIR:-./data/models}:/models` y recibe `PATH_MODELS_DIR=/models` y `PATH_HF_TOKEN=${HF_TOKEN:-}`.
  - El servicio `ai` (`llama-server` en Router Mode con `LLAMA_ARG_MODELS_DIR=/models`) arranca de forma independiente sin esperar a `ai-init`.
  - No existe descarga automática al arrancar el servidor; todas las descargas son bajo demanda desde **Ajustes → IA** (o endpoints API).

## §5 Out of scope

- **X1:** Descarga o ejecución de modelos no-GGUF (MLX, `safetensors`, PyTorch).
- **X2:** Búsqueda abierta/navegación completa del catálogo de Hugging Face (solo inspección de un identificador `<org>/<repo>` dado).
- **X3:** Gestión de modelos de servidores externos remotos (LM Studio, Ollama, etc.) fuera de `PATH_MODELS_DIR`.
- **X4:** Descarga automática en el arranque desde variables de entorno (`DECISION_HF_REPO` / `LLM_HF_REPO`).

## Tests

- **T1** (hf-inspect-gguf-and-non-gguf): en **Ajustes → IA**, inspeccionar un repo mock con archivos `.gguf` lista los archivos disponibles con su tamaño y marca si ya están descargados; inspeccionar un repo sin `.gguf` (p. ej. MLX) muestra advertencia clara de incompatibilidad.
- **T2** (hf-download-progress-and-assign): iniciar la descarga de un `.gguf` desde **Ajustes → IA** muestra progreso en vivo, escribe el archivo de forma atómica en `PATH_MODELS_DIR` (sin dejar `.part`), aparece en la lista de modelos locales y permite asignarlo a Decisor o LLM.
- **T3** (hf-download-cancel-cleanup): cancelar una descarga en curso aborta la petición, limpia el archivo `.part` en `PATH_MODELS_DIR` y no deja el modelo como disponible.
- **T4** (local-models-list-and-delete): listar modelos locales en `PATH_MODELS_DIR` desde **Ajustes → IA** y borrar un `.gguf` lo elimina del disco y de la lista; intentar path traversal o borrar un archivo inexistente devuelve error `400`/`404`.
- **T5** (hf-download-ui-configured-endpoint): sin `PATH_HF_BASE_URL` ni `PATH_HF_TOKEN` en el entorno, guardar `hfBaseUrl` desde Ajustes → IA y reiniciar el servidor: la descarga de un `.gguf` contra el endpoint mock de Hugging Face (sin que ninguna petición previa haya cargado la configuración) completa y escribe el archivo en `PATH_MODELS_DIR`.
