---
status: done
owner: TBD
---

# Haze — Spec de Capture (capture)

> **Capacidad:** capturar un haze: editor WYSIWYG, tags, fullscreen, auto-scroll,
> grounding a Ground, guardado explícito, tema/rutas y overlay de captura.
> La vista de lista está en [`overview.md`](overview.md); la navegación entre
> sub-apps en [`../../product/spec/navigation.md`](../../product/spec/navigation.md).

Convenciones: `R#` = requisito, `X#` = no-requisito (out of scope), `T#` = test de aceptación (E2E Playwright, 1:1 con `tests/e2e/30-haze-capture.spec.ts`).

**E2E:** [`tests/e2e/30-haze-capture.spec.ts`](../../../tests/e2e/30-haze-capture.spec.ts) — un archivo por spec; cada `T#` de abajo es un `test()` de ese archivo.

## §1 Editor de captura

- **R1:** Al abrir `/haze/capture` (haze nuevo) el editor está **pre-focalizado** y no hay haze anterior cargado. La vista Overview se muestra detrás, bajo el overlay de captura (§6).
- **R2:** El editor es **WYSIWYG**, reutilizando `@mdxeditor/editor` de Ground: mismo set de plugins, sin toolbar visible.
- **R3:** El haze se crea en la DB en el primer guardado (`POST /api/hazes`). El autosave es por keystroke con debounce (1 s) + flush on unload, y solo aplica a hazes ya creados: un haze sin guardar **no existe** en la DB.
- **R4:** El contenido es **MDX** (`Haze.contentMdx`). Al groundear, el doc se crea con `title` derivado de la primera línea no vacía del contenido (sintaxis markdown eliminada, truncado a 100 caracteres + `…`; si la línea es un bloque especial —imagen inline o JSX— o se trunca, el contenido se conserva intacto) y `contentMdx` con la primera línea removida del cuerpo (excepto en los casos anteriores, que se conservan tal cual). La lógica vive en `src/lib/hazeToDoc.ts` (`deriveDocFromHaze`).
- **R5:** El autosave persiste en `Haze.contentMdx`. El indicador de guardado no es observable en E2E (`X17`): los tests asumen que el contenido persiste tras el debounce.

- **X1:** No hay toolbar visible; el contenido es MDX completo (mismo set de plugins que Ground).
- **X2:** No hay atajos de formato. `Enter` en el editor inserta un salto de línea (comportamiento estándar del editor); `Cmd/Ctrl+Enter` = guardar y navegar a `/haze`; `Esc` = a `/haze` (con flush automático si hay cambios sin guardar).
- **X3:** No hay modo Split en Haze (solo WYSIWYG).
- **X4:** No hay modo "draft" aparte del haze.
- **X5:** No hay recovery de haze no guardado tras reabrir la app.

Tests:

- **T1** (capture-landing): navegar a `/haze/capture` → el editor (`.mdxeditor [contenteditable]`) tiene el foco; no hay hazes anteriores cargados.
- **T2** (capture-autosave): escribir "hola" + `Enter` + "mundo" → tras el debounce el haze aparece en `GET /api/hazes` con el contenido multilínea (el `Enter` inserta un salto de línea, no intercepta el guardado).
- **T3** (capture-mdx): `# Título` renderiza `h1` "Título"; `` `code` `` renderiza inline code; el slash-command muestra el menú de inserción.

## §2 Tag picker

- **R6:** Botón "tags" abajo a la izquierda de la card. Click abre un input en esa posición, con foco.
- **R7:** El picker hace fuzzy search sobre todos los tags de la DB (umbral 0.45), 4 items visibles, scrollable.
- **R8:** Exact match (case-insensitive) arriba y pre-seleccionado. "Create 'X' tag" va en la última posición salvo exact match. `Enter` con exact match selecciona ese tag; sin exact match crea el tag con el query. Sin resultados → "Create" queda preseleccionada.
- **R9:** Click en un tag lo marca/desmarca. Click fuera del input → los tags seleccionados se muestran como **pills** a la derecha del botón. Hover en la pill muestra "delete"; click elimina el tag de ese haze.
- **R10:** Borrar una pill elimina solo la relación `HazeTag`; el `Tag` **no** se borra de la DB.
- **R34:** En el Tag picker se puede asignar un color opcional al crear un tag (`POST /api/tags` con cualquier `#RRGGBB` mediante picker libre `<input type="color">` o `null`; si se omite `color`, el backend asigna automáticamente un color equilibrado en lugar de `null`, salvo que se envíe `color: null` explícitamente) y cambiar o quitar el color de un tag existente desde su selector rápido en la lista del picker (`PATCH /api/tags/:id`). Las pills seleccionadas en Capture muestran su color.

