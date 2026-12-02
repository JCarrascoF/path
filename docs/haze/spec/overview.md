---
status: done
owner: TBD
---

# Haze — Spec de Overview (overview)

> **Capacidad:** ver y operar la lista de hazes: grid, filtros, selección,
> acciones por card y barra de batch (tags, merge, ground batch).
> La captura y su overlay están en [`capture.md`](capture.md).

Convenciones: `R#` = requisito, `X#` = no-requisito (out of scope), `T#` = test de aceptación (E2E Playwright, 1:1 con `tests/e2e/31-haze-overview.spec.ts`).

**E2E:** [`tests/e2e/31-haze-overview.spec.ts`](../../../tests/e2e/31-haze-overview.spec.ts) — un archivo por spec; cada `T#` de abajo es un `test()` de ese archivo.

## §1 Masonry y acciones por card

- **R1:** Layout *masonry* responsive (1 columna móvil, 2 tablet, 3–4 desktop) donde cada card adopta la altura natural de su contenido (sin `min-height` fijo uniforme). Orden: `createdAt` descendente.
- **R2:** En cada card: click fuera del checkbox y botones de acción abre Capture con ese haze cargado; el checkbox hace toggle de selección sin propagar el click; las acciones de card (**Ground**, **Fullscreen** y **Borrar**) permanecen ocultas en reposo en desktop y se revelan al hacer *hover* o recibir foco por teclado (**Ground** como pill/icono sutil, sin botón primario sólido fijo). En viewports táctiles aplica menú `···` o el patrón de primer tap de [`mobile-usability.md`](../../product/spec/mobile-usability.md) R11. Fullscreen alterna el ring visual y el botón pasa a ✕; Ground ejecuta el ground individual de `capture.md` §4 (el haze se borra, se crea el doc y la UI **permanece** en Overview, con el fullscreen reseteado).
- **R11:** Cada `HazeCard` destaca visualmente la primera línea no vacía como título; el cuerpo muestra texto limpio sin sintaxis cruda Markdown (`#`, `**`, `[]`, etc.), y las notas cortas (1–2 líneas sin imagen) usan tipografía ligeramente más grande y aireada. Si existe `previewImageUrl`, la imagen se renderiza a sangre en la parte superior de la card sin borde duro. Muestra la fecha de creación en formato relativo (con la fecha exacta en tooltip `title`), y el pie de card (tags, contador de adjuntos y fecha) se integra sin línea divisoria (`border-t`). Borrar pide confirmación y elimina vía `DELETE /api/hazes/:id`.
- **R12:** El checkbox de selección de `HazeCard` permanece oculto en reposo (`opacity-0`) y se muestra únicamente al hacer *hover* sobre la card, al recibir foco por teclado, o cuando ya existe al menos un haze seleccionado (`selected.length > 0`).

- **X1:** No hay paginación.
- **X2:** No hay reordenar hazes en Overview.
- **X3:** No hay drag & drop entre hazes.

Tests:

- **T1** (overview-grid): con 5 hazes de distinta longitud, `/haze` muestra 5 cards en layout masonry con alturas naturales distintas; la primera es la más reciente por `createdAt`.
- **T6** (card-fullscreen-and-ground): en hover sobre una card se revelan las acciones; fullscreen → ring y botón ✕; "Ground" → picker → confirmar → el haze se borra, aparece el doc y la UI sigue en Overview con el fullscreen reseteado.

## §2 Filtros

- **R3:** Barra de filtros (`FiltersBar`) estilizada con pills ligeras/flotantes bajo la topbar; incluye filtro de texto libre por contenido.
- **R4:** Filtro de tags **tri-state**: `selected` = AND (el haze debe tener **todas** las tags seleccionadas); `excluded` = NOT-any (el haze no debe tener **ninguna** de las excluidas). Un tag puede estar en uno de los tres estados.
- **R5:** Filtros de fecha mutuamente excluyentes: "Last 24h", "Last 7 days" (ventana de 7×24 h desde ahora) y rango manual desde/hasta.

- **X4:** No hay búsqueda semántica.
- **X5:** No hay persistencia de filtros entre sesiones (sí dentro de la sesión, vía `sessionStorage`, para conservarlos al volver de Capture).

Tests:

