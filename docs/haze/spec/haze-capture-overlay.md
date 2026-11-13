---
status: done
owner: TBD
started: 2026-11-16
closed: 2026-11-16
---

# Haze — Overlay de overview bajo Capture + botón "Nuevo haze"

> **Relación con `haze-view.md`:** esta spec es una extensión de `docs/haze/spec/haze-view.md` (Fase 2, Haze). Introduce dos cambios acoplados en la vista Capture (`/haze`) y en la navegación hacia ella:
>
> 1. La vista Capture muestra la vista Overview como fondo, **greyed out** e inoperable, **durante todo el tiempo que el user está en Capture** (haze nuevo o existente) (R1 de `haze-view.md`, hoy no implementado — ver nota de "Origen" abajo).
> 2. Un botón "+" en el header de Haze abre un haze nuevo, siempre visible (bloqueado durante Capture, funcional en Overview).
>
> **Relación con `docs/product/spec/navigation.md`:** esta spec **no** modifica `AppSwitcher` ni el texto del botón de app-switch. `R3` ("el texto del botón no cambia entre vistas dentro de una misma sub-app") sigue vigente. El "+" es un botón independiente, **no** parte del `AppSwitcher`.
>
> **Convenciones:** `R#` = requisito, `X#` = no-requisito (out of scope), `T#` = test de aceptación E2E (Playwright, 1:1 con `tests/e2e/29-haze-capture-overlay.spec.ts`).
>
> **Regla 1:1:** cada `T#` tiene un test 1:1 en `tests/e2e/29-haze-capture-overlay.spec.ts` (y viceversa).

## Origen

- `haze-view.md R1` (cerrada 2026-11-10) prometía: "Al abrir la app en `/haze`, se muestra un haze nuevo con el input pre-focalizado **y el fondo greyed out**". El "fondo greyed out" nunca se implementó: `src/app/haze/page.tsx` hoy muestra el header en `bg-white` y el canvas en `bg-neutral-50`, sin Overview debajo.
- **Decisión de alcance (reabierta 2026-11-16, segunda vez):** el primer diseño (2026-11-16, sesión 1) aplicaba el overlay **solo** a haze nuevo (`/haze` sin `?haze=`) y dejaba el header de Haze (AppSwitcher, "+", FullscreenButton) **por encima** del overlay, funcional. El usuario decidió 2026-11-16 (sesión 2, después de verificar la impl) que el **foco completo** de la app está en el haze durante todo el tiempo que se está en Capture (creación **o** edición): **toda la app** (header incluido) queda bajo el cristal, griseada e inoperable. La única salida es `Esc` (a Overview, descartando lo no guardado).
- La propuesta: mostrar la vista Overview real debajo de la vista Capture, con un overlay que la grisea y la hace inoperable. Un botón "+" en el header (independiente del `AppSwitcher`) abre un haze nuevo al hacerle click **solo desde Overview** (desde Capture está bloqueado bajo el overlay).
- Decidido con el usuario 2026-11-16 (sesión de design, confirmada en sesión 2):
  - El "+" **no** va dentro del `AppSwitcher` (para no tocar `navigation.md R3`).
  - El "+" **se queda en el header de Capture** (visible, griseado, bloqueado bajo el overlay) — no se elimina del header.
  - El "+" **solo es interactuable desde Overview** (`/haze/overview`); desde Capture está siempre `disabled`.
  - **`Esc` en Capture = a Overview, sin flush.** Descarta lo no guardado del haze actual (nuevo o existente). No hay concepto de "flush al crear nuevo".
  - El overlay se aplica **también** en fullscreen (R11 de `haze-view.md`): el haze ocupa gran parte de la pantalla, el overlay queda debajo y no se ve, pero sigue activo (pointer-events bloqueado).