- **X6:** No hay rename inline de tags en el `TagPicker` de Capture (se gestiona en [`../../product/spec/tag-management.md`](../../product/spec/tag-management.md)).
- **X7:** No hay eliminación de tags de la DB desde Capture (solo se elimina `HazeTag`; el borrado global vive en [`../../product/spec/tag-management.md`](../../product/spec/tag-management.md)).
- **X8:** No hay límite de tags por haze.

Tests:

- **T4** (tag-picker-fuzzy): con tags `["haze", "ground", "summit"]`, escribir "ha" → "haze" arriba (exact match) y preseleccionado; "ground" y "summit" no aparecen (no pasan el umbral).
- **T5** (tag-picker-create): con `["haze"]`, escribir "foo" → "Create 'foo' tag" preseleccionada; click → el tag "foo" se crea (`POST /api/tags`) y se asocia al haze.
- **T6** (tag-picker-pills): click en "haze" y click fuera → pill "haze" visible; hover → "delete"; click → la pill desaparece y el tag sigue en la DB (`GET /api/tags`).
- **T22** (tag-picker-color-create-and-update): crear un tag eligiendo un color `#RRGGBB` en el picker libre y cambiar el color de un tag existente en el picker persiste vía `/api/tags` y pinta las pills con ese color.

## §3 Fullscreen y auto-scroll

- **R11:** El botón fullscreen (esquina superior derecha) alterna fullscreen (el haze ocupa toda la ventana) y vista normal. Es efímero de sesión: no persiste.
- **R12:** Auto-scroll solo cuando el caret está en el 80 % inferior del viewport.

- **X9:** No hay persistencia del fullscreen.
- **X10:** No hay auto-scroll si el caret no está en el 80 % inferior.

Tests:

- **T7** (fullscreen): click en fullscreen → el contenedor del haze pasa a `h-full w-full`; click en "Salir de pantalla completa" → vuelve a `h-[min(70vh,600px)]`.
- **T8** (auto-scroll): con contenido suficiente para scroll, caret en el 80 % inferior → escribir una línea nueva → `scrollTop` del editor aumenta para mantener el caret visible.

## §4 Grounding Haze → Ground

- **R13:** El botón "Add to Ground project" (abajo a la derecha) abre un picker con fuzzy search de proyectos existentes (mismo mecanismo que R7). Solo se puede elegir uno.
- **R14:** Confirmar con un proyecto existente: `POST /api/hazes/:id/ground` en transacción → (a) crea un doc en Ground (`title` derivado de la primera línea del contenido, `contentMdx` resultante, `parentId=null`, tags heredados), (b) borra el haze y sus `HazeTag`. Los `tagIds` que no existan en `Tag` se ignoran silenciosamente.
- **R15:** La opción "Create 'X' project" está siempre disponible. Si X coincide case-insensitive con un proyecto existente, se usa el existente (sin duplicado).
- **R16:** Tras el ground individual la UI navega a Overview (`/haze`); tras el ground batch (desde Overview) la UI permanece en Overview y la selección se limpia.
- **R17:** Si el haze no tiene contenido, el botón "Add to Ground project" no está disponible.

- **X11:** No hay `groundedAt` / `groundedDocId` en el haze.
- **X12:** No hay re-grounding.
- **X13:** No hay histórico de grounding.
- **X14:** No hay undo de ground.

Tests:

- **T9** (ground-existing): haze con "hola" y tag "haze" → "Add to Ground project" → proyecto "Ground" → "Confirm" → el haze desaparece de `GET /api/hazes`; aparece un doc en "Ground" con `title="hola"`, `contentMdx=""`, `parentId=null` y el tag heredado; la UI navega a `/haze` (Overview).
- **T10** (ground-create-project): escribir "New Proj" en el picker → `Enter` (confirma sobre la opción "Create 'New Proj' project") → el proyecto se crea, el doc aparece en él, el haze se borra y la UI navega a `/haze`.
- **T11** (ground-existing-project-ci): con el proyecto "Ground" existente, escribir "ground" → "Ground" aparece como exact match preseleccionado y no se crea un duplicado.

## §5 Tema, rutas y guardado explícito

