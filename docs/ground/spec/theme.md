---
status: in-progress
owner: TBD
---

# Ground — Spec de tema claro/oscuro (theme)

> **Definición:** el tema es una señal de clase en el DOM (`html.dark` / `html.light`)
> derivada de `prefers-color-scheme` del SO, más la paleta de tokens CSS que se
> resuelve a partir de esa clase. La superficie WYSIWYG MDX (MDXEditor) reutiliza
> `.md-preview` / `--md-*` y aplica su dark nativo (ver §4 y `mdx-editor.md` R4).

Convenciones: `R#` = requisito, `X#` = no-requisito (out of scope), `T#` = test de aceptación (E2E Playwright, 1:1 con `tests/e2e/14-theme.spec.ts`).

**E2E:** [`tests/e2e/14-theme.spec.ts`](../../../tests/e2e/14-theme.spec.ts) — un archivo por spec; cada `T#` de abajo es un `test()` de ese archivo.

## §1 Seguimiento del sistema y señal de tema

- **R1:** Cuando la preferencia es `system` (default inicial), la app sigue `prefers-color-scheme` del SO: con sistema light la UI es light, con sistema dark es dark.
- **R2:** La señal es la clase en `<html>`: `dark` cuando el tema efectivo es dark, sin clase `dark` cuando es light. La clase se actualiza sin recarga cuando cambia la preferencia del usuario o del SO (en modo `system`).
- **R3:** Tailwind `darkMode: "class"` en `tailwind.config.ts`. Las utilidades `dark:*` de los componentes funcionan vía la clase en `<html>`.
- **R10:** La preferencia de tema (`system` | `light` | `dark`) se elige desde el modal de Ajustes (`docs/product/spec/settings-i18n.md`) o desde la paleta `⌘K`/`Ctrl+K` (no hay botón de tema en el header de las sub-apps).
- **R12:** La preferencia elegida se persiste en `localStorage["path.theme"]` y se aplica en el cliente sin recargar la página (y persiste al recargar).
- **R13:** La clase `html.dark` se aplica **antes del primer pintado** leyendo `localStorage["path.theme"]` y `prefers-color-scheme` de forma síncrona, evitando el flash de tema incorrecto al recargar. El script bloqueante en `<head>` (en `src/app/layout.tsx`) es la única fuente de la clave de storage (`path.theme`) y de la media query (`(prefers-color-scheme: dark)`); `src/lib/theme.ts` debe mantener los mismos valores (`THEME_STORAGE_KEY`, `QUERY`).

- **X3:** No hay transiciones/animaciones entre temas.

Tests:

- **T1** (theme-follows-system): con `colorScheme: light` el fondo de la app es light (verificable por variable CSS `--background`); con `colorScheme: dark` cambia a dark.
- **T2** (theme-switch-runtime): cambiando `colorScheme` vía `page.emulateMedia` en runtime (en modo `system`), `--background` cambia sin recarga.
- **T3** (theme-class-signal): con `colorScheme: dark` emulado, `document.documentElement.classList` contiene `"dark"`; con `colorScheme: light`, no la contiene; al cambiar `emulateMedia` en runtime la clase cambia sin recarga.
- **T8** (theme-settings-selector): cambiar el tema en Ajustes (`system` → `light` → `dark`) actualiza `html.dark` y `--background` sin recarga.
- **T9** (theme-persists-reload): seleccionar `dark` manualmente en Ajustes con `colorScheme: light` del SO, recargar la página → `html.dark` se mantiene aplicado.
- **T10** (persisted-pref-beats-system): con preferencia persistida `dark` y `colorScheme: light` del SO (o `light` con `colorScheme: dark`), tras recargar la página `html.dark` refleja la preferencia, no el esquema del SO.

## §2 Paleta (verificable vía CSS custom properties)

- **R4:** En tema light: `--background` = `#F5F5F5` y `--foreground` ≈ `#171717` (valores exactos declarados en `globals.css`).
- **R5:** En tema dark: `--background` = `#1f1f1f` y `--foreground` = `#e6e6e6`.
- **R6:** `globals.css` define la paleta dark bajo `:root.dark` (no bajo `@media (prefers-color-scheme: dark)`); los valores de `--background`, `--foreground` y `--md-*` son los mismos que en light salvo los que definen el tema.
- **R7:** El preview Markdown usa las variables del tema (`color`, `border`, `background` de `code`/`pre`, `a`, `blockquote`) y cambia con el tema.

