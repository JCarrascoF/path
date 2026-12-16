---
status: done
owner: TBD
---

# Summit — Spec del tablero

> Tablero kanban único: columnas personalizables y cards arrastrables. Ver
> [`functional.md §2-§3.1`](../functional.md) (producto) y
> [`technical.md §2, §4`](../technical.md) (modelo y reordenado).
>
> Convenciones: `R#` = requisito, `X#` = no-requisito, `T#` = test de aceptación
> E2E (Playwright, 1:1 con `tests/e2e/33-summit-board.spec.ts`).

**E2E:** [`tests/e2e/33-summit-board.spec.ts`](../../../tests/e2e/33-summit-board.spec.ts)

## §1 Columnas

- **R1:** En el primer acceso, el tablero se inicializa con tres columnas:
  `Backlog`, `En curso` y `Hecho` (esta última marcada como final).
- **R2:** El botón `+ Nueva columna` al final del canvas crea una columna al final. El nombre no
  puede ser vacío (se recorta y se limita a 50 caracteres).
- **R3:** Cada columna expone un menú `⋯` en el extremo derecho de su cabecera con
  renombrar, borrar y marcar/desmarcar como final. El disparador es visible al
  hover, alcanzable con foco de teclado y accesible en táctil.
- **R4:** Arrastrar la cabecera de una columna la reordena. En táctil la activación
  requiere pulsación larga. El orden persiste tras recargar.
- **R5:** Borrar una columna con cards exige elegir una columna destino; las cards
  se mueven conservando su orden relativo. Nunca hay borrado en cascada de cards.
- **R6:** No se puede borrar la única columna que queda: la acción está deshabilitada.
- **R7:** Marcar o desmarcar una columna como final no altera `completedAt` de sus
  cards actuales; solo afecta a las que entren o salgan después.
- **R8:** En pantallas medianas y anchas (`md+`), las columnas se ajustan verticalmente a su contenido hasta el alto máximo disponible del canvas (con scroll vertical interno cuando lo superan) y tienen ancho fluido entre un mínimo (`288 px`) y un máximo (`~400 px`); si las columnas no caben en el ancho disponible, el canvas hace scroll horizontal sin romper el layout. La columna marcada como final muestra un badge discreto en su cabecera.

- **X1:** No hay límite de columnas.
- **X2:** No hay WIP limits ni avisos de capacidad.

Tests:

- **T1** (column-seed): primer acceso → existen `Backlog`, `En curso`, `Hecho`, con
  `Hecho` como final.
- **T2** (column-create): `+` → se crea una columna vacía al final y persiste tras
  reload.
- **T3** (column-menu): hover/foco en la cabecera muestra `⋯` con renombrar, borrar
  y marcar final; al hover fuera se oculta.
- **T4** (column-reorder): arrastrar la cabecera de `Hecho` al inicio → el orden
  persiste tras reload.
- **T5** (column-delete-move): con cards en una columna, borrarla pide destino; al
  confirmar, las cards están en el destino en el mismo orden.
- **T6** (column-last): con una sola columna, la acción de borrar está deshabilitada.

## §2 Cards

- **R9:** Cada columna ofrece un botón rápido `+` en su cabecera (junto al contador) y `+ Card` al final de la columna. Pulsar cualquiera de los dos abre un campo de texto *inline*: `Enter` crea la card al final de esa columna con ese título (si está vacío, puede quedar vacío y editarse después) y `Esc` cancela sin crear ninguna card.
- **R18:** Cada card en el tablero muestra el título arriba en multilínea (hasta 3 líneas, `line-clamp-3`) ocupando el ancho disponible, un borde izquierdo de acento cuando tiene prioridad asignada, y una fila inferior dedicada a metadatos: tags como pills compactas con su color configurado (`TagBadge`) e indicadores discretos (fecha límite, comentarios `> 0`, adjuntos `> 0` y, si se activa en Ajustes, documento de origen).
- **R20:** La pestaña `Summit` en Ajustes permite configurar qué metadatos se muestran en las cards del tablero (`tags`, `priority`, `dueDate`, `comments`, `attachments`, `sourceDoc`), persistiendo en `localStorage["path.summitCardDisplay"]` con `sourceDoc` desactivado por defecto (T16).
- **R10:** Arrastrar una card la mueve a otra columna o a otra posición. El
  resultado (columna y posición) persiste tras recargar. Soltar sobre el tercio
  inferior de la última card de una columna, sobre su pie (`+ Card`) o por debajo
  de la columna dentro de su carril horizontal coloca la card al final (después
  de la última).
