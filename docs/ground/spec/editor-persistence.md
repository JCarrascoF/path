---
status: in-progress
owner: TBD
---

# Ground — Spec de persistencia del editor (editor-persistence)

> **Capacidad:** guardado del documento activo: indicador de estado, autosave con
> debounce, keybindings de guardado y búsqueda, y flush al cambiar de documento.
> La superficie de edición (WYSIWYG / Split / componentes) está en
> `mdx-editor.md`; el tema en `theme.md`.

Convenciones: `R#` = requisito, `X#` = no-requisito (out of scope), `T#` = test de aceptación (E2E Playwright, 1:1 con `tests/e2e/12-editor-persistence.spec.ts`).

**E2E:** [`tests/e2e/12-editor-persistence.spec.ts`](../../../tests/e2e/12-editor-persistence.spec.ts) — un archivo por spec; cada `T#` de abajo es un `test()` de ese archivo.

## §1 Indicador de estado y autosave

- **R1:** El editor muestra el estado del guardado: "Sin guardar…" (dirty), "💾 Guardando…" (saving), "✅ Guardado" (saved), "❌ Error al guardar — click para reintentar".
- **R2:** Autosave con debounce de **500 ms** tras dejar de escribir.
- **R3:** El autosave persiste en `Document.contentMdx` (campo canónico, no `contentMd`).

Tests:

- **T1** (editor-save): escribir "# Hola" → indicador "Sin guardar…"/"💾 Guardando…" → "✅ Guardado"; reload → contenido persiste.

## §2 Keybindings

- **R4:** Ctrl/Cmd+Enter o Ctrl/Cmd+S fuerzan guardado inmediato (mientras el editor está montado, en ambos modos).
- **R5:** Ctrl+K abre/cierra el buscador (search/replace) del editor. **Estado: pendiente de implementación** — la UI no lo implementa; el requisito sigue vigente y su test permanece `test.fixme`. No es un `X#`.

Tests:

- **T2** (editor-keybindings): Ctrl+Enter y Ctrl+S en el editor disparan guardado inmediato (indicador "✅ Guardado") sin esperar el debounce.
- **T3** (editor-keybindings): Ctrl+K muestra la caja de búsqueda del editor; Ctrl+K de nuevo la oculta.

## §3 Flush al cambiar de documento

- **R6:** Cambiar de documento flusha los cambios pendientes del doc anterior antes de cargar el nuevo.

Tests:

- **T4** (editor-flush): escribir en doc A, click en doc B antes del debounce → el contenido de A persiste en `contentMdx` tras reload.

## Pendiente

Mientras quede una entrada aquí, la spec no puede marcarse `done`.

- **R5 / T3** (Ctrl+K): no implementado; `T3` es `test.fixme`.

## No-requisitos

- **X1:** No hay cambio de API/endpoint más allá del rename del campo (`contentMd` → `contentMdx`).
- **X2:** No hay edición colaborativa ni historial de versiones.
- **X3:** No hay formato con click (solo MDX/MD plano + componentes).
