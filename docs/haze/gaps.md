# Haze — Gaps de implementación

**Estado:** segunda revisión cerrada 2026-11-12 · primera fase cerrada 2026-11-11
**Fuente:** revisión de la implementación de `feat/haze` contra `docs/haze/spec/haze-view.md` (canónica), `docs/haze/functional.md`, `docs/haze/technical.md` y `docs/haze/corner-cases.md`. D1–D7 cerrados en la primera fase. **G1–G6** son divergencias nuevas encontradas en la segunda revisión, resueltas en la fase 2.
**Resultado fase 1:** D1✅, D2✅, D3✅, D4✅, D5❌ (batch ground → Overview, no haze nuevo; la spec R16/T18 se actualiza), D6✅, D7✅. Ninguno 🔁.
**Resultado fase 2:** G1❌ (mantener actual), G2✅, G3✅, G4✅, G5✅ (doc aclarada), G6✅ (doc aclarada). Ninguno 🔁.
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

- **Fuzzy server-side en `GET /api/hazes`:** se aplica _in-memory_ sobre el resultado SQL (Fuse sobre `contentMdx`). Con el volumen single-user (< 1000 hazes, D3 de corner-cases) es aceptable. **(Actualizado por G6: la doc debe explicitar que el fuzzy del filtro de texto vive en el API, no en el cliente.)**
- **`POST /api/hazes` no valida `tagIds` contra la BD:** un id inexistente genera un FK error → 500. La doc no lo especifica; tolerable (la UI solo envía ids existentes). **(Actualizado por G4: se eleva a divergencia con default de filtrar ids no-existentes.)**
- **Persistencia de filtros en `sessionStorage`:** R22 exige conservar scroll/filtros al volver de Capture; X19 prohíbe persistir _entre sesiones_. `sessionStorage` cumple ambos. **(Actualizado por G5: la doc está contradictoria — X19 dice "no persistencia" pero R22 requiere conservación al volver; se aclara.)**
- **`DocumentTag` sin índice `@@index([tagId])`:** sí existe (`prisma/schema.prisma`), verificado.
- **El icono ◐ del header de Capture:** `page.tsx` lo usa como botón que lleva a Overview, no a Ground. R28 pide que el icono en el header de Haze lleve a _la otra vista_; en Capture la otra vista de Haze es Overview, y Ground se alcanza desde el picker. Coherente.

---

## Fase 2 — Segunda revisión (2026-11-12, cerrada)

> **Nota de contexto:** `corner-cases.md` menciona un sub-punto F2 sobre la persistencia de filtros de Overview, pero no existe en el doc (probablemente se eliminó durante H1). La contradicción entre X19 y R22 se registra aquí como G5.

### G1. `TagPicker` no muestra "Create 'X' tag" con query vacío (🅔)

- **Pregunta:** ¿debe aparecer la opción "Create 'X' tag" cuando el usuario abre el picker sin escribir nada?
- **Código:** `src/app/haze/TagPicker.tsx:57-62` → cuando `query.trim() === ""` se devuelve `{ results: tags, canCreate: false }` — la opción Create no aparece. Solo aparece cuando el usuario escribe algo y no hay exact match.
- **Doc:** R7: "El tag picker realiza fuzzy search de todos los tags de la DB (umbral 0.6). Lista de 4 items visibles, scrollable." R8: "Sin resultados → 'Create' preseleccionada." La doc no especifica explícitamente el caso de query vacío, pero "sin resultados" podría interpretarse como "el query no produce matches" (incluido el caso de query vacío = "no hay query = no hay matches").
- **Riesgo si se ignora:** el usuario no puede crear un tag nuevo sin antes escribir una búsqueda. Esto es un fricción extra que no está en el brainstorm ("click en el botón hará que se abra un input… se mostrarán los resultados… Si no hay resultados, aparecerá preseleccionada la opción de crear ese nuevo tag").
- **Default propuesto:** con query vacío, mostrar "Create new tag…" como primer item (no preseleccionado). Al escribir, el comportamiento actual se mantiene (Create al final, salvo exact match). Si el usuario abre el picker, ve "Create new tag…" y click, se abre un sub-input para escribir el nombre.
- **Alternativa más simple:** mantener el comportamiento actual (Create solo con query escrito). El brainstorm no exige Create con query vacío; R8 dice "sin resultados" que es más bien "sin matches".
- **Coste del fix:** ~15 líneas (manejar el caso query vacío + sub-input para nombre), o 0 líneas (mantener actual).
- **Decision:** ❌ (mantener actual). No, el usuario debe introducir algún texto para que se vaya "rellenando" esa opción de create. No aparece create sin texto. El campo de búsqueda es a la vez el input de ese posible create. Sin cambio de código.

