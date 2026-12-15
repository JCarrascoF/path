---
status: done
owner: TBD
---

# Summit — Spec de filtros, vistas y orden

> Cómo se reduce y se ordena lo que muestra el tablero: filtros ad-hoc, vistas
> guardadas y orden explícito. Ver [`functional.md §3.3`](../functional.md) y
> [`technical.md §6`](../technical.md).
>
> Convenciones: `R#` = requisito, `X#` = no-requisito, `T#` = test de aceptación
> E2E (Playwright, 1:1 con `tests/e2e/35-summit-filtering.spec.ts`).

**E2E:** [`tests/e2e/35-summit-filtering.spec.ts`](../../../tests/e2e/35-summit-filtering.spec.ts)

## §1 Filtros ad-hoc

- **R1:** La barra de filtros permite filtrar por **texto** (título y descripción,
  sin distinguir mayúsculas) y por **tags**, combinables entre sí.
- **R2:** Varios tags seleccionados se combinan con **Y**: solo se muestran las
  cards que tienen todos los tags seleccionados.
- **R3:** Texto y tags se combinan con **Y**.
- **R4:** El estado de los filtros vive en la URL, de modo que una vista filtrada
  es enlazable. Entrar a `/summit` sin parámetros equivale a "sin filtros".
- **R5:** Los filtros no alteran los datos: ocultar una card no la archiva ni la
  modifica, y una card filtrada no participa en acciones en bloque.
- **R6:** Un filtro sin resultados muestra un estado vacío explícito, distinto del
  tablero sin cards y de la columna vacía, con acción para limpiar los filtros.
- **R7:** El control de archivadas permite incluir las cards archivadas, que se
  muestran atenuadas y marcadas. Por defecto están ocultas.

- **X1:** No hay búsqueda full-text con ranking ni búsqueda en comentarios.
- **X2:** No hay filtros por columna, fecha ni prioridad.

Tests:

- **T1** (filter-text): filtrar por texto → solo quedan las cards que lo contienen
  en título o descripción.
- **T2** (filter-tags-and): con dos tags seleccionados → solo quedan las cards que
  tienen ambos.
- **T3** (filter-url): aplicar filtro → la URL lo refleja y recargarla mantiene el
  resultado.
- **T4** (filter-empty): filtro sin coincidencias → estado vacío con acción para
  limpiar.

## §2 Vistas guardadas

- **R8:** Se puede guardar el estado actual de filtros y orden con un nombre; la
  vista aparece en el selector del tablero.
- **R9:** Aplicar una vista restaura exactamente sus criterios.
- **R10:** Se pueden borrar vistas. No se renombran ni se reordenan.
- **R11:** Un nombre de vista vacío no se guarda.
- **R16:** La barra de filtros agrupa los controles de forma compacta a la izquierda (sin dejar un hueco vacío en pantallas anchas): buscador de texto, popover `Tags (N)`, selector de orden, popover/menú `Vistas` y un botón rápido `Limpiar` que restablece el texto y los tags cuando alguno de los dos está activo.

- **X3:** No hay gestor de vistas (renombrar, editar criterios, reordenar).
- **X4:** No hay vistas compartidas ni por usuario (single-user).

Tests:

- **T5** (view-save-apply): guardar una vista con filtro y orden → aplicarla
  reproduce el mismo resultado.
- **T6** (view-delete): borrar una vista → desaparece del selector y no vuelve tras
  recargar.

## §3 Orden explícito

- **R12:** El orden es seleccionable: `Manual` (por defecto), `Fecha límite` o
  `Prioridad`. La elección se guarda con la vista.
- **R13:** Con `Manual`, arrastrar dentro de una columna reordena la card.
- **R14:** Con cualquier otro orden, el arrastre dentro de la columna está
  deshabilitado y arrastrar solo cambia de columna. Al volver a `Manual` reaparece
  el orden manual guardado.
- **R15:** En `Fecha límite`, las cards sin fecha van al final.

- **X5:** No hay orden ascendente/descendente configurable ni orden por título.

Tests:

- **T7** (order-priority): ordenar por prioridad → el orden resultante respeta
  `high` → `medium` → `low`; arrastrar dentro de la columna no cambia el orden.
- **T8** (order-back-to-manual): tras ordenar por fecha, volver a `Manual` →
  reaparece el orden manual previo.
- **T9** (filter-popovers): abrir el popover `Tags` y marcar un tag filtra el tablero; abrir el popover `Vistas`, guardar una vista nueva y aplicarla restaura los criterios; con filtros activos, pulsar limpiar filtros los restablece.
