---
status: done
owner: TBD
started: 2026-11-09
closed: 2026-11-10
---

# Haze — Spec de la vista de captura

> **Relación con `functional.md` / `technical.md`:** esta spec es la capa de aceptación de `docs/haze/functional.md` (el *qué*) y `docs/haze/technical.md` (el *cómo*). No reemplaza ninguno de los dos.
>
> **Relación con Ground:** Haze **no toca** `src/app/page.tsx` de Ground. Ground se mueve a `/ground` (redirect `/` → `/haze`, ver `technical.md §7`). Los cambios en Ground son mínimos: una línea de redirect.
>
> **Convenciones:** `R#` = requisito, `X#` = no-requisito (out of scope), `T#` = test de aceptación E2E (Playwright, 1:1 con `tests/e2e/NN-*.spec.ts`).
>
> **Regla 1:1:** cada `T#` tiene un test 1:1 en `tests/e2e/27-haze-view.spec.ts` (y viceversa). Los tests de la spec se numeran T1–T25.

## §1 Vista Capture — editor

- **R1:** Al abrir la app en `/haze`, se muestra un haze nuevo con el input **pre-focalizado** y el fondo greyed out. No hay haze anterior cargado. *(implementado en `haze-capture-overlay.md`)*
- **R2:** El editor es **WYSIWYG** reutilizando `@mdxeditor/editor` de Ground: mismo set de plugins que Ground, con la barra de herramientas vacía (sin toolbar visible).
- **R3:** El haze se crea en la DB en el **primer `Save`** (`CreateHaze` en `POST /api/hazes`); el auto-save es por keystroke con debounce (1s) + flush on unload, y solo aplica a hazes ya creados. Un haze sin guardar **no existe** en la DB (R16).
- **R4:** El contenido del haze es **MDX** (`Haze.contentMdx`). Al groundear, el `contentMdx` se pasa tal cual al `Document.contentMdx` de Ground, sin conversión.
- **R5:** El autosave persiste a `Haze.contentMdx`. El indicador de guardado no es observable en E2E (X20) — los tests asumen que el contenido persiste tras el debounce.

- **X1:** No hay toolbar visible. El contenido es MDX completo (mismo set de plugins que Ground); el slash-command está disponible como en Ground.
- **X2:** No hay atajos de formato en Haze (B2 E12): Ctrl+K **no** funciona en Haze. `Enter` en el editor = `Save` (autoguardar, R3). `Esc` = a `/haze/overview`, con `Save` previo si el haze existe.
- **X3:** No hay modo Split en Haze (solo WYSIWYG).
- **X4:** No hay modo "draft" aparte del haze.
- **X5:** No hay recovery de haze no-guardado tras re-abrir la app (B2 E11).

Tests:

- **T1** (capture-landing): navegar a `/haze` → el input del editor está focalizado (`.mdxeditor [contenteditable]` tiene el foco); no hay hazes anteriores visibles.
- **T2** (capture-autosave): escribir "hola" + `Enter` → espera el debounce → el haze aparece en `GET /api/hazes` con `contentMdx = "hola"`.
- **T3** (capture-mdx): escribir `# Título` → el render WYSIWYG muestra `h1` "Título"; escribir `` `code` `` → el render muestra `code`; el slash-command (`/`) muestra el menú de inserción (misma funcionalidad que Ground).

## §2 Vista Capture — tag picker

- **R6:** Botón "tags" en la parte inferior izquierda de la card. Click abre un input en esa posición con foco.
- **R7:** El tag picker realiza fuzzy search de todos los tags de la DB (umbral 0.6). Lista de 4 items visibles, scrollable.
- **R8:** Exact match (case-insensitive) arriba y pre-seleccionado. "Create 'X' tag" en la última posición salvo exact match. `Enter` con exact match selecciona ese tag; `Enter` sin exact match crea el tag con el nombre del query. Sin resultados → "Create" preseleccionada.
- **R9:** Click en un tag lo marca/desmarca (toggle). Click fuera del input → los tags seleccionados se muestran como **pills** horizontales a la derecha del botón. Borrar una pill: hover muestra "delete"; click elimina el tag de ese haze.
- **R10:** Al borrar una pill, solo se elimina la relación `HazeTag`. El `Tag` **no** se borra de la DB.

- **X6:** No hay rename de tags (A6 sub-2).
- **X7:** No hay eliminación de tags de la DB (A6 sub-3).
- **X8:** No hay límite de tags por haze (A6 E5).

