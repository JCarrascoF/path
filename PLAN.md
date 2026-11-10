# PLAN — Haze Alignment

**Fuente:** `docs/haze/spec/haze-view.md` (spec canónica — manda), `docs/haze/functional.md`, `docs/haze/technical.md`
**Objetivo:** Alinear el código con la spec. La spec es la verdad; el código se adapta.

> **Nota C5 (subset MDX):** el usuario decidió dejar el set completo de plugins de `@mdxeditor/editor` (toolbar vacío ya minimiza la captura). La spec R2, X1 y `technical.md §6` se actualizan para reflejarlo. No hay cambio de código en `HazeEditor.tsx` por este punto.

---

## Estado actual (handoff)

- **Branch:** `feat/haze`
- **Siguiente unidad:** **U4 — Migración: índice `LOWER(name)` en `Tag` (C10)**
- `PLAN.md` es la única fuente de seguimiento; no mantener `keep-going.md` u otros archivos de estado paralelos.

### Estado por unidad

- **U1 — DONE** (commits `81909f1`, `2b74421`, `f5fb403` en `feat/haze`). C1, C2, C3 aplicados.
- **U2a — DONE** (commit `3c7ba2d` en `feat/haze`).
- **U2b — DONE.** Commit `121b8af`.
- **U3 — DONE.** `prisma/schema.prisma` + migración `20261110114806_add_document_tag` + `src/app/api/hazes/[id]/ground/route.ts` + `src/app/api/hazes/ground-batch/route.ts` (copian `hazeTags` → `DocumentTag`). Suite `27-haze-view` **20/20**.
- **U4–U7 — pendientes.**

---

## Unidades

### U1 — Fixes de lógica (C1–C3)

Bugs de lógica donde el código se desvía de la spec. Sin migración, sin refactoring.

- [x] **C1** — `GET /api/hazes`: `tagsSelected` + `tagsExcluded` coexisten (AND selected + OR excluded). Hoy es `if/else` (solo se aplica una).
  - Archivo: `src/app/api/hazes/route.ts`
  - Spec: R20
- [x] **C2** — `POST /api/tags`: aplicar `validateTagName` (charset `\w\s-`) desde `src/app/api/tags/lib.ts`. Hoy solo valida longitud.
  - Archivo: `src/app/api/tags/route.ts`
  - Spec: `technical.md §3`
- [x] **C3** — Overview tag filter: reemplazar `includes` por `Fuse` (umbral 0.6, mismo mecanismo que `TagPicker`).
  - Archivo: `src/app/haze/overview/page.tsx`
  - Spec: R20 (tags: picker fuzzy sin creación)

**Commits:** `fix(haze): combine selected+excluded tags in GET /api/hazes` · `fix(haze): validate tag charset in POST /api/tags` · `fix(haze): use Fuse for overview tag filter`

### U2a — Estructura de componentes (C4) — DONE `3c7ba2d`

Extraer componentes de `page.tsx` / `overview/page.tsx`. Refactoring mecánico, cero cambio de comportamiento.

- [x] `src/app/haze/HazeCard.tsx` — card de Overview (checkbox, tags, contenido, date, click → Capture)
- [x] `src/app/haze/overview/FiltersBar.tsx` — topbar sticky (text, tags tri-state, date quickfilters + rango)
- [x] `src/app/haze/FullscreenButton.tsx` — botón ⛶/✕ (usado en Capture; Overview no lo usa hoy, se crea para coherencia con I2)
- [x] Verificar: `tsc --noEmit` limpio, app 200, suite `27-haze-view` 19/20 (el 1 fallo = bug preexistente T5, no introducido por la extracción — movido a U2b)

**Commit:** `refactor(haze): extract HazeCard, FiltersBar, FullscreenButton` (`3c7ba2d`)

### U2b — Bug preexistente T5 — DONE

T5 (`tests/e2e/27-haze-view.spec.ts:56`) fallaba por dos causas: el fixture resetea la BD después de la creación previa del haze, y el test usaba un selector `button` que no existe en `HazeCard`; además, cuando la UI abría un haze ya creado, `MDXEditor` no se sincronizaba si solo cambiaba el prop `markdown`.

- [x] Investigar: leer `HazeEditor.tsx` + `page.tsx` (Capture) — ¿cómo se propaga `?haze=` → editor? Identificar el fallo.
- [x] Fix mínimo: `HazeEditor.tsx` fuerza `editorRef.current?.setMarkdown(next)` al cambiar de haze; el test de T5 se reordena y usa click directo en la card.
- [x] Re-ejecutar `27-haze-view` (20/20) y suite completa
- [x] Commit `fix(haze): load selected haze into capture editor`

**Commits:** `fix(haze): load selected haze into capture editor`

### U3 — Feature: tags al doc al ground (C6 + C9) — DONE

La spec R14 y functional §3.6 dicen que el doc creado hereda los tags del haze. Requiere relación `Document↔Tag`.

- [x] `prisma/schema.prisma`: añadir `DocumentTag { docId, tagId, @@id([docId, tagId]), onDelete: Cascade }` + `tags DocumentTag[]` en `Document` + `docs DocumentTag[]` en `Tag`
- [x] Migración Prisma: `npx prisma migrate dev --name add_document_tag`
- [x] `src/app/api/hazes/[id]/ground/route.ts`: en la transacción, tras crear el doc, copiar `haze.hazeTags` → `DocumentTag`
- [x] `src/app/api/hazes/ground-batch/route.ts`: lo mismo para cada doc del batch
- [x] Verificar que los endpoints de Ground existentes (`/api/docs/*`) no se rompen