- **R18:** Tema light/dark con la misma paleta y mechanism que Ground (`usePrefersDark` + `.dark` en `<html>`), sin FOUC.
- **R19:** Haze (Overview) en `/haze`, Capture en `/haze/capture`, Ground en `/ground`, `/` renderiza la sub-app de inicio configurada (Haze Overview por defecto). El menú del nombre de la app es el mecanismo de navegación entre sub-apps (`navigation.md` R3) y es operable también durante la captura (§6).
- **R20:** Con un haze existente, el botón **Save** persiste el contenido actual en `Haze.contentMdx` y navega a `/haze` (Overview). Si el flush falla, permanece en Capture mostrando el error.
- **R21:** En Capture (haze nuevo o existente), `Cmd/Ctrl+Enter` (salvo con un picker abierto) hace flush inmediato si hay cambios sin guardar y navega a `/haze`. Si el haze está vacío, navega a `/haze` sin crear registro en BD. Si el guardado falla, permanece en Capture mostrando el error. `Enter` sin modificador inserta un salto de línea.

- **X15:** No hay multiusuario ni sharing.
- **X16:** No hay búsqueda semántica. (El auto-etiquetado local se define en [`auto-tagging.md`](auto-tagging.md).)
- **X17:** No hay indicador de estado de guardado observable en E2E.
- **X18:** No hay export de hazes.

Tests:

- **T12** (theme): con `prefers-color-scheme: dark`, Capture y Overview renderizan con los estilos dark (mismo mechanism que Ground).
- **T13** (routing): `/` renderiza Overview de Haze; el menú de sub-apps lleva a `/ground` y, desde Ground, elegir "Haze" (sub-app actual al volver) navega a `/haze` y elegir la sub-app actual cierra el menú sin navegar.
- **T14** (capture-save-button): haze existente → modificar contenido → "Save" → persiste en `GET /api/hazes` y la UI navega a `/haze`.
- **T15** (capture-cmd-enter-saves-and-exits): escribir contenido + `Enter` inserta salto de línea y permanece en Capture; `Cmd/Ctrl+Enter` persiste el contenido en `GET /api/hazes` y navega a `/haze`.

## §6 Overlay de captura y botón "Nuevo haze"