### G2. `TagPicker`: `Enter` con resultados no-preseleccionados no crea el tag (🅔)

- **Pregunta:** ¿qué hace `Enter` cuando hay resultados fuzzy pero el usuario no ha navegado hasta "Create 'X' tag"?
- **Código:** `src/app/haze/TagPicker.tsx:120-132` → `Enter` actúa sobre `visible[highlightIdx]`, que empieza en 0. Si hay resultados, el primer item es un tag existente (o exact match), no "Create". El usuario debe navegar con `ArrowDown` hasta la última fila para crear.
- **Doc:** B4 (corner-cases): "¿Qué pasa con `Enter` si **no** hay resultados? Default: se crea el tag X." Esto cubre el caso "sin resultados". Para "con resultados", la doc no lo especifica explícitamente, pero el brainstorm dice "Si no existe tal y como está escrito, aparecerá la opción 'Create 'blabalba' tag'. Esta opción no será la preseleccionada. Siempre se tendrá preseleccionada la opción que más se parezca a lo que ha introducido el usuario."
- **Riesgo si se ignora:** el usuario que escribe "foo" y pulsa `Enter` (esperando crear "foo") selecciona el primer resultado fuzzy en su lugar. No es un bug crítico (puede clickar "Create" directamente), pero contradice el flujo keyboard-first del brainstorm.
- **Default propuesto:** si el query no tiene exact match y `Enter` se pulsa, se crea el tag con el nombre del query (no se selecciona el primer resultado). Si hay exact match, `Enter` selecciona ese. Esto es consistente con B4 y con el brainstorm.
- **Alternativa:** mantener el comportamiento actual (Enter selecciona el item resaltado; el usuario debe navegar hasta Create). Más simple pero menos keyboard-friendly.
- **Coste del fix:** ~5 líneas (en `onKeyDown`, si `!hasExact` → `createTag(query)`).
- **Decision:** ✅ Aceptado el default. `Enter` sin exact match crea el tag del query; con exact match lo selecciona. Implementado en `TagPicker.tsx` `onKeyDown` (~5 líneas).

### G3. `TagPicker`: la creación de tags no pasa por `POST /api/tags` de forma observable (🅔)

- **Pregunta:** ¿la creación de un tag nuevo desde el picker es observable en E2E vía `POST /api/tags`?
- **Código:** `src/app/haze/TagPicker.tsx:93-100` → `createTag()` llama a `api.createTag(name)` (que sí hace `POST /api/tags`) y luego `onTagsChange` (que hace `PATCH /api/hazes/:id` con los nuevos `tagIds`). La creación _sí_ pasa por el endpoint.
- **Doc:** T5 (spec): "Click en 'Create 'foo' tag' → el tag 'foo' se crea en la DB (`POST /api/tags`) y se asocia al haze." La spec exige que la creación sea observable vía el endpoint.
- **Riesgo si se ignora:** no hay — el endpoint sí se llama. La divergencia es que el test T5 no verifica la llamada a `POST /api/tags` directamente (verifica el resultado final: el tag aparece en `GET /api/tags`).
- **Default propuesto:** mantener el comportamiento actual (el endpoint se llama). Opcionalmente, añadir una aserción en T5 para interceptar la llamada `POST /api/tags`.
- **Coste del fix:** 0 líneas (código) + ~3 líneas (test T5 con `page.expectRequest`).
- **Decision:** ✅ Aceptado el default. Se añade aserción `page.waitForRequest(/\/api\/tags$/)` en T5. Código sin cambios (el endpoint ya se llamaba).

