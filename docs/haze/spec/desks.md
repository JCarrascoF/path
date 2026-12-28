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

- **R1:** Los escritorios personalizados y la posición espacial de cada haze dentro de su escritorio se persisten en base de datos (`HazeDesk { id, order, name? }`, `Haze.deskId` con relación a `HazeDesk`, y coordenadas normalizadas `Haze { posX?: Float, posY?: Float, posZ: Int }` con `posX, posY ∈ [0..1]`). Existe siempre al menos un escritorio (`order: 0`). El nombre (`name`) es opcional y corto; si es `null`, la UI muestra su número de orden (`1`, `2`, `3`…).
- **R2:** En desktop (`>= 640px`), en modo **Personalizado** (sin filtros activos ni ordenación automática seleccionada), Overview muestra un único escritorio activo cada vez sin scroll vertical del lienzo. Integrado en el centro de la misma barra única superior (`FiltersBar`), el **switcher de escritorios** se presenta como un dock centrado compacto de **miniaturas** (`~96×38 px` en modo personalizado y `~88×36 px` en modo filtrado, con scroll horizontal si desborda), más un botón discreto para **plegar/colapsar** el dock. Cada miniatura muestra un **minimapa proporcional** (`aria-hidden="true"`) fiel a las posiciones reales (`posX`/`posY` persistidas o layout rectangular automático) de las notas del escritorio teñidas con el color de su tag principal (o tono neutro si no tiene), y su nombre/número (`1`, `2`, `3`… o `name`) + contador debajo; al final aparece una miniatura fantasma con `+` para crear un escritorio vacío. Cada miniatura expone `aria-label` descriptivo (`"Escritorio <nombre/n>: <X> hazes[, activo]"`), `aria-current`, y permite cambiar de escritorio con click o con `ArrowLeft`/`ArrowRight` o `Alt+1`/`Alt+2` (cuando el foco no está dentro de un input/editor).
- **R3:** En modo personalizado **no hay autorrelleno** al vaciar un escritorio: borrar o groundear hazes de un escritorio deja los huecos libres para preservar la sensación de progreso y cierre. Si un escritorio llega a 0 hazes tras borrar, groundear o mover su último haze —y existe al menos otro escritorio—, ese escritorio vacío se elimina automáticamente y la vista pasa al escritorio adyacente. Un escritorio recién creado con `+` permanece visible mientras esté activo hasta que el usuario salga de él vacío o le añada hazes.

Tests:

- **T1** (desks-switcher-and-no-refill): con 2 escritorios personalizados, borrar o groundear un haze del Escritorio 1 no atrae hazes del Escritorio 2; al vaciar el último haze del Escritorio 1, este desaparece y la vista pasa al Escritorio 2.
- **T2** (desks-create-and-rename): pulsar `+` en el switcher crea un escritorio nuevo al final, permite asignarle un nombre corto opcional y cambiar entre escritorios con click, `ArrowLeft`/`ArrowRight` y `Alt+1`/`Alt+2`.

## §2 Mover hazes y desbordamiento

- **R4:** En modo personalizado (`>= 640px`), el usuario puede mover hazes entre escritorios de dos formas:
  1. **Drag & drop:** arrastrar una `HazeCard` y soltarla sobre la miniatura de otro escritorio en el switcher la mueve a ese escritorio sin cambiar de vista. Si la tira de miniaturas estaba plegada, se **auto-despliega** automáticamente al iniciar el arrastre.
  2. **Acción "Mover a escritorio…" en `BatchBar`:** disponible en la barra de batch cuando hay selección activa (para mover toda la selección a la vez o por teclado).
