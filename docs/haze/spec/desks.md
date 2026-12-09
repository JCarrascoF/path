---
status: done
owner: TBD
---

# Haze — Spec de Escritorios (desks)

> **Capacidad:** organizar, navegar y procesar hazes en Overview mediante
> escritorios espaciales sin scroll en desktop (`>= 640px`), combinando
> organización personalizada persistente con repaginación dinámica al filtrar u ordenar.
> Complementa [`overview.md`](overview.md) y [`capture.md`](capture.md).

Convenciones: `R#` = requisito, `X#` = no-requisito (out of scope), `T#` = test de aceptación (E2E Playwright, 1:1 con `tests/e2e/44-haze-desks.spec.ts`).

**E2E:** [`tests/e2e/44-haze-desks.spec.ts`](../../../tests/e2e/44-haze-desks.spec.ts) — un archivo por spec; cada `T#` de abajo es un `test()` de ese archivo.

## §1 Modelo, switcher y vista sin scroll

- **R1:** Los escritorios personalizados se persisten en base de datos (`HazeDesk { id, order, name? }` y `Haze.deskId` con relación a `HazeDesk`). Existe siempre al menos un escritorio (`order: 0`). El nombre (`name`) es opcional y corto; si es `null`, la UI muestra su número de orden (`1`, `2`, `3`…).
- **R2:** En desktop (`>= 640px`), en modo **Personalizado** (sin filtros activos ni ordenación automática seleccionada), Overview muestra un único escritorio activo cada vez sin scroll vertical del lienzo. Un **switcher de escritorios** en la parte superior del lienzo muestra los escritorios existentes (`1`, `2`, `3`… o `name`) y un botón `+` para crear un escritorio vacío al final. Se puede cambiar de escritorio haciendo click en el tab o con las teclas `ArrowLeft`/`ArrowRight` (cuando el foco no está dentro de un input/editor).
- **R3:** En modo personalizado **no hay autorrelleno** al vaciar un escritorio: borrar o groundear hazes de un escritorio deja los huecos libres para preservar la sensación de progreso y cierre. Si un escritorio llega a 0 hazes tras borrar, groundear o mover su último haze —y existe al menos otro escritorio—, ese escritorio vacío se elimina automáticamente y la vista pasa al escritorio adyacente. Un escritorio recién creado con `+` permanece visible mientras esté activo hasta que el usuario salga de él vacío o le añada hazes.

Tests:

- **T1** (desks-switcher-and-no-refill): con 2 escritorios personalizados, borrar o groundear un haze del Escritorio 1 no atrae hazes del Escritorio 2; al vaciar el último haze del Escritorio 1, este desaparece y la vista pasa al Escritorio 2.
- **T2** (desks-create-and-rename): pulsar `+` en el switcher crea un escritorio nuevo al final, permite asignarle un nombre corto opcional y cambiar entre escritorios con click y con `ArrowLeft`/`ArrowRight`.

## §2 Mover hazes y desbordamiento

- **R4:** En modo personalizado (`>= 640px`), el usuario puede mover hazes entre escritorios de dos formas:
  1. **Drag & drop:** arrastrar una `HazeCard` y soltarla sobre el tab de otro escritorio en el switcher la mueve a ese escritorio sin cambiar de vista.
  2. **Acción "Mover a escritorio…":** disponible en la card (hover/foco) y en la barra de batch (para mover toda la selección activa a la vez).
- **R5:** Cuando al mover o crear un haze en un escritorio destino en desktop (`>= 640px`) la nueva card no cabe en el viewport sin provocar scroll vertical, el sistema coloca ese haze en un escritorio nuevo creado al final (o en el siguiente escritorio con hueco).

Tests:

- **T3** (desks-move-card-and-batch): arrastrar una card sobre el tab del Escritorio 2 y usar "Mover a escritorio…" en la barra de batch con 2 cards seleccionadas mueve los hazes al escritorio destino y actualiza los contadores.
- **T4** (desks-overflow-to-new-desk): al llenar un escritorio hasta el límite visible del viewport sin scroll e intentar añadir/mover una card más a ese escritorio, se crea un escritorio nuevo al final y la card aterriza en él.

## §3 Modo Filtrado / Ordenado vs. Modo Personalizado

