# Ground — Spec de preview inline (editor-ghost)

> **SUPERSEDIDA por `mdx-editor.md`** — la superficie de edición pasa a MDXEditor WYSIWYG + Split toggleable. Este registro se conserva como histórico.

> Spec de reemplazo de `ground-view.md §9` (editor markdown): elimina los modos Split/Editor/Preview y adopta preview inline "ghost" dentro de CodeMirror 6. El resto de §9 (R23-R27: estado de guardado, autosave, keybindings, flush) sigue siendo canónico y no se toca.
>
> Convenciones: `R#` = requisito, `X#` = no-requisito (out of scope), `T#` = test de aceptación E2E (Playwright, 1:1 con `tests/e2e/NN-*.spec.ts`).

## §1 Superficie única de edición

- **R1:** Existe una única superficie de edición: CodeMirror. No hay botones de toggle "Split" / "Editor" / "Preview" ni layout dividido.
- **R2:** Bajo cada bloque Markdown (encabezado, párrafo, lista, code block, cita) se renderiza el HTML correspondiente ("ghost preview") en el propio editor, actualizándose a medida que se escribe.
- **R3:** El preview está sanitizado con `DOMPurify` antes de insertarse en el DOM; el contenido MD del doc sigue siendo canónico (el HTML del preview es derivado, nunca se persiste).
- **R4:** El preview respeta `prefers-color-scheme` reutilizando las variables CSS `.md-preview` existentes.
- **R5:** Un botón de estado (icono ojo, `aria-pressed`) en la cabecera del editor, arriba a la derecha, permite ocultar/mostrar el preview inline. Default: **ON**. Preferencia persistida en `localStorage` (`ground.preview`).

- **X1:** No hay edición "in-place" estilo Typora (el texto crudo sigue visible bajo cada bloque; no se oculta la sintaxis al enfocar).
- **X2:** No hay scroll sincronizado vertical entre bloques (el preview es inline, no hay dos paneles).
- **X3:** No hay preview de documentos enteros separados del editor (la vista "Preview" de la spec anterior desaparece).
- **X4:** No hay atajo de teclado para el toggle (idea futura a analizar cuando se defina el mapa de keybindings global).

Tests:

- **T1** (ghost-preview): crear doc, escribir `# Hola` → el editor muestra el texto crudo `# Hola` Y un elemento renderizado con `h1` conteniendo "Hola"; no hay botones de modo Split/Editor/Preview en la toolbar.
- **T2** (ghost-preview): escribir una cita `> texto` → el render contiene `blockquote`; el HTML del preview no contiene `<script>` inyectado.
- **T3** (ghost-theme): con `prefers-color-scheme: dark` simulado, el bloque de preview renderiza con los estilos dark (mismo comportamiento que la spec `theme.md` §2 aplicado al preview).
- **T6** (ghost-toggle): con preview ON por defecto, click en el botón → los elementos renderizados desaparecen; click de nuevo → vuelven; la preferencia persiste tras reload (`localStorage` `ground.preview`).

## §2 Compatibilidad con §9 canónico

- **R6:** El indicador de estado de guardado (R23 de `ground-view.md`), autosave 500 ms (R24), Ctrl+Enter (R25), Ctrl+K (R26) y flush al cambiar de doc (R27) siguen funcionando idénticamente con el preview inline activo Y con él desactivado.

- **X5:** No hay cambio de API, de modelo de datos ni de endpoints: el contenido sigue guardándose como `contentMd` puro.

Tests:

- **T4** (ghost-keybindings): escribir `## T` con Ctrl+K → se abre/cierra el buscador de CodeMirror (mismo comportamiento que T19 de `ground-view.md`, ahora con el preview inline presente).
- **T5** (ghost-flush): escribir en doc A, click en doc B antes del debounce → contenido de A persiste (revalida T20 de `ground-view.md` con el nuevo layout).

## Reglas de integración

- Al cerrar esta spec, se edita `ground-view.md §9` reemplazando R22 (Split) por referencia a esta spec, y se elimina T21 (reemplazado por T1/T2 de esta spec). Los R23-R27 y T17-T20 de `ground-view.md` no se tocan.
- El CSS `.md-preview` existente se reaplica a los bloques renderizados por `markdownPreview` (los bloques llevan una clase que debe engarbarse con `.md-preview` en `globals.css`).
- Dependencia nueva: `@uiw/codemirror-extensions` (mismo autor que `@uiw/react-codemirror`, ya en uso).