- **R5:** Cuando al mover o crear un haze en un escritorio destino en desktop (`>= 640px`) la nueva card no cabe en el viewport sin provocar scroll vertical, el sistema coloca ese haze en un escritorio nuevo creado al final (o en el siguiente escritorio con hueco). Al cambiar de `deskId`, `posX` y `posY` se limpian a `null` para que el haze ocupe un hueco libre en el escritorio destino.
  - **Auto-división por desbordamiento (hazes sin posición manual):** Cuando un escritorio en modo Personalizado (`>= 640px`) contiene hazes sin posición manual (`posX/posY = null`) que exceden la capacidad visible del viewport sin scroll (p. ej. tras la migración inicial, tras **Combinar** escritorios o tras **Reordenar → Todos los escritorios**), el sistema los reparte automáticamente y de forma persistente en `X` escritorios consecutivos para mostrar todas las cards sin scroll ni solapamiento, ordenados por `createdAt` descendente (los más recientes en los primeros escritorios).
  - Los hazes que ya tienen posición manual (`posX/posY != null`) no provocan la creación automática de escritorios persistentes al cambiar el tamaño de la ventana.
  - **Nomenclatura al dividir un escritorio:** si el escritorio origen no tenía nombre (`name: null`, incluidos los `Sin tag`), los nuevos escritorios conservan `name: null` (mostrándose como `1`, `2`, `3`…); si tenía nombre (`<nombre>`), el primero mantiene `<nombre>` y los siguientes reciben `<nombre> (2)`, `<nombre> (3)`…
