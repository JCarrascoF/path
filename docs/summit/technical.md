# Summit — Especificación Técnica

**Alcance:** arquitectura, modelo de datos y contratos técnicos de Summit. El
comportamiento de producto está en [`functional.md`](functional.md) y el contrato
de aceptación en las specs de `spec/`. Este documento no duplica `R#`/`T#`.

## 1. Stack y ubicación

- Next.js App Router + React + TypeScript, Tailwind, Prisma/PostgreSQL (ver
  [`product/technical.md §2`](../product/technical.md)).
- Sub-app en `/summit`: páginas en `src/app/summit/`, endpoints REST en
  `src/app/api/…` (patrón existente de Ground y Haze), acceso a datos vía
  `@/lib/prisma`.
- **DnD:** `@dnd-kit/core` + `@dnd-kit/sortable` (ya en `package.json`, en uso en
  `src/components/DocTree.tsx`). No se añade ninguna librería de DnD.
- **Editor:** `src/components/MarkdownEditor.tsx` (`@mdxeditor/editor`).

## 2. Modelo de datos

Se añade al schema compartido (`prisma/schema.prisma`), con las convenciones
existentes: `id` `cuid()`, `@@map` en snake_case, `createdAt`/`updatedAt`.

```prisma
enum Priority { low medium high }

model Column {
  id        String   @id @default(cuid())
  name      String
  sortOrder Int
  isDone    Boolean  @default(false)
  cards     Card[]
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([sortOrder])
  @@map("columns")
}

model Card {
  id               String      @id @default(cuid())
  title            String      @default("")
  descriptionMdx   String      @default("")
  priority         Priority?
  dueDate          DateTime?
  sortOrder        Int
  completedAt      DateTime?
  archivedAt       DateTime?
  columnId         String
  sourceDocumentId String?
  column           Column      @relation(fields: [columnId], references: [id])
  sourceDocument   Document?   @relation(fields: [sourceDocumentId], references: [id], onDelete: SetNull)
  cardTags         CardTag[]
  comments         Comment[]
  createdAt        DateTime    @default(now())
  updatedAt        DateTime    @updatedAt

  @@index([columnId, sortOrder])
  @@index([sourceDocumentId])
  @@index([archivedAt])
  @@map("cards")
}

model CardTag {
  card   Card   @relation(fields: [cardId], references: [id], onDelete: Cascade)
  tag    Tag    @relation(fields: [tagId], references: [id], onDelete: Cascade)
  cardId String
  tagId  String

  @@id([cardId, tagId])
  @@index([tagId])
  @@map("card_tags")
}

model Comment {
  id        String   @id @default(cuid())
  body      String
  cardId    String
  card      Card     @relation(fields: [cardId], references: [id], onDelete: Cascade)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([cardId, createdAt])
  @@map("comments")
}

model SavedView {
  id        String   @id @default(cuid())
  name      String
  criteria  Json
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@map("saved_views")
}
```

Y en el `Tag` existente: `color String?` (hex de la paleta predefinida).

### Decisiones del modelo

- **No hay tabla `Board`.** El tablero es único; las columnas son globales. Un
  singleton implícito seria estado sin comportamiento.
- **`Card` = tarea.** No se crea un modelo `Task` paralelo.
- **`sourceDocumentId` nullable y `SetNull`.** Borrar un documento no destruye
  tareas; la card pierde la procedencia.
- **`completedAt` vs `archivedAt` son ortogonales.** El primero lo gestiona la
  columna final (`Column.isDone`); el segundo, la acción de archivar.
- **`sortOrder` entero denso** por columna, reindexado en la transacción del
  movimiento. Sin huecos, fraccionales ni lexorank. El orden denso cubre también
  las cards archivadas, ubicadas después de las activas de la columna.
- **Borrar una columna no borra sus cards.** La relación `Card.column` es
  `RESTRICT`: la columna solo se puede borrar moviendo todas sus cards (activas
  y archivadas) a otra columna, que es también lo que exige
  [`spec/board.md`](spec/board.md) R5.
- **`SavedView.criteria` es JSON** (forma en §6) para no crear una tabla de
  criterios por dimensión.

## 3. API

