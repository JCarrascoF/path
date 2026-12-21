# Trabajo activo de definición e implementación

Este archivo es el registro de trabajo **actual**, no un catálogo de features ni un
historial. Tiene dos secciones: lo que ya tiene spec activa y lo que está comprometido
pero todavía no tiene spec.

## Reglas

- **Specs activas:** solo specs que existan en el árbol y estén en `draft`, `defined` o
  `in-progress`. Una fila por spec; el estado se consulta en su frontmatter y no se
  duplica aquí. Al cerrar una spec, se quita su fila.
- **Pendiente de especificar:** trabajo **aceptado sin spec**. Cada fila dice qué falta,
  qué documentos lo enmarcan y el próximo paso (normalmente, escribir la spec). No tiene
  estado: es “pendiente de especificar”.
- **Ciclo de vida del trabajo:** una idea no comprometida vive en [`ideas.md`](ideas.md);
  si se acepta, se borra de ahí y entra en *Pendiente de especificar*; cuando se escribe
  su spec sale de esa sección y entra en *Specs activas*; cuando se cierra, sale de
  *Specs activas*. Git conserva lo que se borra.
- **No van aquí** los requisitos pendientes de una capacidad que **ya tiene spec**: se
  declaran en el `## Pendiente` de esa spec, que queda `in-progress`.
- Sin fechas, informes de avance, commits, ni descripciones de trabajo terminado.
- Las unidades detalladas de una implementación viven en `PLAN.md` en la raíz, que es
  temporal y solo existe mientras se implementa.
- Antes de programar, confirmar estado `defined` o `in-progress`, leer
  [`definition-flow.md`](definition-flow.md) y la documentación funcional/técnica de la
  capacidad.

## Specs activas

| Spec | Próximo paso |
|---|---|
| [`ground/spec/theme.md`](ground/spec/theme.md) | Arreglar rotura pre-existente de T6 (`editor-native-dark`) y cerrar la spec (R1–R17) |
| [`ground/spec/project-tree.md`](ground/spec/project-tree.md) | Cobertura de error-states (R10/T8) |
| [`ground/spec/editor-persistence.md`](ground/spec/editor-persistence.md) | Buscador Ctrl+K (R5/T3) |
| [`ground/spec/mdx-editor.md`](ground/spec/mdx-editor.md) | R6/R7/X5 pendientes de cobertura de datos vivos (T7/T8) |
| [`ground/spec/doc-tasks.md`](ground/spec/doc-tasks.md) | Panel colapsable con contador e indicadores de tarea (R4, R13–R14, T5, T12) |
| [`ground/spec/doc-subdocs.md`](ground/spec/doc-subdocs.md) | Sección derivada de subdocumentos y bloque `<Subdocs />` (R1–R12, T1–T5) |
| [`product/spec/attachments.md`](product/spec/attachments.md) | Implementación de adjuntos híbridos en Haze, Ground y Summit + export/import `.zip` (R1–R13, T1–T6) |
| [`product/spec/release-pipeline.md`](product/spec/release-pipeline.md) | GitHub Release automático en `release.yml` tras el push de la imagen (R19–R23, T12–T14) |
| [`haze/spec/auto-tagging.md`](haze/spec/auto-tagging.md) | Inspector/logs IA controlado desde Ajustes → IA con botón toggle en `FiltersBar` (R15–R17, T13); rename completo `jev` → `decision` (`PATH_DECISION_*`, API/BD/UI) y separación de «Modelos» vs test real de inferencia (`POST /api/auto-tag/test`, R17, T18) |

## Pendiente de especificar

