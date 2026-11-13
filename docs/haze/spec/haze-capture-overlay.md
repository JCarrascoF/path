---
status: defined
owner: TBD
started: 2026-11-16
closed: —
---

# Haze — Overlay de overview bajo Capture + botón "Nuevo haze"

> **Relación con `haze-view.md`:** esta spec es una extensión de `docs/haze/spec/haze-view.md` (Fase 2, Haze). Introduce dos cambios acoplados en la vista Capture (`/haze`) y en la navegación hacia ella:
>
> 1. La vista Capture muestra la vista Overview como fondo, **greyed out** e inoperable (R1 de `haze-view.md`, hoy no implementado — ver nota de "Origen" abajo).
> 2. Un botón "+" en el header de Haze abre/nuevo haze (a `/haze`), siempre visible.
>
> **Relación con `docs/product/spec/navigation.md`:** esta spec **no** modifica `AppSwitcher` ni el texto del botón de app-switch. `R3` ("el texto del botón no cambia entre vistas dentro de una misma sub-app") sigue vigente. El "+" es un botón independiente, **no** parte del `AppSwitcher`.
>
> **Convenciones:** `R#` = requisito, `X#` = no-requisito (out of scope), `T#` = test de aceptación E2E (Playwright, 1:1 con `tests/e2e/29-haze-capture-overlay.spec.ts`).
>
> **Regla 1:1:** cada `T#` tiene un test 1:1 en `tests/e2e/29-haze-capture-overlay.spec.ts` (y viceversa).

## Origen

- `haze-view.md R1` (cerrada 2026-11-10) prometía: "Al abrir la app en `/haze`, se muestra un haze nuevo con el input pre-focalizado **y el fondo greyed out**". El "fondo greyed out" nunca se implementó: `src/app/haze/page.tsx` hoy muestra el header en `bg-white` y el canvas en `bg-neutral-50`, sin Overview debajo.
- La propuesta: mostrar la vista Overview real debajo de la vista Capture, con un overlay que la grisea y la hace inoperable. Un botón "+" en el header (independiente del `AppSwitcher`) abre un haze nuevo al hacerle click.
- Decidido con el usuario 2026-11-16 (sesión de design):
  - El "+" **no** va dentro del `AppSwitcher` (para no tocar `navigation.md R3`).
  - El "+" **no** necesita lógica de flush (desde Capture no se puede pulsar, porque el overlay lo bloquea; el dirty se resuelve con `Esc` de Capture, ya existente — `haze-view.md X2`).
  - En modo Capture, el botón "+" **se ve** pero **no se puede pulsar** (el overlay de fondo grisea toda la superficie, incluido el botón). Se cumple visualmente, no se cumple funcionalmente — es la misma forma en que hoy el botón fullscreen es visible pero no funcional durante el fullscreen.

## §1 Vista Capture — overlay sobre Overview

- **R30:** Al navegar a `/haze` (haze nuevo, `?haze=` ausente), la vista Capture se muestra **encima** de la vista Overview real (mismo componente `src/app/haze/overview/page.tsx`, con sus filtros/scroll/selection en estado actual persistido en `sessionStorage`). La capa de Overview queda bajo un overlay que la grisea (mismo mecanismo que `ConfirmDialog`: `fixed inset-0 bg-black/30`) y bloquea `pointer-events` a toda la superficie de Overview.
  - El overlay **cubre el canvas** (donde está la card de haze y el fondo de Overview). **No** cubre el header (ver R31).
  - El overlay se aplica **solo** al haze nuevo; cuando el haze ya existe (`?haze=<id>` presente), se muestra el mismo layout pero **sin** overlay (R33).
- **R31:** El header de Haze se mantiene visible por encima del overlay (no se grisea). Elementos del header: `AppSwitcher` (botón "Haze" + menú) y el botón "+" (R32). Ambos siguen funcionando en los dos modos (R33), salvo el "+" cuando el overlay está activo (R32).
- **R32:** El botón "+" (nuevo haze) se muestra **siempre** en el header de Haze, a la **derecha** del `AppSwitcher`, como botón independiente (no dentro de `AppSwitcher`).
  - `aria-label="Nuevo haze"`, contenido visual " + " (o similar).
  - En modo **Capture con haze nuevo** (overlay activo): el botón se **muestra** pero **no es interactuable** — `pointer-events: none` / no responde a click (el overlay lo bloquea porque el overlay cubre toda la superficie debajo del header… ver nota de implementación: en la práctica, el botón "+" en este modo se renderiza con `disabled` + `aria-disabled="true"` para que E2E pueda asercarlo sin depender de la geometría del overlay).
  - En modo **Capture con haze existente** (`?haze=<id>`): el botón es interactuable. El click hace `flush` si hay contenido dirty y `router.push("/haze")` (R34).
  - En modo **Overview** (`/haze/overview`): el botón es interactuable. El click hace `router.push("/haze")` sin flush (no hay dirty en Overview — ver `haze-view.md X19`: filtros y selección no se guardan en `localStorage`).