- **R11:** Arrastrar una card **no seleccionada** mueve solo esa card. Arrastrar una card **seleccionada** mueve todo el bloque seleccionado al punto donde se suelte (en orden `Manual`, insertando el bloque en esa posición conservando su orden visual relativo; en orden `Fecha límite` o `Prioridad`, cambiando la columna de todas las cards del bloque sin alterar el orden automático).
- **R12:** Entrar en una columna final fija `completedAt`; salir de ella lo limpia.
- **R13:** Archivar una card la retira del tablero sin tocar `completedAt`. Con
  `?archived=1` la card reaparece en su columna, atenuada y marcada, y se puede
  desarchivar desde ahí.
- **R14:** El borrado definitivo está disponible sobre cards archivadas (vista `?archived=1`, individual y en bloque) y sobre cards activas (desde el menú contextual `⋯`, desde el panel de detalle y en bloque desde la barra de selección, ver [`card-detail.md`](card-detail.md)), y siempre exige confirmación explícita.
- **R15:** La selección múltiple sobre cards activas puede iniciarse desde el menú contextual (`⋯` → `Seleccionar`) o con `Cmd/Ctrl + Click` en desktop. Al haber al menos una card seleccionada, todas las cards visibles muestran su checkbox y aparece la barra de acciones en bloque con:
  - **Mover a…** (selector de columna destino; en orden `Manual` añade al final de la columna y en orden automático respeta el orden activo, actualizando `completedAt` según `isDone`);
  - **Prioridad** (`low` / `medium` / `high` o quitar prioridad);
  - **Fecha límite** (fijar fecha o quitar fecha);
  - **Tags** (selector único tri-estado: todos / algunos / ninguno; clic en parcial o vacío añade el tag a todas, clic en marcado lo quita de todas);
  - **Archivar** y **Borrar** (con confirmación explícita);
  - **Deseleccionar todo** (y atajo `Esc`).
  En la vista de archivadas (`?archived=1`), la selección múltiple solo expone acciones de ciclo de vida (desarchivar y borrar definitivo).
- **R16:** La selección se mantiene tras aplicar cambios de columna, prioridad, fecha límite o tags para permitir encadenar acciones, y se limpia al archivar, borrar, pulsar `Esc` o `Deseleccionar todo`. Un filtro activo nunca selecciona cards ocultas; si tras editar en bloque una card deja de cumplir el filtro activo, sale de la vista y de la selección.
- **R17:** Un tablero sin cards en una columna muestra el estado vacío de esa
  columna, no un hueco indistinguible.

- **X3:** No hay subtareas, checklists, adjuntos ni dependencias entre cards.
- **X4:** No hay reordenado de cards ni columnas por teclado (deuda P5 de
  `product/functional.md`).
- **X5:** No hay cards en columnas distintas compartiendo posición: el orden es
  local a la columna.

Tests:

- **T7** (card-create): crear una card en `Backlog` → aparece al final y persiste.
- **T8** (card-move): arrastrar una card de `Backlog` a `En curso` → la card
  aparece en el destino y persiste tras reload.
- **T9** (card-reorder): dentro de una columna, arrastrar la última card al primer
  puesto → el orden persiste tras reload.
- **T10** (card-completed): mover una card a `Hecho` → queda completada; devolverla
  a `En curso` la deja no completada.
