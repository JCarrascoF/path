# Haze — Corner-cases pendientes de definir

**Estado:** canónico (H1 cerrado 2026-11-14) — cada punto lleva su línea de "Decisión final" con la decisión efectiva; si difiere del default, cita el doc de destino que la codifica (R1, `docs/definition-flow.md`).
**Fuente:** `docs/haze/brainstorm.md` + `docs/haze/analysis.md`
**Objetivo:** listar cada corner-case / decisión abierta del brainstorm, agrupado por área, con un default propuesto para facilitar la revisión. Al cerrar H1, cada punto queda marcado ✅ (aceptado el default), ❌ (decisión alternativa) o 🔁 (abrir subpunto).

> **Cómo usar este doc:** cada punto tiene (a) la pregunta, (b) el default propuesto, (c) un tag 🅣 / 🅟 / 🅥 indicando si la decisión es técnico-dominada, producto-dominada o ambas. Al terminar H1, cada punto debe tener una ✅/❌/🔁 y una línea de "decisión tomada".

---

## A. Modelo de datos y estado del haze

### A1. Qué es un haze (🅥)
- **Pregunta:** ¿Un haze es solo `content + tags`? ¿Tiene título? ¿Tiene algún otro campo (e.g. `createdAt`, `updatedAt`, `source`)?
- **Default propuesto:** `id`, `content` (MD plano, no MDX para simplificar — ver A9), `tags` (relación M:N), `createdAt`, `updatedAt`. Sin título (el brainstorm no lo menciona y la captura debe ser mínima).
- **Decisión final:** default aceptado (implementado en `technical.md §2`; campo `contentMdx` MDX por B1; sin título).
- **Riesgo si se posterga:** afecta el schema, la API y la UI de Overview.

### A2. "Draft" vs. haze persistente (🅔)
- **Pregunta:** ¿Cuándo se crea el haze en la DB? (a) al abrir la app, (b) al escribir el primer carácter, (c) al primer tag / al grounding, (d) autosave con debounce.
- **Default propuesto:** (b) al escribir el primer carácter, con autosave. Haze vacío = no existe en la DB. Al cerrar la pestaña sin escribir, no se crea nada.
- **Decisión final:** default aceptado (creación al primer Save — `POST /api/hazes`; autosave con debounce (1s); spec R3).
- **Riesgo si se posterga:** afecta el flujo de "al abrir la app" (ver B4) y la limpieza de datos.

### A3. Vida tras el grounding (🅔)
- **Pregunta:** ¿Qué pasa con el haze tras "Add to Ground project"?
  - (a) Se borra.
  - (b) Se marca `groundedAt` + `groundedDocId` y se oculta de Overview (pero sigue existiendo para histórico).
  - (c) Se marca y sigue visible con un indicador visual.
- **Default propuesto:** (b) — marca `groundedAt` + `groundedDocId`, se oculta de Overview por defecto, pero se puede "mostrar grounded" con un filtro. No se borra. Re-groundeable (seleccionar otro proyecto → nuevo doc, el haze pasa a tener `groundedDocId` nuevo y `groundedAt` actualizada).
- **Riesgo si se posterga:** bloquea el batch-ground (A4) y la UI de Overview.
- **Decisión final (usuario, 2026-11-14):** (a) borrado — el haze se **borra** al groundear, en la misma transacción que se crea el doc de Ground. No hay `groundedAt`/`groundedDocId`, no hay histórico, no hay re-grounding. El registro "lo que fue grounded" no aporta nada: si está en Ground, se puede mover dentro de Ground. Ver `functional.md §2.2`, `technical.md §2` y spec X11–X13.

### A4. Batch Ground: proyecto único o individual (🅔)
- **Pregunta:** El botón Ground en la barra de batch — ¿selecciona **un** proyecto para todos los hazes, o **uno por** haze?
- **Default propuesto:** un solo fuzzy de proyecto para todos (consistencia con el botón individual, que solo permite 1 proyecto). Si el usuario quiere agrupar en proyectos distintos, lo hace en N pasadas.
- **Decisión final:** default aceptado (un solo proyecto para todos; `POST /api/hazes/ground-batch`; spec R25/R16).
- **Riesgo si se posterga:** afecta el endpoint de batch-ground.