Tests:

- **T4** (tag-picker-fuzzy): con tags `["haze", "ground", "summit"]` en la DB, escribir "ha" en el tag picker → la lista muestra "haze" arriba (exact match case-insensitive) y pre-seleccionado; "ground" y "summit" no aparecen (no pasan el umbral 0.6).
- **T5** (tag-picker-create): con tags `["haze"]` en la DB, escribir "foo" en el tag picker → "Create 'foo' tag" aparece pre-seleccionada (sin resultados). Click en "Create 'foo' tag" → el tag "foo" se crea en la DB (`POST /api/tags`) y se asocia al haze.
- **T6** (tag-picker-pills): click en "haze" en el tag picker → el tag se marca; click fuera → una pill "haze" aparece a la derecha del botón. Hover en la pill → aparece "delete". Click en "delete" → la pill desaparece; el tag "haze" **sigue** existiendo en la DB (`GET /api/tags` lo devuelve).

## §3 Vista Capture — fullscreen y auto-scroll

- **R11:** Botón fullscreen en la esquina superior derecha alterna fullscreen (el haze ocupa toda la ventana) y vista normal. Efímero de sesión: no persiste.
- **R12:** Auto-scroll solo cuando el caret está en el 80% inferior del viewport.

- **X9:** No hay persistencia del fullscreen (B3).
- **X10:** No hay auto-scroll si el caret no está en el 80% inferior.

Tests:

- **T7** (fullscreen): click en el botón fullscreen → el haze ocupa toda la ventana (el contenedor del haze tiene `height: 100vh` o equivalente); click de nuevo → vuelve a la vista normal.
- **T8** (auto-scroll): con un haze con suficiente contenido para scroll, colocar el caret en el 80% inferior → escribir una línea nueva → el editor hace scroll para mantener el caret visible (el `scrollTop` aumenta).

## §4 Grounding Haze → Ground

- **R13:** Botón "Add to Ground project" en la parte inferior derecha. Click abre un input con fuzzy search de proyectos existentes (mismo mecanismo que el tag picker, R7). Solo se puede seleccionar uno.
- **R14:** Al confirmar con un proyecto existente: 1 llamada `POST /api/hazes/:id/ground` → transacción: (a) crear doc de Ground (`title="Untitled"`, `contentMdx=haze.contentMdx`, `parentId=null`, tags heredados del haze), (b) borrar haze + `HazeTag`. Devuelve `{ docId }`. Los `tagIds` de `POST /api/hazes` y `PATCH /api/hazes/:id` que no existan en `Tag` se ignoran silenciosamente (no devuelven error).
- **R15:** Opción "Create 'X' project" siempre disponible. Si X coincide case-insensitive con un proyecto existente, se usa el existente (no se crea duplicado).
- **R16:** Tras el ground **individual** (desde Capture), la UI abre un haze nuevo. Tras el ground **batch** (desde Overview), la UI permanece en Overview y la selección se limpia.
- **R17:** Si el haze está vacío (no tiene contenido), no hay nada que groundear — el botón "Add to Ground project" no está disponible.

- **X11:** No hay `groundedAt` / `groundedDocId` en el haze (A3).
- **X12:** No hay re-grounding (B6 E15).
- **X13:** No hay histórico de grounding (B6).
- **X14:** No hay undo de ground (B6 E2).

Tests:

- **T9** (ground-existing): crear haze con contenido "hola" y tag "haze" → click en "Add to Ground project" → seleccionar proyecto "Ground" existente → click en "Confirm" → el haze se borra (`GET /api/hazes` no lo devuelve); un doc nuevo aparece en el proyecto "Ground" con `title="Untitled"`, `contentMdx="hola"`, `parentId=null`, tag "haze"; la UI abre un haze nuevo.
- **T10** (ground-create-project): crear haze con contenido "hola" → click en "Add to Ground project" → escribir "New Proj" en el picker → click en "Create 'New Proj' project" → el proyecto "New Proj" se crea; un doc nuevo aparece en él; el haze se borra.
- **T11** (ground-existing-project-ci): con un proyecto "Ground" existente, escribir "ground" (lowercase) en el picker → el proyecto "Ground" aparece como exact match pre-seleccionado (no se crea un nuevo proyecto "ground").

## §5 Vista Overview