| Método | Ruta | Uso |
|---|---|---|
| `GET` | `/api/summit/board` | Columnas + cards activas del tablero (excluye archivadas); con `?includeArchived=1` añade `archived`; con `?order=manual\|dueDate\|priority` ordena cada columna (§6) |
| `POST` | `/api/columns` | Crear columna (al final) |
| `PATCH` | `/api/columns/:id` | Renombrar, marcar/desmarcar `isDone` |
| `PATCH` | `/api/columns/:id/move` | Reordenar columna (`{ position }`) |
| `DELETE` | `/api/columns/:id` | Borrar columna; requiere `{ moveToColumnId }` si tiene cards |
| `POST` | `/api/cards` | Crear card (`columnId`, `title`, `sourceDocumentId?`) |
| `GET` | `/api/cards/:id` | Card con su columna; lo consume el bloque `<Task>` de Ground (no lo usa el tablero) |
| `PATCH` | `/api/cards/:id` | Título, descripción MDX, prioridad, fecha límite, tags |
| `PATCH` | `/api/cards/:id/move` | Mover en el tablero (`{ columnId, position }`) |
| `POST` | `/api/cards/:id/archive` · `/unarchive` | Archivar / desarchivar |
| `DELETE` | `/api/cards/:id` | Borrado definitivo (card activa o archivada) |
| `POST` | `/api/cards/batch` | Archivar, desarchivar o borrar en bloque (`{ ids, action }`) |
| `PATCH` | `/api/cards/batch` | Edición en bloque (`priority`, `dueDate`, `addTagIds`, `removeTagIds`) |
| `PATCH` | `/api/cards/batch/move` | Mover varias cards en bloque (`{ ids, columnId, position? }`) |
| `GET`/`POST` | `/api/cards/:id/comments` | Listar (ascendente) y crear comentario |
| `PATCH`/`DELETE` | `/api/comments/:id` | Editar y borrar comentario |
| `GET`/`POST` | `/api/saved-views` | Listar y crear vista guardada |
| `DELETE` | `/api/saved-views/:id` | Borrar vista |
| `POST` | `/api/tags` *(existente)* | Acepta `color` opcional (ver §7) |
| `GET` | `/api/docs/:id/tasks` | Lista derivada para Ground: cards por `sourceDocumentId` (contrato en [`ground/technical.md §3`](../ground/technical.md)) |

Todas las mutaciones de estado devuelven el recurso afectado y fallan con
conflicto si la precondición no se cumple (p. ej. borrar la última columna).

### Decisiones de la API

- **Validación manual por handler**, sin librería de esquemas: `400` para forma
  inválida, `404` para recurso inexistente, `409` para precondición incumplida.
  Un `PATCH` sin ningún campo actualizable es `400`, no un `200` sin efecto.
- **El seed del tablero se hace en `GET /api/summit/board`**, no en migración ni
  script: R1 habla del «primer acceso» y no hay tabla `Board` que declare estado
  inicial. Producto single-user: dos `GET` simultáneos antes del primer seed
  podrían duplicar columnas.
- **Las archivadas se leen con `?includeArchived=1`**, sin endpoint propio: §6 ya
  modela `includeArchived` como criterio de vista.
- **`DELETE /api/cards/:id` y el borrado en bloque (`POST /api/cards/batch` con `action: "delete"`) permiten borrar cards activas o archivadas** (previa confirmación en UI, `board.md` R14/R15); si se borran cards activas, se reindexan sus columnas de origen.
- **`PATCH /api/cards/batch`** actualiza en una transacción `priority` (`Priority | null`), `dueDate` (`string | null`) y/o diffs de tags (`addTagIds`, `removeTagIds`) sobre `ids`, validando que existan las cards (`404`) y al menos un campo mutado (`400`); devuelve las cards serializadas.
- **`PATCH /api/cards/batch/move`** mueve en una transacción `ids` a `columnId` (opcionalmente en `position` 0-based entre las cards activas restantes de destino; si se omite `position`, las añade al final), conservando el orden relativo de `ids`, actualizando `completedAt` según `Column.isDone` y reindexando de forma densa todas las columnas afectadas.
- **`DELETE /api/columns/:id` lee el cuerpo con `req.text()`**: debe funcionar con
  y sin `moveToColumnId`, y `req.json()` fallaría con un cuerpo vacío.
