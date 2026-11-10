# Haze — Gaps de implementación (cerrado)

**Estado:** cerrado — 2026-11-11
**Fuente:** revisión de la implementación de `feat/haze` contra `docs/haze/spec/haze-view.md` (canónica), `docs/haze/functional.md`, `docs/haze/technical.md` y `docs/haze/corner-cases.md`.
**Resultado:** D1✅, D2✅, D3✅, D4✅, D5❌ (batch ground → Overview, no haze nuevo; la spec R16/T18 se actualiza), D6✅, D7✅. Ninguno 🔁.
**Unidades de implementación:** U1–U7 (ver registro en `docs/PLAN.md`).

> **Cómo usar este doc:** cada punto tiene (a) la divergencia, (b) dónde está el código, (c) qué dice la doc, (d) el default propuesto, (e) el coste del fix. Al terminar, cada punto debe tener una ✅/❌/🔁 y una línea de "decisión tomada".

---

## D1. `POST /api/tags` fuerza lowercase (🅔) ✅

- **Pregunta:** ¿se normaliza el nombre del tag a lowercase al crearlo, o se guarda como lo escribió el usuario?
- **Código:** `src/app/api/tags/route.ts:33` → `prisma.tag.create({ data: { name: lower } })`.
- **Doc:** `functional.md §2.1` y `technical.md §2` dicen "match en lowercase; **la UI muestra el nombre original**". Describen la *comparación* case-insensitive, no la normalización del valor almacenado.
- **Riesgo si se ignora:** tags creados por la UI siempre aparecen en minúsculas aunque el usuario escriba "MiTag". La doc deja abierta la interpretación, pero "muestra el nombre original" sugiere guardar el original.
- **Default propuesto:** guardar `validation.name` (el nombre ya validado, con trimming) en vez de `lower`. La unicidad case-insensitive sigue garantizada por el índice `tag_name_lower` + la lookup previa.
- **Coste del fix:** 1 línea.
- **Decision:** ✅ Aceptado el default. Se guarda como lo escribió el usuario, por si quiere "jugar con la capitalización". La comparación case-insensitive se mantiene (agiliza).

## D2. Filtro de tags de Overview: el tri-state actúa como filtro global (🅔) ✅

- **Pregunta:** ¿cada tag tiene su propio estado (selected/excluded/none) independiente, o hay un solo filtro global con dos modos?
- **Código:** `src/app/haze/overview/FiltersBar.tsx:39` `cycleTag`:
  - `none → selected`: añade a `tagsSelected` **y limpia `tagsExcluded: []`**.
  - `selected → excluded`: mueve el id (correcto).
  - `excluded → none`: quita de `tagsExcluded` (correcto).
- **Doc:** C3 y R20 describen un tri-state **por tag**: "AND entre tags selected, OR entre tags excluded". Las transiciones no deberían afectar a los demás tags.
- **Riesgo si se ignora:** al seleccionar un nuevo tag, todas las exclusiones activas se pierden sin que el usuario lo note; la semántica visible (✓/✗ por tag) no coincide con el comportamiento real.
- **Default propuesto:** las 3 transiciones solo tocan el id afectado: `none→selected` añade a `tagsSelected`; `selected→excluded` mueve; `excluded→none` quita. Se añade un test E2E T14 extendido (elegir "a" selected + "b" excluded a la vez).
- **Coste del fix:** ~3 líneas + 1 test.
- **Decision:** ✅ Aceptado el default. Cada tag tiene su estado para el filtro global que se aplica. Inicial: no seleccionado; click 1: and (selected); click 2: exclude. La transición no toca otros tags.

## D3. BatchBar: los OR-tags muestran IDs en vez de nombres (🅔) ✅

- **Pregunta:** ¿cómo se renderizan los tags de la barra de batch?
- **Código:** `src/app/haze/overview/BatchBar.tsx:63` → `{id}`. `orTags` es un array de ids sin resolver.
- **Doc:** R23: "Muestra los tags OR de los hazes seleccionados (4–5 en lista horizontal + botón 'tags')". Implícitamente, nombres legibles.
- **Riesgo si se ignora:** el usuario ve ids `cuid` en lugar de nombres.
- **Default propuesto:** resolver los ids a nombres (los `selectedHazes` ya traen `tags: { id, name }[]`; basta construir un `Map` id→name).
- **Coste del fix:** ~5 líneas.
- **Decision:** ✅ Aceptado el default. Deberían verse los nombres; el usuario no entiende de IDs.

## D4. Batch ground no usa fuzzy search de proyectos (🅔) ✅

- **Pregunta:** ¿el botón Ground de la barra abre el mismo proyecto-picker que el botón individual, o un input plano?
- **Código:** `src/app/haze/overview/BatchBar.tsx` → input de texto `projectQuery` + botón Confirm; el nombre se envía como `projectName`.
- **Doc:** R25: "aplica el ground de §4 a todos los hazes seleccionados con un solo proyecto". §4/R13 define el mecanismo: fuzzy search de proyectos existentes, exact match pre-seleccionado, "Create 'X' project" siempre disponible.
- **Riesgo si se ignora:** el usuario no ve los proyectos existentes al hacer batch ground; debe escribir el nombre exacto (case-insensitive gracias al endpoint) o crear uno nuevo por error.
- **Default propuesto:** extraer el modal de `ProjectPicker` a un componente reutilizable (acepta un callback `onConfirm(projectId | projectName)` en vez de hacer ground él mismo) y usarlo tanto en `page.tsx` (Capture) como en `BatchBar.tsx`.
- **Coste del fix:** refactor de `ProjectPicker.tsx` (~40 líneas) + wiring en `BatchBar`.
- **Decision:** ✅ Aceptado el default. La idea es que tenga el mismo comportamiento pero en la barra.