Tests:

- **T4** (theme-palette-roots): con `html.dark` presente, `--background` = `#1f1f1f` y `--foreground` = `#e6e6e6`; con `html` sin `.dark`, `--background` = `#F5F5F5`.
- **T5** (theme-palette-preview): en light, el `<code>` del preview tiene background light; en dark, `--background` = `#1f1f1f` y el background del `<code>` cambia.

## §3 Componentes

- **Nota (sin `R#`):** los componentes (`page.tsx`, `DocTree`, `ConfirmDialog`, `MarkdownEditor`) no definen colores que fallen en dark: cada `bg-*`/`text-*`/`border-*` fijo tiene su `dark:` equivalente. Es una convención de estilo verificada por revisión, sin test propio.

## §4 MDXEditor aplica su dark nativo

- **R8:** El contenedor del editor MDXEditor tiene la clase `.dark` cuando el SO está en dark. El pane WYSIWYG pinta con `var(--baseTextContrast)` resuelto contra el dark de la lib (slate-12 dark), **sin `!important`** en `globals.css`.
- **R9:** Al eliminar el parche `!important` de `.mdxeditor .md-preview`, la app sigue siendo legible en light y dark.

- **X5:** No se sobrescriben los tokens de MDXEditor (no se redefinen `--slate-*`, `--blue-*`, etc. para alinear con la paleta de la app). El dark de la lib es canónico para el editor; la paleta de la app es canónica para el resto de la UI.

Tests:

- **T6** (editor-native-dark): con `colorScheme: dark` emulado, el color del WYSIWYG pane es el slate-12 dark de la lib (`#edeef0`); con `colorScheme: light`, es el slate-12 light (`#1c2024`).
- **T7** (no-important-patch): la regla `.mdxeditor .md-preview` de `globals.css` **no contiene** `color: … !important` (aserción sobre el CSS compilado o inspección del DOM: el `color` del pane viene de la lib, no de un override de la app).

## §5 Tamaño de fuente del editor

- **R14:** El tamaño de fuente del editor es un valor numérico de **12 a 24 px** (default **16 px**). El modal de Ajustes ofrece controles −/+ con el valor actual visible; los botones quedan deshabilitados en los límites.
- **R15:** El tamaño se aplica como `font-size` en el contenedor del editor (WYSIWYG y Split) y como escala proporcional (`--content-font-scale` en `<html>`) en el contenido de lectura de las cards de Summit (tablero, título y comentarios de detalle) y Haze (`HazeCard` y el contenedor del editor de captura `HazeEditor`), sin recargar y sin escalar el chrome de UI.
- **R16:** El valor se persiste en `localStorage["path.editorFontSize"]` y sobrevive a recarga.
- **R17:** Dentro del editor, el bloque de código (`MinimalCodeBlockEditor`) y los paneles Raw de la revisión de Markdown escapado (`EscapedReviewSplit`) dimensionan su fuente de forma relativa (`em`) al `font-size` del contenedor del editor: `0.85em` y `0.9em` respectivamente. Escalan proporcionalmente en todo el rango 12–24 px. El interlineado del bloque de código es unitario (`leading-normal`) para escalar junto con la fuente.

Tests:

- **T11** (editor-font-size): aumentar el tamaño desde Ajustes cambia el `font-size` inline del contenedor del editor (default 16px → 17px) y el valor persiste en `localStorage["path.editorFontSize"]` y sobrevive a recarga.
- **T12** (relative-sizing): el bloque de código y los paneles Raw de la revisión escapada mantienen proporción fija con el `font-size` del editor (0.85 y 0.9) tanto en el default como con el tamaño en 20 px.
- **T13** (scale-surfaces): el contenedor del editor de captura de Haze y el título de la card de Summit aplican la escala `--content-font-scale` (16 px en el default; 20 px con `path.editorFontSize=20`).
