---
status: done
owner: TBD
started: 2026-05-05
---

# Ground — Spec de señal de tema (clase en `<html>`)

> **Relación con `theme.md`:** esta spec **no reemplaza** `theme.md` (sigue
> vigente: R32–R38, T27–T30). **Añade** la señal de tema como clase en el DOM
> (`html.dark`/`html.light`) en lugar de depender solo de `@media
> (prefers-color-scheme)`, y que MDXEditor aplique su dark theme nativo.

Convenciones: `R#` = requisito, `X#` = no-requisito, `T#` = test de aceptación
E2E (Playwright, 1:1 con `tests/e2e/23-theme-class.spec.ts`).

## §1 Señal de tema en el DOM

- **R1:** La app pone `class="dark"` en `<html>` cuando `prefers-color-scheme:
  dark` del SO, y `class="light"` (o sin clase) en light. La clase se actualiza
  sin recarga cuando cambia la preferencia.
- **R2:** Tailwind `darkMode: "class"` en `tailwind.config.ts`. Las utilidades
  `dark:*` de los componentes funcionan vía la clase en `<html>`.
- **R3:** `globals.css` define la paleta dark bajo `:root.dark` (no bajo
  `@media (prefers-color-scheme: dark)`). Los valores de `--background`,
  `--foreground`, `--md-*` son los mismos que hoy.

- **X1:** No hay toggle manual ni override (sigue `theme.md` X12).
- **X2:** No hay persistencia de la preferencia (sigue `theme.md` X13).
- **X3:** No hay transiciones/animaciones (sigue `theme.md` X14).
- **X4:** No hay modo "system" como opción del usuario (la app siempre sigue el
  SO; no hay selector de tema en la UI).

Tests:

- **T1** (theme-class-follows-system): con `colorScheme: dark` emulado,
  `document.documentElement.classList` contiene `"dark"`; con `colorScheme:
  light`, no la contiene. Al cambiar `emulateMedia` en runtime, la clase cambia
  sin recarga.
- **T2** (theme-class-palette): con `html.dark` presente, `--background` =
  `#1f1f1f` y `--foreground` = `#e6e6e6`; con `html` sin `.dark`, `--background`
  = `#F5F5F5`.

## §2 MDXEditor aplica su dark nativo

- **R4:** El contenedor del editor MDXEditor tiene la clase `.dark` cuando el SO
  está en dark. El WYSIWYG pane pinta con `var(--baseTextContrast)` resuelto
  contra el dark de la lib (slate-12 dark), **sin `!important`** en
  `globals.css`.
- **R5:** Al eliminar el parche `!important` de `.mdxeditor .md-preview`, la app
  sigue siendo legible en light y dark.

- **X5:** No se sobreescriben los tokens de MDXEditor (no se redefinen
  `--slate-*`, `--blue-*`, etc. para alinear con la paleta de la app). El dark
  de la lib es canónico para el editor; la paleta de la app es canónica para el
  resto de la UI.

Tests:

- **T3** (editor-native-dark): con `colorScheme: dark` emulado, el color del
  WYSIWYG pane es el slate-12 dark de la lib (verificar el valor exacto en el
  DOM; se espera `#edeef0`). Con `colorScheme: light`, es el slate-12 light
  (`#1c2024`).
- **T4** (no-important-patch): en `globals.css`, la regla
  `.mdxeditor .md-preview` **no contiene** `color: … !important` (aserción
  sobre el CSS compilado, o inspección del DOM: el `color` del pane viene de la
  lib, no de un override de la app).