## D5. Batch ground no abre un haze nuevo tras completar (🅔) ❌

- **Pregunta:** ¿qué pasa en la UI después de un batch ground?
- **Código:** `BatchBar.tsx` `doGround` → solo `onClearSelection()`. El usuario queda en Overview viendo la lista (ahora reducida).
- **Doc:** R16: "Tras el ground, la UI abre un haze nuevo (flujo de captura continua)". T18 lo asierte: "la UI abre un haze nuevo".
- **Nota:** hoy el test T18 **pasa** porque solo verifica vía API que los 3 docs existen y el haze se borró; no verifica la navegación. La aserción de la spec no está cubierta.
- **Default propuesto:** tras `groundHazes` exitoso, `router.push("/haze")`. Ajustar T18 para verificar la navegación.
- **Coste del fix:** 2 líneas + ajuste del test.
- **Decision:** ❌ No se abre un haze nuevo. **Batch ground → volver a Overview** (mantener el `onClearSelection()` actual). Distinción: ground **individual** (T9) sigue abriendo haze nuevo (flujo de captura continua); ground **batch** regresa a Overview. Se actualiza la spec: R16 lo hace explícito y T18 cambia a "la UI permanece en Overview". No hay cambio de código.

## D6. `TagPicker.tsx`: límite de resultados arbitrario (🅔) ✅

- **Pregunta:** ¿cuántos items se renderizan en el dropdown del tag picker?
- **Código:** `TagPicker.tsx:52` → `visible = results.slice(0, MAX_VISIBLE * 4)` = 16 items; `max-h-40` (≈4 visibles) con scroll.
- **Doc:** R7: "Lista de 4 items visibles, scrollable".
- **Riesgo si se ignora:** ninguno funcional; el factor `* 4` es arbitrario y opaco.
- **Default propuesto:** `slice(0, 16)` con un nombre de constante explícito (`MAX_RESULTS = 16`), o `Infinity` (el volume de tags es bajo; Fuse ya limita).
- **Coste del fix:** 1 línea.
- **Decision:** ✅ Aceptado el default. Para MVP se pone `MAX_RESULTS = 16` con nombre explícito.

## D7. Quickfilters de fecha: `last24h` y `last7d` son mutuamente excluyentes (🅔) ✅

- **Pregunta:** ¿pueden estar activos los dos toggles a la vez?
- **Código:** `FiltersBar.tsx` → activar uno desactiva el otro (`last7d: next ? false : filters.last7d`).
- **Doc:** R20/C4: "Quickfilters 'Last 24h' / 'Last 7 days' (toggles) + datepicker de rango. Los toggles se desactivan al elegir rango". No menciona mutual exclusión entre toggles.
- **Riesgo si se ignora:** ninguno real — `last24h ∧ last7d` = `last24h` (redundante). Es una simplificación defensiva.
- **Default propuesto:** mantener la exclusión (comportamiento actual); añadir una nota en `technical.md §3` (`GET /api/hazes`: "los quickfilters son toggles mutuamente excluyentes") para documentar la decisión.
- **Coste del fix:** 1 línea en la doc.
- **Decision:** ✅ Aceptado el default. Los toggles son mutuamente excluyentes y también excluyen el datepicker de rango (comportamiento ya implementado). Se documenta en `technical.md §3`, `functional.md §2` y la spec R20.

---

## Notas (no son divergencias, se listan para el registro)

- **Fuzzy server-side en `GET /api/hazes`:** se aplica _in-memory_ sobre el resultado SQL (Fuse sobre `contentMdx`). Con el volumen single-user (< 1000 hazes, D3 de corner-cases) es aceptable.
- **`POST /api/hazes` no valida `tagIds` contra la BD:** un id inexistente genera un FK error → 500. La doc no lo especifica; tolerable (la UI solo envía ids existentes).
- **Persistencia de filtros en `sessionStorage`:** R22 exige conservar scroll/filtros al volver de Capture; X19 prohíbe persistir _entre sesiones_. `sessionStorage` cumple ambos.
- **`DocumentTag` sin índice `@@index([tagId])`:** sí existe (`prisma/schema.prisma`), verificado.
- **El icono ◐ del header de Capture:** `page.tsx` lo usa como botón que lleva a Overview, no a Ground. R28 pide que el icono en el header de Haze lleve a _la otra vista_; en Capture la otra vista de Haze es Overview, y Ground se alcanza desde el picker. Coherente.

---

## Resumen de dependencias

- **D1, D2, D3, D5, D6** son fixes independientes y baratos.
- **D4** requiere un refactor de `ProjectPicker` y toca `BatchBar`; es el único de impacto medio.
- **D7** es una nota de doc.
- D2 y D4 requieren re-verificar T14 y T18 (o añadir aserciones nuevas).
- **D5** es solo doc (cambio de R16/T18) — no hay cambio de código.

## Proceso

1. ✅ El usuario revisó cada punto y marcó ✅/❌/🔁 (2026-11-11).
2. Los puntos ✅ + ❌ se implementan (unidades U1–U7 en `docs/PLAN.md`).
3. Ninguno 🔁 — no hay backlog nuevo.
4. ✅ Al cerrar, este doc se marcó como cerrado en el header (2026-11-11).
