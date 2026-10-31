---
status: done
owner: TBD
started: 2025-01-15
closed: 2025-01-17
---

# Ground — Spec de tema claro/oscuro (theme)

> **Nota (ligada a `mdx-editor.md` §R4):** la superficie WYSIWYG MDX (MDXEditor) debe reutilizar `.md-preview` / `--md-*`; CodeMirror es sustituido por MDXEditor, por lo que el tema del editor se aplica vía esas variables CSS, no vía `githubLight`/`githubDark`.

Convenciones: `R#` = requisito, `X#` = no-requisito (out of scope), `T#` = test de aceptación (E2E Playwright, 1:1 con `tests/e2e/NN-*.spec.ts`).

## §1 Follow system

- **R32:** La app sigue `prefers-color-scheme: dark` del SO: con sistema light la UI es light, con sistema dark es dark.
- **R33:** Cuando cambia la preferencia del SO, la UI se actualiza sin recarga (CSS `@media`; `CodeMirror` cambia de tema vía `matchMedia`).
- **X12:** No hay toggle manual ni override en ninguna zona de la UI.
- **X13:** No hay persistencia de la preferencia (cada carga la lee del SO).
- **X14:** No hay transiciones/animaciones entre temas.

Tests:

- **T27** (theme-follow-system): con `colorScheme: light` el fondo de la app y del editor son light (verificable por variable CSS `--background` o por clase del tema CodeMirror); con `colorScheme: dark` cambian a dark.
- **T28** (theme-switch-runtime): cambiando `colorScheme` vía `page.emulateMedia` en runtime, la variable CSS `--background` y el tema CodeMirror cambian sin recarga.

## §2 Paleta (verificable vía CSS custom properties)

- **R34:** En tema light: `--background` = `#F5F5F5` y `--foreground` ≈ `#171717` (valores exactos declarados en `globals.css`).
- **R35:** En tema dark: `--background` = `#1f1f1f` y `--foreground` = `#e6e6e6`.
- **R36:** El preview Markdown usa las variables del tema (`color`, `border`, `background` de `code`/`pre`, `a`, `blockquote`) y cambia con el tema.

Tests:

- **T29** (theme-palette): en light, `--background` = `#F5F5F5` y el `<code>` del preview tiene background light; en dark, `--background` = `#1f1f1f` y el background del `<code>` cambia.

## §3 Componentes y CodeMirror

- **R37:** Los componentes (`page.tsx`, `DocTree`, `ConfirmDialog`, `MarkdownEditor`) no definen colores que fallen en dark (cada `bg-*`/`text-*`/`border-*` fijo tiene su `dark:` equivalente).
- **R38:** CodeMirror usa `githubLight` en sistema light y `githubDark` en sistema dark.

Tests:

- **T30** (editor-theme): en dark la caja del editor CodeMirror tiene `background-color` dark (verificable por `computedStyle` de `.cm-editor`); en light, background light.