- **R22:** En `/haze/capture` (haze nuevo) **y** en `/haze/capture?haze=<id>` (haze existente) la vista Capture se muestra **encima** de la vista Overview real (mismo componente, con sus filtros/scroll/selection en `sessionStorage`). La superficie de Overview queda detrás de un cristal: un overlay que (a) la oscurece y desenfoca (`bg-black/45 backdrop-blur-sm` en claro, `bg-black/55` en oscuro) y (b) **bloquea `pointer-events` en toda la superficie de Overview** (filtros, cards, batch bar, scroll). Quedan fuera del bloque el chrome del header (`AppSwitcher`, `+`, `FullscreenButton`), la card de haze y el `ProjectPicker`: el foco y la usabilidad pertenecen al haze de captura y a ese chrome.
- **R23:** El overlay se aplica **siempre** en Capture, sin diferencia entre haze nuevo y existente, y también en fullscreen (queda debajo de la card, invisible pero activo).
- **R24:** El header es **operable** durante Capture: `AppSwitcher` (menú) y `FullscreenButton`. El botón de nuevo haze queda `disabled` (R25).
- **R25:** El botón de nuevo haze (`aria-label="Nuevo haze"`) se muestra en el header, como botón independiente (`NewHazeButton`). En Capture está `disabled` + `aria-disabled="true"` (en `< 768 px` el botón no se muestra en el header de Capture: solo icono; la entrada móvil es el FAB); en Overview (`/haze`) es interactuable (`variant="primary"`, con etiqueta visible en `≥ 768 px`; en `< 768 px` el header muestra solo el icono y la entrada móvil es el FAB `+`, `mobile-usability.md R17`) y hace `router.push("/haze/capture")`.
- **R26:** `Esc` en Capture (incluso cuando el foco está dentro del editor `contenteditable`, salvo que haya un picker abierto) o hacer click/tap en el backdrop oscurecido fuera de la card (salvo con picker abierto) hace **flush** automático si hay contenido sin guardar y navega a `/haze`.
- **R32:** El header de Capture muestra un enlace/botón `"Overview (N)"` con el contador actual de hazes; al pulsarlo hace flush si hay cambios sin guardar y navega a `/haze`.
- **R27:** El overlay no descarta el estado de Overview: al volver, los filtros y el scroll son los que había al entrar (se conservan en `sessionStorage`, ver `overview.md` R7).
- **R28:** `+` es el componente `src/app/haze/NewHazeButton.tsx`, con prop `disabled?: boolean`; no modifica el `AppSwitcher` (`navigation.md` R3 intacto).
- **R29:** El overlay no afecta al tema: `bg-black/45 backdrop-blur-sm` en claro y `bg-black/55` en oscuro.
- **R30:** El overlay no bloquea el `AppSwitcher`: desde Capture se puede cambiar de sub-app.
- **R31:** El `FullscreenButton` es operable durante Capture; el override de `pointer-events` no alcanza a la card ni al chrome.
- **R33:** Capture entra y sale con transición animada: el overlay desvanece su opacidad y la card anima `transform` + `opacity` (easing `cubic-bezier(0.22, 1, 0.36, 1)`, `--motion-duration-fast`/`--motion-duration-normal`) antes de navegar a `/haze`. En la entrada, la card parte de la posición/escala de la card origen en Overview (o de `translateY(14px) scale(0.95)` si no hay card origen) y regresa a su posición; en la salida (Save o ground), con haze existente la card regresa hacia la card origen, y en otro caso escala/desplaza y desvanece. Con `prefers-reduced-motion: reduce` no hay animación: la navegación es inmediata. *(Sin T# dedicado: es feedback visual; la navegación está cubierta por T14/T15/T21.)*

- **X20:** No hay atajo de teclado para "nuevo haze".
- **X21:** No hay estado "in creation" persistente: el modo lo define la URL.
- **X22:** No hay undo del haze nuevo (si no se guarda, no existe).
- **X23:** No hay "pin" para quitar el overlay.

Tests:

- **T16** (capture-overlay-always-on): en `/haze/capture` el editor está focalizado; el overlay (`data-testid="haze-capture-overlay"`) es visible, con `bg-black/45` y `pointer-events: auto`; el botón de nuevo haze está `disabled` + `aria-disabled="true"`.
- **T17** (capture-overlay-on-existing-haze): en `/haze/capture?haze=<id>` el overlay está presente y el botón de nuevo haze sigue `disabled`.
- **T18** (overlay-blocks-overview): el click sobre una `HazeCard` o `FiltersBar` bajo el overlay sale a `/haze` (por R26) sin seleccionar la card, sin cambiar filtros ni alterar `sessionStorage`; `Esc` → `/haze`; el `scrollTop` de Overview se conserva.
- **T19** (plus-button-independent-of-app-switcher): el `AppSwitcher` tiene como texto exactamente "Haze"; el botón de nuevo haze es un `<button>` independiente, no hijo.
- **T20** (overlay-with-dark-theme): con `prefers-color-scheme: dark`, el overlay y la card de haze son visibles con los estilos dark aplicados.
- **T21** (capture-esc-flushes-and-overview-link): escribir en el editor de `/haze/capture` y pulsar `Esc` con el foco dentro del editor → persiste el haze y navega a `/haze`; desde `/haze/capture`, el botón `"Overview (N)"` del header muestra el contador y también navega a `/haze`.

## Reglas de integración

- **I1:** Haze **no toca** la página de Ground: la selección de sub-app inicial en `/` vive en `src/app/page.tsx` y Ground en `src/app/ground/page.tsx`.
- **I2:** Componentes de Haze en `src/app/haze/`: Overview (`page.tsx`, `overview/`), Capture (`capture/page.tsx`, `HazeCapture.tsx`, `HazeEditor.tsx`, `ProjectPicker.tsx`, `FullscreenButton.tsx`, `NewHazeButton.tsx`). Sin paquete compartido: Haze reutiliza los mecanismos de Ground.
- **I3:** Endpoints propios (`/api/hazes/*`, `/api/tags/*`); sin cambios en los de Ground.
- **I4:** `OverviewView` se monta una sola vez en `src/app/haze/layout.tsx` (superficie persistente compartida por `/haze` y `/haze/capture`), así que no se remonta al navegar; su estado vive además en `sessionStorage`.
- **I5:** El overlay vive en el `<main>` de `src/app/haze/HazeCapture.tsx` con `pointer-events: auto` y `bg-black/45 backdrop-blur-sm` (claro) / `bg-black/55` (oscuro); el chrome del header y la card van por encima por `z-index`.
- **I6:** Los helpers E2E viven en `tests/helpers/haze.ts` (hazes/tags/proyectos) y `tests/helpers/project.ts` (proyectos de Ground).
