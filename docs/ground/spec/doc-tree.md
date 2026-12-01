---
status: done
owner: TBD
---

# Ground — Spec del árbol de documentos (doc-tree)

> **Capacidad:** árbol de documentos del proyecto activo: crear, expandir,
> seleccionar, renombrar, eliminar, reordenar y mover documentos (drag & drop),
> el breadcrumb del documento activo y la persistencia de la selección.

Convenciones: `R#` = requisito, `X#` = no-requisito (out of scope), `T#` = test de aceptación (E2E Playwright, 1:1 con `tests/e2e/11-doc-tree.spec.ts`).

**E2E:** [`tests/e2e/11-doc-tree.spec.ts`](../../../tests/e2e/11-doc-tree.spec.ts) — un archivo por spec; cada `T#` de abajo es un `test()` de ese archivo.

## §1 Crear documentos

- **R1:** El botón "+" de "Documentos" crea un documento raíz en el proyecto activo, titulado "Nuevo documento".
- **R2:** El botón "+" en cada nodo crea un sub-documento (hijo) bajo ese nodo, titulado "Nuevo documento".
- **R3:** El nuevo documento queda seleccionado, su editor se abre y el campo de título del editor recibe foco con el texto seleccionado para poder renombrarlo directamente al teclear.

- **X1:** No hay importación de documentos ni carpetas (el árbol es de documentos).

Tests:

- **T1** (doc-create): crear doc en proyecto activo → "Nuevo documento" en el árbol, editor abierto.
- **T2** (subdoc-create): doc A con sub-doc B: `+` en A crea hijo bajo A, indentado.
- **T30** (doc-create-focus-title): al crear un documento, el `<input>` de título del editor queda enfocado con el texto seleccionado; escribir y pulsar `Enter` renombra el documento en el árbol. En móvil, el foco pasa del proxy al título tras la creación y el drawer queda cerrado; tras cualquier creación, el proxy de foco nunca queda como elemento activo (si la creación falla, se `blur` para cerrar el teclado virtual).

## §2 Árbol y orden

- **R4:** Los documentos se muestran como árbol jerárquico; los nodos con hijos muestran toggle `+`/`−`.
- **R5:** Expander/collapse muestra u oculta los hijos.
- **R6:** El orden dentro de cada nivel es por `sortOrder` ascendente.

Tests:

- **T3** (tree-expand): crear A + 2 hijos → toggle `+` en A, click expande, `−` colapsa.
- **T4** (tree-order): 3 docs creados aparecen en orden de creación.

## §3 Selección y persistencia

- **R7:** Click en el título de un documento lo selecciona (no altera el árbol ni el orden).
- **R8:** La selección de proyecto/doc se persiste mediante la URL: el doc activo via `?doc=<id>` y el proyecto seleccionado via `?project=<id>` (deep-link, `docs/product/spec/navigation.md` R7). Una recarga de la página restaura el mismo doc/proyecto. No se usa storage `localStorage` para el estado de selección (solo `ground.editorMode` para el modo de editor, ver §9).
- **R9:** Si el proyecto persistido ya no existe (404), la app limpia el estado y muestra "Selecciona un proyecto".
- **R10:** Sin documento seleccionado, el panel de contenido muestra el placeholder "Selecciona un documento".

- **X2:** No hay sincronización entre pestañas.
- **X3:** No hay multi-selección de documentos.

Tests:

- **T5** (persistence): abrir proyecto P2 + doc, reload → mismos seleccionados.
- **T6** (persistence): proyecto P2 eliminado, reload → "Selecciona un proyecto".
- **T7** (doc-placeholder): proyecto activo sin documento seleccionado → placeholder "Selecciona un documento".

## §4 Renombrar documento

- **R11:** Doble click (o Enter en el input de edición) renombra un documento; el input pre-cargado y seleccionado permite escribir el nuevo nombre.
- **R12:** Renombrar con valor vacío o idéntico no dispara petición.

- **X4:** No hay renombrado en cascada.

Tests:

- **T8** (doc-rename): doble click en doc, escribir "Notas" + Enter → el título cambia en árbol y header.
- **T9** (doc-rename-empty): renombrar con valor vacío mantiene el título anterior.

## §5 Breadcrumb del documento activo

- **R13:** El header muestra la ruta completa del documento seleccionado: `Proyecto / Padre / … / Hijo`, separada por ` / `. El primer tramo es el nombre del proyecto activo.
- **R14:** Si el documento seleccionado es raíz (sin padre), el breadcrumb muestra `Proyecto / Doc`.
- **R15:** Si no hay documento seleccionado, el header muestra solo el nombre del proyecto.
- **R16:** Si no hay proyecto activo, el header muestra `Ground` (sin breadcrumb).

