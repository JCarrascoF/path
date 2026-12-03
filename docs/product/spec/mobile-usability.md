---
status: done
owner: TBD
---

# Path — Spec de Usabilidad Móvil, PWA y Navegación Táctil

> **Relación con [`docs/product/functional.md`](../functional.md#210-usabilidad-móvil-y-pwa) y [`docs/product/technical.md §9`](../technical.md#9-usabilidad-móvil-y-pwa):**
> define el contrato de aceptación para que Path sea usable en móvil como web responsive y PWA instalable, incluyendo el swipe en la topbar, el drawer móvil de Ground y el cierre de Haze Capture al tocar el backdrop.

Convenciones: `R#` = requisito, `X#` = no-requisito (out of scope), `T#` = test de aceptación
(Playwright, 1:1 con `tests/e2e/40-mobile-usability.spec.ts` en viewport móvil `390×844` con `hasTouch: true`).

---

## §1 Layout móvil sin desbordamiento horizontal

- **R1 (Sin scroll horizontal global):** en viewports móviles (`< 768 px`, p. ej. `375–390 px`), ninguna de las vistas principales (`/haze`, `/haze/capture`, `/ground`, `/summit`) ni sus modales (`SettingsModal`, `ProjectPicker`, `ConfirmDialog`) produce desbordamiento horizontal de página (`document.documentElement.scrollWidth <= window.innerWidth`).
- **R2 (Ground drawer en móvil):** en `< 768 px`, el sidebar de Ground (`<aside>`) arranca **cerrado** por defecto y al abrirse (con el botón `≡` o mediante edge-swipe) actúa como **drawer superpuesto** (`fixed` sobre el contenido, ancho `w-64` / `256 px`, desplazado mediante `translateX` con transición suave `--motion-nav-ease` y backdrop oscurecido). Tocar el backdrop, deslizar hacia la izquierda (R18) o seleccionar un documento cierra el drawer. En `≥ 768 px` mantiene el comportamiento inline `w-64 ↔ w-0` de [`ground/spec/sidebar-toggle.md`](../../ground/spec/sidebar-toggle.md).
- **R3 (Ground header y editor en móvil):** en `< 768 px`, el breadcrumb del header de Ground se trunca (`min-w-0 truncate`) para no expulsar los controles de la derecha, y el selector `Split` queda oculto (manteniendo `WYSIWYG` activo).
- **R4 (Haze Capture, Overview y BatchBar en móvil):** en `< 768 px`, el header y el footer de `HazeCapture` y la barra `BatchBar` permiten envolver o compactar sus controles (`flex-wrap`) sin recortar botones ni provocar overflow; el popover de `FiltersBar` permanece contenido dentro del viewport.
- **R5 (Summit en móvil):** en `< 768 px`, el tablero mantiene el scroll horizontal interno de columnas (`w-72`) dentro del canvas, los popovers de `FilterBar` permanecen dentro del viewport y `CardPanel` ocupa el ancho completo.

Tests:

- **T1** (`mobile-no-overflow-all-subapps`): en viewport `390×844`, visitar `/haze`, `/haze/capture`, `/ground` y `/summit` y comprobar `scrollWidth <= innerWidth` en todas ellas, con `AppSwitcher` visible y operable, el `<header>` superior en `position: fixed` (`top: 0`) y `html[data-app]` / fondo raíz sincronizado con `--topbar-bg`.
- **T2** (`mobile-ground-drawer-and-edit`): en `/ground` (`390×844`), el sidebar arranca cerrado y el editor ocupa el ancho útil; abrir el drawer con `≡`, crear/seleccionar un documento lo cierra automáticamente y muestra el contenido; el botón `Split` no es visible.
- **T3** (`mobile-haze-overview-batch`): en `/haze` (`390×844`), el grid muestra 1 columna, seleccionar 2 hazes muestra `BatchBar` sin overflow horizontal (`scrollWidth <= innerWidth`) y los controles de acción son accesibles.
- **T4** (`mobile-summit-board-and-card-panel`): en `/summit` (`390×844`), las columnas hacen scroll dentro del canvas sin overflow del documento y abrir una card despliega `CardPanel` a ancho completo y permite cerrarlo.

---

## §2 PWA instalable (online)

- **R6 (Manifest e iconos):** la app expone `/manifest.webmanifest` válido con `name: "Path"`, `short_name: "Path"`, `start_url: "/"`, `display: "standalone"`, `theme_color`, `background_color` e iconos PNG (`192×192` y `512×512`).
- **R7 (Metadatos móviles, propagación de color y topbar fija sin blur en iOS PWA):** el documento HTML incluye `apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style="default"` y `apple-icon.png` para instalación en iOS; `<html>`/`<body>` propagan el `--topbar-bg` de la sub-app activa (`data-app` en `<html>`), y en móvil (`< 768 px`) los `<header>` principales usan `position: fixed; top: 0` con spacer `.topbar-safe` (`env(safe-area-inset-top)`) para evitar el blur nativo de borde superior en `UIWebClip`.
- **R8 (Service Worker mínimo online):** la app registra `/sw.js` en el navegador. El Service Worker sigue estrategia *network-first* / pass-through para peticiones de red y APIs (`/api/*`), cumpliendo el requisito de instalabilidad sin almacenar datos de usuario offline.
- **R13 (Detección de nueva versión y aviso de actualización):** `GET /api/health` expone `version` (`package.json`) con `Cache-Control: no-store` y `dynamic = "force-dynamic"` (la respuesta siempre se evalúa en el servidor, impidiendo que Next.js cachee la `version` del build). Cuando la app abierta (o PWA reanudada desde segundo plano) recupera visibilidad o foco (`visibilitychange` a `visible` o `focus`, con un *cooldown* mínimo de 60 s), consulta `/api/health` y, si la `version` del servidor difiere de la versión del bundle cliente, muestra un aviso no bloqueante i18n (`es`/`en`) con un botón **«Actualizar» / «Reload»** y un botón de cierre (`×`). Al pulsar «Actualizar», limpia `window.caches` si existieran, ejecuta `registration.update()` si hay Service Worker registrado y recarga la página (`window.location.reload()`). Pulsar `×` oculta el aviso durante la sesión actual sin recargar.
- **R14 (Sin auto-zoom al enfocar campos de texto en móvil):** el meta `viewport` fija `initialScale: 1` y `maximumScale: 1` (`maximum-scale=1`) para evitar que iOS Safari/PWA aplique *zoom-in* automático al enfocar `<input>`, `<textarea>` o `<select>`, conservando intacto el `font-size` configurado.

Tests:

- **T5** (`pwa-manifest-and-sw`): `GET /manifest.webmanifest` devuelve HTTP 200 con JSON válido (`display: "standalone"`, `start_url: "/"`, iconos `192×192` y `512×512` accesibles con HTTP 200) y `GET /sw.js` devuelve HTTP 200 con `Content-Type` JavaScript; en el cliente, `navigator.serviceWorker.controller` o el registro de `/sw.js` queda activo.
- **T10** (`pwa-update-banner`): `GET /api/health` responde HTTP 200 con `version` y `Cache-Control: no-store` (y HTTP 500 con `ok: false` y la misma cabecera ante un fallo de BD); al simular un cambio de versión en `/api/health` y disparar `visibilitychange` (`visible`) / `focus`, se muestra el aviso de nueva versión; pulsar `×` lo oculta y, tras reaparecer, pulsar «Actualizar» recarga la página.
- **T11** (`mobile-no-input-zoom`): `<meta name="viewport">` incluye `maximum-scale=1`, y en viewport móvil (`390×844`) enfocar un `<input>` mantiene `visualViewport.scale === 1`.

---

## §3 Swipe en topbar y gestos móviles

- **R9 (Swipe en la topbar entre sub-apps):** en dispositivos táctiles (`hasTouch` / eventos `touch` o `pointerType === "touch"`), deslizar horizontalmente sobre el `<header>` superior de cualquiera de las tres sub-apps (y desde cualquier punto de la vista de captura `/haze/capture`, incluyendo el área de edición) navega en el orden `Haze ↔ Ground ↔ Summit`:
  - Umbral dinámico: `|dx|` debe superar un `26%` del ancho del viewport **y** `|dx| > |dy| * 1.2` para commit; el gesto no se registra si `|dx| <= 12 px` (deadzone de entrada para distinguir taps de swipes).
  - Swipe izquierda (`dx < 0`) avanza (`Haze → Ground`, `Ground → Summit`). En `Summit` se detiene (no hace wrap-around).
  - Swipe derecha (`dx > 0`) retrocede (`Summit → Ground`, `Ground → Haze`). En `Haze` se detiene (no hace wrap-around).
  - Durante el gesto, el contenido de la sub-app actual se desplaza suavemente con el dedo (drag preview) y, al soltar antes de alcanzar el umbral, rebota a su posición original sin navegar.
  - Al commit, el viewport de salida nunca recorre más de medio viewport (`EXIT_OFFSET_RATIO = 0.5` del ancho, limitado al offset visual del drag) para mantener la transición corta y legible.
  - Un tap normal sobre botones del header (`AppSwitcher`, `≡`, etc.) no dispara navegación por swipe.
  - El viewport que se desplaza durante el gesto es la superficie propia de cada ruta; nunca se mueve contenido que pertenezca a otras vistas de la misma sub-app: en Ground y Summit es el `<main>` de la vista; en `/haze/capture` (Capture) es el `<main>` de la captura, de modo que el backdrop y el grid de Overview que hay detrás permanecen en su sitio durante el drag; en `/haze` (Overview) es la raíz del layout persistente (`src/app/haze/layout.tsx`), que contiene `OverviewView` y el header aportado por `src/app/haze/page.tsx` (renderizado fijo).
- **R10 (Tap fuera en Haze Capture):** tocar o hacer click fuera de la card de captura (sobre el backdrop oscurecido de `/haze/capture`) guarda cambios pendientes si los hay (flush) y navega a `/haze`, equivalente a `Esc`.
- **R11 (Two-tap en `HazeCard` en móvil):** en dispositivos táctiles, el primer tap sobre una `HazeCard` (cuando no está en estado activo ni hay selección) revela sus acciones de hover (checkbox y botón de borrar) sin abrir Capture; el segundo tap sobre esa card abre Capture (`/haze/capture?haze=<id>`).

Tests:

- **T6** (`mobile-topbar-swipe-navigation`): en viewport `390×844` con soporte táctil, desde `/haze` hacer swipe izquierda sobre el `<header>` navega a `/ground`; swipe izquierda de nuevo navega a `/summit`; otro swipe izquierda en `/summit` permanece en `/summit`; swipe derecha vuelve a `/ground` y luego a `/haze`, y un swipe derecha en `/haze` permanece en `/haze`.
- **T7** (`mobile-haze-backdrop-exits-capture`): en `/haze/capture` (`390×844`), escribir texto en el editor y tocar el backdrop fuera de la card guarda el haze y navega a `/haze`.
- **T9** (`mobile-haze-card-two-tap`): en `/haze` (`390×844`), un primer tap sobre `HazeCard` revela su checkbox y botón de borrar permaneciendo en `/haze`; un segundo tap sobre la misma card navega a `/haze/capture?haze=<id>`.

---

## §4 App de inicio configurable (Home)

- **R12 (Selector de app de inicio):** `SettingsModal` permite elegir la sub-app de inicio (`Haze` por defecto, `Ground` o `Summit`), persistida en `localStorage["path.homeApp"]` y en la cookie `path.homeApp`. `GET /` renderiza directamente en `/` la sub-app configurada (o `Haze` si no hay preferencia).

Tests:

- **T8** (`home-app-setting-redirect`): desde Ajustes en móvil, cambiar la app de inicio a `Summit` y abrir `/` renderiza Summit directamente en `/`; restaurar a `Haze` vuelve a renderizar Haze en `/`.

---

## §5 Ergonomía táctil y mejoras específicas en móvil (`< 768 px`)

- **R15 (Viewport dinámico `100dvh` y *safe-area* inferior):** los contenedores raíz de `/haze`, `/haze/capture`, `/ground` y `/summit` usan `100dvh` (`h-dvh`) en lugar de `100vh` para evitar desbordamientos con la barra del navegador o el teclado virtual. La cabecera del `<aside>` (drawer) de Ground aplica `.topbar-safe` (`env(safe-area-inset-top)`), y las barras de acción inferiores / FABs en móvil respetan `env(safe-area-inset-bottom)`.
- **R16 (Acceso móvil a `CommandPalette` y `AppSwitcher` en Ground):**
  - En `< 768 px`, el `<header>` principal de las tres sub-apps incluye un botón visible de búsqueda (`Search`) que abre `CommandPalette` sin requerir teclado físico (`⌘K` / `Ctrl+K`).
  - En `< 768 px`, el `<header>` principal de Ground muestra `AppSwitcher` aunque el drawer lateral esté cerrado, de modo que cambiar de sub-app no requiera abrir primero el árbol de documentos.
- **R17 (Haze móvil — captura adaptada al teclado, salida explícita y FAB en Overview):**
  - En `< 768 px`, `HazeCapture` ocupa el alto útil disponible (anclado arriba, sin comprimirse por centrado vertical) y muestra en el header un botón explícito para volver a `/haze` (con flush de cambios pendientes), ocultando `NewHazeButton` cuando está deshabilitado.
  - Si el flush del retorno (o del tap fuera en R10, equivalente a `Esc`) falla, `HazeCapture` no navega a `/haze`: el usuario se queda en captura con el estado `error` visible para reintentar.
  - En `< 768 px`, `/haze` (Overview) muestra un botón flotante (FAB `+`) en la esquina inferior derecha como entrada principal para crear un nuevo haze en un toque desde la zona del pulgar; el botón del header permanece solo con icono (sin etiqueta).
- **R18 (Ground móvil — breadcrumb compacto, swipe de drawer y menú `⋮` en árbol):**
  - En `< 768 px`, el breadcrumb de Ground muestra únicamente un control compacto de retorno (al documento padre o para abrir el drawer si es raíz) y el título del documento actual.
  - En `< 768 px` (dispositivos táctiles), el drawer lateral de Ground soporta **gesto interactivo 1:1 ligado al dedo**:
    - **Abrir:** deslizar horizontalmente hacia la derecha desde el borde izquierdo (`EDGE_SWIPE_START_X = 24 px`, dirección horizontal dominante `|dx| > |dy| * 1.2` tras una deadzone de `10 px`). Durante `touchmove`, el `<aside>` sigue al dedo entre `-100%` (`-256 px`) y `0 px` sin transición CSS y el backdrop interpola su opacidad proporcionalmente al progreso `p ∈ [0, 1]`. Al soltar, si supera `EDGE_SWIPE_COMMIT_X = 48 px` (o `p >= 0.35`), completa la apertura con transición suave; en caso contrario rebota a cerrado.
    - **Cerrar:** con el drawer abierto, deslizar horizontalmente hacia la izquierda desde cualquier punto del `<aside>` o del backdrop (dirección horizontal dominante `dx < 0` y `|dx| > |dy| * 1.2` tras deadzone de `10 px`, sin interferir con el scroll vertical del árbol). Durante `touchmove`, el drawer sigue al dedo hacia `-100%` y la opacidad del backdrop decrece con `p`; al soltar, si supera `48 px` hacia la izquierda (o `p <= 0.65`), completa el cierre; en caso contrario rebota a abierto.
  - En `< 768 px`, cada proyecto y documento del árbol de Ground muestra un botón visible `⋮` que abre el mismo menú de acciones que el clic derecho (`onContextMenu`).
- **R19 (Summit móvil — `scroll-snap` / tabs de columna, filtros colapsables y movimiento rápido de cards):**
  - En `< 768 px`, el canvas de Summit aplica `scroll-snap` horizontal (`snap-x snap-mandatory`) con columnas a ancho útil (`calc(100vw - 1.5rem)`) para mostrar una columna completa por pantalla, junto a una barra superior compacta de tabs con estado activo sincronizado al scroll.
  - En `< 768 px`, `FilterBar` arranca colapsada bajo un botón compacto `Filtros` (con indicador si hay criterios activos) y se despliega al pulsarlo.
  - En `CardPanel` (y en `CardMenu`), un selector rápido **«Mover a columna…»** permite mover la card a otra columna sin usar drag-and-drop; la card se inserta al final de la columna destino (equivalente a `position: 0` del endpoint `/api/cards/:id/move`); en `< 768 px`, `CardPanel` se muestra a pantalla completa con controles de altura táctil mínima (`44 px`).

Tests:

- **T12** (`mobile-command-palette-and-ground-switcher`): en `390×844`, el botón de búsqueda del header abre `CommandPalette` en `/haze`, `/ground` y `/summit`; en `/ground` con el drawer cerrado, `AppSwitcher` es visible y permite navegar a `/summit`.
- **T13** (`mobile-haze-capture-and-overview-fab`): en `/haze/capture` (`390×844` y en viewport corto `390×480` simulando teclado abierto), el editor y los botones del footer (`Save`, `Add to Ground`) permanecen visibles sin overflow y el botón explícito de retorno guarda y navega a `/haze`; en `/haze`, pulsar el FAB `+` inferior derecho abre `/haze/capture`.
- **T14** (`mobile-ground-tree-action-button`): en `/ground` (`390×844`), el breadcrumb muestra el retorno compacto sin truncar el header; hacer swipe desde el borde izquierdo siguiendo el dedo abre el drawer, donde los proyectos y documentos muestran el botón `⋮` que abre su menú de acciones; deslizar hacia la izquierda sobre el drawer o backdrop lo cierra.
- **T15** (`mobile-summit-collapsible-filters-and-column-tabs`): en `/summit` (`390×844`), `FilterBar` arranca colapsada bajo el botón `Filtros` y se despliega al pulsarlo; los tabs de columna permiten saltar a otra columna.
- **T16** (`mobile-summit-move-card-without-drag`): en `/summit` (`390×844`), abrir una card y cambiar su columna mediante el selector **«Mover a columna…»** en `CardPanel` mueve la card a la columna destino y persiste tras recargar.

---

## §6 Exclusiones (Out of Scope)

- **X1:** No hay modo offline ni cola de sincronización de mutaciones: la app requiere conexión con el servidor PostgreSQL.
- **X2:** No hay barra de navegación inferior (bottom tab bar) persistente en móvil; la navegación móvil usa `AppSwitcher`, el botón de búsqueda de `CommandPalette` y swipe en la topbar.
- **X3:** El swipe entre sub-apps no es circular (se detiene en `Haze` y `Summit`) y en Ground y Summit solo aplica sobre la topbar (`<header>`), nunca sobre el canvas de contenido (para no interferir con el scroll horizontal de Summit ni con el editor de Ground); en `/haze` (Haze Capture) sí aplica desde cualquier punto de la vista.
- **X4:** No se sustituye el drag-and-drop de escritorio ni se añade reordenación posicional fina dentro de la misma columna por botones; la alternativa táctil en móvil se limita al selector rápido «Mover a columna…» en `CardPanel`/`CardMenu`.
- **X5:** No se fuerza una recarga automática silenciosa al detectar nueva versión; la recarga siempre requiere confirmación del usuario para evitar pérdida de cambios en curso en el editor.
- **X6:** El escalado fijo (`maximum-scale=1`) prioriza evitar el *auto-zoom* en inputs preservando el `font-size` configurado, asumiendo que los navegadores/PWAs que lo respetan deshabilitan el *pinch-to-zoom* manual.
