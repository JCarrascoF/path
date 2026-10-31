# Ground — Spec de la vista principal (ground-view)

Convenciones: `R#` = requisito, `X#` = no-requisito (out of scope), `T#` = test de aceptación (E2E Playwright, 1:1 con `tests/NN-*.spec.ts`).

## §1 Creación de proyectos

- **R1:** El usuario puede crear un proyecto con nombre desde el botón "+" del panel "Proyectos".
- **R2:** El nombre vacío (o solo espacios) no crea proyecto; el botón "Crear" queda deshabilitado.
- **R3:** Tras crear, el proyecto aparece en la lista y queda seleccionado automáticamente.
- **X1:** No hay ordenación, búsqueda ni iconos de proyectos.
- **X2:** No hay proyectos compartidos ni autenticación.

Tests:

- **T1** (create-project): crear "P1" → aparece en la lista, está seleccionado, header muestra "P1".
- **T2** (create-project): botón "Crear" deshabilitado con nombre vacío.

## §2 Selección de proyectos

- **R4:** Click en un proyecto lo activa y carga sus documentos en el árbol.
- **R5:** Seleccionar un proyecto distinto limpia la selección de documento.
- **X3:** No hay "último proyecto" automático ni multi-selección.

Tests:

- **T3** (select-project): con P1 y P2 creados, click en P2 → P2 activo, header "P2", árbol de P2 visible.
- **T4** (select-project): documento abierto en P1, click en P2 → placeholder "Selecciona un documento".

## §3 Documentos: creación

- **R6:** El botón "+" de "Documentos" crea un documento raíz en el proyecto activo titulado "Nuevo documento".
- **R7:** El botón "+" en cada nodo crea un sub-documento (hijo) bajo ese nodo, titulado "Nuevo documento".
- **R8:** El nuevo documento queda seleccionado y su editor se abre.
- **X4:** No hay importación de documentos ni carpetas (el árbol es de documentos).

Tests:

- **T5** (doc-create): crear doc en proyecto activo → "Nuevo documento" en el árbol, editor abierto.
- **T6** (subdoc-create): doc A con sub-doc B: + en A crea hijo bajo A, indentado.

## §4 Árbol de documentos

- **R9:** Los documentos se muestran como árbol jerárquico; nodos con hijos muestran toggle +/−.
- **R10:** Expander/collapse muestra/oculta los hijos.
- **R11:** El orden dentro de cada nivel es por `sortOrder` ascendente.
- **X5:** No hay reordenamiento ↑/↓; el movimiento es solo drag & drop (ver `spec/doc-dnd.md`).

Tests:

- **T7** (tree-expand): crear A + 2 hijos → toggle "+" en A, click expande, "−" colapsa.
- **T8** (tree-order): 3 docs creados aparecen en orden de creación.

## §5 Renombrar documentos

- **R12:** Doble click (o Enter en el input de edición) renombra un documento; el input pre-cargado y seleccionado permite escribir el nuevo nombre.
- **R13:** Renombrar con valor vacío o idéntico no dispara petición.
- **X6:** No hay renombrado en cascada.

> Breadcrumb del documento activo en el header: ver `spec/doc-breadcrumb.md` (R1–R4, T1–T4).

Tests:

- **T9** (doc-rename): doble click en doc, escribir "Notas" + Enter → el título cambia en árbol y header.

## §6 Mover documentos (drag & drop)

Ver `spec/doc-dnd.md` (R1–R11, X1–X4, T1–T8) para los requisitos y tests de drag & drop.

> El test `doc-move` (T1–T3 en `tests/e2e/07-doc-move.spec.ts`) se mantiene como verificación API-level del endpoint de move.

## §7 Eliminar documento

- **R16:** ✕ abre diálogo de confirmación. Sin hijos: "Se eliminará solo este documento." Con N hijos: "Se eliminarán también N documentos hijos (en cascada)."
- **R17:** Confirmar elimina el doc y sus descendientes; Cancelar no elimina nada.
- **R18:** Si el doc eliminado estaba seleccionado, el editor vuelve al placeholder.

Tests:

- **T12** (doc-delete): doc sin hijos → diálogo con texto no-hijos; cancelar → sigue existiendo; confirmar → desaparece.
- **T13** (doc-delete): doc con 2 hijos → texto "2 documentos hijos (en cascada)"; confirmar → todo el subárbol desaparece.
- **T14** (doc-delete): doc seleccionado → tras eliminar, placeholder "Selecciona un documento".

## §8 Eliminar y renombrar proyecto

- **R19:** 🗑 abre diálogo "Borrar «nombre»" con aviso de borrado en cascada; confirma elimina el proyecto y todo su contenido.
- **R20:** ✎ (o doble click) renombra el proyecto; el nombre se actualiza en la lista y el header.
- **R21:** Si el proyecto activo se borra, la app vuelve al estado "Selecciona un proyecto".

Tests:

- **T15** (project-delete): proyecto con docs → diálogo, confirmar → desaparece de la lista y los docs no son alcanzables.
- **T16** (project-rename): doble click en proyecto → "Otro nombre" + Enter → actualizado en lista y header.

## §9 Editor markdown

- **R22** *(superseded por `mdx-editor.md`)*: Modo Split: editor CodeMirror a la izquierda, preview HTML a la derecha (markdown renderizado y sanitizado).
- **R23** *(conservado; ligado a `mdx-editor.md` R9)*: Indicador de estado: "Sin guardar…" (dirty), "💾 Guardando…" (saving), "✅ Guardado" (saved), "❌ Error al guardar — click para reintentar".
- **R24** *(conservado; ligado a `mdx-editor.md` R10)*: Autosave con debounce de 500 ms tras dejar de escribir.
- **R25** *(conservado; ligado a `mdx-editor.md` R11)*: Ctrl+Enter fuerza guardado inmediato.
- **R26** *(conservado; ligado a `mdx-editor.md` R12)*: Ctrl+K abre/cierra el buscador (search/replace) del editor.
- **R27** *(conservado; ligado a `mdx-editor.md` R13)*: Cambiar de documento flusha los cambios pendientes del doc anterior.
- **X8:** No hay edición colaborativa ni historial de versiones.
- **X9:** No hay formato con click (solo markdown).

Tests:

- **T17** (editor-save): escribir "# Hola" → indicador "Sin guardar…"/"💾 Guardando…" → "✅ Guardado"; reload → contenido persiste.
- **T18** (editor-keybindings): Ctrl+Enter en el editor dispara guardado (indicador saved) sin esperar debounce.
- **T19** (editor-keybindings): Ctrl+K muestra la caja de búsqueda del editor; Ctrl+K de nuevo la oculta.
- **T20** (editor-flush): escribir en doc A, click en doc B antes del debounce → el contenido de A persiste tras reload.
- ~~**T21** (editor-preview)~~ *(eliminada; reemplazada por `mdx-editor.md` T1/T2)*: escribir "## T" → preview muestra `<h2>`; el HTML no contiene scripts inyectados.

## §10 Persistencia y estado

- **R28:** El proyecto y documento seleccionados sobreviven a reload (localStorage `ground.state`).
- **R29:** Si el proyecto persistido ya no existe (404), la app limpia el estado y muestra "Selecciona un proyecto".
- **X10:** No hay sincronización entre pestañas.

Tests:

- **T22** (persistence): abrir proyecto P2 + doc, reload → mismos seleccionados.
- **T23** (persistence): proyecto P2 eliminado, reload → "Selecciona un proyecto".

## §11 Estados vacíos y de error

- **R30:** Sin proyectos: "Sin proyectos". Sin selección: "Selecciona un proyecto" / "Selecciona un documento".
- **R31:** Fallo de carga de proyectos muestra "Error al cargar".

Tests:

- **T24** (empty-states): DB vacía → "Sin proyectos".
- **T25** (error-states): con proyecto activo, fallo de API → "Error al cargar el proyecto".

## §12 Rendimiento (no-requisito duro)

- **X11:** No hay métricas de tiempo exigibles en E2E; solo comprobaciones cualitativas (sin bloqueo de UI percibible al crear/renombrar 20 docs).

Tests:

- **T26** (perf-qualitative): crear 20 docs en un proyecto → el árbol lista los 20 y la UI responde (sin congelación); cada doc con título propio. Además, la consola no emite el warning de React «unique "key"» (las listas del árbol, raíz e hijos anidados, renderizan con `key` único).
