# Ground — Spec del editor MDX (WYSIWYG)

> **Reemplaza** `docs/ground/spec/ghost-preview.md` (done) y `ground-view.md §9` (R22, T21).
> La superficie de edición pasa de CodeMirror (ghost preview) a **`@mdxeditor/editor`** (React, MDX-native — la lib npm `mdx-editor` está **abandonada**; se usa el fork activo `@mdxeditor/editor` v4.x, ver `functional.md §3.3` y `technical.md §1`) en **modo WYSIWYG por defecto** + **Split toggleable**. El contenido canónico pasa a **MDX**
> (MD plano GFM + componentes embebidos). Ver `functional.md §3.3` y `technical.md §1` (MDXEditor).
>
> Convenciones: `R#` = requisito, `X#` = no-requisito (out of scope), `T#` = test de aceptación E2E (Playwright, 1:1 con `tests/e2e/NN-*.spec.ts`).

## §1 Superficie de edición

- **R1:** El editor es **WYSIWYG por defecto**: se escribe sobre el texto ya renderizado (estilo Typora). No hay MD crudo visible como superficie principal.
- **R2:** Existe un **toggle a modo Split** (MDX crudo + render lado a lado) en la cabecera del editor (icono + `aria-pressed`). La preferencia se persiste en `localStorage["ground.editorMode"]` y se aplica a todos los docs.
- **R3:** El contenido MDX persiste en `Document.contentMdx` (campo canónico). MD plano es MDX válido; los docs existentes (escritos como MD) se renderizan sin migración de contenido.
- **R4:** El render WYSIWYG respeta `prefers-color-scheme` reutilizando las variables CSS `.md-preview` / `--md-*` existentes (ver `theme.md`).
- **R5:** El render está sanitizado: solo HTML de los GFM básicos y de los componentes declarados; nada de HTML arbitrario ni `<script>` inyectado desde el contenido.

- **X1:** No hay edición de MDX completo (arbitrario JSX + expresiones JavaScript). Solo el subconjunto GFM + el conjunto controlado de componentes. Ver `IDEAS.md §MDX`.
- **X2:** No hay exportación a MD plano de docs con componentes (1:1 para MD plano; lossy/placeholder para componentes). Ver `IDEAS.md §MDX`.
- **X3:** No hay scroll sincronizado vertical entre paneles en modo Split.
- **X4:** No hay atajo de teclado para el toggle WYSIWYG/Split (se decide con el mapa de keybindings global).

Tests:

- **T1** (editor-wysiwyg): crear doc, escribir `# Hola` → la superficie WYSIWYG muestra `h1` "Hola" renderizado (edición in situ); no hay botones de modo "Editor"/"Preview" legacy.
- **T2** (editor-wysiwyg): escribir `> cita` → el render contiene `blockquote`; el render no contiene `<script>` inyectado.
- **T3** (editor-theme): con `prefers-color-scheme: dark` simulado, la superficie WYSIWYG renderiza con los estilos dark (mismo comportamiento que `theme.md` §2 aplicado a MDX).
- **T6** (editor-split): toggle a Split → aparece el pane MDX crudo + el render; toggle de nuevo → WYSIWYG; la preferencia persiste tras reload (`localStorage["ground.editorMode"]`).

## §2 Componentes embebidos

- **R6:** El componente `<Task>` (MVP, único) se puede insertar en el doc y se renderiza como un bloque de tarea (título + estado) en la superficie WYSIWYG.
- **R7:** El componente `<Task>` es un **render puro** en Ground: no crea entidades de la BD, no se extrae a Summit (Fase 3) y no es editable como entidad aparte.
- **R8:** Los componentes se registran como **plugins** del editor MDXEditor; no hay soporte para componentes arbitrarios (ver `X1`).

- **X5:** No hay edición in-place de propiedades del componente `<Task>` en el MVP (solo el título editable como texto dentro del componente).
- **X6:** No hay otros componentes embebidos en el MVP (solo `<Task>`).
- **X7:** No hay validación/autocomplete de componentes en el MDX crudo.

Tests:

- **T4** (componente-task): insertar un `<Task>` (vía slash-command o botón) en el doc → el render WYSIWYG muestra el bloque `<Task>` con su título; el contenido MDX persiste el componente en `contentMdx`.

## §3 Estado de guardado (re-encasillado de `ground-view.md` R23–R27)

- **R9:** Indicator de estado de guardado (re-encasillado de `ground-view.md` R23): "Sin guardar…" (dirty), "💾 Guardando…" (saving), "✅ Guardado" (saved), "❌ Error al guardar — click para reintentar".
- **R10:** Autosave con debounce de **500 ms** tras dejar de escribir (re-encasillado de R24).
- **R11:** Ctrl+Enter fuerza guardado inmediato (re-encasillado de R25).
- **R12:** Ctrl+K abre/cierra el buscador del editor MDXEditor (re-encasillado de R26).
- **R13:** Cambiar de doc flusha los cambios pendientes del doc anterior (re-encasillado de R27).
- **R14:** El autosave persiste a `Document.contentMdx` (no `contentMd`).

- **X8:** No hay cambio de API/endpoint más allá del rename del campo (`contentMd` → `contentMdx`).
- **X9:** No hay edición colaborativa ni historial de versiones.
- **X10:** No hay formato con click (solo MDX/MD plano + componentes).

Tests:

- **T5** (editor-flush): escribir en doc A, click en doc B antes del debounce → contenido de A persiste en `contentMdx` tras reload.
- **T7** (editor-keybindings): Ctrl+Enter en el editor dispara guardado inmediato (indicador "✅ Guardado") sin esperar debounce.
- **T8** (editor-keybindings): Ctrl+K muestra la caja de búsqueda del editor MDXEditor; Ctrl+K de nuevo la oculta.

## Reglas de integración

- Al cerrar esta spec, se edita `ghost-preview.md` añadiendo una nota "SUPERSEDIDA por `mdx-editor.md`" en el header (registro histórico, no se borra).
- Se edita `ground-view.md §9`: R22 (Split legacy) se marca como *superseded* por `mdx-editor.md`; R23–R27 se conservan (ligados a `mdx-editor.md` §R9–R14); T21 se elimina (reemplazado por T1/T2 de esta spec).
- Se edita `theme.md` con una nota: `.md-preview`/`--md-*` deben aplicarse a la superficie WYSIWYG MDX (ver `mdx-editor.md` §R4).
- Dependencia nueva: `@mdxeditor/editor` (MDXEditor). **Nota:** la lib npm `mdx-editor` estaba en el doc original de esta spec; está abandonada/deprecada — el paquete activo es `@mdxeditor/editor` v4.x (fork, React 18/19). Spike round-trip GFM + `<Task>` verde.
- Se eliminan las dependencias de `@uiw/codemirror-*` (CodeMirror) si no se usan en otro sitio. `marked`/`DOMPurify` aún se usan en `tests/helpers/project.ts` (`previewMarkdown`) y `tests/e2e/17-theme.spec.ts`; la limpieza real llega en la unidad U5c cuando se crea `21-mdx-editor.spec.ts` y se eliminan `15-editor-preview.spec.ts` y `18-ghost-preview.spec.ts`.
- El test file `tests/e2e/18-ghost-preview.spec.ts` se **reemplaza** por `tests/e2e/21-mdx-editor.spec.ts` (T1–T8, 1:1 con esta spec). `15-editor-preview.spec.ts` (T21) se **elimina** (reemplazado por T1/T2 de esta spec).