- **El origen de una card se fija una sola vez.** `PATCH /api/cards/:id` acepta
  `sourceDocumentId` solo si la card no tiene origen (`409` en otro caso) y
  valida que el documento exista (`404`), coherente con `functional.md §2.4`.
- **Las respuestas de card exponen `tags`, nunca la tabla intermedia
  `cardTags`.** Se normaliza en `serializeCard` (`src/app/api/cards/lib.ts`) para
  que `POST`/`PATCH` y el `GET` del tablero devuelvan la misma forma.

## 4. Orden, DnD y reindexado

- **Mover una card:** `PATCH /api/cards/:id/move` recibe `columnId` y `position`
  final. En una transacción: se reindexa la columna destino con el array
  resultante y se actualiza el `sortOrder` de cada card afectada (reindexado
  denso `0..n-1`).
- **Cambio de columna:** si la columna destino tiene `isDone`, la transacción fija
  `completedAt`; al salir de una columna final lo limpia. Una card creada en una
  columna final nace con `completedAt` (es la misma regla vista al revés).
- **`isDone` no reescribe `completedAt` de las cards actuales** (board.md R7):
  solo afecta a las que entren o salgan de la columna después.
- **Archivar o desarchivar** reindexa la columna con el mismo criterio: las
  archivadas quedan después de las activas y la card desarchivada pasa al final
  de las activas. Así el orden denso se mantiene también fuera del arrastre.
- **Reordenar columnas:** mismo patrón con `PATCH /api/columns/:id/move`.
- **Borrar una columna:** en una transacción se mueven sus cards al destino
  (`moveToColumnId`) —activas primero en su orden relativo, archivadas después—,
  se borra la columna y se reindexan las restantes.
- **Cliente:** `dnd-kit` usando los sensores y clases transversales de `src/lib/dnd.ts` (`useDndSensors()`, `DND_OVERLAY_CLASS`, `getDndDropAnimation()`, `DND_TRANSITION_CLASS`; canon en [`product/spec/design-system.md`](../product/spec/design-system.md) R11). Si la card arrastrada no está en `selection`, mueve solo
  esa card (`PATCH /api/cards/:id/move`); si pertenece a `selection`, mueve todo
  el bloque seleccionado en su orden visual relativo (`PATCH /api/cards/batch/move`).
  El drag de columna usa `ColumnDropZone` y `ColumnDragHandle` (cabecera, sin capturar
  los clics del menú `⋯`) con desplazamiento horizontal de previsualización (`translateX`).
- **Detección de colisiones filtrada por tipo:** un arrastre de columna solo
  considera zonas de columna; uno de card, solo cards y cuerpos de columna, con
  `closestCenter` sobre ese subconjunto.
- **Semántica del drop:** soltar sobre una card inserta en la posición de esa
  card; soltar en el cuerpo de la columna añade al final.
- **Orden explícito:** con `Manual` el orden es `sortOrder`; con `Fecha` o
  `Prioridad` el servidor ordena (`dueDate asc nulls last`, `priority desc`) y la
  UI desactiva el drag intra-columna.

## 5. Detalle de la card y ruta

- Ruta real `/summit/card/:id`, renderizada como **panel sobre el tablero** con
  una ruta interceptora (App Router): `src/app/summit/@panel/(.)card/[id]` +
  `src/app/summit/card/[id]` para acceso directo. El tablero permanece montado
  detrás del panel. El cierre usa `router.back()` desde la ruta interceptora (un
  slot paralelo conserva su último contenido en navegaciones soft) y
  `router.push("/summit")` en acceso directo.
- La card se carga en servidor por `id` (`src/app/summit/loadCardDetail.ts`); si
  no existe se muestra el estado "no encontrada" con salida al tablero
  ([`spec/card-detail.md`](spec/card-detail.md) R3), no la página 404.
