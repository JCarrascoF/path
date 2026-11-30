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
- **R2:** El botón `+` al final del canvas crea una columna al final. El nombre no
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
- **R8:** Si las columnas no caben en el ancho disponible, el canvas hace scroll
  horizontal sin romper el layout.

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

- **R9:** Pulsar `+ Card` al final de una columna abre un campo de texto *inline*: `Enter` crea la card al final de esa columna con ese título (si está vacío, puede quedar vacío y editarse después) y `Esc` cancela sin crear ninguna card.
- **R18:** Cada card en el tablero muestra sus tags como pills compactas e indicadores discretos cuando tiene comentarios (`> 0`) o documento de origen vinculado.
- **R10:** Arrastrar una card la mueve a otra columna o a otra posición. El
  resultado (columna y posición) persiste tras recargar.
- **R11:** El arrastre mueve **una** card a la vez: con varias cards seleccionadas,
  arrastrar una no mueve las demás.
- **R12:** Entrar en una columna final fija `completedAt`; salir de ella lo limpia.
- **R13:** Archivar una card la retira del tablero sin tocar `completedAt`. Con
  `?archived=1` la card reaparece en su columna, atenuada y marcada, y se puede
  desarchivar desde ahí.
- **R14:** El borrado definitivo está disponible sobre cards archivadas (vista `?archived=1`) y sobre cards activas (desde el menú contextual `⋯` de la card y desde el panel de detalle, ver [`card-detail.md`](card-detail.md)), y siempre exige confirmación explícita.
- **R15:** Cada card dispone de un menú contextual (`⋯`) con las acciones `Seleccionar` (que activa el modo selección mostrando el checkbox de esa card marcado y el del resto en blanco), `Archivar` y `Borrar`. Con cards seleccionadas, la barra de acciones permite archivar o deseleccionar todo. El borrado en bloque solo aparece en la vista de archivadas.
- **R16:** La selección se puede deshacer (deseleccionar todo) y un filtro activo
  no selecciona cards ocultas.
- **R17:** Un tablero sin cards en una columna muestra el estado vacío de esa
  columna, no un hueco indistinguible.

- **X3:** No hay subtareas, checklists, adjuntos ni dependencias entre cards.
- **X4:** No hay arrastre múltiple ni reordenado por teclado (deuda P5 de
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

## §3 Límites

- **X6:** No hay más de un tablero; no existe selector ni creación de tableros.
- **X7:** La vista de archivadas (`?archived=1`) no permite editar el detalle
  completo: solo desarchivar y borrar.
