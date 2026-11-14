---
status: done
owner: TBD
started: 2026-11-09
closed: 2026-11-16
---

# Path — Spec de navegación entre sub-apps

> **Relación con [`docs/product/functional.md §2.2`](../functional.md#22-navegación-entre-sub-apps):**
> esta spec es la capa de aceptación (R#/X#/T#) de la decisión de producto
> "el nombre de la app actual en el header es el único mecanismo UI de
> navegación entre sub-apps: un menú desplegable que lista las sub-apps
> disponibles".
>
> **Alcance:** cross-sub-app. No pertenece a Ground, Haze ni Summit. Vive en
> `docs/product/spec/` (ver `docs/product/functional.md §1`).
>
> **Nota sobre el routing:** la decisión técnica del routing (paths,
> `src/app/page.tsx` con `redirect("/haze")`, `src/app/ground/page.tsx`,
> `src/app/haze/`) vive en [`docs/haze/technical.md §7`](../../haze/technical.md#7-routing).
> Esta spec solo fija la capa de aceptación.

Convenciones: `R#` = requisito, `X#` = no-requisito, `T#` = test de aceptación
(Playwright, 1:1 con `tests/e2e/28-navigation.spec.ts`).

## §1 Routing de primer nivel

- **R1:** Cada sub-app se sirve en su path propio: `/haze`, `/ground`,
  `/summit` (Summit aún sin implementar). No hay sub-carpeta de
  "home" dentro de una sub-app; cada path es el root de esa sub-app.
- **R2:** El root `/` redirige a `/haze` (307). La redirección es una
  decisión de *default* del producto, no una limitación técnica.
- **R3:** El nombre de la app actual, en la posición superior-izquierda del
  header de cada sub-app, es un botón (`aria-label="Cambiar de sub-app"`) que
  abre un menú desplegable con las sub-apps disponibles. El texto del botón
  **no cambia** entre vistas dentro de una misma sub-app (p. ej. dentro de
  Haze: siempre "Haze", nunca "Haze Overview" ni "Haze Capture").
- **R4:** El menú de R3 lista `{Haze, Ground}`. Cada item lleva a la sub-app
  elegida (Haze → `/haze`, Ground → `/ground`). **Summit no está en el menú**
  hasta que se implemente y su spec de navegación lo añada explícitamente.
- **R5:** El menú se cierra sin navegar al hacer click fuera, en el item de
  la sub-app **actual** (si aplica) o con `Esc`.

Tests:

- **T1** (root-redirect): `GET /` → 307 a `/haze`.
- **T2** (ground-route): `GET /ground` → 200; el nombre de la app visible en
  el header superior-izquierdo es "Ground".
- **T3** (haze-route): `GET /haze` → 200; el nombre de la app visible en el
  header superior-izquierdo es "Haze"; el input del editor
  (`.mdxeditor [contenteditable]`) está focalizado (mismo assertion que
  `capture.md` T1).
- **T4** (menu-haze→ground): en `/haze`, click en el botón "Cambiar de
  sub-app" → el menú muestra "Haze" y "Ground"; click en "Ground" → la URL es
  `/ground`.
- **T5** (menu-ground→haze): en `/ground`, click en el botón "Cambiar de
  sub-app" → el menú muestra "Haze" y "Ground"; click en "Haze" → la URL es
  `/haze`.
- **T6** (menu-no-summit): en `/haze`, click en el botón "Cambiar de sub-app"
  → el menú **no** muestra "Summit".

## §2 Navegación de segundo nivel (dentro de una sub-app)

- **R6:** La navegación interna de cada sub-app (p. ej. `/haze/overview`,
  `/ground` con doc seleccionado) es responsabilidad de esa sub-app y queda
  fuera del alcance de esta spec. Ver
  [`docs/haze/spec/capture.md`](../../haze/spec/capture.md) y
  [`overview.md`](../../haze/spec/overview.md) para Haze
  y [`docs/ground/spec/doc-tree.md`](../../ground/spec/doc-tree.md)
  para Ground.

- **X1:** No hay una "navbar global" persistente (una barra fija que liste
  las 3 sub-apps en todo momento). La navegación entre sub-apps es: el menú
  desplegable de R3–R4, activado por el nombre de la app en el header, y la
  URL directa.
- **X2:** No hay "remember last sub-app". El default al abrir `/` es siempre
  `/haze`, no la sub-app donde el usuario estaba.
- **X3:** No hay deep-linking entre sub-apps (p. ej. `/haze?doc=<ground-doc-id>`).
  El ground de un haze crea un doc en Ground y cierra el haze; no se
  preserva el contexto.
- **X4:** No hay i18n de rutas (las rutas son en inglés por convención de
  repo).
- **X5:** No hay icono/cruzado de sub-app separado del menú de R3 (p. ej. un
  botón "◐ Ir a Haze" en Ground o "Ir a Ground" en Haze). El menú de R3 es el
  único mecanismo UI de navegación entre sub-apps.

## §3 Out of scope

- **X6:** No hay autenticación ni "última sub-app" por usuario.
- **X7:** No hay sub-apps adicionales fuera de {Haze, Ground, Summit}. Summit
  no se lista en R4 hasta que exista y su spec de navegación lo añada.

## Reglas de integración

- **I1:** La redirección `/` → `/haze` se implementa en
  `src/app/page.tsx` (línea única: `redirect("/haze")`). Ver
  [`capture.md` §Reglas de integración I1](../../haze/spec/capture.md).
- **I2:** El menú de app-switcher es un componente compartido
  (p. ej. `src/components/AppSwitcher.tsx`) que recibe la sub-app actual y
  se renderiza en el header de `/ground` (`src/app/ground/page.tsx`,
  reemplazando el `h1 "Ground"`) y en `/haze` (`src/app/haze/page.tsx`) y
  `/haze/overview` (`src/app/haze/overview/page.tsx`, reemplazando el botón
  "Haze Overview" que hoy switcha a `/haze`).
- **I3:** El icono "◐" + botón `aria-label="Ir a Haze"` actual en
  `src/app/ground/page.tsx:189` se **elimina** (reemplazado por el menú de
  R3). Los tests T4/T5 de la revisión previa (icono ir-a-haze / ir-a-ground)
  se sustituyen por los T4/T5 de esta spec (menú).
- **I4:** Los tests de esta spec viven en `tests/e2e/28-navigation.spec.ts`
  (T1–T6, 1:1 con la spec). No hay helpers nuevos: se reutilizan
  `gotoApp` (de `tests/helpers/project.ts`, que ahora apunta a `/ground`)
  y `page.goto("/haze")` directamente.

## Definición pendiente

Esta spec está en `done` (2026-11-16): U1–U3 completadas.

- **U1:** Componente `AppSwitcher` (menú desplegable con items R4) +
  reemplazo del `h1 "Ground"` de `src/app/ground/page.tsx` y del botón
  "Haze Overview" de `src/app/haze/overview/page.tsx` y del header de
  `src/app/haze/page.tsx` por el componente. *(R3–R5, I2, I3)*
- **U2:** `tests/e2e/28-navigation.spec.ts` T1–T6. *(T1–T6)*
- **U3:** Cierre: suite de tests completa, `docs/PLAN.md` actualizado, spec
  `done`.