**Commits:** `feat(haze): add Document↔Tag relation (migration)` · `feat(haze): copy haze tags to grounded doc`

### U4 — Migración: índice `LOWER(name)` en `Tag` (C10)

`technical.md §2` pide índice único funcional `LOWER(name)`.

- [ ] Verificar que la BD no tiene tags duplicados case-insensitive (si los hay, limpiar antes)
- [ ] Migración Prisma: `CREATE UNIQUE INDEX tag_name_lower ON tags (LOWER(name))`
- [ ] El `@unique` case-sensitive en el schema se mantiene (doble protección) o se elimina a favor del índice funcional — decidir durante la implementación

**Commits:** `feat(haze): add case-insensitive unique index on Tag.name`

### U5 — Specs actualizadas (C5 + C7 + C8)

Docs que cambian por decisiones y nuevos tests.

- [ ] `docs/haze/spec/haze-view.md` R2: "mismo set de plugins que Ground, toolbar vacío"
- [ ] `docs/haze/spec/haze-view.md` X1: "No hay toolbar visible; el contenido es MDX completo; slash-command disponible"
- [ ] `docs/haze/spec/haze-view.md` T3: reescribir (h1, inline code, slash-command SÍ aparece)
- [ ] `docs/haze/technical.md §6`: eliminar tabla de subset; "mismo set de plugins que Ground, toolbar vacío"
- [ ] `docs/haze/functional.md §3.1`: "mismo set de plugins que Ground, toolbar vacío"
- [ ] Verificar que `docs/PLAN.md` (docs) refleja el estado actual

**Commits:** `docs(haze): update spec for full MDX plugin set` · `docs(haze): align docs with implementation`

### U6 — Tests E2E alineados (C7, C8 + reorg T1–T20)

Reescribir `tests/e2e/27-haze-view.spec.ts` para que el `T#` coincida 1:1 con la spec. Delta: 10 tests nuevos + 10 reescritos/reorganizados.

| Spec T# | Nombre | Estado |
|---|---|---|
| T1 | capture-landing (foco en editor) | reescrito (T1 actual) |
| T2 | capture-autosave | reescrito (T4 actual) |
| T3 | capture-mdx-subset (h1, code, slash-command) | **nuevo** |
| T4 | tag-picker-fuzzy | **nuevo** |
| T5 | tag-picker-create | **nuevo** |
| T6 | tag-picker-pills | **nuevo** |
| T7 | fullscreen (toggle, 100vh) | **nuevo** |
| T8 | auto-scroll (caret 80% → scrollTop) | **nuevo** |
| T9 | ground-existing | reescrito (T8 actual) |
| T10 | ground-create-project | reescrito (T9 actual) |
| T11 | ground-existing-project-ci | reescrito (T20 actual) |
| T12 | overview-grid (orden `createdAt` desc) | reescrito (T10 actual) |
| T13 | overview-filter-text | **nuevo** |
| T14 | overview-filter-tags-tri-state | **nuevo** |
| T15 | overview-selection-persist | reescrito (T11 actual) |
| T16 | merge | combinado (T13 + T19 actual) |
| T17 | merge-disabled | reescrito (T14 actual) |
| T18 | ground-batch | reescrito (T15 actual) |
| T19 | theme (dark) | **nuevo** |
| T20 | routing | combinado (T1 + T2 actual) |

- [ ] Reescribir `tests/e2e/27-haze-view.spec.ts` con T1–T20 1:1
- [ ] Actualizar `tests/helpers/haze.ts` si hace falta (nuevos helpers para tag picker UI, fullscreen, etc.)
- [ ] Ejecutar suite verde

**Commits:** `test(haze): align 27-haze-view.spec.ts with spec T1-T20`

### U7 — Cierre

- [ ] `docs/PLAN.md` (docs): actualizar estado de `haze-view.md` (si aplica)
- [ ] `docs/PLAN.md` (raíz): eliminar este archivo al cerrar
- [ ] Verificar: `npx tsc --noEmit` limpio, `npx playwright test tests/e2e/27-haze-view.spec.ts` verde
- [ ] Comparar cambios con el alcance acordado (este PLAN)

**Commits:** `chore(haze): close alignment phase`

---

## Orden de ejecución

U1 → U2a → U2b → U3 → U4 → U5 → U6 → U7

> U1, U2a, U2b son código (bugs, refactoring, fix de bug preexistente).
> U3 y U4 son código (features, migraciones).
> U5 es docs (spec + functional + technical).
> U6 es tests (reorg + nuevos).
> U7 es cierre.

U3 y U4 pueden ir en paralelo (migraciones independientes). U5 puede ir antes de U6 (los nombres de T3 cambian antes de escribir el test).

## Riesgos

1. **C6 (Document↔Tag)**: la migración no debe romper `/api/docs/*`. La relación es additive.
2. **C10 (índice LOWER)**: puede fallar si hay dup case-insensitive en la BD. Verificar antes.
3. **U6 (tests)**: T8 (auto-scroll) y T4–T6 (tag picker UI) requieren interactuar con el DOM del MDXEditor — puede ser frágil. Usar `page.locator` con selectors estables.

## Fuera de alcance

- No se cambia `src/app/ground/page.tsx` (Ground se toca solo si la migración `Document↔Tag` lo requiere, que no lo debería).
- No se cambia el subset de plugins MDX (decisión del usuario: set completo).
- No se añade paginación, reordenar, drag-and-drop, undo, ni nada de la lista X# de la spec.
