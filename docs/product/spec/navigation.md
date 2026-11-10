---
status: defined
owner: TBD
started: 2026-11-09
---

# Path — Spec de navegación entre sub-apps

> **Relación con [`docs/product/functional.md §2.2`](../functional.md#22-navegación-entre-sub-apps):**
> esta spec es la capa de aceptación (R#/X#/T#) de la decisión de producto
> "cada sub-app en su path propio, sin homepage".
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
- **R3:** El icono de cada sub-app en el header de la sub-app **actual**
  navega a la **otra** sub-app (no a sí misma):
  - En `/ground` (y sus vistas internas): el icono `◐` con `aria-label="Ir a Haze"`
    navega a `/haze`.
  - En `/haze` (vista Capture): el logo `◐ Haze` del header navega a `/haze/overview`.
    **Falta el icono de "Ir a Ground" en el header de Capture** — ver R4.
- **R4:** Cada vista de Haze (Capture en `/haze` y Overview en
  `/haze/overview`) debe incluir un botón de "Ir a Ground" con
  `aria-label="Ir a Ground"` en el header, análogo al de Ground. Se añade
  en la unidad de implementación de esta spec.

Tests:

- **T1** (root-redirect): `GET /` → 307 a `/haze`.
- **T2** (ground-route): `GET /ground` → 200; la sidebar con `+ Proyecto`
  es visible.
- **T3** (haze-route): `GET /haze` → 200; el input del editor (
  `.mdxeditor [contenteditable]`) está focalizado (mismo assertion que
  `haze-view.md T1`).
- **T4** (ground→haze-icon): en `/ground`, click en el botón
  `aria-label="Ir a Haze"` → la URL es `/haze`.
- **T5** (haze→ground-icon): en `/haze`, click en el botón
  `aria-label="Ir a Ground"` → la URL es `/ground`. *(Depende de R4.)*

## §2 Navegación de segundo nivel (dentro de una sub-app)

- **R5:** La navegación interna de cada sub-app (p. ej. `/haze/[id]`,
  `/haze/overview`, `/ground` con doc seleccionado) es responsabilidad de
  esa sub-app y queda fuera del alcance de esta spec. Ver
  [`docs/haze/spec/haze-view.md`](../../haze/spec/haze-view.md) para Haze
  y [`docs/ground/spec/ground-view.md`](../../ground/spec/ground-view.md)
  para Ground.

- **X1:** No hay una "navbar global" que liste las 3 sub-apps. La navegación
  es: icono en el header de cada sub-app + URL directa.
- **X2:** No hay "remember last sub-app". El default al abrir `/` es siempre
  `/haze`, no la sub-app donde el usuario estaba.
- **X3:** No hay deep-linking entre sub-apps (p. ej. `/haze?doc=<ground-doc-id>`).
  El ground de un haze crea un doc en Ground y cierra el haze; no se
  preserva el contexto.
- **X4:** No hay i18n de rutas (las rutas son en inglés por convención de
  repo).

## §3 Out of scope

- **X5:** No hay autenticación ni "última sub-app" por usuario.
- **X6:** No hay sub-apps adicionales fuera de {Haze, Ground, Summit}.

## Reglas de integración

- **I1:** La redirección `/` → `/haze` se implementa en
  `src/app/page.tsx` (línea única: `redirect("/haze")`). Ver
  [`haze-view.md I1`](../../haze/spec/haze-view.md).
- **I2:** El icono "Ir a Haze" en `/ground` ya existe en
  `src/app/ground/page.tsx` (`aria-label="Ir a Haze"`). No hay que tocar
  Ground.
- **I3:** El icono "Ir a Ground" en `/haze` (Capture) y `/haze/overview`
  **no existe todavía**. Se añade en la unidad de implementación de
  esta spec, usando un componente compartido (o duplicando el patrón del
  botón de Ground en el header de Haze).
- **I4:** Los tests de esta spec viven en `tests/e2e/28-navigation.spec.ts`
  (T1–T5, 1:1 con la spec). No hay helpers nuevos: se reutilizan
  `gotoApp` (de `tests/helpers/project.ts`, que ahora apunta a `/ground`)
  y `page.goto("/haze")` directamente.

## Definición pendiente

Esta spec está en `defined`. Para implementarla:

- **U1:** Añadir el botón "Ir a Ground" en `src/app/haze/page.tsx` (Capture)
  y `src/app/haze/overview/page.tsx`. *(R4, I3)*
- **U2:** `tests/e2e/28-navigation.spec.ts` T1–T5. *(T1–T5)*
- **U3:** Cierre: suite de tests completa, `docs/PLAN.md` actualizado, spec
  `done`.