- **X5:** No hay navegación al hacer click en un tramo del breadcrumb (es un label, no un menú).
- **X6:** No hay truncación con "…" para jerarquías profundas (el contenedor usa `truncate` CSS, sin lógica de colapsado).
- **X7:** No hay breadcrumb de proyecto (el proyecto es la raíz del árbol; no hay jerarquía de proyectos en el MVP).

Tests:

- **T10** (breadcrumb-2): proyecto P con doc raíz A (sin hijos) → header muestra `P / A`.
- **T11** (breadcrumb-3): proyecto P con A > B, B seleccionado → header muestra `P / A / B`.
- **T12** (breadcrumb-no-doc): proyecto P activo sin documento seleccionado → header muestra `P` (sin ` / `).
- **T13** (breadcrumb-4): proyecto P con A > B > C, C seleccionado → header muestra `P / A / B / C`.

## §6 Eliminar documento

- **R17:** `✕` abre diálogo de confirmación. Sin hijos: "Se eliminará solo este documento." Con N hijos: "Se eliminarán también N documentos hijos (en cascada)."
- **R18:** Confirmar elimina el doc y sus descendientes; Cancelar no elimina nada.
- **R19:** Si el doc eliminado estaba seleccionado, el panel de contenido vuelve al placeholder.

Tests:

- **T14** (doc-delete): doc sin hijos → diálogo con texto no-hijos; cancelar → sigue existiendo; confirmar → desaparece.
- **T15** (doc-delete): doc con 2 hijos → texto "2 documentos hijos (en cascada)"; confirmar → todo el subárbol desaparece.
- **T16** (doc-delete): doc seleccionado → tras eliminar, placeholder "Selecciona un documento".

## §7 Reordenar dentro del mismo padre (drag & drop)

- **R20:** El usuario puede arrastrar un documento (desde cualquier punto de su fila, con `activationConstraint` de 5 px) y soltarlo en una posición diferente **dentro del mismo nivel de hermanos** para reordenarlo. El drop indicator muestra la posición exacta.
- **R21:** El reordenado no cambia la selección activa (`selectedDocId` no se altera por el drag).

- **X8:** No hay multi-drag (multi-selección con Shift/Ctrl). Solo un doc a la vez.

Tests:

- **T17** (dnd-reorder): 3 docs A, B, C en el mismo nivel. Arrastrar A sobre C → orden B, C, A. El doc seleccionado sigue siendo el mismo.
- **T18** (dnd-reorder-noop): arrastrar A y soltarlo en la misma posición → no se dispara petición al backend.

## §8 Mover a otro padre (mismo proyecto)

- **R22:** El usuario puede arrastrar un documento y soltarlo sobre **otro documento** (que no sea él ni su descendencia) para que el doc arrastrado se convierta en **hijo** del doc destino. El doc destino se expande automáticamente al hacer el drop.
- **R23:** Los drop targets inválidos (el propio doc y sus descendencias) se marcan con **fade a gris oscuro** (`opacity: 0.4`), no en rojo. El cursor es `not-allowed` sobre esos targets.
- **R24:** Al arrastrar sobre un documento, el indicador de drop muestra "como hijo de [doc]" (frente a "entre [doc1] y [doc2]" para reordenar).

- **X9:** No hay drag de proyectos (solo docs). Los proyectos no son draggables ni droppables entre sí.

Tests:

- **T19** (dnd-move-child): doc A con hijos B, C; doc D en el mismo nivel que A. Arrastrar D sobre B → D se convierte en hijo de B. El árbol refleja `A > [B > D, C]`.
- **T20** (dnd-invalid-target): doc A con hijo B. Arrastrar A sobre B → B aparece con `opacity: 0.4` y `cursor: not-allowed`; el drop no se ejecuta.

## §9 Mover a otro proyecto

- **R25:** El usuario puede arrastrar un documento y soltarlo sobre el **nombre de otro proyecto** en el sidebar. El doc se mueve a la **raíz** de ese proyecto.
- **R26:** El cambio de proyecto solo se realiza soltando sobre el nombre del proyecto. No se muestran ni se permiten como destinos DnD los documentos de proyectos no activos.
- **R27:** Al mover a otro proyecto, el doc se inserta al **final** de la lista de raíz del proyecto destino.
- **R28:** El drop sobre el nombre de un proyecto no depende de la heurística de colisión de dnd-kit: `ProjectDrop` responde a `onDragOver`/`onDragEnd`, y la colisión separa explícitamente los targets `proj:` de los de doc (el doc más profundo gana sobre sus ancestros). `ProjectDrop` solo se renderiza mientras hay un drag activo (`draggingId !== null`) para no duplicar nombres de otros proyectos dentro del árbol en reposo.
- **R29:** El proyecto activo se deduce de `otherProjects` (proyectos ≠ activo): no se pasa `activeProjectId` como prop a `DocTree`.

- **X10:** No se puede cambiar el proyecto seleccionado durante un drag ni mover a un documento de otro proyecto. El drag sobre el proyecto para seleccionar su árbol y continuar el drop no está en el MVP.

Tests:

- **T21** (dnd-cross-project): proyecto P1 con doc A; proyecto P2 vacío. Arrastrar A sobre el nombre de P2 → A aparece en la raíz de P2; P1 queda sin docs.
- **T22** (dnd-cross-project-root): P1 con A; P2 con B. Arrastrar A sobre el nombre de P2 → A y B están en la raíz de P2; al seleccionar P2, ambos aparecen como hermanos.

## §10 Fila de documento

- **R30:** La fila de un doc mantiene los botones `+` (crear sub-doc) y `✕` (eliminar), y **no** muestra flechas ↑/↓ (las sustituye el drag & drop).
- **R31:** El drag **no** cambia `selectedDocId`: el doc seleccionado/abierto sigue siendo el mismo tras el drag.

- **X11:** No hay fallback a flechas ↑/↓ (el drag & drop es la única vía de reordenar/mover).

Tests:

- **T23** (dnd-no-arrows): la fila de un doc no muestra botones ↑ ni ↓; muestra `+` y `✕`.
- **T24** (dnd-select-preserved): doc A seleccionado; arrastrar doc B y soltarlo en otra posición → A sigue seleccionado.

## §11 Rendimiento (no-requisito duro)

- **X12:** No hay métricas de tiempo exigibles en E2E; solo comprobaciones cualitativas (sin bloqueo de UI percibible al crear/renombrar 20 docs).

Tests:

- **T25** (perf-qualitative): crear 20 docs en un proyecto → el árbol lista los 20 y la UI responde; cada doc con título propio. Además, la consola no emite el warning de React «unique "key"» (las listas del árbol, raíz e hijos anidados, renderizan con `key` único).

## §12 Verificación API-level del move

El endpoint `PATCH /api/docs/:id` (operación move) se verifica a nivel API, sin UI,
para cubrir la lógica de `sortOrder` y de `parentId` de R6 y R22.

Tests:

- **T26** (doc-move-api): mover un doc tras su siguiente hermano reordena el nivel.
- **T27** (doc-move-api): mover un doc hacia arriba no cambia su padre.
- **T28** (doc-move-api): mover hacia arriba el primer doc es un no-op.

## §13 Menú contextual de documento

- **R32:** Click derecho sobre la fila de un doc abre un menú contextual (`ui/ContextMenu`, portal sobre `body`, clamped al viewport) con las acciones: **Renombrar**, **Duplicar**, **Copiar enlace** y **Eliminar** (estilo `danger`). Se cierra con Escape, click fuera o al elegir una acción.
- **R33:** *Duplicar* crea una copia del doc (mismo padre) titulada `«título»` + sufijo `" (copia)"`, con el `contentMdx` original, y la deja seleccionada.
- **R34:** *Copiar enlace* copia `origin/ground?doc=<id>` al portapapeles; no navega.
- **R35:** En móvil (`< 768 px`), crear un documento desde el drawer lo cierra y el foco se transfiere al título del editor (el teclado virtual se abre dentro del gesto que dispara la creación); si la creación falla, el proxy de foco se libera para que el teclado virtual se cierre.

Tests:

- **T29** (doc-context-menu): click derecho en doc → menú visible con *Renombrar*, *Duplicar*, *Copiar enlace* y *Borrar*; *Duplicar* crea «Original (copia)» con el contenido y *Copiar enlace* copia la URL `/ground?doc=<id>` al portapapeles.

## Notas de implementación

- **Drag & drop:** `@dnd-kit/core` + `@dnd-kit/sortable`. Handle = fila completa (`activationConstraint: { distance: 5 }`); un click en un botón de acción (`+`, `✕`, expander) no arrastra.
- **Drop en el mismo padre / misma posición:** no-op silencioso (no se dispara la API). Validación: `newParentId === oldParentId && newSortOrder === oldSortOrder`.
- **Targets inválidos:** el helper `isDescendantOrSelf(docId, targetId)` marca el propio doc y sus descendencias; se aplica `opacity: 0.4` + `cursor: not-allowed`.
- **Endpoint de cambio de proyecto:** `PATCH /api/docs/:id` con `{ projectId }`.
- **Breadcrumb:** la ruta se construye subiendo por `Document.parentId` hasta `null` (la lista de docs es plana en `projectWithDocs.docs`). El tramo del proyecto usa `font-medium`; los tramos de doc, `text-gray-400 dark:text-gray-500`.
- **Densidad de fila (R32):** con el menú contextual, la fila compacta su espaciado (`py-1`, `space-y-0.5`) y los botones/iconos de acción bajan a `h-5 w-5` / `h-3 w-3`; el drop zone raíz pasa de `h-2` a `h-1`. Cambio visual solo, sin cambio de comportamiento.
- **Colisión cross-project (R28):** la función `collision` de `DocTree.tsx` separa los candidates `proj:` de los de doc. Si hay algún `proj:` en el resultado, gana; si solo hay docs, se elige el más profundo.