### G4. `POST /api/hazes` no valida `tagIds` contra la BD (🅔)

- **Pregunta:** ¿qué pasa si `POST /api/hazes` o `PATCH /api/hazes/:id` recibe un `tagId` que no existe?
- **Código:** `src/app/api/hazes/route.ts:95-97` (POST) y `src/app/api/hazes/[id]/route.ts:50-53` (PATCH) → no validan los `tagIds` contra `Tag` antes de hacer `create`/`createMany`. Un id inexistente → FK violation → 500.
- **Doc:** no especificada. La nota de `gaps.md` (fase 1) dice "tolerable (la UI solo envía ids existentes)". Con G1/G2, el picker puede crear tags nuevos, así que la UI siempre envía ids válidos. Pero el endpoint está expuesto.
- **Riesgo si se ignora:** una entrada maliciosa o un bug en la UI → 500 con stack trace. No es MVP-critical para single-user, pero es un endpoint que no debería devolver 500 por input válido-en-forma-incorrecto-en-contenido.
- **Default propuesto:** filtrar `tagIds` contra `Tag` antes de crear (solo se crean relaciones para ids que existen). Devolver `201`/`200` con los tags realmente asociados. Si el caller envía un id inexistente, se ignora silenciosamente (no error).
- **Alternativa:** devolver `400` con `{ error: "tagId X not found" }` para que el cliente sepa que algo falla.
- **Coste del fix:** ~5 líneas (un `prisma.tag.findMany({ where: { id: { in: tagIds } } })` + filter).
- **Decision:** ✅ Aceptado el default. Se filtra `tagIds` contra `Tag` antes de `create`/`createMany` en `POST /api/hazes` y `PATCH /api/hazes/:id`; los ids inexistentes se ignoran silenciosamente.

### G5. Contradicción X19 vs R22: persistencia de filtros (🅔)

- **Pregunta:** ¿los filtros de Overview persisten entre sesiones o no?
- **Código:** `src/app/haze/overview/page.tsx:18-19,33-41,55-58` → filtros y selección se persisten en `sessionStorage` (`haze.overview.filters`, `haze.overview.selection`). `sessionStorage` se limpia al cerrar la pestaña, así que _no_ persiste entre sesiones en el sentido estricto.
- **Doc:** X19: "No hay persistencia de filtros entre sesiones." R22: "Al volver a Overview desde Capture, se conservan scroll y filtros." C6 (corner-cases): "la selección persiste al cambiar filtros" (no dice nada sobre sesiones).
- **Riesgo si se ignora:** la doc es contradictoria. X19 dice "no hay persistencia entre sesiones" y R22 dice "se conservan scroll y filtros" al volver. La impl. usa `sessionStorage` que cumple ambos (persiste mientras la pestaña está abierta, se limpia al cerrarla). Pero la doc no aclara que "entre sesiones" = "cerrar y reabrir la pestaña".
- **Default propuesto:** aclarar X19 como: "No hay persistencia de filtros _después de cerrar la pestaña_ (no hay `localStorage`). La conservación al volver de Capture (R22) se hace vía `sessionStorage` que se limpia al cerrar la pestaña." No hay cambio de código.
- **Alternativa:** si el usuario quiere que los filtros persistan después de cerrar la pestaña, cambiar a `localStorage`. Pero C6/X19 lo excluyen explícitamente.
- **Coste del fix:** ~2 líneas en X19 de la spec + 1 línea en `functional.md §4.3`.
- **Decision:** ✅ Aceptado el default (es decir, los filtros no persisten tras cerrar la pestaña; la impl. ya lo cumple con `sessionStorage`). Se aclara X19 de la spec y `functional.md §4.3`.

### G6. Fuzzy del filtro de texto: server-side vs client-side (🅔)

