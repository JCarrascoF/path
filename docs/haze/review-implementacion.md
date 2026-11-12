# Haze — Revisión: brainstorm → specs → implementación

**Fecha:** 2026-11-14
**Estado:** cerrado 2026-11-12 — ejecutado como parte de la implementación de `docs/product/spec-transposition-flaw-analysis.md` (R1–R4 en `docs/definition-flow.md`). H1–H14 resueltos; H6 resuelto con la opción (a) (doc a la impl).
**Fuente:** revisión de `docs/haze/` completa (`brainstorm.md`, `analysis.md`, `corner-cases.md`, `functional.md`, `technical.md`, `gaps.md`, `spec/haze-view.md`) contra la rama `feat/haze`.
**Criterio:** cero lagunas entre la cadena `brainstorm → corner-cases → functional/technical → spec → tests/código`.

## Verificación de estado

- `tests/e2e/27-haze-view.spec.ts`: **20/20 en verde** (verificado 2026-11-14).
- La implementación actual coincide con `spec/haze-view.md` (canónica, `status: done`) en todos los R#/X#/T# que han sido actualizados durante las fases de gaps.

## Gaps encontrados (de docs, no de código)

### H1. `docs/PLAN.md` referencia una spec inexistente

- **Qué:** la línea 28 del índice lista `haze/spec/haze-gaps-2.md` (`done`, 2026-11-12), pero `docs/haze/spec/` solo contiene `haze-view.md`.
- **Origen:** las fases de gaps (D1–D7, G1–G6) se registraron en `docs/haze/gaps.md` — un doc lateral de sesión — y se registraron en `docs/PLAN.md` como si fuesen una spec. `gaps.md` no tiene formato R#/X#/T# ni front-matter de spec.
- **Riesgo:** el registro de specs (fuente de verdad del estado) apunta a un artefacto que no existe.

### H2. A3 (corner-cases): la cadena de decisión está rota

- **Qué:** `corner-cases.md` A3 propone por default: *"marca `groundedAt` + `groundedDocId`, se oculta de Overview… re-groundeable"* (opción b). No tiene línea de "Decisión final".
- `functional.md §2.2`, `technical.md §2` y la spec (X11/X12) dicen: **el haze se borra**, no hay `groundedAt`/`groundedDocId`, no hay re-grounding. La impl coincide con eso.
- Es decir, la decisión real (opción a, borrado) **se sobreescribió el default sin dejar rastro en el doc de decisiones**. Quien relea A3 hoy concluirá que la impl es incorrecta.
- **Riesgo:** el doc de origen (corner-cases) es contradictorio con el doc de destino (functional/technical/spec) — exactamente la clase de laguna que este flujo debe prevenir.

### H3. G1 contradictorio en `functional.md §3.5`

- **Qué:** `functional.md §3.5` dice: "si no hay resultados (**query vacío** o sin matches), la opción 'Create' es la preseleccionada".
- G1 (fase 2, `gaps.md`) decidió ❌: con query vacío **no** aparece Create; el campo de búsqueda es a la vez el input del create (hay que escribir para que se "rellene" la opción).
- La spec (R8) y la impl (`TagPicker.tsx`, query vacío → `canCreate: false`) son correctas.
- **Riesgo:** `functional.md` contradice la impl y la spec.

### H4. G2 no transpuesto a `functional.md`

- **Qué:** G2 (✅) definió: `Enter` sin exact match crea el tag del query; con exact match, lo selecciona. No está en `functional.md §3.5` ni `technical.md §5` (la spec tampoco lo explicita; el test T5 lo cubre solo vía click).
- **Riesgo:** comportamiento keyboard-first implementado pero no definido canónicamente.

### H5. G4 no transpuesto a `technical.md`

- **Qué:** G4 (✅) definió: `POST /api/hazes` y `PATCH /api/hazes/:id` filtran `tagIds` contra `Tag` antes de crear relaciones; ids inexistentes se ignoran silenciosamente. Solo vive en `gaps.md`; `technical.md §3` no lo menciona.
- **Riesgo:** contrato de API no documentado en el doc canónico de API.

### H6. Routing deep-link: `technical.md §7` vs impl

- **Qué:** `technical.md §7` define `/haze/[id]` como ruta de edición de haze existente. La impl usa `/haze?haze=id` (query param). `functional.md §4.4` no especifica forma de URL.
- **Riesgo:** la spec técnica define una ruta que no existe.

### H7. `analysis.md` sin estado final

- **Qué:** sigue marcado "borrador de sesión (no es un doc canónico)" y su tabla de unidades H1–H4 no lleva estado. Las unidades están cerradas.
- **Riesgo:** bajo. Es un doc de sesión que quedó en el repo sin cerrar.

## Decisión requerida (única)

- **H6:** (a) actualizar `technical.md §7` a `/haze?haze=id` (la impl es lo correcto), o (b) cambiar la impl a `/haze/[id]`. **Default:** (a) — el query param es suficiente para el MVP y la impl/tests ya lo usan; además evita el conflicto de ruta con `/haze/overview`.

## Plan de cierre (unidades)

| # | Unidad | Archivos |
|---|---|---|
| 1 | H2: añadir "Decisión final" a A3 (❌ default: opción a — se borra; ver `functional.md §2.2`) | `docs/haze/corner-cases.md` |
| 2 | H3+H4: `functional.md §3.5` — quitar "query vacío" (G1❌), añadir G2 (Enter sin exact match → crea el tag) | `docs/haze/functional.md` |
| 3 | H5: `technical.md §3` — nota de filtrado de `tagIds` (G4) | `docs/haze/technical.md` |
| 4 | H6: alinear routing según decisión (default: doc a la impl) | `docs/haze/technical.md` |
| 5 | H1: `docs/PLAN.md` — corregir referencia `haze-gaps-2.md` (→ bloque de unidades de `gaps.md`, no una spec) | `docs/PLAN.md` |
| 6 | H7: `analysis.md` — marcar doc de sesión cerrado con estado final de H1–H4 | `docs/haze/analysis.md` |
| 7 | Verificación: re-lectura de la cadena sin divergencias; re-ejecutar `27-haze-view` (no se esperan cambios de código; si la decisión H6 = (b), re-ejecutar sí) | — |

> **Nota:** el fix de la *causa* de H1/H2 (por qué se generaron estas lagunas) no es de Haze: ver `docs/product/spec-transposition-flaw-analysis.md`.