- **R33:** Al abrir la app en `/haze` (haze nuevo, overlay activo), el input del editor sigue pre-focalizado (mismo assertion que `haze-view.md T1`).
- **R34:** Al pulsar "+" desde Capture con haze existente:
  1. Si el haze actual está dirty, se hace `flush` (misma `saveNow()` que `Esc` ya usa en `src/app/haze/page.tsx`).
  2. `router.push("/haze")` → la app muestra un haze nuevo (el haze actual se queda guardado en la DB y accesible vía Overview).
- **R35:** Al pulsar "+" desde Overview: `router.push("/haze")` → la app muestra un haze nuevo. Los filtros/scroll/selection de Overview se conservan (R22 de `haze-view.md`).
- **R36:** `Esc` en Capture (haze existente) sigue comportándose como hoy (R2/X2 de `haze-view.md`): flush + `router.push("/haze/overview")`. **No** se modifica por esta spec.
- **R37:** El overlay grisa Overview pero **no** la desmonta. Los filtros de Overview siguen siendo los que estaban cuando se entró a Capture (se conservan en `sessionStorage` al volver, R22 de `haze-view.md`).

- **X27:** No hay transición animada entre modos (fade/slide). El overlay aparece/desaparece de forma instantánea.
- **X28:** No hay atajo de teclado para "nuevo haze" (B2 E12 de `haze-view.md` sigue aplicando: no hay atajos de formato; `Enter` = Save, `Esc` = a Overview).
- **X29:** No hay modo "nuevo haze" persistente (p. ej. estado "in creation" que bloquea Overview de otra forma distinta al overlay). El estado lo define la URL: `/haze` (haze nuevo) vs `/haze?haze=<id>` (haze existente) vs `/haze/overview` (Overview).
- **X30:** No hay "deshacer" para el haze nuevo. Si el haze nuevo no se guarda, no existe (R3 de `haze-view.md`).

Tests:

- **T26** (capture-overlay-on-new-haze): navegar a `/haze` → (a) el input del editor `.mdxeditor [contenteditable]` está focalizado; (b) hay un elemento con `data-testid="haze-capture-overlay"` visible y con `pointer-events: none` (o equivalente: `aria-hidden="true"` + `aria-disabled`); (c) el botón "+" (`button[aria-label="Nuevo haze"]`) **se muestra** pero tiene `disabled` + `aria-disabled="true"`.
- **T27** (capture-overlay-off-existing-haze): crear un haze vía API con contenido "foo" → navegar a `/haze?haze=<id>` → (a) **no** hay `data-testid="haze-capture-overlay"`; (b) el botón "+" **no** está `disabled`.
- **T28** (overview-plus-button-opens-new-haze): con al menos 1 haze en la DB, navegar a `/haze/overview` → el botón "+" (`aria-label="Nuevo haze"`) está visible y **no** `disabled` → click → la URL es `/haze` → el input del editor está focalizado (mismo assertion que `haze-view.md T1`).
- **T29** (capture-plus-button-creates-new-haze): crear un haze vía API con contenido "foo" → navegar a `/haze?haze=<id>` → escribir "bar" en el editor + `Enter` (flush, R34) → click en "+" → la URL es `/haze` → el input está focalizado → el haze "foo" **sigue** existiendo en `GET /api/hazes` (persistido por el flush del punto 1 de R34).
- **T30** (overlay-blocks-overview-interaction): con 2 hazes en la DB, navegar a `/haze/overview` → hacer un scroll medible (recordar `scrollTop`) → click en "+" → navegar a `/haze` → (a) el overlay cubre el canvas; (b) cualquier click dentro del canvas **no** muta los hazes (`GET /api/hazes` no cambia); (c) `Esc` → la URL es `/haze/overview`; (d) el `scrollTop` de Overview es el mismo que antes (R22 de `haze-view.md`).

## §2 Componente `NewHazeButton`

