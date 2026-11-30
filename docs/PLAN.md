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
| [`product/spec/navigation.md`](product/spec/navigation.md) | Paleta global `⌘K` / `Ctrl+K` (R10–R12, X8, T9–T10) |
| [`product/spec/settings-i18n.md`](product/spec/settings-i18n.md) | Modal de Ajustes e idioma `ES`/`EN` en toda la UI (R1–R8, T1–T4) |
| [`product/spec/mobile-usability.md`](product/spec/mobile-usability.md) | Usabilidad móvil responsive, PWA online, detección de nueva versión, swipe en topbar y app de inicio (R1–R13, T1–T10) |
| [`ground/spec/theme.md`](ground/spec/theme.md) | Selector rápido de tema `system`/`light`/`dark` en header y Ajustes (R10–R12, T8–T9) |
| [`haze/spec/capture.md`](haze/spec/capture.md) | `Esc` con flush y enlace `Overview (N)` en header (R26, R32, T21) |
| [`haze/spec/overview.md`](haze/spec/overview.md) | Título destacado, fechas relativas y borrado en hover en `HazeCard` (R11, T12) |
| [`ground/spec/project-tree.md`](ground/spec/project-tree.md) | Rename de proyecto (R6/T5) y cobertura de error-states (R10/T8) |
| [`ground/spec/editor-persistence.md`](ground/spec/editor-persistence.md) | Buscador Ctrl+K (R5/T3) |
| [`ground/spec/mdx-editor.md`](ground/spec/mdx-editor.md) | Ancho lectura + título integrado, menú flotante, listas/checklists/código (R9–R11, T9–T10) y sanitize (R5/T6) |
| [`ground/spec/doc-tasks.md`](ground/spec/doc-tasks.md) | Panel colapsable con contador e indicadores de tarea (R4, R13–R14, T5, T12) |
| [`ground/spec/doc-subdocs.md`](ground/spec/doc-subdocs.md) | Sección derivada de subdocumentos y bloque `<Subdocs />` (R1–R12, T1–T5) |
| [`summit/spec/board.md`](summit/spec/board.md) | Creación inline de cards, tags e indicadores en tablero (R9, R18, T14) |
| [`summit/spec/filtering.md`](summit/spec/filtering.md) | Popovers de `Tags (N)` y `Vistas` en `FilterBar` (R16, T9) |
| [`summit/spec/card-detail.md`](summit/spec/card-detail.md) | Panel más ancho/expandible y edición/desvinculación de documento origen (R1, R10, T10, T13) |

## Pendiente de especificar

| Trabajo | Documentos que lo enmarcan | Próximo paso |
|---|---|---|
| **Tema — bootstrap antes del primer pintado.** Evitar el flash de tema incorrecto en la primera carga: el tema debe resolverse antes de que el navegador pinte (hoy la clase se aplica al montar React). | [`product/technical.md §3`](product/technical.md), [`ground/spec/theme.md`](ground/spec/theme.md), [`ground/technical.md §1.5`](ground/technical.md) | Especificar `docs/product/spec/theme-initial-render.md` (`R#`/`X#`/`T#` + E2E) y, tras aprobación, implementarlo en una rama aparte. |
| **E2E — deuda de lint en `tests/`.** Los cuerpos de `tests/e2e/*` arrastran variables sin usar y un `require()` que `npm run lint` no reporta porque `next lint` solo cubre `src/`. | [`definition-flow.md`](definition-flow.md) (paso 8), `tests/e2e/*` afectados | Decidir si `tests/` entra en el lint del repo o se limpia a mano; es una unidad propia. |
| **Tags — color transversal.** `Tag.color` opcional (paleta predefinida) y su render solo en Summit en el MVP. | [`product/functional.md §2.4`](product/functional.md) | Definir el render del color en Haze y Ground (§2.4 de `ground/functional.md` y `haze/functional.md`) cuando se retome; hoy es deuda declarada (P4). |
| **Summit — ítems diferidos del MVP.** Lo excluido al aprobar las specs de Summit: subtareas/checklists, dependencias entre cards, recurrencia y calendario, adjuntos e imágenes, plantillas de card, multi-usuario/asignados/menciones/notificaciones, métricas e historial (tiempo por columna, WIP limits, burndown), búsqueda full-text con ranking y en comentarios, `<Task>` en contenido exportado a MD plano, gestor de vistas guardadas (renombrar/editar criterios). | [`summit/functional.md §1`](summit/functional.md), [`summit/spec/board.md`](summit/spec/board.md) (X1–X7), [`summit/spec/card-detail.md`](summit/spec/card-detail.md) (X1–X5), [`summit/spec/filtering.md`](summit/spec/filtering.md) (X1–X5), [`ground/spec/doc-tasks.md`](ground/spec/doc-tasks.md) (X1–X8) | Valorar tras cerrar el MVP; cada ítem que se acepte se especifica como capacidad propia. No implementar sin spec. |
