---
status: in-progress
owner: TBD
---

# Ground — Spec del editor MDX (WYSIWYG)

> La superficie de edición es **`@mdxeditor/editor`** (React, MDX-native — la lib npm `mdx-editor` está **abandonada**; se usa el fork activo `@mdxeditor/editor` v4.x, ver `functional.md §3.3` y `technical.md §1`) en **modo Renderizado por defecto** + **selector Renderizado / Raw / Split**. El contenido canónico es **MDX**
> (MD plano GFM + componentes embebidos). Ver `functional.md §3.3` y `technical.md §1` (MDXEditor).
>
> Convenciones: `R#` = requisito, `X#` = no-requisito (out of scope), `T#` = test de aceptación E2E (Playwright, 1:1 con `tests/e2e/13-mdx-editor.spec.ts`).

**E2E:** [`tests/e2e/13-mdx-editor.spec.ts`](../../../tests/e2e/13-mdx-editor.spec.ts) — un archivo por spec; cada `T#` de abajo es un `test()` de ese archivo.

## §1 Superficie de edición

- **R1:** El editor es **WYSIWYG por defecto**: se escribe sobre el texto ya renderizado (estilo Typora). No hay MD crudo visible como superficie principal.
- **R2:** Existe un **selector de modo** en la cabecera del editor (`Renderizado | Raw | Split`, grupo de 3 botones con `aria-pressed`). `Renderizado` muestra solo el editor WYSIWYG, `Raw` muestra solo el fuente MDX crudo a ancho completo, y `Split` muestra ambos lado a lado. La preferencia se persiste en `localStorage["ground.editorMode"]` (`"wysiwyg" | "raw" | "split"`) y se aplica a todos los docs.
- **R3:** El contenido MDX persiste en `Document.contentMdx` (campo canónico). MD plano es MDX válido; los docs existentes (escritos como MD) se renderizan sin migración de contenido.
- **R4:** El render WYSIWYG respeta `prefers-color-scheme` reutilizando las variables CSS `.md-preview` / `--md-*` existentes (ver `theme.md` §4).
- **R5:** El render está sanitizado: solo HTML de los GFM básicos y de los componentes declarados; nada de HTML arbitrario ni `<script>` inyectado desde el contenido (cobertura E2E: `T6`).
- **R9:** En `Renderizado` (`WYSIWYG`, desktop `≥ 768 px`), el documento (título integrado sin borde divisorio, subdocumentos, editor, `AttachmentTray` y `DocTasks`) se muestra por defecto en una **columna central** (`max-w-4xl`, `mx-auto w-full`). Un switch junto a `Renderizado | Raw | Split` en la cabecera de Ground permite alternar entre columna central (`centered`) y ancho completo (`full`), persistido en `localStorage["ground.editorWidth"]` y aplicado a todos los docs. En modos `Raw`, `Split` y en móvil (`< 768 px`), el editor aprovecha todo el ancho disponible.
- **R16:** En `WYSIWYG`, hacer clic o tap en cualquier zona vacía del área de edición del cuerpo del documento (debajo de la última línea o alrededor del texto renderizado) enfoca el editor al final del contenido, sin robar foco al pulsar título, botones, `AttachmentTray` o `DocTasks`.
- **R17:** El contenido MDX se valida en los puntos de escritura (API `PUT /api/docs/:id` y MCP `create_doc`/`update_doc`): debe parsear con la misma pipeline MDX/GFM del editor y solo puede contener los componentes permitidos (`<Task cardId="…" />` y `<Subdocs />`); cualquier otra etiqueta JSX/HTML, expresión `{...}` o `import`/`export` se rechaza con error 400 (API) o `errorResult` (MCP) con un mensaje accionable que indica cómo escapar/envolver los tokens no soportados. Además, `<Task>` se rechaza si `cardId` no es un string no vacío. Si el contenido guardado no parsea (p. ej. docs heredados), el editor muestra un aviso de error de parseo en lugar de romper el render, y el usuario puede corregirlo en modo Split. (cobertura E2E: `T6`; tests unitarios: `tests/unit/docContentValidation.test.ts`).
- **R10:** Al seleccionar texto dentro del editor WYSIWYG se muestra un menú flotante contextual con formato básico (negrita, cursiva, código, enlace) y las acciones de tarea (`Crear tarea`, `Insertar tarea`).
- **R11:** El editor WYSIWYG soporta listas con viñetas, listas numeradas, checklists (`- [ ]`), bloques de código, separadores horizontales (`---`) y tablas GFM (vía plugins y shortcuts Markdown).
- **R18 (Detección y confirmación al pegar Markdown escapado):** al pegar texto plano en el editor (`WYSIWYG`, pane raw de `Split` en `MarkdownEditor` y `HazeEditor`), si no hay archivos adjuntos en el portapapeles (`files.length === 0`) ni el cursor está dentro de un bloque de código o código inline, se evalúa de forma conservadora si el texto parece Markdown escapado (`looksEscaped`). Si da positivo, se intercepta el pegado antes de modificar el documento y se abre un diálogo de confirmación (`Dialog`) con:
  1. Vista previa en monoespaciado del resultado limpio (`unescapeMarkdown`, restringido a puntuación ASCII escapable de Markdown/GFM + `\\ → \`, respetando el interior de bloques de código ya delimitados), con toggle para alternar entre **Procesado** (por defecto) y **Original**.
  2. **Limpiar y pegar** (acción principal) → inserta el Markdown normalizado en la posición del cursor.
  3. **Pegar tal cual** → inserta el texto original del portapapeles sin modificar.
  4. **Comparar en split** (en `MarkdownEditor`) → cierra el modal y abre la vista split inline de revisión con el fragmento pegado (**Antes (Original)** vs **Después (Limpio)** editable con toggle **Renderizado | Raw** aplicado a ambos paneles y ocultando el switch de la cabecera) y acciones **Limpiar y pegar**, **Pegar tal cual** y **Cancelar / `Esc`**.
  5. **Cancelar / `Esc`** → cierra el diálogo sin insertar nada ni modificar el documento.
- **R19 (Aviso al abrir documento con Markdown escapado y señal en MCP):** al cargar un documento en `MarkdownEditor` (o un haze en `HazeEditor`) cuyo contenido inicial cumpla `looksEscaped(contentMdx)`, se muestra un banner discreto no bloqueante encima del editor (no se reevalúa por keystroke mientras el usuario escribe a mano):
  1. **Revisar y limpiar** → en `MarkdownEditor` abre la vista split inline de revisión (**Antes (Original)** a la izquierda vs **Después (Limpio)** editable a la derecha con toggle **Renderizado | Raw** aplicado a ambos paneles, ocultando el switch de la cabecera): ocupa toda la altura del documento, su barra de acciones queda fija (sticky) arriba, y el menú de selección, el banner de advertencia, `AttachmentTray` y `DocTasks` se ocultan mientras la revisión está abierta. En `HazeEditor` abre el diálogo de preview de `R18`. Al confirmar (**Aplicar limpieza** / **Limpiar y aplicar**), actualiza el contenido del editor con el resultado (incluyendo posibles ajustes manuales hechos en la revisión) y dispara el guardado normal; **Cancelar / `Esc`** sale de la revisión sin modificar el documento.
  2. **Ignorar** → oculta el banner para ese documento (persistiendo el descarte para no insistir mientras no cambie el contenido).
  - En MCP (`create_doc` / `update_doc`), si `looksEscaped` da positivo sobre el `contentMdx` recibido, la herramienta no bloquea ni reescribe el texto, y puede incluir un campo `warnings` informativo en la respuesta JSON.
- **R23 (Renderizado directo al pegar Markdown plano sin escapar):** al pegar en modo `WYSIWYG` (tanto en `MarkdownEditor` como en `HazeEditor`), si el portapapeles contiene texto plano (`text/plain` presente, sin `files` y sin `text/html` semántico — p. ej. solo wrappers `<div>`/`<span>`/`<p>`/`<pre>`), el cursor está fuera de un bloque de código o código inline, no se ha usado `Cmd/Ctrl+Shift+V` (pegar sin formato), `looksEscaped(rawText)` es `false` y el texto tiene estructura clara de Markdown sin escapar (`looksLikeMarkdown(rawText)`: p. ej. ≥ 2 bloques/líneas con sintaxis Markdown como headings `# `..`###### `, listas `- `/`1. `, citas `> `, cercas `` ``` ``, separadores `---`, tablas `|...|`, o un heading acompañado de otra marca Markdown; excluye scripts con shebang `#!/`), el pegado se intercepta y se inserta directamente como Markdown renderizado (`insertMarkdown`) sin diálogo de confirmación y sin escapar los marcadores al guardar. Si el texto no supera el umbral (p. ej. un `# comentario` aislado) o se pega con `Cmd/Ctrl+Shift+V`, se pega como texto plano normal.

- **X1:** No hay edición de MDX completo (arbitrario JSX + expresiones JavaScript). Solo el subconjunto GFM + el conjunto controlado de componentes.
- **X2:** No hay exportación a MD plano de docs con componentes (1:1 para MD plano; lossy/placeholder para componentes).
- **X3:** No hay scroll sincronizado vertical entre paneles en modo Split.
- **X4:** No hay atajo de teclado para el selector de modo Renderizado/Raw/Split (se decide con el mapa de keybindings global).
- **X11:** No se normaliza Markdown escapado al guardar ni de forma silenciosa al pegar sin confirmación del usuario; tampoco se normaliza dentro de bloques de código o código inline.

Tests:

- **T1** (editor-wysiwyg): crear doc, escribir `# Hola` → la superficie WYSIWYG muestra `h1` "Hola" renderizado (edición in situ); no hay botones de modo "Editor"/"Preview" legacy.
- **T2** (editor-theme): con `prefers-color-scheme: dark` simulado, la superficie WYSIWYG renderiza con los estilos dark.
- **T3** (editor-headings): los headings del contenido renderizado usan la tipografía de heading del editor.
- **T4** (editor-toolbar-hidden): la toolbar vacía del editor no es visible.
- **T5** (editor-split): cambiar a `Raw` muestra solo el pane MDX crudo; cambiar a `Split` muestra el pane MDX crudo + el render; volver a `Renderizado` oculta el pane raw; la preferencia persiste tras reload (`localStorage["ground.editorMode"]`).
- **T6** (editor-sanitize): el render no contiene `<script>` inyectado desde el contenido; el contenido con `<script>` se rechaza con 400 en la API (`R17`).
- **T9** (editor-reading-width-and-floating-menu): en `WYSIWYG` el documento arranca en columna central (`max-w-4xl`) con título integrado sin borde; el switch junto a `Renderizado | Raw | Split` permite pasar a ancho completo y persiste tras recargar (`localStorage["ground.editorWidth"]`); seleccionar texto muestra el menú flotante con formato básico y acciones de tarea; al pasar a `Split` ocupa el ancho completo.
- **T13** (editor-click-anywhere-focus, R16): en `WYSIWYG`, hacer clic en la zona vacía debajo del texto del documento enfoca el editor y permite escribir directamente en el cuerpo.
- **T10** (editor-lists-checklists-gfm): escribir `- item`, `- [ ] todo`, ```` ```js ```` y `---` en el WYSIWYG renderiza lista, checklist interactiva, bloque de código y separador horizontal; escribir una tabla GFM (`| col1 | col2 |`) renderiza una tabla; todo persiste en `contentMdx`.
- **T14** (`editor-paste-escaped-markdown`, R18, X11): pegar texto Markdown escapado en WYSIWYG o en el pane raw abre el diálogo con preview **Procesado** / **Original** y botón **Comparar en split** (que abre la vista split inline con toggle **Renderizado** / **Raw** en ambos paneles y oculta el switch de cabecera); *Limpiar y pegar* inserta el Markdown limpio renderizado y persiste en `contentMdx`; *Pegar tal cual* inserta el texto literal; `Esc` cancela sin cambios. La lógica pura (`looksEscaped` / `unescapeMarkdown`) se verifica además con tests unitarios en `tests/unit/normalizePastedMarkdown.test.ts` (incluyendo la fixture local `ESCAPED_DOC_FIXTURE`, «Arquitectura de Path», definida en ese test).
- **T15** (`editor-open-escaped-markdown-banner`, R19, X11): abrir un documento o un haze ya guardado con Markdown escapado muestra el banner encima del editor; *Revisar y limpiar* abre la vista split inline a altura completa con barra de acciones fija (sticky) y ocultando el switch de cabecera, el menú de selección, el banner y `AttachmentTray`/`DocTasks` (**Antes (Original)** vs **Después (Limpio)** editable con toggle **Renderizado** / **Raw**), permite ajustar el texto limpio antes de confirmar (*Aplicar limpieza*) y persiste el resultado final en `contentMdx`; *Ignorar* oculta el banner sin modificar el documento.
- **T17** (`editor-paste-raw-markdown`, R23): en WYSIWYG, pegar texto plano (`text/plain` sin `text/html`) con headings `# ` / `## ` y párrafos sin escapar lo inserta directamente como nodos renderizados (sin diálogo, sin `\#` en `contentMdx` al guardar y sin disparar el banner de Markdown escapado al reabrir el documento); pegar un `# comentario` aislado o dentro de un bloque de código lo mantiene literal. La heurística `looksLikeMarkdown` se verifica además en `tests/unit/normalizePastedMarkdown.test.ts`.

## §2 Componentes embebidos

- **R6:** El componente `<Task cardId="…">` se inserta en el doc y se renderiza como bloque de tarea con **título, columna, prioridad y vencimiento leídos de la card real** en Summit. El MDX no almacena ninguno de esos valores.
- **R7:** El componente es una **referencia, no una copia**: el contenido guarda solo `cardId`; el estado se lee en el render. No existe doble fuente de verdad entre documento y card. Insertar el componente **crea la card** al final de la primera columna de Summit (ver `doc-tasks.md`).
- **R8:** Los componentes se registran como **plugins** del editor MDXEditor; no hay soporte para componentes arbitrarios (ver `X1`).

- **X5:** No hay edición in-place de propiedades del componente `<Task>`: el título, la columna, la prioridad y el vencimiento se editan en Summit. El componente solo permite crear la card (al insertarse) y eliminarse.
- **X6:** No hay otros componentes embebidos en el MVP (solo `<Task>` y `<Subdocs />`, ver `doc-subdocs.md`).
- **X7:** No hay autocompletado de componentes en el MDX crudo (la validación de contenido existe; ver `R17`).

Tests:

- **T7** (componente-task-render): un doc con contenido MDX que incluye `<Task cardId="…">` renderiza el bloque con el título actual de la card; al cambiar de columna la card en Summit, el bloque refleja la nueva columna tras recargar el doc.
- **T8** (componente-task-insert): insertar un `<Task>` en el doc crea una card (cubierto por `doc-tasks.md`) y el `contentMdx` persiste el componente **con su `cardId`**, no con un título copiado.

## §3 Estado de guardado

Indicador de estado, autosave con debounce, Ctrl+Enter, Ctrl+K y flush al cambiar
de documento: ver [`editor-persistence.md`](editor-persistence.md) (R1–R6, T1–T4).

## §4 Escritura rápida: emojis (`:`) y comandos (`/`)

- **R12 (Emojis `:<text>` en WYSIWYG):** al escribir `:` tras inicio de línea o espacio seguido de al menos 2 caracteres (`[a-zA-Z0-9_+-]{2,32}`) en el editor WYSIWYG, se muestra un popover flotante junto al cursor filtrando un catálogo local de emojis por shortcode estándar en inglés (p. ej. `rocket` → `🚀`, `white_check_mark` → `✅`). No se dispara dentro de bloques de código, código inline, horas (`10:30`) ni URLs (`https://`). Confirmar con `Enter`, `Tab` o clic reemplaza `:<query>` por el carácter Unicode del emoji en el documento (`contentMdx` portable). Si se escribe un shortcode completo cerrado con `:` (p. ej. `:rocket:`) con coincidencia exacta, se convierte automáticamente sin requerir selección en el menú.
- **R13 (Comandos `/` en WYSIWYG):** al escribir `/` al inicio de un bloque/línea o tras espacio en el editor WYSIWYG (fuera de bloques de código y código inline), se muestra un popover flotante junto al cursor con comandos de formato e inserción: Título 1 (`h1`), Título 2 (`h2`), Título 3 (`h3`), Lista con viñetas (`list`), Lista numerada (`num`), Checklist (`todo`), Cita (`quote`), Bloque de código (`code`), Tabla (`table`), Separador (`divider`), Tarea (`task`, reutilizando la inserción/creación de `<Task cardId="…" />`) y Subdocumentos (`subdocs`, insertando `<Subdocs />`). Confirmar elimina `/<query>` y aplica la transformación de bloque o inserta el componente en el cursor.
- **R14 (Idioma y búsqueda en `/`):** las etiquetas visibles de los comandos `/` usan el `locale` activo de la app (`es` / `en`). El filtrado de `/` busca simultáneamente sobre el identificador/alias en inglés y la etiqueta en el idioma activo (p. ej., `/todo` y `/tarea` encuentran el mismo comando).
- **R15 (Navegación por teclado):** mientras un popover (`:` o `/`) está abierto, `ArrowUp` / `ArrowDown` mueven la selección, `Enter` / `Tab` confirman la opción activa sin insertar salto de línea ni tabulación en el texto, y `Escape` cierra el popover conservando el texto escrito.

- **X8:** Sin popups ni autocompletado `:` / `/` en el `<textarea>` de texto crudo del modo Split.
- **X9:** Sin selector visual de emojis por categorías/tono de piel ni shortcodes de emojis traducidos al español en el MVP (solo shortcodes estándar en inglés).
- **X10:** Sin comandos `/` para acciones globales de la app (navegar, cambiar tema, borrar doc); ese rol corresponde a `⌘K` / `Ctrl+K`.

Tests:

- **T11** (`editor-emoji-command`, R12, R15, X8): en WYSIWYG, escribir `:roc` abre el popover con `🚀` y confirmar con `Enter` lo reemplaza por `🚀` persistiendo en `contentMdx`; escribir `:rocket:` lo convierte automáticamente; dentro de un bloque de código o en el textarea de Split no se abre el popover.
- **T12** (`editor-slash-commands`, R13–R15, X8): en WYSIWYG, escribir `/h2` o `/todo` abre el popover localizado; filtrar funciona tanto con alias EN (`/todo`) como ES (`/lista` / `/tarea`); confirmar con `Enter` elimina el `/...` y crea el bloque correspondiente; `/subdocs` inserta `<Subdocs />`.

## §5 Copiar contenido del documento

- **R20 (Botón de copiar contenido en la línea del título):** Cuando hay un documento activo en Ground (fuera de la vista split de revisión de Markdown escapado, `R18`/`R19`), la línea del título del documento muestra un botón de un clic (junto al botón de ajustes del documento) para copiar todo el contenido del documento al portapapeles. Al completar la copia, el icono cambia temporalmente (`Copy` → `Check` verde durante ~1.5–2 s) con `aria-label` y `title` localizados en `es`/`en` (p. ej. *Copiar contenido* / *Contenido copiado*).
- **R21 (Contenido copiado):** Al pulsar el botón, se copia al portapapeles (`navigator.clipboard.writeText`) el cuerpo MDX actual en el editor (`contentMdx` vivo, incluidos cambios recientes aún pendientes de autoguardado), sin añadir el título del documento ni modificar el contenido ni la selección del editor.
- **R22 (Estado vacío y fallo de portapapeles):** Si el contenido actual del editor está vacío (`content.trim().length === 0`), el botón permanece visible pero `disabled` (no dispara copia ni feedback de éxito). Si `navigator.clipboard.writeText` falla o no está disponible, no se muestra el estado de confirmación (`Check`) ni se rompe la UI.

- **X12:** No se incluye el título del documento (`# Título`), metadatos, subdocumentos (`<Subdocs />` resueltos) ni tareas (`DocTasks` resueltas) en el texto copiado; se copia literalmente el `contentMdx` del editor.
- **X13:** No hay menú desplegable de formatos de exportación (Markdown plano sin componentes, HTML, PDF) en este botón; es una acción directa de un clic (ver `X2`).

Tests:

- **T16** (`editor-copy-content`, R20–R22, X12–X13): con un documento vacío, el botón de copiar contenido junto al título está visible y deshabilitado; tras escribir contenido MDX en el editor (antes incluso de recargar), el botón se habilita, y al pulsarlo copia el `contentMdx` vivo al portapapeles y muestra el feedback visual de copiado sin incluir el título ni alterar el documento; si el portapapeles falla, el botón no muestra el estado de éxito y la UI permanece intacta.

## Pendiente

Mientras quede una entrada aquí, la spec no puede marcarse `done`.

- **R17** (aviso de error de parseo en el editor): la validación de escritura está cubierta (`T6`), pero el aviso de error de parseo en el render WYSIWYG (para docs heredados que no parsean) no tiene cobertura E2E aún.
- **R6 / R7 / X5** (`<Task>` con `cardId`): el descriptor `<Task cardId="…">` está
  registrado (`src/components/MarkdownEditor.tsx`) y renderiza datos vivos de Summit,
  pero `tests/e2e/13-mdx-editor.spec.ts` T7/T8 aún afirman solo el render puro (con
  `<Task title="…">`); la cobertura de título/columna/prioridad/vencimiento leídos de
  la card real queda pendiente. Se implementa con [`doc-tasks.md`](doc-tasks.md), que
  depende de Summit.

## Reglas de integración

- El tema del editor se aplica vía las variables CSS `.md-preview`/`--md-*` de la superficie WYSIWYG MDX, no vía `githubLight`/`githubDark` (ver §R4).
- Dependencia: `@mdxeditor/editor` (MDXEditor) v4.x (fork, React 18/19). La lib npm `mdx-editor` está abandonada.
- No hay dependencias de CodeMirror: el editor no usa `@uiw/codemirror-*`.
