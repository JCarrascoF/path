---
status: in-progress
owner: TBD
---

# Ground — Spec de tareas en el documento

> Un documento es el **origen** de tareas y, a la vez, su **lector**. Ground no
> almacena estado de tareas ni lo sincroniza: lo lee de Summit en el render. Ver
> [`functional.md §2.4`](../functional.md) (producto) y
> [`summit/functional.md §3.4`](../../summit/functional.md) (superficie de Summit).
>
> Convenciones: `R#` = requisito, `X#` = no-requisito, `T#` = test de aceptación
> E2E (Playwright, 1:1 con `tests/e2e/32-doc-tasks.spec.ts`).

**E2E:** [`tests/e2e/32-doc-tasks.spec.ts`](../../../tests/e2e/32-doc-tasks.spec.ts) — un archivo por spec; cada `T#` es un `test()` de ese archivo.

**Dependencia:** requiere que existan cards en Summit (`summit/spec/board.md`).
El componente `<Task>` como plugin del editor vive en
[`mdx-editor.md §2`](mdx-editor.md) (R6–R8).

## §1 Lista derivada de tareas

- **R1:** El documento muestra la lista de las cards cuyo documento de origen es
  ese documento. Es **solo lectura** y se deriva en el render: Ground no guarda
  ni copia estado de tareas.
- **R2:** La lista incluye **todas** las cards del documento, incluidas las
  archivadas. Las archivadas se muestran **al final**, atenuadas y con marca
  explícita. Archivada no es lo mismo que terminada: una card en columna final
  se muestra normal.
- **R3:** Las cards que además aparecen citadas en el contenido mediante
  `<Task cardId="…">` llevan una marca discreta ("en el texto"). No se excluyen
  de la lista: el índice es completo y el solapamiento se explica, no se oculta.
- **R4:** Cada item muestra el título y el estado (columna) y enlaza a la card en
  Summit (`/summit/card/:id`).
- **R5:** Un documento sin tareas muestra un estado vacío explícito, distinto de
  "la lista aún no ha cargado".

- **X1:** No hay filtros, orden configurable ni paginación en la lista derivada.
- **X2:** No se puede editar la card desde el documento (ni título, ni estado, ni
  tags). La edición vive en Summit.
- **X3:** La lista no se incluye en el export a MD plano: fuera de la app no hay
  base de datos que leer.

Tests:

- **T1** (list-derivada): un documento con 2 cards asociadas muestra ambas con su
  estado actual.
- **T2** (list-archivadas): con una card archivada, aparece al final, atenuada y
  marcada; una card en columna final aparece normal.
- **T3** (list-en-el-texto): una card citada con `<Task>` en el contenido sigue en
  la lista y lleva la marca "en el texto".
- **T4** (list-item-link): click en un item navega a `/summit/card/:id`.
- **T5** (list-vacia): un documento sin tareas muestra el estado vacío.

## §2 Crear tarea desde el documento

- **R6:** Existe una acción en el documento para crear una tarea. El título de la
  card es el **texto seleccionado** en el editor; si no hay selección, la card se
  crea con título vacío para escribirlo después. La descripción nunca se hereda.
- **R7:** La card se crea al **final de la primera columna** de Summit y queda
  vinculada al documento como origen. La vinculación se fija al crear y no cambia.
- **R8:** La acción no bloquea la edición: el documento no pierde el foco ni el
  scroll, y la lista derivada se actualiza con la nueva card.

- **X4:** No se puede elegir columna, prioridad ni tags en el momento de crear
  desde el documento.

Tests:

- **T6** (create-desde-seleccion): con texto seleccionado, crear tarea → la card
  existe con ese título, en la primera columna y con el documento como origen.
- **T7** (create-sin-seleccion): sin selección, crear tarea → la card existe con
  título vacío y aparece en la lista derivada.

## §3 Componente `<Task>` en el contenido

El componente como plugin (registro, sanitizado, sin JSX libre) se define en
[`mdx-editor.md §2`](mdx-editor.md). Aquí se define su comportamiento respecto a
las cards.

- **R9:** `<Task cardId="…">` renderiza **título, columna, prioridad y
  vencimiento** leídos de la card real. El MDX guarda solo `cardId`: no hay copia
  de valores.
- **R10:** Insertar un `<Task>` crea una card siguiendo R6/R7 y persiste el
  componente con su `cardId` en el `contentMdx`.
- **R11:** Si la card referenciada ya no existe, el bloque renderiza un estado
  explícito ("tarea eliminada") y el resto del documento se renderiza con
  normalidad.
- **R12:** Borrar el nodo `<Task>` abre un **modal de confirmación** con dos
  salidas explícitas: **eliminar solo el bloque del texto** (la card sobrevive
  intacta en Summit) o **archivar también la tarea** (reversible desde la vista de
  archivadas de Summit). La opción por defecto es la no destructiva: eliminar solo
  el texto.

- **X5:** No hay edición in-place de las propiedades del componente; se editan en
  Summit.
- **X6:** No hay otros componentes embebidos más allá de `<Task>`.

Tests:

- **T8** (task-render-en-vivo): cambiar la card de columna en Summit y recargar el
  documento → el bloque muestra la nueva columna.
- **T9** (task-insert-crea-card): insertar `<Task>` → se crea la card y el
  `contentMdx` guarda `cardId`.
- **T10** (task-card-borrada): con la card borrada definitivamente, el bloque
  muestra "tarea eliminada" sin romper el documento.
- **T11** (task-borrar-nodo): borrar el nodo → el modal ofrece las dos salidas;
  con "solo el texto" la card sigue existiendo y activa en Summit.

## §4 Límites

- **X7:** Ground no crea, mueve ni archiva cards por otra vía que §2 y §3.
- **X8:** Borrar el documento no borra sus cards: la card sobrevive y pierde la
  procedencia (`sourceDocumentId` pasa a nulo).

## Pendiente

Mientras quede una entrada aquí, la spec no puede marcarse `done`.

- **Implementación:** sus dependencias (`summit/spec/board.md` y
  `summit/spec/card-detail.md`) están `done`, así que la spec es implementable;
  falta el trabajo de código de `<Task>`, la lista de tareas en el documento y la
  creación de cards desde la selección.
