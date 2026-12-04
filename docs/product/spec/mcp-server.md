---
status: done
owner: TBD
---

# Path — Spec de servidor MCP embebido (mcp-server)

> **Relación con [`docs/product/functional.md §2.8`](../functional.md#28-servidor-mcp-embebido-acceso-externo-para-modelos) y [`docs/product/technical.md §7`](../technical.md#7-servidor-mcp-embebido):**
> contrato de aceptación para el servidor MCP autocontenido en Path, que permite a modelos y clientes externos leer y operar sobre **Ground** y **Summit**, y leer **Haze** para triaje, sin operaciones destructivas.

Convenciones: `R#` = requisito, `X#` = no-requisito, `T#` = test de aceptación (Playwright, 1:1 con `tests/e2e/39-mcp-server.spec.ts`).

**E2E:** [`tests/e2e/39-mcp-server.spec.ts`](../../../tests/e2e/39-mcp-server.spec.ts)

## §1 Transporte, endpoint y seguridad

- **R1:** La app expone el endpoint `/api/mcp` (`POST`, `GET`, `DELETE` según el protocolo **MCP Streamable HTTP** en modo stateless) implementado con `@modelcontextprotocol/sdk` dentro de Next.js App Router, sin requerir procesos ni puertos adicionales.
- **R2:** La activación y autenticación se controlan mediante la variable de entorno `PATH_MCP_TOKEN`:
  - Si `PATH_MCP_TOKEN` no está definida o está vacía, cualquier petición a `/api/mcp` responde HTTP `503` con un error JSON (`MCP server is disabled`) sin ejecutar herramientas.
  - Si `PATH_MCP_TOKEN` está definida, toda petición exige la cabecera `Authorization: Bearer <token>` coincidente (comparación en tiempo constante); si falta o no coincide, responde HTTP `401`.
- **R3:** El endpoint responde según el protocolo MCP estándar (`initialize`, `tools/list`, `tools/call`) y devuelve errores MCP estructurados cuando faltan parámetros obligatorios, los tipos son inválidos o las entidades referenciadas no existen.

## §2 Herramientas de Ground (Proyectos y Documentos)

- **R4:** Lectura de Ground:
  - `list_projects`: devuelve la lista de proyectos (`id`, `name`, `createdAt`, `updatedAt`).
  - `get_project_tree`: dado `projectId`, devuelve los documentos del proyecto (`id`, `title`, `parentId`, `sortOrder`, `updatedAt`, `tags`) sin `contentMdx` para mantener respuestas ligeras.
  - `read_doc`: dado `docId`, devuelve los metadatos del documento, sus `tags` y su `contentMdx` completo.
- **R5:** Escritura controlada en Ground:
  - `create_project`: crea un proyecto con `name` no vacío y devuelve el proyecto creado.
  - `create_doc`: crea un documento en `projectId` al final de su grupo de hermanos (orden denso, igual que `POST /api/projects/[id]/docs` y `POST /api/docs/[id]/children`), con opcionales `title`, `contentMdx`, `parentId` perteneciente al mismo proyecto y `tags`, y devuelve el documento creado.
  - `update_doc`: actualiza `docId` (opcionales: `title`, `contentMdx`, `tags` y `mode`: `"append"` | `"replace"`, por defecto `"append"` cuando se envía `contentMdx`); cuando se envía `tags` reemplaza el conjunto completo de tags del documento (lista vacía = sin tags), y el cambio se aplica en una única transacción junto con `title`/`contentMdx`:
    - En `mode: "append"`, añade el nuevo `contentMdx` al final del contenido existente (separado por doble salto de línea si el documento no estaba vacío).
    - En `mode: "replace"`, sustituye el `contentMdx` completo.
  - En `create_doc` y `update_doc`, el `contentMdx` (aplicado tras el `mode` en `update_doc`) se valida antes de escribir: debe parsear con la misma pipeline MDX/GFM del editor y solo puede contener `<Task cardId="…" />` y `<Subdocs />` (cualquier otro JSX/HTML, expresión `{...}` o `import`/`export` se rechaza con error estructurado, ver `mdx-editor.md` R17); `<Task>` también se rechaza si `cardId` no es un string no vacío.
- **R6:** Protección de bloques `<Task>` embebidos en `update_doc`:
  - Cuando `mode` es `"replace"`, el servidor comprueba que todas las etiquetas `<Task ...>` presentes en el `contentMdx` actual siguen presentes en el nuevo `contentMdx`.
  - Si alguna etiqueta `<Task>` existente desaparecería y `force` no es `true`, rechaza la operación con un error estructurado indicando las tareas afectadas, sin modificar la BD. Con `force: true`, aplica el reemplazo.

## §3 Herramientas de Summit (Tablero, Cards y Comentarios)

- **R7:** Lectura de Summit:
  - `get_board`: devuelve las columnas ordenadas por `sortOrder` (`id`, `name`, `sortOrder`, `isDone`) y las cards activas (no archivadas) con sus campos principales (`id`, `title`, `columnId`, `priority`, `dueDate`, `sortOrder`, `sourceDocumentId`, `tags`, `completedAt`).
  - `list_cards`: filtra cards por criterios opcionales (`columnId`, `priority`, `tag`, `search` en título/descripción, `includeArchived` por defecto `false`).
  - `get_card`: dado `cardId`, devuelve el detalle completo de la card (`descriptionMdx`, `tags`, `sourceDocument`, `comments`).
- **R8:** Escritura en Summit:
  - `create_card`: crea una card al final de su columna con orden denso (igual que `POST /api/cards`; las rows archivadas se compactan después con `columnReindexOperations`), con `title` obligatorio (divergencia intencional: `POST /api/cards` admite título vacío para edición posterior, pero el cliente MCP lo exige siempre) y opcionales `columnId` (por defecto la primera columna por `sortOrder`), `descriptionMdx`, `priority`, `dueDate`, `sourceDocumentId`, `tags`.
  - `update_card`: actualiza `cardId` (`title`, `descriptionMdx`, `priority`, `dueDate`, `columnId`, `tags`), manteniendo la regla de `completedAt` de Summit al mover a/desde columnas `isDone`; cuando se envía `tags` reemplaza el conjunto completo de tags de la card (lista vacía = sin tags) en una única transacción junto con el resto de campos.
  - `add_card_comment`: añade un comentario a `cardId` aplicando la misma validación que `POST /api/cards/[id]/comments` (trim del `body`; `body` vacío o card inexistente = error MCP estructurado).

## §4 Herramientas de Haze (Solo lectura)

- **R9:** Lectura de Haze para triaje:
  - `list_hazes`: devuelve hazes ordenados por `createdAt` descendente (opcional `limit`, por defecto `50`) con `id`, `contentMdx`, `tags`, `createdAt`, `updatedAt`.
  - `get_haze`: dado `hazeId`, devuelve el haze completo con sus `tags`.

## §5 Out of scope

- **X1:** Herramientas destructivas (`delete_project`, `delete_doc`, `delete_card`, `delete_comment`, `delete_haze`, `archive_card` masivo) o de importación/exportación de BD (`/api/import`, `/api/export`).
- **X2:** Herramientas de escritura o transformación sobre Haze (`create_haze`, `update_haze`, `ground_haze`, `merge_hazes`).
- **X3:** Servidor MCP por transporte `stdio` como binario/paquete separado (los clientes que solo soporten `stdio` pueden usar un puente HTTP estándar externo).
- **X4:** Autenticación multi-usuario o permisos granulares por token (single-user, un único `PATH_MCP_TOKEN`).
- **X5:** Gestión de columnas de Summit, `SavedView` o creación/edición de `<Task>` embebidos directamente desde Summit vía MCP.

## Tests

- **T1** (`mcp-auth-and-disabled`): sin `PATH_MCP_TOKEN` configurado, `POST /api/mcp` devuelve HTTP `503`; con `PATH_MCP_TOKEN` configurado, una petición sin token o con token inválido devuelve HTTP `401`, y con `Bearer` válido `initialize` y `tools/list` devuelven HTTP `200` con las herramientas esperadas (sin herramientas de borrado ni de escritura en Haze).
- **T2** (`mcp-ground-read-write-and-task-guard`): vía `tools/call` con token válido, crear proyecto (`create_project`), crear documento (`create_doc`), consultar árbol y contenido (`get_project_tree`, `read_doc`), añadir contenido (`update_doc` con `mode: "append"`), y verificar que `update_doc` con `mode: "replace"` que elimina un `<Task>` existente falla sin alterar la BD salvo cuando se pasa `force: true`.
- **T3** (`mcp-summit-board-cards-comments`): vía `tools/call` con token válido, consultar tablero (`get_board`), crear card (`create_card`), actualizarla/moverla a una columna `isDone` (`update_card`) verificando `completedAt`, añadir un comentario (`add_card_comment`) y comprobar que `list_cards` y `get_card` devuelven los cambios persistidos.
- **T4** (`mcp-haze-readonly`): vía `tools/call` con token válido, listar hazes (`list_hazes`) y leer uno concreto (`get_haze`) creados previamente, confirmando que el catálogo de herramientas no expone mutaciones sobre Haze.
