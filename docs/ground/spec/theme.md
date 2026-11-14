---
status: done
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

- **R1:** La app sigue `prefers-color-scheme` del SO: con sistema light la UI es light, con sistema dark es dark.
- **R2:** La señal es la clase en `<html>`: `dark` con sistema dark, `light` (o sin clase) en light. La clase se actualiza sin recarga cuando cambia la preferencia.
- **R3:** Tailwind `darkMode: "class"` en `tailwind.config.ts`. Las utilidades `dark:*` de los componentes funcionan vía la clase en `<html>`.

- **X1:** No hay toggle manual ni override en ninguna zona de la UI.
- **X2:** No hay persistencia de la preferencia (cada carga la lee del SO).
- **X3:** No hay transiciones/animaciones entre temas.
- **X4:** No hay modo "system" como opción del usuario (la app siempre sigue el SO; no hay selector de tema en la UI).

Tests:

- **T1** (theme-follows-system): con `colorScheme: light` el fondo de la app es light (verificable por variable CSS `--background`); con `colorScheme: dark` cambia a dark.
- **T2** (theme-switch-runtime): cambiando `colorScheme` vía `page.emulateMedia` en runtime, `--background` cambia sin recarga.
- **T3** (theme-class-signal): con `colorScheme: dark` emulado, `document.documentElement.classList` contiene `"dark"`; con `colorScheme: light`, no la contiene; al cambiar `emulateMedia` en runtime la clase cambia sin recarga.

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