- **Lección (reabertura de U3, 2026-11-16, sesión 1):** la primera implementación de R30 (U3, cerrada el mismo día) usó `pointer-events-none` en el overlay, lo que dejaba la capa de Overview **clickeable** alrededor de la card de haze (FiltersBar, BatchBar, HazeCard, grid). R30 exige que el overlay **bloquee `pointer-events` a toda la superficie de Overview** (el overlay es un cristal que cubre el canvas: greyed out por el `bg-black/30` **y** inoperable por el bloque de `pointer-events`). R30, I6 y T30 se han concretado para eliminar la ambigüedad que condujo al bug; T30(b) se ha reforzado con una aserción explícita de click en una `HazeCard` visible bajo el overlay. (Esta lección sigue vigente y se extiende ahora al header: el bloque de pointer-events alcanza a AppSwitcher, "+" y FullscreenButton.)

## §1 Vista Capture — overlay sobre toda la app

- **R30:** Al navegar a `/haze` (haze nuevo, `?haze=` ausente) **o** a `/haze?haze=<id>` (haze existente), la vista Capture se muestra **encima** de la vista Overview real (mismo componente `src/app/haze/overview/page.tsx`, con sus filtros/scroll/selection en estado actual persistido en `sessionStorage`). Toda la app queda **detrás de un cristal**: un overlay que (a) la grisea (`bg-black/30`) y (b) **bloquea `pointer-events` a toda la superficie** (el overlay intercepta clicks; nada debajo es interactuable, incluido el header de Haze).
  - **El overlay cubre la app completa** (header de Haze + canvas) y queda **por debajo** de la card de haze (la card de haze + editor + footer quedan por encima, interactuables, vía z-index superior).
  - El overlay se aplica **siempre** en Capture, tanto en haze nuevo como en haze existente (R33).
  - **El único elemento por encima del overlay es la card de haze** (editor + footer). Todo lo demás (AppSwitcher, "+", FullscreenButton, FiltersBar, BatchBar, grid de HazeCards) queda bajo el cristal.
- **R31:** El header de Haze se mantiene visible **por debajo** del overlay (griseado, inoperable). Elementos del header: `AppSwitcher` (botón "Haze" + menú) y el botón "+" (R32) y el `FullscreenButton` (R42). Todos quedan bloqueados durante Capture.
- **R32:** El botón "+" (nuevo haze) se muestra **siempre** en el header de Haze, a la **derecha** del `AppSwitcher`, como botón independiente (no dentro de `AppSwitcher`).
  - `aria-label="Nuevo haze"`, contenido visual " + " (o similar).
  - En modo **Capture** (haze nuevo o existente): el botón se **muestra** pero **no es interactuable**. Se renderiza con `disabled` + `aria-disabled="true"` (E2E asercable sin depender de geometría, T26(c)). El bloque es geométrico (bajo el overlay) **y** semántico (prop `disabled`).
  - En modo **Overview** (`/haze/overview`): el botón es interactuable. El click hace `router.push("/haze")` sin flush (no hay dirty en Overview — ver `haze-view.md X19`).
- **R33:** El overlay se aplica **en ambos modos** de Capture: haze nuevo (`/haze`) y haze existente (`/haze?haze=<id>`). No hay diferencia de comportamiento del overlay entre ambos.
- **R34:** `Esc` en Capture (haze nuevo o existente) = a `/haze/overview`, **sin flush**. Descarta el contenido no guardado del haze actual. No hay guardado automático ni prompt de confirmación. El haze existente (si existía) queda en la DB con el último estado guardado.
- **R35:** Al pulsar "+" desde Overview: `router.push("/haze")` → la app muestra un haze nuevo. Los filtros/scroll/selection de Overview se conservan (R22 de `haze-view.md`).
- **R37:** El overlay grisa la app pero **no** desmonta Overview. Los filtros de Overview siguen siendo los que estaban cuando se entró a Capture (se conservan en `sessionStorage` al volver, R22 de `haze-view.md`).