- **R38:** El botón "+" es un componente compartido `src/app/haze/NewHazeButton.tsx` (o similar) que recibe una prop `disabled?: boolean` (true cuando el overlay activo) y renderiza:
  ```tsx
  <button
    aria-label="Nuevo haze"
    aria-disabled={disabled}
    disabled={disabled}
    onClick={/* si no disabled: flush si aplica, router.push("/haze") */}
  >
    +
  </button>
  ```
  - En `src/app/haze/overview/page.tsx` header: `<NewHazeButton />` (sin `disabled`).
  - En `src/app/haze/page.tsx` header: `<NewHazeButton disabled={isCaptureOverlay} />` donde `isCaptureOverlay` = "no hay `?haze=` param y el haze no existe en la DB" (i.e., haze nuevo con overlay).
- **R39:** El botón **no** modifica el `AppSwitcher`. El `AppSwitcher` sigue siendo un `<button>` único con texto "Haze" (o "Ground" en su sub-app) — `docs/product/spec/navigation.md R3` intacto.

- **X31:** No hay tooltip en el botón "+" (el `aria-label` es suficiente).

Tests:

- **T31** (plus-button-in-dependent-of-app-switcher): en `/haze`, el botón "Cambiar de sub-app" (AppSwitcher, `aria-label="Cambiar de sub-app"`) tiene como texto visible exactamente "Haze" (sin "+" pegado). El botón "+" es un elemento `<button>` **hermano** del AppSwitcher, no un hijo. (Mismo assertion que `28-navigation.spec.ts T3` más la estructura DOM del +.)

## §3 Cross-cutting

- **R40:** El overlay de R30 no afecta al tema dark/light (el mecanismo `usePrefersDark` + `.dark` en `<html>` sigue aplicando; el overlay es `bg-black/30` en ambos temas).
- **R41:** El overlay **no** bloquea el `AppSwitcher` ni el menú desplegable de sub-apps (R31). El user puede switchar a Ground desde Capture sin salir de Haze primero.
- **R42:** El overlay **no** bloquea el fullscreen button de Capture (`FullscreenButton`, esquina sup-dcha). R11 de `haze-view.md` sigue aplicando: el fullscreen del haze dentro de la capa de Capture sigue funcionando.

- **X32:** No hay "pin" para quitar el overlay en modo haze-nuevo (R29 de `haze-view.md` sigue aplicando: la URL define el modo).

Tests:

- **T32** (overlay-with-dark-theme): con `prefers-color-scheme: dark` simulado, navegar a `/haze` → el overlay visible, la card de haze visible, los estilos dark aplicados al header/canvas (mismo mechanism que `haze-view.md T22`).
- **T33** (overlay-does-not-block-app-switcher): navegar a `/haze` → click en el AppSwitcher ("Haze") → el menú desplegable aparece (items "Haze" y "Ground") → click en "Ground" → la URL es `/ground`.

## Reglas de integración

- **I5:** El componente `OverviewPage` (hoy `src/app/haze/overview/page.tsx` default export) se extrae a un componente nombrado (`OverviewView`) que puede renderizarse **tanto** como página (`/haze/overview`) **como** sub-elemento bajo el overlay en `/haze` (R30). El estado (`filters`/`selected`/`fullscreenCardId`/`groundTarget`) sigue siendo local al componente y se lee de `sessionStorage` al montar — no se pierde al montar/desmontar bajo el overlay.
- **I6:** El overlay se implementa en `src/app/haze/page.tsx` como un contenedor `relative` con: (a) `OverviewView` montado en el fondo, (b) un `<div data-testid="haze-capture-overlay" />` con `fixed inset-0` (o `absolute inset-0` dentro del contenedor) + `bg-black/30` + `pointer-events: none` sobre la capa Overview pero **debajo** del header y de la card de haze. La card de haze y su footer (Save / Add to Ground / tags) se renderizan **por encima** del overlay (z-index superior).
- **I7:** Los tests de esta spec viven en `tests/e2e/29-haze-capture-overlay.spec.ts` (T26–T33, 1:1 con la spec). Se reutilizan helpers de `tests/helpers/haze.ts` y `tests/helpers/project.ts`.
- **I8:** La lógica de "haze nuevo vs existente" ya existe en `src/app/haze/page.tsx` vía `useSearchParams().get("haze")`. El estado `isCaptureOverlay` se deriva de: `openHazeId === null` (el haze no tiene id en la URL). No se necesita una llamada extra a `GET /api/hazes`.
- **I9:** `docs/haze/functional.md §3` se añade la subsección 3.7 "Overlay y botón nuevo haze" que describe el *qué* (overlay grisa Overview, "+" abre haze nuevo). `docs/haze/technical.md §7` se añade la nota de que `OverviewView` se reutiliza bajo el overlay (I5).
