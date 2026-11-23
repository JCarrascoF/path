---
status: in-progress
owner: TBD
---

# Ground — Spec del editor MDX (WYSIWYG)

> La superficie de edición es **`@mdxeditor/editor`** (React, MDX-native — la lib npm `mdx-editor` está **abandonada**; se usa el fork activo `@mdxeditor/editor` v4.x, ver `functional.md §3.3` y `technical.md §1`) en **modo WYSIWYG por defecto** + **Split toggleable**. El contenido canónico es **MDX**
> (MD plano GFM + componentes embebidos). Ver `functional.md §3.3` y `technical.md §1` (MDXEditor).
>
> Convenciones: `R#` = requisito, `X#` = no-requisito (out of scope), `T#` = test de aceptación E2E (Playwright, 1:1 con `tests/e2e/13-mdx-editor.spec.ts`).

**E2E:** [`tests/e2e/13-mdx-editor.spec.ts`](../../../tests/e2e/13-mdx-editor.spec.ts) — un archivo por spec; cada `T#` de abajo es un `test()` de ese archivo.

## §1 Superficie de edición

- **R1:** El editor es **WYSIWYG por defecto**: se escribe sobre el texto ya renderizado (estilo Typora). No hay MD crudo visible como superficie principal.
- **R2:** Existe un **toggle a modo Split** (MDX crudo + render lado a lado) en la cabecera del editor (icono + `aria-pressed`). La preferencia se persiste en `localStorage["ground.editorMode"]` y se aplica a todos los docs.
- **R3:** El contenido MDX persiste en `Document.contentMdx` (campo canónico). MD plano es MDX válido; los docs existentes (escritos como MD) se renderizan sin migración de contenido.
- **R4:** El render WYSIWYG respeta `prefers-color-scheme` reutilizando las variables CSS `.md-preview` / `--md-*` existentes (ver `theme.md` §4).
- **R5:** El render está sanitizado: solo HTML de los GFM básicos y de los componentes declarados; nada de HTML arbitrario ni `<script>` inyectado desde el contenido. **Estado: pendiente de cobertura E2E** — el requisito está implementado (render vía MDXEditor), pero no hay test que lo verifique; su test permanece `test.fixme`.
- **R9:** En modo WYSIWYG, el documento (título integrado sin borde divisorio + editor) se presenta en una columna centrada de lectura cómoda (`max-w-3xl`); en modo `Split`, el contenedor ocupa el ancho completo para los dos paneles.
- **R10:** Al seleccionar texto dentro del editor WYSIWYG se muestra un menú flotante contextual con formato básico (negrita, cursiva, código, enlace) y las acciones de tarea (`Crear tarea`, `Insertar tarea`).
- **R11:** El editor WYSIWYG soporta listas con viñetas, listas numeradas, checklists (`- [ ]`) y bloques de código (vía plugins y shortcuts Markdown).

- **X1:** No hay edición de MDX completo (arbitrario JSX + expresiones JavaScript). Solo el subconjunto GFM + el conjunto controlado de componentes.
- **X2:** No hay exportación a MD plano de docs con componentes (1:1 para MD plano; lossy/placeholder para componentes).
- **X3:** No hay scroll sincronizado vertical entre paneles en modo Split.
- **X4:** No hay atajo de teclado para el toggle WYSIWYG/Split (se decide con el mapa de keybindings global).

Tests:

- **T1** (editor-wysiwyg): crear doc, escribir `# Hola` → la superficie WYSIWYG muestra `h1` "Hola" renderizado (edición in situ); no hay botones de modo "Editor"/"Preview" legacy.
- **T2** (editor-theme): con `prefers-color-scheme: dark` simulado, la superficie WYSIWYG renderiza con los estilos dark.
- **T3** (editor-headings): los headings del contenido renderizado usan la tipografía de heading del editor.
- **T4** (editor-toolbar-hidden): la toolbar vacía del editor no es visible.
- **T5** (editor-split): toggle a Split → aparece el pane MDX crudo + el render; toggle de nuevo → WYSIWYG; la preferencia persiste tras reload (`localStorage["ground.editorMode"]`).
- **T6** (editor-sanitize, `test.fixme`): el render no contiene `<script>` inyectado desde el contenido.
- **T9** (editor-reading-width-and-floating-menu): en WYSIWYG el contenido está centrado (`max-w-3xl`) con título integrado sin borde; seleccionar texto muestra el menú flotante con formato básico y acciones de tarea; al pasar a `Split` ocupa el ancho completo.
- **T10** (editor-lists-checklists-code): escribir `- item`, `- [ ] todo` y ```` ```js ```` en el WYSIWYG renderiza lista, checklist interactiva y bloque de código, y persiste en `contentMdx`.

## §2 Componentes embebidos

- **R6:** El componente `<Task cardId="…">` (único del MVP) se inserta en el doc y se renderiza como bloque de tarea con **título, columna, prioridad y vencimiento leídos de la card real** en Summit. El MDX no almacena ninguno de esos valores.
- **R7:** El componente es una **referencia, no una copia**: el contenido guarda solo `cardId`; el estado se lee en el render. No existe doble fuente de verdad entre documento y card. Insertar el componente **crea la card** al final de la primera columna de Summit (ver `doc-tasks.md`).
- **R8:** Los componentes se registran como **plugins** del editor MDXEditor; no hay soporte para componentes arbitrarios (ver `X1`).

- **X5:** No hay edición in-place de propiedades del componente `<Task>`: el título, la columna, la prioridad y el vencimiento se editan en Summit. El componente solo permite crear la card (al insertarse) y eliminarse.
- **X6:** No hay otros componentes embebidos en el MVP (solo `<Task>`).
- **X7:** No hay validación/autocomplete de componentes en el MDX crudo.

Tests:

- **T7** (componente-task-render): un doc con contenido MDX que incluye `<Task cardId="…">` renderiza el bloque con el título actual de la card; al cambiar de columna la card en Summit, el bloque refleja la nueva columna tras recargar el doc.
- **T8** (componente-task-insert): insertar un `<Task>` en el doc crea una card (cubierto por `doc-tasks.md`) y el `contentMdx` persiste el componente **con su `cardId`**, no con un título copiado.

## §3 Estado de guardado

Indicador de estado, autosave con debounce, Ctrl+Enter, Ctrl+K y flush al cambiar
de documento: ver [`editor-persistence.md`](editor-persistence.md) (R1–R6, T1–T4).

## Pendiente

Mientras quede una entrada aquí, la spec no puede marcarse `done`.

- **R5 / T6** (sanitize): comportamiento implementado vía MDXEditor, sin
  cobertura E2E; `T6` es `test.fixme`.
- **R6 / R7 / X5** (`<Task>` con `cardId`): contrato actualizado, no implementado.
  El código sigue registrando el descriptor `<Task title>` (`src/components/MarkdownEditor.tsx`)
  y `tests/e2e/13-mdx-editor.spec.ts` T7/T8 aún afirman el render puro. Se
  implementa con [`doc-tasks.md`](doc-tasks.md), que depende de Summit.

## Reglas de integración

- El tema del editor se aplica vía las variables CSS `.md-preview`/`--md-*` de la superficie WYSIWYG MDX, no vía `githubLight`/`githubDark` (ver §R4).
- Dependencia: `@mdxeditor/editor` (MDXEditor) v4.x (fork, React 18/19). La lib npm `mdx-editor` está abandonada.
- No hay dependencias de CodeMirror: el editor no usa `@uiw/codemirror-*`.