### A5. Merge (🅔)
- **Pregunta:** ¿Orden de concatenación de contenidos? (a) orden de selección, (b) `createdAt` asc, (c) `updatedAt` desc, (d) drag-and-drop explícito.
- **Default propuesto:** (a) orden de selección (el usuario lo controla con el checkbox). El haze resultante hereda `createdAt` del más antiguo y `updatedAt` = ahora. Tags = unión sin dup. Los hazes origen se **borran** (merge = destrucción de los padres, no de los hijos). Límite de N: no hay límite en el MVP (single-user, volumen bajo).
- **Riesgo si se posterga:** bloquea el endpoint de merge y la UI de batch.
- **Sub-pregunta:** ¿Separador horizontal entre contenidos? (El brainstorm propone revisarlo.) **Default:** sí, una línea horizontal `\n---\n` entre cada par de contenidos, para poder identificar de dónde venía cada fragmento.
- **Decisión final:** default aceptado completo — orden de selección, separador `\n---\n`, heredado `createdAt` del más antiguo, tags unión sin dup, hazes origen borrados, sin límite N (`POST /api/hazes/merge`; spec R24/R26).

### A6. Tags global (🅔)
- **Pregunta:** ¿Los tags son una colección global de la app, o solo de Haze?
- **Default propuesto:** global. Si mañana Ground quiere tags, los reutiliza. Modelo: `Tag { id, name }`, `HazeTag { hazeId, tagId }`. `name` es único (case-insensitive).
- **Sub-pregunta 1:** ¿Eliminar un tag de un haze borra el tag de la DB? **Default:** no — solo se elimina la relación `HazeTag`.
- **Sub-pregunta 2:** ¿Renombrar tags? **Default:** out of scope para el MVP (candidate X#). El nombre se fija al crearlo.
- **Sub-pregunta 3:** ¿Eliminar un tag de la DB? **Default:** out of scope para el MVP (no hay UI para ello; solo se eliminan relaciones).
- **Decisión final:** default aceptado — `Tag` global, unicidad case-insensitive por índice `tag_name_lower` (H9), sin rename ni borrado de tag (out of scope); `PATCH /api/hazes/:id` solo elimina relaciones.

### A7. Proyecto creado al vuelo al groundear (🅔)
- **Pregunta:** Al groundear un haze seleccionando "Create 'X' project", ¿qué se crea exactamente?
- **Default propuesto:** 1 llamada → (a) `POST /api/projects` con `name=X` → proyecto nuevo, (b) `POST /api/docs` con `projectId` nuevo + `title=<primer título o "Untitled">` + `contentMdx=<contenido del haze>` + tags → doc. Transacción atomica: si (b) falla, (a) se revierte.
- **Sub-pregunta:** Nomenclatura del doc. **Default:** el primer "h1-like" del contenido (línea que empieza con `# `) o `"Untitled"` si no hay. Simpler: siempre `"Untitled"` para el MVP. **Decidir.**
- **Decisión final:** default aceptado, con título siempre `"Untitled"` — 1 llamada `POST /api/hazes/:id/ground` que crea proyecto (si `projectName`) y doc en la misma transacción (A8 resuelto).

### A8. Título del doc creado al groundear (🅔)
- Mismo sub-punto que A7. Ver A7.
- **Decisión final:** default aceptado — título siempre `"Untitled"` (ver A7).

---

## B. Vista Capture

### B1. Editor WYSIWYG "al mínimo" (🅔)
- **Pregunta:** ¿Qué subset de Markdown permite el editor de Haze? El brainstorm dice "no se permitirá hacer mucho fantasía".
  - (a) Solo texto plano (sin formato).
  - (b) Texto + **negrita** / *cursiva*.
  - (c) Texto + listas (`-`, `1.`).
  - (d) Reutilizar `@mdxeditor/editor` de Ground con plugins recortados (headings, listas, emphasis, `code`).
- **Default propuesto:** (d) — reutilizar `@mdxeditor/editor` con un conjunto de plugins reducido: `headings`, `lists`, `emphasis`, `inline-code`, `link`. Sin `<Task>`, sin tables, sin code blocks. Mismo mecanismo, menos plugins.
- **Decisión final (usuario):** se elige el set **completo** de plugins de `@mdxeditor/editor` (igual que Ground), con la barra de herramientas vacía. La spec R2/X1 y `technical.md §6` reflejan este cambio. No se actualiza más esta entrada.
- **Riesgo si se posterga:** bloquea la UI de Capture.
- **Nota:** si se elige (d), el contenido del haze es MDX (superset de MD) — pero al groundear se pasa `contentMdx` tal cual al doc de Ground, que ya entiende MDX. No hay conversión.

### B2. Haze nuevo al abrir la app (🅔)
- **Pregunta:** ¿Qué haze se muestra al abrir la app?
  - (a) Siempre un haze nuevo (el usuario escribe y se crea al primer carácter, ver A2).
  - (b) El último haze en curso (el más reciente no-grounded).
  - (c) El último haze editado (puede ser grounded, se carga read-only con opción de re-groundear).
- **Default propuesto:** (a) — siempre haze nuevo. Simpler. El usuario encuentra sus antiguos en Overview.
- **Decisión final:** default aceptado (al abrir la app se crea haze nuevo al primer carácter; la landing es `/haze`).
- **Riesgo si se posterga:** afecta el routing y la landing.

### B3. Fullscreen del haze (🅔)
- **Pregunta:** ¿Prefere la preferencia de fullscreen? ¿Aplica a Overview?
- **Default propuesto:** no persiste (es un estado efímero de la sesión). Solo aplica a Capture, no a Overview.
- **Decisión final:** default aceptado (`fullscreen` es `useState` efímero, solo en Capture; spec H8/R19).
- **Riesgo si se posterga:** low — es un detalle de UX.

### B4. Fuzzy de tags (picker) (🅔)
- **Pregunta:** ¿Cómo funciona exactamente el picker de tags?
  - Keystrokes: `Enter` = confirmar selección, `Escape` = cerrar, `arrow up/down` = navegar, `click outside` = confirmar.
  - Umbral de similaridad para "pre-select" (cuánto debe coincidir el input para que un tag aparezca "pre-seleccionado").
  - ¿Qué pasa con `Enter` si hay resultados y la selección está en "Create 'X' tag"? **Default:** se crea el tag X. Si la selección está en un tag existente, se selecciona ese.
  - ¿Qué pasa con `Enter` si **no** hay resultados? **Default:** se crea el tag X.
- **Default propuesto:** usar una lib de fuzzy (p. ej. `fuse.js` o `fzf`-style) con umbral 0.6. La lista muestra 4 items visibles, scrollable. El "Create 'X' tag" **siempre** está en la última posición (no la primera — el brainstorm dice "en primera posición si ya existe un tag tal y como aparece escrito" → en ese caso es exact match, se pone arriba y se pre-selecciona).
- **Decisión final:** default aceptado (Fuse umbral 0.6, 4 items visibles scrollable, exact match arriba preseleccionado, Create al final; `Enter` sin exact match crea el tag — G2).
- **Riesgo si se posterga:** bloquea la UI de tags (Capture + Overview).

### B5. Auto-scroll (🅔)
- **Pregunta:** ¿Cuándo se hace auto-scroll?
- **Default propuesto:** solo si el caret está en el 80% inferior del viewport. Si el usuario está leyendo contenido anterior, no se fuerza scroll.
- **Decisión final:** default aceptado (auto-scroll solo con caret en el 80% inferior; spec R12).
- **Riesgo si se posterga:** low.

### B6. "Add to Ground project" (botón individual) (🅔)
- **Pregunta:** ¿El botón crea el doc de Ground **y** marca el haze como grounded en la misma llamada? ¿Qué pasa si el usuario cancela a mitad?
- **Default propuesto:** 1 llamada `POST /api/hazes/:id/ground` con `{ projectId }` → endpoint hace la transacción: crea el doc, marca el haze, devuelve el `docId`. UI: al confirmar, el haze desaparece de Capture (navega a Overview o crea un haze nuevo — **decidir**: ¿navega a Overview? ¿abre un haze nuevo?). **Default:** abre un haze nuevo (flujo de captura continua).
- **Decisión final:** default aceptado — 1 llamada atómica; tras el ground **individual** se abre un haze nuevo (flujo de captura continua). El ground **batch** regresa a Overview (decisión D5 de `gaps.md`).
- **Riesgo si se posterga:** bloquea el flujo principal Haze→Ground.

---

## C. Vista Overview

### C1. Grid de tamaño uniforme (🅥)
- **Pregunta:** ¿Cuántas columnas? ¿Responsive?
- **Default propuesto:** responsive — 1 col en móvil, 2 en tablet, 3-4 en desktop. Tamaño de card: `min-height: 200px`, el contenido se truncaria con `line-clamp`.
- **Decisión final:** default aceptado (grid `1/2/3/4` responsive, `min-h-[200px]`, `line-clamp`; spec R18).
- **Riesgo si se posterga:** afecta la UI de Overview.

### C2. Filtro de texto (🅥)
- **Pregunta:** ¿Direct search (actualiza la vista en vivo) o dropdown (lista de resultados)?
- **Default propuesto:** direct search si el nº de hazes es < 1000 (single-user, volumen bajo). Si se supera, dropdown. Para el MVP: direct search.
- **Decisión final:** default aceptado (filtro de texto in vivo vía `GET /api/hazes?q=…`, fuzzy server-side sobre `contentMdx` — G6).
- **Riesgo si se posterga:** afecta la UI de filtros.

### C3. Filtro de tags tri-state (🅔)
- **Pregunta:** Rotación de estados: click = selected, click 2 = excluded, click 3 = none. Semántica con **múltiples** tags: ¿AND entre selected? ¿OR dentro del grupo?
- **Default propuesto:** AND entre tags selected (el haze debe tener **todos** los tags selected). OR entre tags excluded (el haze no debe tener **ninguno** de los excluded). Mismo comportamiento que la barra de batch (el brainstorm dice "OR" explícito para batch — **verificar si es el mismo en Overview o difiere**). **Decidir.**
- **Decisión final (usuario, 2026-11-15):** AND entre tags selected; cada tag seleccionado añade una condición AND al filtro. La nota del brainstorm "OR para batch" se refería al **display** de las etiquetas en la barra de batch (muestra todos los tags de los hazes seleccionados), no a la semántica de filtrado de Overview. La impl. ya es así (ver D2 y R20).
- **Riesgo si se posterga:** bloquea el endpoint de filtrado.

### C4. Filtro de fecha (🅔)
- **Pregunta:** ¿Sobre `createdAt` o `updatedAt`?
- **Default propuesto:** `createdAt` (el "cuándo se creó" es más natural para el usuario que "cuándo se modificó" en una app de captura).
- **Sub-pregunta:** ¿Filtros combinables (text AND tags AND date)? **Default:** sí, AND entre los 3 tipos.
- **Decisión final:** default aceptado (filtro sobre `createdAt`; filtros combinables AND; quickfilters mutuamente excluyentes — D7).
- **Riesgo si se posterga:** bloquea el endpoint de filtrado.

### C5. Checkbox + click en card (🅔)
- **Pregunta:** ¿Click en la card abre Capture? ¿Click en el checkbox **no** debe propagar? ¿Shift-click para rango?
- **Default propuesto:** click en la card = abrir Capture. Click en el checkbox = toggle sin propagar. Shift-click = out of scope (candidate X#).
- **Decisión final:** default aceptado (click abre Capture vía `?haze=id`; checkbox no propaga el click; shift-click fuera del scope).
- **Riesgo si se posterga:** afecta la UI de selección.

### C6. Barra de batch (🅔)
- **Pregunta:** ¿Persiste al cambiar filtros? ¿Los hazes seleccionados que se filtran fuera quedan seleccionados? ¿Botón "clear selection"?
- **Default propuesto:** la selección **persiste** al cambiar filtros (el usuario puede filtrar, seleccionar, des-filtrar, y los seleccionados siguen). Botón "clear selection" en la barra.
- **Decisión final:** default aceptado (selección y filtros en `sessionStorage`; botón "clear selection" en la BatchBar; spec R21/R22/T15).
- **Riesgo si se posterga:** afecta la UI de batch.

### C7. Edición desde Overview → Capture (🅔)
- **Pregunta:** Tras guardar un haze editado, ¿vuelve a Overview conservando scroll/filtros?
- **Default propuesto:** sí, vuelve a Overview con los mismos filtros y scroll. Implementación: guardar los filtros en state antes de navegar a Capture.
- **Decisión final:** default aceptado (vuelve a Overview conservando filtros y selección vía `sessionStorage`; spec R22).
- **Riesgo si se posterga:** low.

### C8. Orden de cards en Overview (🅔)
- **Pregunta:** `createdAt` desc / `updatedAt` desc / por tags?
- **Default propuesto:** `createdAt` desc (lo más reciente arriba).
- **Decisión final:** default aceptado (`GET /api/hazes` ordena por `createdAt desc`).
- **Riesgo si se posterga:** low.

---

## D. Cross-cutting

### D1. Tema (🅔)
- **Pregunta:** ¿Haze consume el mechanism de Ground (clase + `usePrefersDark` + localStorage) o hay que generalizar a un shared package?
- **Default propuesto:** Haze consume el mismo mechanism. `usePrefersDark()` + `.dark` en `<html>` ya están en `src/app/providers.tsx`. No hay shared package; es el mismo código. Cuando Summit llegue, se re-escopará la spec `theme-class` a transversal (ver `docs/product/technical.md §3`).
- **Decisión final:** default aceptado (Haze consume `usePrefersDark()` + `.dark` de Ground; re-escopé a transversal pendiente con Summit).
- **Riesgo si se posterga:** bloquea la UI de Haze.

### D2. Routing / landing (🅔)
- **Pregunta:** ¿Dónde vive Haze? (`/haze`? `/`?) ¿Cambia la landing de la app?
- **Default propuesto:** Haze en `/haze`, Ground en `/` (hoy). La landing **cambia** a `/haze` (el brainstorm dice "al abrir la app, esta será la vista que se abra" = Capture). Afecta tests E2E existentes (navegan a `/` para Ground — hay que actualizarlos a `/` → Ground sigue en `/`, pero la landing es `/haze`).
- **Decisión final:** default aceptado (`/haze` = Capture, `/haze/overview`, `/` redirige a `/haze`; spec R1; routing en `docs/product/navigation.md`).
- **Riesgo si se posterga:** bloquea el routing y los tests.

### D3. Performance / límites del MVP (🅔)
- **Pregunta:** ¿Nº de hazes en Overview? ¿Paginación?
- **Default propuesto:** out of scope para el MVP (single-user, volumen bajo). Si se supera 1000 hazes, se añade paginación en una spec posterior.
- **Decisión final:** default aceptado (sin paginación; nota en `technical.md` sobre fuzzy si se añade paginación — G6).
- **Riesgo si se posterga:** low.

### D4. Out of scope explícitos (🅔)
- **Pregunta:** ¿Qué queda fuera del MVP de Haze?
- **Candidatos a X#:**
  - Attachments / links dentro del haze.
  - Sharing / multiusuario.
  - Búsqueda semántica / IA (la vision menciona LLM suggestions — queda fuera).
  - Export de hazes.
  - Reordenar hazes en Overview.
  - Drag-and-drop entre hazes.
  - Multi-proyecto en batch ground (ver A4).
  - Rename de tags (ver A6).
  - "Archivar" como concepto distinto de grounded (ver A3).
  - Shift-click para rango de selección (ver C5).
- **Decisión final:** default aceptado — los candidatos quedaron en X11–X19/X21 de la spec `haze-view.md`, fuera del MVP.
- **Riesgo si se posterga:** la spec no tiene X# y el scope crece.

---

## Resumen de dependencias

- **A1, A2, A3, A6, B1, B4, D1, D2** son **blocking** — sin ellos no se puede escribir `functional.md` ni `technical.md`.
- **A4, A5, C3, C4, B6** son **semi-blocking** — afectan endpoints y UI, pero se pueden postergar a la spec si el default es aceptable.
- **B3, B5, C1, C2, C5, C6, C7, C8, D3, D4** son **low** — detalles de UX que se pueden decidir durante la implementación.

## Proceso

1. **H1 (este doc):** el usuario revisa cada punto y marca ✅/❌/🔁. Se generan las decisiones tomadas.
2. **H2:** `docs/haze/functional.md` con las decisiones de H1.
3. **H3:** `docs/haze/technical.md` con las decisiones técnicas de H1.
4. **H4:** `docs/haze/spec/haze-view.md` con R#/X#/T#, marcar `defined` en `docs/PLAN.md`.
