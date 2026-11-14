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
| [`ground/spec/project-tree.md`](ground/spec/project-tree.md) | Rename de proyecto (R6/T5) y cobertura de error-states (R10/T8) |
| [`ground/spec/editor-persistence.md`](ground/spec/editor-persistence.md) | Buscador Ctrl+K (R5/T3) |
| [`ground/spec/mdx-editor.md`](ground/spec/mdx-editor.md) | Cobertura de sanitize (R5/T6) |
| [`ground/spec/doc-tasks.md`](ground/spec/doc-tasks.md) | Tareas en el documento: pendiente de aprobación y de `board.md`/`card-detail.md` |
| [`ground/spec/doc-tasks.md`](ground/spec/doc-tasks.md) | `defined` — implementable; depende de `board.md`/`card-detail.md` |
| [`summit/spec/board.md`](summit/spec/board.md) | `defined` — lista para rama de implementación |
| [`summit/spec/card-detail.md`](summit/spec/card-detail.md) | `defined` — lista para rama de implementación |
| [`summit/spec/filtering.md`](summit/spec/filtering.md) | `defined` — lista para rama de implementación |
| [`product/spec/navigation.md`](product/spec/navigation.md) | Summit en el menú de sub-apps al crear `/summit` (R4; T6 en rojo) |

## Pendiente de especificar

| Trabajo | Documentos que lo enmarcan | Próximo paso |
|---|---|---|
| **Tema — bootstrap antes del primer pintado.** Evitar el flash de tema incorrecto en la primera carga: el tema debe resolverse antes de que el navegador pinte (hoy la clase se aplica al montar React). | [`product/technical.md §3`](product/technical.md), [`ground/spec/theme.md`](ground/spec/theme.md), [`ground/technical.md §1.5`](ground/technical.md) | Especificar `docs/product/spec/theme-initial-render.md` (`R#`/`X#`/`T#` + E2E) y, tras aprobación, implementarlo en una rama aparte. |
| **E2E — deuda de lint en `tests/`.** Los cuerpos de `tests/e2e/*` arrastran variables sin usar y un `require()` que `npm run lint` no reporta porque `next lint` solo cubre `src/`. | [`definition-flow.md`](definition-flow.md) (paso 8), `tests/e2e/*` afectados | Decidir si `tests/` entra en el lint del repo o se limpia a mano; es una unidad propia. |
| **Summit — MVP kanban (tablero, detalle, filtros).** Columnas personalizables, cards arrastrables con detalle (MDX + comentarios + tags), archivo y batch, filtros con vistas guardadas y orden explícito. | [`summit/functional.md`](summit/functional.md), [`summit/technical.md`](summit/technical.md) | Aprobado (`defined`): `summit/spec/board.md`, `card-detail.md`, `filtering.md`. Pendiente de autorización explícita de implementación. **Depende de** *Tareas en el documento* (Ground). |
| **Ground — tareas en el documento.** Lista derivada de las tareas que un documento originó (archivadas atenuadas, marca de las citadas en el texto), acción "crear tarea" y componente `<Task cardId>` con estado en vivo. Sustituye R7/X5 de `mdx-editor.md`. | [`ground/functional.md §2.4`](ground/functional.md), [`ground/spec/mdx-editor.md §2`](ground/spec/mdx-editor.md) | Aprobado (`defined`): [`ground/spec/doc-tasks.md`](ground/spec/doc-tasks.md). Pendiente de autorización explícita de implementación. |
| **Tags — color transversal.** `Tag.color` opcional (paleta predefinida) y su render solo en Summit en el MVP. | [`product/functional.md §2.4`](product/functional.md) | Definir el render del color en Haze y Ground (§2.4 de `ground/functional.md` y `haze/functional.md`) cuando se retome; hoy es deuda declarada (P4). |