- **R18:** Grid de cards de tamaño uniforme, responsive: 1 col móvil, 2 tablet, 3–4 desktop. `min-height: 200px`, `line-clamp`. Orden: `createdAt` desc.
- **R19:** Click en la card (fuera del checkbox) = abrir Capture con el haze cargado. Checkbox = toggle de selección sin propagar. Cada card lleva un botón fullscreen (esquina sup-dcha, `⛶`) que alterna la vista de la card a pantalla completa (efímero, no persiste) y un botón "Ground" que hace el ground individual de §4 (R14–R16: el haze se borra, se crea 1 doc en el proyecto elegido y la UI permanece en Overview).
- **R20:** Filtros en topbar sticky:
  - **Texto:** input con búsqueda directa (fuzzy sobre `contentMdx`, umbral 0.6). Solo contenido, no tags.
  - **Tags:** picker fuzzy sin creación. Tri-state: `non-selected → selected → excluded`. AND entre selected; el haze no debe tener ninguna de las excluded.
  - **Fecha:** sobre `createdAt`. Quickfilters "Last 24h" / "Last 7 days" (toggles mutuamente excluyentes, rango `createdAt ∈ [now − 24h, now]` / `[now − 7×24h, now]`) + datepicker de rango. Activar un toggle desactiva el otro y el datepicker de rango; elegir rango desactiva los toggles.
  - Los filtros se combinan (text AND tags AND date).
- **R21:** La selección persiste al cambiar filtros. Botón "clear selection" en la barra de batch.
- **R22:** Al volver a Overview desde Capture, se conservan scroll y filtros.

- **X15:** No hay paginación en Overview (D3).
- **X16:** No hay reordenar hazes en Overview.
- **X17:** No hay drag-and-drop entre hazes.
- **X18:** No hay shift-click para rango de selección (C5).
- **X19:** No hay persistencia de filtros entre sesiones (es decir, después de cerrar la pestaña; no hay `localStorage` ni caché de filtros). La conservación del contenido al volver de Capture (R22) sí usa `sessionStorage`.

Tests:

- **T12** (overview-grid): con 5 hazes en la DB, navegar a `/haze/overview` → se muestran 5 cards en un grid; la primera card (la más reciente por `createdAt`) tiene `data-haze-id` del haze más antiguo por `createdAt` desc.
- **T13** (overview-filter-text): con hazes "hola mundo" y "foo bar", escribir "hola" en el filtro de texto → solo aparece la card "hola mundo"; "foo bar" no aparece.
- **T14** (overview-filter-tags-tri-state): con hazes con tags ["a", "b"] y ["a", "c"], seleccionar tag "a" (selected) → los 2 hazes aparecen; seleccionar tag "b" (selected) → solo el haze ["a","b"] aparece (AND); excluir tag "a" (excluded) → ninguno de los 2 hazes aparece (NOT-any: el haze no debe tener ninguna de las excluded); excluir tag "d" (excluded, no presente) → los 2 hazes siguen apareciendo (NOT-any sin coincidencias).
- **T15** (overview-selection-persist): seleccionar 2 hazes por checkbox → escribir en el filtro de texto → la selección persiste (los 2 checkboxes siguen marcados); click en "clear selection" → la selección se borra.
- **T16** (overview-filter-date-last7d): con un haze `createdAt` = ahora y otro `createdAt` = ahora − 8 días, activar "Last 7 days" → solo el haze más reciente aparece; el haze de hace 8 días no aparece.
- **T17** (card-fullscreen-and-ground): con 2 hazes, click en el botón fullscreen (⛶) de la primera card → la card se expande a pantalla completa (ring visible, botón pasa a ✕); click en "Ground" de la card → ProjectPicker → seleccionar proyecto "Ground" → confirmar → el haze se borra; 1 doc aparece en "Ground"; la UI permanece en Overview; el fullscreen se resetea.
- **T18** (batchbar-tags-button): seleccionar 2 hazes → la barra de batch aparece; click en "tags" → el picker de tags de Overview (tri-state, sin creación) se abre; seleccionar un tag → el filtro se aplica a Overview.

## §6 Batch: merge y ground

