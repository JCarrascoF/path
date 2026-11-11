# PLAN — Haze Gaps Fase 2 (G1–G6)

**Origen:** `docs/haze/gaps.md` (decidido 2026-11-12, fase 2).
**Estado:** `done` — 2026-11-12
**Branch:** `feat/haze`

> **Nota:** este PLAN es el plan de sesión de ejecución. Al terminar, se marca el bloque "Haze Gaps Fase 2" en `docs/PLAN.md` y se cierra `gaps.md`.

## Resumen de decisiones (de `gaps.md`)

- **G1** ❌: mantener comportamiento actual de `TagPicker` — "Create" solo aparece con texto escrito. Sin cambio de código.
- **G2** ✅: `Enter` sin exact match crea el tag del query (~5 líneas en `TagPicker.tsx` `onKeyDown`).
- **G3** ✅: añadir aserción `page.expectRequest` en T5 para interceptar `POST /api/tags` (~3 líneas test).
- **G4** ✅: filtrar `tagIds` contra `Tag` antes de `create`/`createMany` en `POST /api/hazes` y `PATCH /api/hazes/:id` (~5 líneas por endpoint).
- **G5** ✅: aclarar X19 (y `functional.md §4.3`) para que "entre sesiones" = "después de cerrar la pestaña". (~2 líneas doc.)
- **G6** ✅: documentar en `technical.md §3` que el fuzzy del parámetro `q` de `GET /api/hazes` es server-side in-memory sobre `contentMdx` (~2 líneas doc.).

## Unidades

- [x] **U1 — G2: `Enter` crea tag sin exact match.** `src/app/haze/TagPicker.tsx`: en `onKeyDown` para `Enter`, si `!hasExact` (no hay exact match) → `createTag(query)` en vez de seleccionar `visible[highlightIdx]`. Si hay exact match, `Enter` lo selecciona. (código ~5 líneas)
- [x] **U2 — G3: aserción en T5.** `tests/e2e/27-haze-view.spec.ts` T5: interceptar `page.waitForRequest(/\/api\/tags$/)` antes de crear el tag; assert que la llamada `POST` ocurre. (test ~3 líneas)
- [x] **U3 — G4: validar `tagIds` contra la BD.** `src/app/api/hazes/route.ts` (POST) y `src/app/api/hazes/[id]/route.ts` (PATCH): `prisma.tag.findMany({ where: { id: { in: tagIds } } })` y filtrar los ids inexistentes antes de `create`/`createMany`; devolver 201/200 con los tags realmente asociados. (código ~5 líneas por endpoint)
- [x] **U4 — G5 + G6: doc alignment.** (a) `docs/haze/spec/haze-view.md` X19: aclarar "no persistencia después de cerrar la pestaña (no `localStorage`); la conservación al volver de Capture (R22) usa `sessionStorage`". (b) `docs/haze/functional.md §4.3`: misma aclaración en 1 línea. (c) `docs/haze/technical.md §3` (endpoint `GET /api/hazes`): documentar que `q` aplica Fuse in-memory sobre `contentMdx` (umbral 0.6) después de la consulta SQL; nota de que con volumen single-user (< 1000 hazes) es aceptable. (doc ~5 líneas en total)
- [x] **U5 — Cierre.** `tsc` limpio; suite Playwright verde (esperado: `27-haze-view` 20/20 + suite completa); `gaps.md` marcado como cerrado (header → "segunda revisión cerrada 2026-11-12", cada G1–G6 con ✅/❌ final y línea de "decisión tomada"); bloque "Haze Gaps Fase 2" añadido a `docs/PLAN.md` con registro de avance; commits atómicos por unidad (G2, G3, G4, docs).

## Alcance fuera (no se toca)

- G1: sin cambio (decisión ❌ = mantener actual).
- `TagPicker.tsx` más allá del `onKeyDown` (G2 es un fix puntual).
- Ninguna refactor del endpoint de hazes más allá del filtro de `tagIds`.
- Ningún cambio de comportamiento en Overview/Capture.

## Verificación

- `npx tsc --noEmit` tras U1, U3.
- `npm run test` (Playwright) tras U1, U2, U3 (cualquier cambio que toque la UI o endpoints).
- No hay que re-ejecutar tests de specs distintas a `haze-view` si no hay cambios en la suite.