- **X27:** No hay transición animada entre modos (fade/slide). El overlay aparece/desaparece de forma instantánea.
- **X28:** No hay atajo de teclado para "nuevo haze" (B2 E12 de `haze-view.md` sigue aplicando: no hay atajos de formato; `Enter` = Save, `Esc` = a Overview).
- **X29:** No hay modo "nuevo haze" persistente (p. ej. estado "in creation" que bloquea Overview de otra forma distinta al overlay). El estado lo define la URL: `/haze` (haze nuevo) vs `/haze?haze=<id>` (haze existente) vs `/haze/overview` (Overview).
- **X30:** No hay "deshacer" para el haze nuevo. Si el haze nuevo no se guarda, no existe (R3 de `haze-view.md`).
- **X31:** No hay prompt de confirmación al pulsar `Esc` en Capture con contenido no guardado. `Esc` descarta sin avisar.
- **X32:** No hay "pin" para quitar el overlay en modo haze-nuevo (R29 de `haze-view.md` sigue aplicando: la URL define el modo).

Tests:

- **T26** (capture-overlay-always-on): navegar a `/haze` → (a) el input del editor `.mdxeditor [contenteditable]` está focalizado; (b) hay un elemento con `data-testid="haze-capture-overlay"` visible, con `bg-black/30` y **`pointer-events: auto`** (el overlay intercepta clicks — NO `pointer-events-none`, ver R30/I6); (c) el botón "+" (`button[aria-label="Nuevo haze"]`) **se muestra** pero tiene `disabled` + `aria-disabled="true"`.
- **T27** (capture-overlay-on-existing-haze): crear un haze vía API con contenido "foo" → navegar a `/haze?haze=<id>` → (a) hay `data-testid="haze-capture-overlay"` visible (el overlay se aplica también en haze existente, R33); (b) el botón "+" **tiene** `disabled` + `aria-disabled="true"` (R32).
- **T28** (overview-plus-button-opens-new-haze): con al menos 1 haze en la DB, navegar a `/haze/overview` → el botón "+" (`aria-label="Nuevo haze"`) está visible y **no** `disabled` → click → la URL es `/haze` → el input del editor está focalizado (mismo assertion que `haze-view.md T1`).
- **T30** (overlay-blocks-app-interaction): con 2 hazes en la DB, navegar a `/haze/overview` → hacer un scroll medible (recordar `scrollTop`) → click en "+" → navegar a `/haze` → (a) el overlay cubre la app completa (header + canvas); (b) **click sobre una `HazeCard` visible bajo el overlay** (p. ej. una card del grid que quede por fuera de la card de haze — la impl debe asegurar que al menos una card esté visible en la región del canvas no tapada por la card de haze, p. ej. forzando filtros/scroll de Overview a que la card quede por fuera de la card de haze si es necesario; si no se puede forzar, el test hace un click en el `FiltersBar` o en la zona de grid vacía) → la URL **no** cambia (no abre un haze, no muta `window.location`), el estado de selección de Overview (`sessionStorage["haze.overview.selection"]`) **no** muta, y `GET /api/hazes` **no** cambia; (c) click en el `FiltersBar` (o en una zona de Overview visible) → la URL **no** cambia, `sessionStorage["haze.overview.filters"]` **no** muta; (d) click en el `AppSwitcher` ("Haze") → el menú desplegable **no** aparece, la URL **no** cambia; (e) `Esc` → la URL es `/haze/overview`; (f) el `scrollTop` de Overview es el mismo que antes (R22 de `haze-view.md`).

## §2 Componente `NewHazeButton`

- **R38:** El botón "+" es un componente compartido `src/app/haze/NewHazeButton.tsx` que recibe una prop `disabled?: boolean` (true durante Capture, false en Overview) y renderiza:
  ```tsx
  <button
    aria-label="Nuevo haze"
    aria-disabled={disabled}
    disabled={disabled}
    onClick={/* si no disabled: router.push("/haze") */}
  >
    +
  </button>
  ```
  - En `src/app/haze/overview/page.tsx` header: `<NewHazeButton />` (sin `disabled`).
  - En `src/app/haze/page.tsx` header: `<NewHazeButton disabled />` (siempre disabled durante Capture).
- **R39:** El botón **no** modifica el `AppSwitcher`. El `AppSwitcher` sigue siendo un `<button>` único con texto "Haze" (o "Ground" en su sub-app) — `docs/product/spec/navigation.md R3` intacto.

- **X33:** No hay tooltip en el botón "+" (el `aria-label` es suficiente).

Tests:

- **T31** (plus-button-independent-of-app-switcher): en `/haze`, el botón "Cambiar de sub-app" (AppSwitcher, `aria-label="Cambiar de sub-app"`) tiene como texto visible exactamente "Haze" (sin "+" pegado). El botón "+" es un elemento `<button>` **hermano** del AppSwitcher, no un hijo. (Mismo assertion que `28-navigation.spec.ts T3` más la estructura DOM del +.)

## §3 Cross-cutting

- **R40:** El overlay de R30 no afecta al tema dark/light (el mecanismo `usePrefersDark` + `.dark` en `<html>` sigue aplicando; el overlay es `bg-black/30` en ambos temas).
- **R41:** El overlay **bloquea** el `AppSwitcher` y el menú desplegable de sub-apps durante Capture (R31). El user **no** puede switchar a Ground desde Capture sin salir primero con `Esc`.
- **R42:** El overlay **bloquea** el fullscreen button de Capture (`FullscreenButton`, esquina sup-dcha) durante haze nuevo (el overlay activo impide activar fullscreen desde el botón). R11 de `haze-view.md` sigue aplicando: si el user ya está en fullscreen (p. ej. activado antes de que el overlay se volviera inoperable, o por otro mecanismo), el fullscreen del haze dentro de la capa de Capture sigue funcionando; el overlay se mantiene bajo el fullscreen (no se ve, pero sigue activo, pointer-events bloqueado).

- **X34:** No hay "pin" para quitar el overlay en modo haze-nuevo (R29 de `haze-view.md` sigue aplicando: la URL define el modo).

Tests:

- **T32** (overlay-with-dark-theme): con `prefers-color-scheme: dark` simulado, navegar a `/haze` → el overlay visible, la card de haze visible, los estilos dark aplicados al header/canvas (mismo mechanism que `haze-view.md T22`).

## Reglas de integración

- **I5:** El componente `OverviewPage` (hoy `src/app/haze/overview/page.tsx` default export) se extrae a un componente nombrado (`OverviewView`) que puede renderizarse **tanto** como página (`/haze/overview`) **como** sub-elemento bajo el overlay en `/haze` (R30). El estado (`filters`/`selected`/`fullscreenCardId`/`groundTarget`) sigue siendo local al componente y se lee de `sessionStorage` al montar — no se pierde al montar/desmontar bajo el overlay.
- **I6:** El overlay se implementa en `src/app/haze/page.tsx` como un contenedor `relative` (el `<main>` completo, no solo el `<section>` del canvas) con: (a) `OverviewView` montado en el fondo (posición `absolute inset-0`), (b) un `<div data-testid="haze-capture-overlay" />` con `absolute inset-0` + `bg-black/30` + **`pointer-events: auto`** sobre la capa Overview **y** el header (el overlay **intercepta clicks** — NO `pointer-events-none`, ver nota de "Lección" en §Origen). La card de haze y su footer (Save / Add to Ground / tags) se renderizan **por encima** del overlay (z-index superior, `relative z-10`). El header de la página queda **dentro** del contenedor `relative` (griseado, bloqueado, R31).
- **I7:** Los tests de esta spec viven en `tests/e2e/29-haze-capture-overlay.spec.ts` (T26–T32, 1:1 con la spec). Se reutilizan helpers de `tests/helpers/haze.ts` y `tests/helpers/project.ts`.
- **I8:** La lógica de "haze nuevo vs existente" ya existe en `src/app/haze/page.tsx` vía `useSearchParams().get("haze")`. El overlay se aplica **siempre** en Capture, independientemente de si `openHazeId` es `null` (haze nuevo) o un id (haze existente). No se necesita una llamada extra a `GET /api/hazes`.
- **I9:** `docs/haze/functional.md §3` se añade la subsección 3.7 "Overlay y botón nuevo haze" que describe el *qué* (overlay grisa toda la app durante Capture, "+" abre haze nuevo solo desde Overview). `docs/haze/technical.md §7` se añade la nota de que `OverviewView` se reutiliza bajo el overlay (I5) y que el overlay cubre `<main>` completo (I6).
