---
status: done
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
> `src/app/page.tsx`, `src/app/ground/page.tsx`,
> `src/app/haze/`) vive en [`docs/haze/technical.md §7`](../../haze/technical.md#7-routing).
> Esta spec solo fija la capa de aceptación.

Convenciones: `R#` = requisito, `X#` = no-requisito, `T#` = test de aceptación
(Playwright, 1:1 con `tests/e2e/28-navigation.spec.ts`).

## §1 Routing de primer nivel

- **R1:** Cada sub-app se sirve en su path propio: `/haze`, `/ground`,
  `/summit`. No hay sub-carpeta de "home" dentro de una sub-app; cada path es
  el root de esa sub-app.
- **R2:** El root `/` renderiza directamente (HTTP 200, sin redirección) `Haze` por defecto, o la sub-app configurada como inicio (`path.homeApp` en Ajustes: `Haze`, `Ground` o `Summit`). Es una decisión de *default* del producto, no una limitación técnica.
- **R3:** El nombre de la app actual, en la posición superior-izquierda del
  header de cada sub-app, es un botón (`aria-label="Cambiar de sub-app"`) que
  abre un menú desplegable con las sub-apps disponibles. El texto del botón
  **no cambia** entre vistas dentro de una misma sub-app (p. ej. dentro de
  Haze: siempre "Haze", nunca "Haze Overview" ni "Haze Capture").
- **R4:** El menú de R3 lista `{Haze, Ground, Summit}`. Cada item lleva a la
  sub-app elegida (Haze → `/haze`, Ground → `/ground`, Summit → `/summit`).
  Ninguna sub-app futura se lista antes de implementarse.
- **R5:** El menú se cierra sin navegar al hacer click fuera, en el item de
  la sub-app **actual** (si aplica) o con `Esc`.

Tests:

- **T1** (root-render): `GET /` → 200; muestra la sub-app por defecto (`Haze` en `AppSwitcher` y editor focalizado).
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

- **R6:** La navegación interna de cada sub-app (p. ej. `/haze/capture`,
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
  botón "◐ Ir a Haze" en Ground o "Ir a Ground" en Haze). El menú de R3, la
  paleta global de §4 (R10–R13) y el swipe horizontal en la topbar en
  dispositivos táctiles ([`mobile-usability.md`](mobile-usability.md) R9) son
  los únicos mecanismos UI de navegación entre sub-apps, además de la URL
  directa (X1).

## §3 Out of scope

- **X6:** No hay autenticación ni "última sub-app" por usuario.
- **X7:** No hay sub-apps adicionales fuera de {Haze, Ground, Summit}. Una
  sub-app solo se lista en R4 cuando existe en el árbol.

## §4 Enlaces profundos entre sub-apps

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

## §5 Paleta global (`⌘K` / `Ctrl+K`)

- **R10:** Pulsar `⌘K` (macOS) o `Ctrl+K` (Windows/Linux) en cualquier sub-app (`/haze`, `/haze/capture`, `/ground`, `/summit`) abre una paleta modal centrada con foco inmediato en el campo de búsqueda. `Esc` o click fuera la cierra sin navegar.
- **R11:** La paleta permite buscar en tiempo real (todos los términos de la consulta separados por espacios deben coincidir como subcadena case-insensitive, en cualquier orden) sobre: documentos de Ground (título y proyecto), hazes de Haze (título derivado y contenido completo `contentMdx`, incluyendo URLs en enlaces Markdown `[texto](url)`, líneas posteriores y texto más allá de los 100 caracteres, sin incluir tags) y cards de Summit (título y columna), además de listar las sub-apps (`Haze`, `Ground`, `Summit`) y acciones rápidas (`Nuevo haze`, `Nuevo documento`, `Cambiar tema`, `Abrir Ajustes`, `Gestionar tags`). Cuando un haze coincide fuera de su título derivado, se muestra el título derivado como etiqueta principal y un extracto centrado alrededor de la primera coincidencia (con `…` si se recorta, acotado en ancho para no aplastar el título) como subtítulo.
- **R12:** Seleccionar un resultado con `Enter` o click navega al recurso correspondiente (o ejecuta la acción) y cierra la paleta. Los resultados de la sub-app actual aparecen priorizados cuando no hay consulta o en empate; dentro de los resultados de búsqueda de Hazes, las coincidencias en el título derivado se ordenan antes que las coincidencias únicamente en el cuerpo.
- **R13:** Con la paleta abierta y la consulta vacía (sin modificadores), las teclas `1`/`2`/`3` navegan a Haze/Ground/Summit respectivamente y cierran la paleta. Los items de sub-app muestran el atajo como `<kbd>` en esa condición.
- **X8:** No hay atajos numéricos con modificador (`⌘1`/`⌘2`/`⌘3` ni `Alt+1/2/3`) para cambiar de sub-app.

Tests:

- **T9** (command-palette-search): en `/ground`, pulsar `Ctrl+K` / `Meta+K` abre la paleta; escribir el título de una card de Summit la muestra en resultados; pulsar `Enter` navega a `/summit/card/<id>` y cierra la paleta.
- **T10** (command-palette-actions): abrir la paleta con `Ctrl+K`, seleccionar cambiar a `Haze` o `Abrir Ajustes` ejecuta la navegación o abre el modal correspondiente; `Esc` cierra la paleta sin efectos. Con la consulta vacía, pulsar `1`/`2`/`3` navega a Haze/Ground/Summit y cierra la paleta.
- **T11** (command-palette-haze-content-search): con un haze que contiene un título en la primera línea y una URL (o enlace Markdown `[texto](url)`) en una línea posterior, abrir `Ctrl+K` y escribir un fragmento de la URL que no aparece en el título muestra ese haze con su título derivado y un subtítulo con el extracto coincidente; seleccionarlo navega a `/haze/capture?haze=<id>` y cierra la paleta. Además verifica el ordenamiento de R12: un haze cuyo título coincide aparece antes que uno que solo coincide en el cuerpo.

## §6 Atajos numéricos directos (`1` / `2` / `3`)

- **R14:** En cualquier sub-app (`/haze`, `/haze/capture`, `/ground`, `/summit`), pulsar `1`, `2` o `3` **sin modificadores** (`Ctrl`, `Meta`, `Alt`, `Shift`) navega a Haze (`/haze`), Ground (`/ground`) o Summit (`/summit`) respectivamente, **siempre que**:
  1. el foco no esté dentro de un campo o editor de texto activo (`input`, `textarea`, `select` o `[contenteditable]`, incluidos los editores de Ground y Haze Capture);
  2. no haya ningún modal/diálogo abierto (`Dialog` o paleta `⌘K`, que conserva su propio manejo en R13).
  Si el usuario ya se encuentra en la ruta destino de esa sub-app, la pulsación no produce efecto.

Tests:

- **T12** (direct-subapp-shortcuts): en `/ground` (con un documento abierto pero el foco fuera del editor), pulsar `3` navega a `/summit`; en `/summit` (sin input activo), pulsar `1` navega a `/haze`; en `/haze`, pulsar `2` navega a `/ground`; en `/haze/capture` (sin foco en el editor), pulsar `3` navega a `/summit`; con el foco dentro del editor MDX de Ground o de un `input` de búsqueda/título, pulsar `1`/`2`/`3` escribe el carácter y **no** navega; con un `Dialog` abierto (p. ej. Ajustes), pulsar `1`/`2`/`3` **no** navega.

## Reglas de integración

- **I1:** El render direct de `/` (HTTP 200, sin redirección; `homeApp` cookie) vive
  en `src/app/page.tsx`. Ver
  [`capture.md` §Reglas de integración I1](../../haze/spec/capture.md).
- **I2:** El menú de app-switcher es un componente compartido
  (`src/components/AppSwitcher.tsx`) que recibe la sub-app actual y se
  renderiza en el header de `/ground` (`src/app/ground/page.tsx`), en los
  headers de `/haze` y `/haze/capture` (`src/app/haze/page.tsx`,
  `src/app/haze/HazeCapture.tsx`) y en el header de Summit
  (`src/app/summit/Board.tsx`).
- **I3:** Los tests de esta spec viven en `tests/e2e/28-navigation.spec.ts`
  (T1–T12, 1:1 con la spec). No hay helpers nuevos: se reutilizan
  `gotoApp` (de `tests/helpers/project.ts`, que apunta a `/ground`)
  y `page.goto("/haze")` directamente.