- **Persistencia de la descripción:** `MarkdownEditor` recibe `docId`,
  `contentMdx` y una función `onSave` inyectada; no conoce la entidad. Summit la
  conecta a `PATCH /api/cards/:id` con el debounce de 500 ms existente y el mismo
  indicador de estado. `withTaskComponent={false}` desactiva los descriptores de
  `<Task>` (§8). Los effects de autoguardado y flush usan un ref al `onSave`
  vigente: si dependieran de su identidad, un callback inline del padre
dispararía bucles de guardado.
- **Comentarios:** texto plano (no MDX), orden `createdAt asc`.
- **Enlace al documento de origen:** `/ground?doc=<id>` en la misma pestaña
  ([`product/spec/navigation.md §3`](../product/spec/navigation.md) R7).
- **El tablero no edita el título.** Crear una card desde el tablero la deja con
  título vacío («Sin título») y el título se edita en el panel: R9 exige que el
  título sea editable *después*, y ese «después» es esta ruta.
- **La selección múltiple es estado del cliente**: no se persiste ni tiene
  endpoint. Como solo contiene cards visibles, un filtro activo nunca selecciona
  cards ocultas y las cards que dejan de cumplir el filtro tras una edición en
  bloque se retiran de la selección (board.md R16).

## 6. Filtros y vistas guardadas

- **Estado en la URL**, leído en `src/app/summit/SummitBoardRoute.tsx` dentro de
  `<SearchParams>` y escrito con `router.replace`: `text`, `tags` (ids separados
  por coma), `order` y `archived=1`. Sin parámetros = sin filtros.
- **Filtros ad-hoc en cliente** sobre el tablero ya cargado: texto sobre título y
  `descriptionMdx` (por eso el `GET` del tablero expone la descripción) y tags con
  Y entre tags y entre dimensiones. Filtrar no muta datos; la selección se vacía
  al cambiar los filtros.
- **`order` lo aplica el servidor** en `GET /api/summit/board?order=…`
  (`dueDate asc nulls last`, `priority desc nulls last`, ambos desempatados por
  `sortOrder`); un valor desconocido cae a `manual`. Con un orden no manual el
  cliente ignora los drops dentro de la misma columna.
- **Archivadas:** `?archived=1` las muestra en su columna, atenuadas y marcadas,
  con desarchivar y borrar definitivo; no hay vista de archivadas separada.
- `SavedView.criteria`:

```json
{ "tagIds": ["..."], "text": "casa", "order": "manual", "includeArchived": false }
```

- `order`: `"manual" | "dueDate" | "priority"`. Se guarda con la vista.

## 7. Reutilización y refactor necesario

| Pieza | Estado | Trabajo |
|---|---|---|
| `MarkdownEditor` | Autoguarda contra el documento (`500 ms`) | Parametrizado: `docId` + `contentMdx` + `onSave` por props; el comportamiento visible no cambia |
| `TagPicker` | Acoplado a la entidad `haze` (en `src/app/haze/`) | Generalizado y movido a `src/components/TagPicker.tsx` (`selected`, `onChange`, `disabled`); Haze pasa a usarlo |
| `POST /api/tags` | Sin `color` | Aceptar `color` opcional validado contra la paleta (+ migración de `Tag.color`) |

## 8. Out of scope técnico

- Sin búsqueda full-text ni índices de texto (`ILIKE` sobre título y descripción).
- Sin alternativa por teclado al DnD (deuda P5 de `product/functional.md`).
- Sin websockets, polling ni colaboración: el tablero se refresca por navegación y
  mutaciones.
- Sin caché distribuida ni tablas de historial de eventos.
- La descripción de una card **no** acepta componentes embebidos: se reutiliza el
  editor sin los descriptores de `<Task>` (un `<Task>` dentro de una card sería
  una card dentro de una card).

## 9. Verificación

- Cada spec de Summit tiene su archivo E2E 1:1; el del tablero es
  `tests/e2e/33-summit-board.spec.ts` (T1–T13).
- `tests/helpers/db.ts` vacía también `columns` (cascada a `cards`, `card_tags`,
  `comments`) y `saved_views` entre tests: sin ello el estado del tablero se
  filtra de un test al siguiente.
- Los tests preparan cards por API (`POST /api/cards`) cuando necesitan datos con
  título; la UI del título pertenece a la spec de detalle (§5).
