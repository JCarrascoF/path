---
status: defined
owner: TBD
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
  `/summit`. No hay sub-carpeta de "home" dentro de una sub-app; cada path es
  el root de esa sub-app.
- **R2:** El root `/` redirige a `/haze` (307). La redirección es una
  decisión de *default* del producto, no una limitación técnica.
- **R3:** El nombre de la app actual, en la posición superior-izquierda del
  header de cada sub-app, es un botón (`aria-label="Cambiar de sub-app"`) que
  abre un menú desplegable con las sub-apps disponibles. El texto del botón
  **no cambia** entre vistas dentro de una misma sub-app (p. ej. dentro de
  Haze: siempre "Haze", nunca "Haze Overview" ni "Haze Capture").
- **R4:** El menú de R3 lista `{Haze, Ground, Summit}`. Cada item lleva a la
  sub-app elegida (Haze → `/haze`, Ground → `/ground`, Summit → `/summit`).
  Ninguna sub-app futura se lista antes de implementarse (§Pendiente).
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
- **T6** (menu-summit): en `/haze`, click en el botón "Cambiar de sub-app"
  → el menú muestra "Summit"; click en él → la URL es `/summit`.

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
- **X4:** No hay i18n de rutas (las rutas son en inglés por convención de
  repo).
- **X5:** No hay icono/cruzado de sub-app separado del menú de R3 (p. ej. un
  botón "◐ Ir a Haze" en Ground o "Ir a Ground" en Haze). El menú de R3 es el
  único mecanismo UI de navegación entre sub-apps.

## §3 Out of scope

- **X6:** No hay autenticación ni "última sub-app" por usuario.
- **X7:** No hay sub-apps adicionales fuera de {Haze, Ground, Summit}. Una
  sub-app solo se lista en R4 cuando existe en el árbol.

## §3 Enlaces profundos entre sub-apps

> Esta sección sustituye al no-requisito de deep-linking de la versión anterior:
> llevar información de una sub-app a otra exige abrir el elemento concreto, no
> solo la sub-app.

- **R7:** Ground acepta `?doc=<id>` y abre la sub-app con ese documento
  seleccionado en el árbol y en el editor, cambiando al proyecto del documento si
  no es el activo. La URL se mantiene **sincronizada** con el documento abierto:
  seleccionar otro documento (o quedarse sin selección) reescribe el parámetro.
  Un `id` ausente, borrado o inexistente deja Ground sin documento seleccionado y
  sin error visible. Summit enlaza a `/ground?doc=<id>` desde el panel de una card
  con documento de origen.
- **R8:** Summit acepta `/summit/card/<id>` y abre el tablero con esa card en el
  panel de detalle, igual que si se hubiera hecho click en ella (ver
  [`summit/spec/card-detail.md`](../../summit/spec/card-detail.md) R1–R3).
- **R9:** Los enlaces de R7 y R8 abren en la **misma pestaña**.
- **X3:** Estos son los únicos enlaces profundos entre sub-apps: no hay parámetros
  para seleccionar hazes de Haze, no se enlaza a filtros ni vistas de Summit, y no
  se preserva más contexto que el elemento abierto (el ground de un haze crea un
  doc en Ground y cierra el haze).

Tests:

- **T7** (deeplink-ground-doc): crear un documento, abrir `/ground?doc=<id>` → ese
  documento queda seleccionado (el editor y el breadcrumb lo muestran); seleccionar
  otro documento reescribe la URL con el nuevo `id`; `/ground?doc=inexistente` →
  Ground carga sin documento seleccionado y sin error.
- **T8** (deeplink-summit-card): abrir `/summit/card/<id>` → el tablero está
  montado y el panel de esa card abierto.

## §4 Paleta global (`⌘K` / `Ctrl+K`)

- **R10:** Pulsar `⌘K` (macOS) o `Ctrl+K` (Windows/Linux) en cualquier sub-app (`/haze`, `/haze/overview`, `/ground`, `/summit`) abre una paleta modal centrada con foco inmediato en el campo de búsqueda. `Esc` o click fuera la cierra sin navegar.
- **R11:** La paleta permite buscar en tiempo real sobre: documentos de Ground, hazes de Haze y cards de Summit, además de listar las sub-apps (`Haze`, `Ground`, `Summit`) y acciones rápidas (`Nuevo haze`, `Nuevo documento`, `Cambiar tema`, `Abrir Ajustes`).
- **R12:** Seleccionar un resultado con `Enter` o click navega al recurso correspondiente (o ejecuta la acción) y cierra la paleta. Los resultados de la sub-app actual aparecen priorizados cuando no hay consulta o en empate.
- **X8:** No hay atajos numéricos (`⌘1`/`⌘2`/`⌘3` ni `Alt+1/2/3`) para cambiar de sub-app.

Tests:

- **T9** (command-palette-search): en `/ground`, pulsar `Ctrl+K` / `Meta+K` abre la paleta; escribir el título de una card de Summit la muestra en resultados; pulsar `Enter` navega a `/summit/card/<id>` y cierra la paleta.
- **T10** (command-palette-actions): abrir la paleta con `Ctrl+K`, seleccionar cambiar a `Haze` o `Abrir Ajustes` ejecuta la navegación o abre el modal correspondiente; `Esc` cierra la paleta sin efectos.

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
  (T1–T8, 1:1 con la spec). No hay helpers nuevos: se reutilizan
  `gotoApp` (de `tests/helpers/project.ts`, que ahora apunta a `/ground`)
  y `page.goto("/haze")` directamente.

## Pendiente

Implementar §4 (`R10`–`R12`, `X8`, `T9`–`T10`).