- **R23:** Barra de batch aparece bajo la topbar al seleccionar hazes por checkbox. Muestra los tags OR de los hazes seleccionados (4–5 en lista horizontal) + botón "tags": abre el picker de tags de Overview (tri-state, sin creación, mismo que §R20) y aplica las selecciones a los filtros de Overview.
- **R24:** Botón "Merge" convierte todos los hazes seleccionados en uno. Orden: orden de selección. Separador `\n---\n`. El haze resultante hereda `createdAt` del más antiguo, `updatedAt` = ahora, tags = unión sin dup. Haces origen se borran. Sin undo. Botón deshabilitado si selección < 2.
- **R25:** Botón "Ground" en la barra de batch aplica el ground de §4 a todos los hazes seleccionados con un solo proyecto.
- **R26:** El botón "Merge" no está disponible si la selección es < 2 (deshabilitado).

- **X20:** No hay undo de merge (A5 E2).
- **X21:** No hay multi-proyecto en batch ground (A4).
- **X22:** No hay límite de N hazes en merge (A5 E4).

Tests:

- **T19** (merge): seleccionar 2 hazes ("hola" y "mundo") → click en "Merge" → el haze resultante tiene `contentMdx = "hola\n---\nmundo"`, `createdAt` = el más antiguo de los 2, `updatedAt` = ahora, tags = unión; los 2 hazes origen se borran.
- **T20** (merge-disabled): seleccionar 1 haze → el botón "Merge" está deshabilitado (`disabled` atributo en el DOM).
- **T21** (ground-batch): seleccionar 3 hazes con tags ["a", "b", "a"] → click en "Ground" en la barra → seleccionar proyecto "Ground" → confirmar → los 3 hazes se borran; 3 docs nuevos aparecen en "Ground" con los tags heredados; la UI permanece en Overview (la selección se limpia).

## §7 Cross-cutting

- **R27:** Tema light/dark con la misma paleta y mechanism que Ground (`usePrefersDark` + `.dark` en `<html>`). Sin FOUC.
- **R28:** Haze en `/haze` (landing). Ground en `/ground`. Redirect `/` → `/haze`. El nombre de la app en el header (menú desplegable, `product/spec/navigation.md` R3) es el mecanismo de navegación entre sub-apps.
- **R29:** Edición desde Overview (click en card) lleva a Capture con el haze cargado (contenido + tags). Al volver a Overview, se conservan scroll y filtros (R22).

- **X23:** No hay multiusuario / sharing.
- **X24:** No hay búsqueda semántica / IA.
- **X25:** No hay export de hazes.
- **X26:** No hay attachments / links dentro del haze.

Tests:

- **T22** (theme): con `prefers-color-scheme: dark` simulado, la vista Capture y la vista Overview renderizan con los estilos dark (mismo mechanism que `theme-class.md` en Ground).
- **T23** (routing): navegar a `/` → redirect a `/haze`; navegar a `/ground` → la vista de Ground se muestra; click en el icono de Ground en el header de Haze → navegar a `/ground`; click en el icono de Haze en el header de Ground → navegar a `/haze`.
- **T24** (capture-save-button): con un haze ya existente, modificar el contenido del editor → click en "Save" → el contenido se persiste en `GET /api/hazes`.
- **T25** (capture-enter-saves): con un haze ya existente, escribir un carácter + `Enter` → el contenido se persiste en `GET /api/hazes`.

## Reglas de integración

- **I1:** Haze **no toca** `src/app/page.tsx` de Ground. El redirect `/` → `/haze` se implementa en `src/app/page.tsx` (línea única: `redirect("/haze")`). Ground se mueve a `src/app/ground/page.tsx` (copia del content de `src/app/page.tsx` + los componentes de `src/components/` que ya son compartidos).
- **I2:** Los componentes de Haze viven en `src/app/haze/` (Capture: `page.tsx`, `HazeEditor.tsx`, `TagPicker.tsx`, `ProjectPicker.tsx`, `FullscreenButton.tsx`; Overview: `overview/page.tsx`, `HazeCard.tsx`, `FiltersBar.tsx`, `BatchBar.tsx`). No hay shared package — Haze consume los mismos mecanismos de Ground (`usePrefersDark`, `@mdxeditor/editor`, `Tag` en la misma BD).
- **I3:** Los endpoints de Haze (`/api/hazes/*`, `/api/tags/*`) son nuevos. No hay cambios en los endpoints de Ground (`/api/projects/*`, `/api/docs/*`).
- **I4:** Los tests de la spec viven en `tests/e2e/27-haze-view.spec.ts` (T1–T25, 1:1 con la spec). Los helpers de `tests/helpers/project.ts` se reutilizan para crear proyectos; se añade `tests/helpers/haze.ts` para crear hazes.