- **T11** (card-archive): archivar → desaparece del tablero, `completedAt` intacto,
  y reaparece en la vista de archivadas.
- **T12** (card-batch-archive): seleccionar 3 cards y archivar en bloque → las 3
  desaparecen del tablero.
- **T13** (card-delete-archived): en archivadas, borrar definitivamente pide
  confirmación y la card ya no existe.
- **T14** (card-inline-create-and-indicators): pulsar `+ Card` en `Backlog` abre el input inline; `Esc` cancela sin crear; `Enter` con texto crea la card; una card con tags, comentario y documento de origen muestra sus pills e indicadores en el tablero.
- **T15** (card-delete-active): desde el menú contextual `⋯` de una card activa, pulsar `Borrar` pide confirmación; al confirmar, la card desaparece del tablero y no existe en archivadas ni tras recargar.
- **T16** (card-display-prefs): una card con documento vinculado no muestra el indicador por defecto; en Ajustes → `Summit` se puede activar el indicador de documento vinculado y ocultar los tags, aplicándose en vivo y persistiendo tras recargar.
- **T17** (card-batch-activation-and-clear): activar selección con `Cmd/Ctrl + Click` o desde el menú contextual (`⋯` → `Seleccionar`) marca la card y muestra checkboxes en el resto; pulsar `Esc` o `Deseleccionar todo` limpia la selección.
- **T18** (card-batch-move-and-multi-drag): mover varias cards con el selector `Mover a…` las añade al final de la columna destino (actualizando `completedAt` si es final) y mantiene la selección; arrastrar una card seleccionada sobre una posición concreta de otra columna mueve todo el bloque a ese punto manteniendo su orden relativo.
- **T19** (card-batch-fields): con varias cards seleccionadas, asignar y luego limpiar prioridad y fecha límite en bloque persiste tras recargar y mantiene la selección.
- **T20** (card-batch-tags-and-filter): en el selector tri-estado de tags, pulsar un tag presente en solo algunas cards lo añade a todas y pulsar un tag común lo quita de todas; con un filtro activo por tag, al quitar ese tag en bloque las cards salen de la vista y de la selección.
- **T21** (card-batch-delete-active): seleccionar varias cards activas y pulsar `Borrar` pide confirmación; al confirmar, desaparecen del tablero, no están en archivadas y persiste tras recargar.
- **T22** (card-batch-unarchive): en la vista de archivadas, seleccionar cards archivadas y pulsar `Desarchivar` las devuelve a su columna activa, la barra solo ofrece acciones de ciclo de vida y la selección se limpia.
- **T23** (card-batch-move-under-automatic-order): con el orden `Prioridad` activo, arrastrar una card seleccionada sobre otra columna mueve todo el bloque a esa columna sin alterar el orden automático mostrado y manteniendo la selección; al volver al orden `Manual`, el bloque aparece al final de la columna destino (la posición del drop se ignora en orden automático).
- **T24** (card-drop-below-last): con columnas ajustadas a su contenido (`R8`), arrastrar una card (desde otra columna o desde arriba dentro de la misma columna) por debajo de la última card de la columna destino la coloca después de la última (al final) y persiste tras recargar.

## §3 Límites

- **X6:** No hay más de un tablero; no existe selector ni creación de tableros.
- **X7:** La vista de archivadas (`?archived=1`) no permite editar el detalle
  completo: solo desarchivar y borrar.

## §4 Coherencia visual y de interacción

- **R19:** El tablero, las cards, los botones de acción, los menús y el panel de detalle reutilizan las primitivas compartidas (`src/components/ui/*`: `Button`, `Badge`, `Input`, `Select`, `Popover`, `ContextMenu`, `EmptyState`), los tokens de animación de `globals.css` (`--motion-duration-fast`, `--motion-duration-normal`, `--motion-ease-out`, `motion-reduce:transition-none`) y guardas `[@media(hover:hover)]` en efectos hover, manteniendo coherencia con Haze y Ground. (Verificación: revisión de código e inspección visual UI QA).