- **R11:** **Movimiento libre de papeles y aterrizaje inteligente (`>= 640px`, modo personalizado):**
  - Arrastrar una `HazeCard` y soltarla dentro del lienzo del escritorio sigue al cursor 1:1 durante el vuelo (`pointermove`) sin provocar re-layout del resto, y al soltar (`pointerup`) actualiza únicamente esa card (`posX`, `posY` normalizados en `[0..1]` y `posZ` incrementado para quedar al frente) vía `PATCH /api/hazes/:id`, **sin recalcular ni mover ninguna de las demás cards del escritorio**.
  - Al mantener la card quieta ~180 ms encima de otras durante el arrastre (o al soltarla encima), las cards directamente tocadas se apartan suavemente en **1 solo nivel** (sin efecto dominó, y reversible si sigues moviendo la card) hacia el hueco libre cercano para hacerle sitio; si alguna no tiene hueco libre cercano, aplica **Smart Settle** sobre la card soltada con tope de solape **≤ 25%** del área de la menor y desplazamiento mínimo (`≥ 36 px`) para que títulos y cabeceras nunca queden ocultos.
  - Los hazes con `posX/posY = null` se ubican automáticamente por proximidad de tags en huecos libres respetando los que ya tienen posición en ese escritorio. Pulsar **Reordenar → Este escritorio** (`overview.md` R1) limpia `posX/posY = null` en el escritorio activo (o cicla la variación si ninguno tenía posición manual), y **Reordenar → Todos los escritorios** (R9) limpia `posX/posY = null` de todos los hazes al redistribuir.
  - Al borrar o groundear una card, o al mover un haze fuera del escritorio activo (**Mover a escritorio…** o drag & drop sobre una miniatura), el cliente fija previamente las coordenadas del layout automático de las cards restantes sin posición manual (`posX`/`posY` vía `PATCH /api/hazes/:id`), de modo que las notas se mantienen exactamente en su sitio y los huecos liberados no se reocupan al recargar.
  - La transición de posición de las cards (`left`/`top`/`width`) solo se anima durante el arrastre, el aterrizaje tras soltar y la renovación de **Reordenar**; la colocación inicial y el cambio de escritorio son instantáneos. *(Sin T# dedicado: es feedback visual de movimiento; el aterrizaje y la renovación quedan cubiertos indirectamente por T10.)*

Tests:

- **T3** (desks-move-card-and-batch): arrastrar una card sobre el tab del Escritorio 2 y usar "Mover a escritorio…" en la barra de batch con 2 cards seleccionadas mueve los hazes al escritorio destino y actualiza los contadores.
- **T4** (desks-overflow-to-new-desk): al llenar un escritorio hasta el límite visible del viewport sin scroll e intentar añadir/mover una card más a ese escritorio, se crea un escritorio nuevo al final y la card aterriza en él.
- **T10** (desks-paper-drag-and-smart-settle): arrastrar una card a una esquina en modo personalizado persiste su posición (`posX`/`posY`, sobrevive a recarga) sin desplazar las demás cards del escritorio; soltar otra card encima de ella la acomoda al lado sin solaparla (o con solape ≤ 25% si no hay hueco); pulsar **Reordenar** limpia las posiciones manuales restaurando la distribución automática.
- **T11** (desks-auto-split-overflow): con un escritorio que contiene más hazes sin posición manual (`posX/posY = null`) de los que caben en el viewport sin scroll (con o sin tags), al abrir Overview en desktop (`>= 640px`) se crean automáticamente los escritorios necesarios (`1`, `2`, `3`… o `<nombre>`, `<nombre> (2)`…), colocando los hazes más recientes en los primeros escritorios y persistiendo el reparto en base de datos.
- **T12** (desks-freeze-remaining-on-remove): con cards sin posición manual en un escritorio, borrar una card, groundear otra y mover una a otro escritorio no desplaza a las restantes; sus posiciones se conservan tras recargar.

## §3 Modo Filtrado / Ordenado vs. Modo Personalizado

- **R6:** Al activar cualquier filtro (`texto`, `tags`, `Sin tag`, `fecha`) o seleccionar una ordenación automática (`Más recientes`, `Más antiguas`, `Más largas`, `Más cortas`), esa vista **prima** sobre la organización personalizada: los hazes resultantes se repaginan dinámicamente en escritorios temporales sin scroll según lo que cabe en el viewport.
- **R7:** Mientras está activo un filtro u ordenación automática, la barra muestra de forma compacta el paginador de escritorios temporales (`1`, `2`…) y la acción en un clic para volver a **"Mis escritorios"** (limpiando los filtros y volviendo al modo personalizado intacto). Además, cuando hay algún filtro activo, las miniaturas de los escritorios personalizados permanecen visibles atenuadas mostrando iluminadas las notas que coinciden con el filtro y un badge con el recuento de coincidencias por escritorio; hacer clic en una miniatura salta directamente a ese escritorio en modo personalizado (limpiando los filtros). En modo temporal se mantiene habilitado el **drag & drop de una `HazeCard` sobre las miniaturas de escritorios personalizados** para asignarla al escritorio destino sin salir del filtro (junto con la acción **"Mover a escritorio…"** en `BatchBar`), aunque no se persisten posiciones libres (`posX`/`posY`) dentro del lienzo temporal.

Tests:

- **T5** (desks-filtered-mode-override-and-restore): con escritorios personalizados guardados, activar un filtro de tag repagina dinámicamente el resultado en escritorios temporales, atenúa las miniaturas resaltando las coincidencias con su contador, permite arrastrar una card sobre la miniatura de otro escritorio para moverla sin salir del filtro, y permite pulsar "Mis escritorios" (o hacer clic en una miniatura) para restaurar la distribución personalizada.

## §4 Selección cross-desktop, combinar, groundear y aterrizaje de nuevos hazes

- **R8:** La selección por checkbox persiste al cambiar de escritorio (tanto en modo personalizado como en modo filtrado/ordenado). La barra de batch muestra el total de hazes seleccionados e indica cuando hay ítems seleccionados en otros escritorios no visibles en ese momento, manteniendo la acción "clear selection".
- **R9:** Desde el switcher de escritorios (selección múltiple de tabs o menú de escritorio) el usuario puede:
  - **Combinar / Mergear escritorios:** seleccionar 2 o más escritorios y combinarlos en uno (todos sus hazes pasan al escritorio destino y los escritorios origen se eliminan).
  - **Groundear escritorio:** pasar todos los hazes de un escritorio a un proyecto de Ground en una sola transacción (mismo flujo de picker de proyecto que batch ground; al quedar vacío, el escritorio se elimina salvo que sea el único).
  Además, desde la vista general (`FiltersBar`, dentro del control **Reordenar**, ver `overview.md` R1) dispone de:
  - **Reordenar → Todos los escritorios:** acción explícita (con confirmación si ya hay más de 1 escritorio personalizado) que resetea `posX`/`posY`/`posZ` de todos los hazes y los redistribuye entre escritorios sin dejar escritorios sueltos de 1–2 hazes:
    1. Los hazes sin tags se agrupan en escritorio(s) propio(s) `Sin tag`.
    2. Los hazes con tags se agrupan por **proximidad / co-ocurrencia de tags** (`Jaccard >= 0.2`); los grupos con **≥ 3 hazes** forman los escritorios temáticos principales (nombrados con sus 1–2 tags principales).
    3. Los grupos pequeños (**< 3 hazes**) no crean escritorio propio: primero intentan absorberse en el escritorio principal con el que compartan más tags (desempate: el más grande).
    4. Si el **modelo decisor** local de `path_ia` está activo (`decisionConfigured` / `jevConfigured`), los hazes aún sin asignar se evalúan contra los escritorios principales existentes; si alguno supera el umbral de confianza, se absorbe en el escritorio con mayor score. Ante error o timeout del modelo decisor, se continúa con el resultado determinista sin abortar ni perder hazes.
    5. Los hazes con tags que no alcancen ningún escritorio principal se consolidan en un único escritorio **`Varios`** (por lo que ningún tag minoritario genera su propio escritorio de 1–2 hazes).
    6. Si algún escritorio resultante (`Sin tag`, principal o `Varios`) desborda el viewport, se divide en varios escritorios consecutivos según R5.
    Dentro de cada escritorio resultante, las tarjetas se colocan por proximidad espacial de tags. Esta operación nunca se ejecuta de forma automática sobre hazes ya colocados manualmente.
- **R10:** Ubicación de `+ Nuevo haze` creado desde Overview:
  - En **modo personalizado**: aterriza en el escritorio activo en el momento de pulsar `+ Nuevo haze` (o en uno nuevo al final si no cabe sin scroll).
  - En **modo filtrado/ordenado**: aterriza en el escritorio personalizado que contenga **más cards** de las que cumplen el filtro actual (en caso de empate, el primero por orden; si no hay coincidencias o no hay filtro, en el escritorio más afín por tag o el Escritorio 1; si no cabe, en uno nuevo al final).

Tests:

- **T6** (desks-cross-desk-selection): seleccionar 1 haze en el Escritorio 1, cambiar al Escritorio 2 y seleccionar otro; la barra de batch muestra 2 seleccionados (indicando selección fuera del escritorio actual) y permite hacer Merge o Ground batch de ambos.
- **T7** (desks-merge-and-ground-desk): seleccionar 2 escritorios en el switcher y pulsar Combinar los fusiona en uno eliminando el origen; pulsar Groundear escritorio sobre un escritorio crea los docs en Ground y elimina el escritorio vaciado.
- **T8** (desks-new-haze-landing-and-tag-group): crear un haze desde el Escritorio 2 en modo personalizado lo coloca en el Escritorio 2; crear un haze con un filtro de tag activo lo coloca en el escritorio personalizado con más coincidencias de ese filtro; pulsar **Reordenar → Todos los escritorios** en `FiltersBar` organiza por proximidad de tags (nombrando con los 1–2 tags principales los grupos `>= 3`, consolidando minoritarios en `Varios` y separando los `Sin tag` en su propio escritorio) sin perder hazes.
- **T9** (desks-collapse-and-auto-expand-on-drag): plegar la tira de miniaturas la reduce a una línea mínima; al empezar a arrastrar una `HazeCard`, la tira se auto-despliega permitiendo soltar la nota sobre la miniatura destino.
- **T13** (desks-regroup-min-size-and-decision-model): al pulsar **Reordenar → Todos los escritorios** con un grupo principal (`>= 3` hazes) y varios hazes con tags únicos/minoritarios (`1–2` hazes por tag), los tags minoritarios no crean escritorios propios: los que comparten algún tag con un escritorio principal (o son absorbidos por el modelo decisor cuando está activo) se integran en él, y los que siguen sueltos se agrupan en un único escritorio `Varios` (manteniendo `Sin tag` aparte y sin perder hazes); si el modelo decisor falla o no está configurado, la operación completa con el fallback determinista.
- **T14** (desks-regroup-absorption-most-tags-tie-largest): con dos escritorios principales de tamaños distintos (8 y 7 hazes), un haze de un grupo pequeño que comparte 2 tags con el principal más pequeño y 1 con el más grande se absorbe en el más pequeño (más tags compartidos), y un haze que comparte 2 tags con ambos se absorbe en el más grande (desempate por tamaño), aunque las tags compartidas con el más pequeño tengan mayor frecuencia que las del más grande, sin crear escritorios propios ni perder hazes.
- **T15** (desks-group-by-tags-on-empty-db-keeps-default-desk): con la BD sin hazes ni escritorios, pulsar **Reordenar → Todos los escritorios** responde `ok` y deja exactamente un escritorio por defecto (sin nombre, 0 hazes) en lugar de no dejar ninguno.

## §5 Exclusiones

- **X1:** Sin límite numérico fijo configurable por escritorio (la capacidad se rige por lo que cabe en el viewport sin scroll en `>= 640px`).
- **X2:** Sin acción global de "Compactar todos los escritorios" (la consolidación se hace mediante **Combinar** selectivo de escritorios).
- **X3:** Sin escritorios ni switcher en móvil (`< 640px`), que conserva la columna única con scroll.