- **Pregunta:** ¿dónde se aplica el fuzzy del filtro de texto de Overview: en el cliente o en el servidor?
- **Código:** `src/app/haze/overview/page.tsx:63` → `params.q = filters.q.trim()` se envía al endpoint `GET /api/hazes?q=...`. `src/app/api/hazes/route.ts:70-73` → `new Fuse(rows, { keys: ["contentMdx"], threshold: 0.6 })` aplica el fuzzy in-memory sobre el resultado SQL.
- **Doc:** `technical.md §5`: "Filtro de texto (Overview) | `Haze.contentMdx` | Búsqueda directa (no dropdown). Umbral 0.6. Solo contenido, no tags." No especifica si es client-side o server-side. La nota de `gaps.md` (fase 1) dice "se aplica in-memory sobre el resultado SQL (Fuse sobre `contentMdx`). Con el volumen single-user es aceptable."
- **Riesgo si se ignora:** la doc no aclara dónde vive el fuzzy. Si mañana se añade paginación, el fuzzy server-side sobre el resultado SQL (sin paginación) no funciona — habría que filtrar antes de paginar. Con el volumen single-user (< 1000 hazes) no es un problema hoy, pero la doc debería explicitar la decisión.
- **Default propuesto:** mantener server-side (la impl. actual). Documentar en `technical.md §3` (`GET /api/hazes`): "el parámetro `q` aplica Fuse in-memory sobre `contentMdx` (umbral 0.6) después de la consulta SQL. Con el volumen single-user (< 1000 hazes) es aceptable; si se añade paginación, el fuzzy debe moverse a la capa de query."
- **Alternativa:** mover el fuzzy al cliente (el endpoint devuelve todos los hazes, el cliente aplica Fuse). Más coherente con TagPicker/ProjectPicker (que aplican Fuse en el cliente) pero duplica la lógica y no escala si el endpoint se pagina.
- **Coste del fix:** ~2 líneas en `technical.md` (nota en el endpoint `GET /api/hazes`).
- **Decision:** ✅ Se documenta en `technical.md §3` (`GET /api/hazes`) que `q` aplica Fuse in-memory sobre `contentMdx` (umbral 0.6) después de la consulta SQL; aceptable para el volumen single-user, y con la nota de migrar el fuzzy a la capa de query si se añade paginación.

---

## Resumen de dependencias

### Fase 1 (cerrada 2026-11-11)

- **D1, D2, D3, D5, D6** son fixes independientes y baratos.
- **D4** requiere un refactor de `ProjectPicker` y toca `BatchBar`; es el único de impacto medio.
- **D7** es una nota de doc.
- D2 y D4 requieren re-verificar T14 y T18 (o añadir aserciones nuevas).
- **D5** es solo doc (cambio de R16/T18) — no hay cambio de código.

### Fase 2 (cerrada 2026-11-12)

- **G1** es el más controvertido: ¿Create con query vacío? Afecta la UX del picker. Si se acepta, requiere un sub-input para el nombre (~15 líneas).
- **G2** es barato (~5 líneas) y mejora el flujo keyboard-first. Independiente de G1.
- **G3** es solo test (~3 líneas) — no hay cambio de código.
- **G4** es barato (~5 líneas) y mejora la robustez del endpoint. Independiente.
- **G5** es solo doc (~3 líneas) — no hay cambio de código.
- **G6** es solo doc (~2 líneas) — no hay cambio de código.
- G1 y G2 son los únicos que tocan código de UI. G4 toca código de API. G3, G5, G6 son doc/test.

## Proceso

1. ✅ El usuario revisó cada punto D1–D7 y marcó ✅/❌/🔁 (2026-11-11).
2. Los puntos ✅ + ❌ se implementan (unidades U1–U7 en `docs/PLAN.md`).
3. Ninguno 🔁 — no hay backlog nuevo.
4. ✅ La fase 1 se cerró en el header (2026-11-11).
5. ✅ Segunda revisión (2026-11-12): G1–G6 decididos (G1❌, G2✅, G3✅, G4✅, G5✅, G6✅) y cerrados el mismo día. Doc marcada como cerrada.