- **T2** (overview-filter-text): hazes "hola mundo" y "foo bar" → filtrar "hola" → solo aparece "hola mundo".
- **T3** (overview-filter-tags-tri-state): `selected` "a" → ambos hazes; `selected` "a"+"b" → solo `["a","b"]` (AND); `excluded` "a" → ninguno; `excluded` "d" (inexistente) → ambos.
- **T5** (overview-filter-date-last7d): un haze de ahora y otro de hace 8 días → "Last 7 days" muestra solo el reciente.

## §3 Selección y barra de batch

- **R6:** La selección persiste al cambiar de filtro. El botón "clear selection" de la barra la vacía.
- **R7:** Al volver de Capture, Overview conserva scroll y filtros (se guardan en `sessionStorage`).
- **R8:** La barra de batch aparece bajo la topbar al seleccionar hazes. Muestra los tags OR de la selección y un botón "tags" que abre el picker tri-state de R4 (sin crear tags) y aplica la selección a los filtros. El botón "Ground" aplica el ground de `capture.md` §4 a todos los hazes seleccionados con un solo proyecto; al terminar, la UI permanece en Overview y la selección se limpia.
- **R9:** El botón "Merge" convierte los hazes seleccionados en uno: contenido unido en el orden de selección con separador `\n---\n`; hereda `createdAt` del más antiguo, `updatedAt` = ahora y los tags = unión sin duplicados; los originales se borran. Está deshabilitado si la selección es menor que 2.
- **R10:** El botón de nuevo haze (`aria-label="Nuevo haze"`, `variant="primary"`, con icono `+` y etiqueta visible en desktop) está en el header de Overview (`/haze`), habilitado; al pulsarlo navega a `/haze/capture` (haze nuevo) y el editor queda focalizado.

- **X6:** No hay shift-click para seleccionar rangos.
- **X7:** No hay undo de merge ni de batch ground.
- **X8:** No hay multi-proyecto en batch ground ni límite de N hazes por merge.

Tests:

- **T4** (overview-selection-persist): seleccionar 2 por checkbox → filtrar por texto → siguen marcados; "clear selection" los deselecciona.
- **T7** (batchbar-tags-button): seleccionar 2 hazes → barra visible → "tags" abre el picker tri-state → elegir un tag aplica el filtro.
- **T8** (merge): 2 hazes ("hola", "mundo") → "Merge" → un haze con `contentMdx = "hola\n---\nmundo"`, `createdAt` del más antiguo, `updatedAt` = ahora, tags unidos; los originales se borran.
- **T9** (merge-disabled): con 1 seleccionado, "Merge" tiene `disabled`.
- **T10** (ground-batch): 3 hazes con tags `["a","b","a"]` → "Ground" en la barra → proyecto → los 3 hazes se borran, aparecen 3 docs con los tags heredados y la UI permanece en Overview con la selección limpia.
- **T11** (overview-plus-button-opens-new-haze): en `/haze` el botón de nuevo haze está visible y habilitado → click → URL `/haze/capture` y editor focalizado.
- **T12** (overview-card-title-relative-date-and-delete): una card con varias líneas destaca la primera línea, muestra fecha relativa con tooltip exacto, y al pulsar borrar en hover + confirmar desaparece de Overview y de `GET /api/hazes`.
- **T13** (overview-checkbox-hover-and-selection): sin selección activa, el checkbox de `HazeCard` tiene `opacity: 0` en reposo, pasa a `opacity: 1` al hacer hover sobre la card y, tras marcar una card, los checkboxes de las demás cards permanecen visibles (`opacity: 1`) sin hover.

## Reglas de integración

- **I1:** Componentes en `src/app/haze/overview/` (`OverviewView`, `FiltersBar`, `BatchBar`) y `src/app/haze/HazeCard.tsx`. `OverviewView` se monta una vez en `src/app/haze/layout.tsx`, compartido por `/haze` (Overview) y `/haze/capture` (bajo el overlay).
- **I2:** Estado de Overview (`filters`, `selected`, `fullscreenCardId`, `groundTarget`) es local al componente y se persiste en `sessionStorage` (`haze.overview.*`) para sobrevivir a montar/desmontar bajo el overlay.
- **I3:** Los endpoints de filtrado/merge/batch son los de `capture.md` I3 (`/api/hazes/*`); el ground batch reutiliza `POST /api/hazes/ground-batch`.
- **I4:** Helpers E2E compartidos con `capture.md` (`tests/helpers/haze.ts`).
