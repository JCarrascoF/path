# Ground — Spec de drag & drop en el árbol de documentos

Convenciones: `R#` = requisito, `X#` = no-requisito (out of scope), `T#` = test de aceptación (E2E Playwright, 1:1 con `tests/e2e/NN-*.spec.ts`).

## §1 Reordenar dentro del mismo padre

- **R1:** El usuario puede arrastrar un documento (desde cualquier punto de su fila, con `activationConstraint` de 5 px) y soltarlo en una posición diferente **dentro del mismo nivel de hermanos** para reordenarlo. El drop indicator muestra la posición exacta.
- **R2:** El reordenado no cambia la selección activa (`selectedDocId` no se altera por el drag).

- **X1:** No hay multi-drag (multi-selección con Shift/Ctrl). Solo un doc a la vez. Ver `docs/ideas.md`.

Tests:

- **T1** (dnd-reorder): 3 docs A, B, C en el mismo nivel. Arrastrar A sobre C → orden B, C, A. El doc seleccionado sigue siendo el mismo.
- **T2** (dnd-reorder-noop): arrastrar A y soltarlo en la misma posición → no se dispara petición al backend (sin flash, sin cambio de orden).

## §2 Mover a otro padre (mismo proyecto)

- **R3:** El usuario puede arrastrar un documento y soltarlo sobre **otro documento** (que no sea él ni su descendencia) para que el doc arrastrado se convierta en **hijo** del doc destino. El doc destino se expande automáticamente al hacer el drop.
- **R4:** Los drop targets inválidos (el propio doc y sus descendencias) se marcan visualmente con **fade a gris oscuro** (`opacity: 0.4`), no en rojo. El cursor es `not-allowed` sobre esos targets.
- **R5:** Al arrastrar sobre un documento, el indicador de drop muestra "como hijo de [doc]" (vs. "entre [doc1] y [doc2]" para reordenar).

- **X2:** No hay drag de proyectos (solo docs). Los proyectos no son draggables ni droppables entre sí.

Tests:

- **T3** (dnd-move-child): doc A con hijos B, C; doc D en el mismo nivel que A. Arrastrar D sobre B → D se convierte en hijo de B. El árbol refleja `A > [B > D, C]`.
- **T4** (dnd-invalid-target): doc A con hijo B. Arrastrar A sobre B → B aparece con `opacity: 0.4` y `cursor: not-allowed`; el drop no se ejecuta.

## §3 Mover a otro proyecto

- **R6:** El usuario puede arrastrar un documento y soltarlo sobre el **nombre de otro proyecto** en el sidebar. El doc se mueve a la **raíz** de ese proyecto. Al seleccionar después ese proyecto, el usuario puede mover el doc dentro de su árbol con las reglas de §2.
- **R7:** El cambio de proyecto solo se realiza soltando sobre el nombre del proyecto. No se muestran ni se permiten como destinos DnD los documentos de proyectos no activos.
- **R8:** Al mover a otro proyecto, el doc se inserta al **final** de la lista de raíz del proyecto destino.
- **R8a:** El drop sobre el nombre de un proyecto debe funcionar **sin depender de la heurística de colisión de dnd-kit**: la zona del proyecto (`ProjectDrop`) responde al `onDragOver` y `onDragEnd` de dnd-kit, y la colisión se resuelve separando explícitamente los targets `proj:` de los targets de doc (el doc más profundo gana sobre sus ancestros). Esto evita que el drop sobre el nombre del proyecto se pierda por el solape de la fila del proyecto con los `sortable` debajo.

- **X3:** No se puede cambiar el proyecto seleccionado durante un drag ni mover a un documento en otro proyecto. La idea futura de mantener el drag sobre el proyecto para seleccionar su árbol y continuar el drop está registrada en `docs/ideas.md`.

- **X3a:** No se usa `activeProjectId` como prop de `DocTree`: el proyecto activo se deduce de `otherProjects` (proyectos ≠ activo).

Tests:

- **T5** (dnd-cross-project): proyecto P1 con doc A; proyecto P2 vacío. Arrastrar A sobre el nombre de P2 → A aparece en la raíz de P2; P1 queda sin docs. Al seleccionar P2, A está en la raíz.
- **T6** (dnd-cross-project-root): P1 con A; P2 con B. Arrastrar A sobre el nombre de P2 → A y B están en la raíz de P2; al seleccionar P2, ambos aparecen como hermanos.

## §4 Compatibilidad con `ground-view.md`

- **R9:** Las flechas ↑/↓ de la fila de doc **se eliminan** (reemplazadas por el drag & drop). Los botones `+` (crear sub-doc) y `✕` (eliminar) **se mantienen**.
- **R10:** El click en el título sigue seleccionando el doc. El doble click sigue abriendo el input de rename.
- **R11:** El drag **no** cambia `selectedDocId`. El doc seleccionado/abierto sigue siendo el mismo tras el drag.

- **X4:** No hay fallback a flechas ↑/↓ (el drag & drop es la única vía de reordenar/mover).

Tests:

- **T7** (dnd-no-arrows): la fila de un doc no muestra botones ↑ ni ↓; muestra `+` y `✕`.
- **T8** (dnd-select-preserved): doc A seleccionado; arrastrar doc B y soltarlo en otra posición → A sigue seleccionado.

## Notas de implementación

- **Librería:** `@dnd-kit/core` + `@dnd-kit/sortable`. Handle = fila completa (`activationConstraint: { distance: 5 }`).
- **Handle de drag:** toda la fila es draggable. Un click simple en un botón de acción (`+`, `✕`, expander) no arrastra (el `onClick` del botón prevalece gracias a la `activationConstraint`).
- **Drop en el mismo padre / misma posición:** no-op silencioso (no se dispara la API). Validación: `newParentId === oldParentId && newSortOrder === oldSortOrder`.
- **Targets inválidos:** el helper `isDescendantOrSelf(docId, targetId)` marca los nodos que son el propio doc o sus descendencias. Se aplican `opacity: 0.4` + `cursor: not-allowed`.
- **Endpoint nuevo:** `PATCH /api/docs/:id` con `{ projectId }` para cambio de proyecto (hoy el endpoint `move` devuelve 409 "Cannot move document into another project").
- **`ground-view.md §6`** (R14-R15, T10-T11): **reemplazado** por esta spec. Al cerrar, se elimina §6 de `ground-view.md` y se añade una nota "ver `doc-dnd.md`".
- **Colisión cross-project (R8a):** la función `smartCollision` de `DocTree.tsx` separa los candidates `proj:` de los de doc. Si hay algún `proj:` en el resultado, gana (el drop sobre el nombre del proyecto es la intención del usuario). Si solo hay docs, se elige el más profundo (el que tenga más ancestros entre los candidates), de forma que soltar sobre un hijo no se resuelva como el padre.