| Trabajo | Documentos que lo enmarcan | Próximo paso |
|---|---|---|
| **Tema — bootstrap antes del primer pintado.** Evitar el flash de tema incorrecto en la primera carga: el tema debe resolverse antes de que el navegador pinte (hoy la clase se aplica al montar React). | [`product/technical.md §3`](product/technical.md), [`ground/spec/theme.md`](ground/spec/theme.md), [`ground/technical.md §1.5`](ground/technical.md) | Especificar `docs/product/spec/theme-initial-render.md` (`R#`/`X#`/`T#` + E2E) y, tras aprobación, implementarlo en una rama aparte. |
| **E2E — deuda de lint en `tests/`.** Los cuerpos de `tests/e2e/*` arrastran variables sin usar y un `require()` que `npm run lint` no reporta porque `next lint` solo cubre `src/`. | [`definition-flow.md`](definition-flow.md) (paso 8), `tests/e2e/*` afectados | Decidir si `tests/` entra en el lint del repo o se limpia a mano; es una unidad propia. |
| **Tags — color en Ground (P4).** `Tag.color` opcional (paleta predefinida) pendiente de renderizar en Ground (Haze y Summit ya lo definen). | [`product/functional.md §2.4`](product/functional.md), [`ground/functional.md`](ground/functional.md) | Definir el render del color en Ground cuando se retome. |
| **Ground — indicador suave de proyecto y documento abiertos en el árbol.** Al navegar por el árbol sin abrir otro documento, el editor sigue mostrando el documento anterior y falta una marca visual secundaria (indicador lateral, punto de acento o fondo tenue) que señale qué documento está abierto (`selectedDocId`) y qué proyecto padre le corresponde, distinguable del resaltado del elemento enfocado/navegado. | [`ground/spec/doc-tree.md`](ground/spec/doc-tree.md), [`ground/spec/project-tree.md`](ground/spec/project-tree.md), [`product/spec/navigation.md`](product/spec/navigation.md) | Definir el estilo y alcance del indicador y especificarlo como capacidad propia (o fix UX localizado si se acota); tras aprobación, implementar con E2E. |
| **Summit — ítems diferidos del MVP.** Lo excluido al aprobar las specs de Summit: subtareas/checklists, dependencias entre cards, recurrencia y calendario, plantillas de card, multi-usuario/asignados/menciones/notificaciones, métricas e historial (tiempo por columna, WIP limits, burndown), búsqueda full-text con ranking y en comentarios, `<Task>` en contenido exportado a MD plano, gestor de vistas guardadas (renombrar/editar criterios). | [`summit/functional.md §1`](summit/functional.md), [`summit/spec/board.md`](summit/spec/board.md) (X1–X7), [`summit/spec/card-detail.md`](summit/spec/card-detail.md) (X1–X5), [`summit/spec/filtering.md`](summit/spec/filtering.md) (X1–X5), [`ground/spec/doc-tasks.md`](ground/spec/doc-tasks.md) (X1–X8) | Valorar tras cerrar el MVP; cada ítem que se acepte se especifica como capacidad propia. No implementar sin spec. |
| **Haze — escritorios (ítems diferidos).** Límite numérico máximo configurable de hazes por escritorio y estrategia de escritorios / triaje rápido en móvil (`< 640px`). | [`haze/spec/desks.md`](haze/spec/desks.md) (X1, X3), [`haze/functional.md §4.1`](haze/functional.md) | Definir cuando se retome la experiencia de Haze en móvil y los límites por escritorio. |
| **Env — rename de variables de adjuntos.** `ATTACHMENTS_DIR` → `PATH_ATTACHMENTS_DIR` y `MAX_ATTACHMENT_SIZE_MB` → `PATH_MAX_ATTACHMENT_SIZE_MB`: las lee la app pero no llevan prefijo `PATH_`. Diferido al aprobar `env-config` (toca ~13 archivos: código, compose ×3, `Dockerfile`, helper de tests, E2E, spec activa `attachments.md`; rompe la config de contenedor). | [`product/spec/env-config.md`](product/spec/env-config.md) (X3), [`product/technical.md §2`](product/technical.md) | Especificar como capacidad propia e implementar en rama dedicada; actualizar `.env` y compose en servidores. |
| **IA — promover la integración de IA/modelos a capacidad transversal (`product`).** La integración de IA (configuración de endpoints/modelos, `/v1/models`, test de inferencia, descarga HF y modelos locales) es transversal a toda la app y no exclusiva de Haze; actualmente viven bajo `/api/auto-tag/*` y `docs/haze/` porque `auto-tag` es su único consumidor en el MVP, pero futuras integraciones en Ground o Summit reutilizarán esa base. | [`product/functional.md`](product/functional.md), [`product/technical.md`](product/technical.md), [`haze/spec/auto-tagging.md`](haze/spec/auto-tagging.md), [`haze/spec/ai-models.md`](haze/spec/ai-models.md) | Especificar la promoción a `docs/product/` y separar las rutas de infraestructura (`/api/ai/*` o `/api/models/*`) de las específicas de cada consumidor (`/api/auto-tag/{review,status,stream}`) e implementar en rama dedicada. |
| **Repo — drift entre la regla de idioma de comentarios y la práctica.** AGENTS.md exige inglés para comentarios, logs y mensajes de error, pero el código del repo está comentado mayormente en español (drift preexistente que las PRs recientes continúan). | [`AGENTS.md`](../AGENTS.md) (regla de idioma en la sección General), `src/**` | Decidir en rama dedicada: traducir los comentarios del repo a inglés o ajustar la regla de AGENTS.md a la práctica observada; no mezclarlo con PRs de features. |