- **R6:** Al activar cualquier filtro (`texto`, `tags`, `Sin tag`, `fecha`) o seleccionar una ordenación automática (`Más recientes`, `Más antiguas`, `Más largas`, `Más cortas`), esa vista **prima** sobre la organización personalizada: los hazes resultantes se repaginan dinámicamente en escritorios temporales sin scroll según lo que cabe en el viewport.
- **R7:** Mientras está activo un filtro u ordenación automática, la barra muestra un indicador de modo temporal con acción en un clic para volver a **"Mis escritorios"** (limpiando los filtros y volviendo al modo personalizado intacto). En este modo temporal se desactiva el drag & drop sobre tabs, pero la acción **"Mover a escritorio…"** (en card y batch) sigue disponible para asignar hazes a los escritorios personalizados guardados.

Tests:

- **T5** (desks-filtered-mode-override-and-restore): con escritorios personalizados guardados, activar un filtro de tag repagina dinámicamente el resultado en escritorios temporales; pulsar "Mis escritorios" restaura exactamente la distribución personalizada previa.

## §4 Selección cross-desktop, combinar, groundear y aterrizaje de nuevos hazes

- **R8:** La selección por checkbox persiste al cambiar de escritorio (tanto en modo personalizado como en modo filtrado/ordenado). La barra de batch muestra el total de hazes seleccionados e indica cuando hay ítems seleccionados en otros escritorios no visibles en ese momento, manteniendo la acción "clear selection".
- **R9:** Desde el switcher de escritorios (selección múltiple de tabs o menú de escritorio) el usuario puede:
  - **Combinar / Mergear escritorios:** seleccionar 2 o más escritorios y combinarlos en uno (todos sus hazes pasan al escritorio destino y los escritorios origen se eliminan).
  - **Groundear escritorio:** pasar todos los hazes de un escritorio a un proyecto de Ground en una sola transacción (mismo flujo de picker de proyecto que batch ground; al quedar vacío, el escritorio se elimina salvo que sea el único).
  - **Agrupar por tags:** acción explícita (con confirmación si ya hay más de 1 escritorio personalizado) que redistribuye los hazes entre escritorios según su tag principal (y los `Sin tag` al primer escritorio). Esta agrupación nunca se ejecuta de forma automática sobre hazes ya colocados manualmente.
- **R10:** Ubicación de `+ Nuevo haze` creado desde Overview:
  - En **modo personalizado**: aterriza en el escritorio activo en el momento de pulsar `+ Nuevo haze` (o en uno nuevo al final si no cabe sin scroll).
  - En **modo filtrado/ordenado**: aterriza en el escritorio personalizado que contenga **más cards** de las que cumplen el filtro actual (en caso de empate, el primero por orden; si no hay coincidencias o no hay filtro, en el escritorio más afín por tag o el Escritorio 1; si no cabe, en uno nuevo al final).

Tests:

- **T6** (desks-cross-desk-selection): seleccionar 1 haze en el Escritorio 1, cambiar al Escritorio 2 y seleccionar otro; la barra de batch muestra 2 seleccionados (indicando selección fuera del escritorio actual) y permite hacer Merge o Ground batch de ambos.
- **T7** (desks-merge-and-ground-desk): seleccionar 2 escritorios en el switcher y pulsar Combinar los fusiona en uno eliminando el origen; pulsar Groundear escritorio sobre un escritorio crea los docs en Ground y elimina el escritorio vaciado.
- **T8** (desks-new-haze-landing-and-tag-group): crear un haze desde el Escritorio 2 en modo personalizado lo coloca en el Escritorio 2; crear un haze con un filtro de tag activo lo coloca en el escritorio personalizado con más coincidencias de ese filtro; pulsar "Agrupar por tags" organiza por tag principal sin perder hazes.

## §5 Exclusiones

- **X1:** Sin límite numérico fijo configurable por escritorio (la capacidad se rige por lo que cabe en el viewport sin scroll en `>= 640px`).
- **X2:** Sin acción global de "Compactar todos los escritorios" (la consolidación se hace mediante **Combinar** selectivo de escritorios).
- **X3:** Sin escritorios ni switcher en móvil (`< 640px`), que conserva la columna única con scroll.
- **X4:** Sin posicionamiento manual X/Y píxel a píxel dentro de un mismo escritorio (se mantiene **Mezclar** de `overview.md` R1 para la distribución 2D interna).
