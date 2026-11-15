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
  movimiento. Sin huecos, fraccionales ni lexorank.
- **`SavedView.criteria` es JSON** (forma en §6) para no crear una tabla de
  criterios por dimensión.

## 3. API

| Método | Ruta | Uso |
|---|---|---|
| `GET` | `/api/summit/board` | Columnas + cards activas del tablero (excluye archivadas) |
| `POST` | `/api/columns` | Crear columna (al final) |
| `PATCH` | `/api/columns/:id` | Renombrar, marcar/desmarcar `isDone` |
| `PATCH` | `/api/columns/:id/move` | Reordenar columna (`{ position }`) |
| `DELETE` | `/api/columns/:id` | Borrar columna; requiere `{ moveToColumnId }` si tiene cards |
| `POST` | `/api/cards` | Crear card (`columnId`, `title`, `sourceDocumentId?`) |
| `PATCH` | `/api/cards/:id` | Título, descripción MDX, prioridad, fecha límite, tags |
| `PATCH` | `/api/cards/:id/move` | Mover en el tablero (`{ columnId, position }`) |
| `POST` | `/api/cards/:id/archive` · `/unarchive` | Archivar / desarchivar |
| `DELETE` | `/api/cards/:id` | Borrado definitivo (solo desde archivadas) |
| `POST` | `/api/cards/batch` | Archivar o borrar en bloque (`{ ids, action }`) |
| `GET`/`POST` | `/api/cards/:id/comments` | Listar (ascendente) y crear comentario |
| `PATCH`/`DELETE` | `/api/comments/:id` | Editar y borrar comentario |
| `GET`/`POST` | `/api/saved-views` | Listar y crear vista guardada |
| `DELETE` | `/api/saved-views/:id` | Borrar vista |
| `POST` | `/api/tags` *(existente)* | Acepta `color` opcional (ver §7) |
| `GET` | `/api/docs/:id/tasks` | Lista derivada para Ground: cards por `sourceDocumentId` (contrato en [`ground/technical.md §3`](../ground/technical.md)) |

Todas las mutaciones de estado devuelven el recurso afectado y fallan con
conflicto si la precondición no se cumple (p. ej. borrar la última columna).

## 4. Orden, DnD y reindexado

- **Mover una card:** `PATCH /api/cards/:id/move` recibe `columnId` y `position`
  final. En una transacción: se reindexa la columna destino con el array
  resultante y se actualiza el `sortOrder` de cada card afectada (reindexado
  denso `0..n-1`).
- **Cambio de columna:** si la columna destino tiene `isDone`, la transacción fija
  `completedAt`; al salir de una columna final lo limpia.
- **Reordenar columnas:** mismo patrón con `PATCH /api/columns/:id/move`.
- **Cliente:** `dnd-kit` con `PointerSensor` + `TouchSensor`. El drag de card
  mueve **una** card (la selección múltiple no arrastra). El drag de columna se
  activa desde la cabecera, con `activationConstraint` de `delay` en táctil para
  no secuestrar el scroll horizontal.
- **Orden explícito:** con `Manual` el orden es `sortOrder`; con `Fecha` o
  `Prioridad` el servidor ordena (`dueDate asc nulls last`, `priority desc`) y la
  UI desactiva el drag intra-columna.

## 5. Detalle de la card y ruta

- Ruta real `/summit/card/:id`, renderizada como **panel sobre el tablero** con
  una ruta interceptora (App Router): `src/app/summit/@panel/(.)card/[id]` +
  `src/app/summit/card/[id]` para acceso directo. El tablero permanece montado
  detrás del panel.
- La card se carga en servidor por `id`; si no existe, `notFound()`.
- **Persistencia de la descripción:** `MarkdownEditor` recibe la función de
  guardado por props (hoy cableada al documento). Summit la conecta a
  `PATCH /api/cards/:id` con el debounce existente y muestra el indicador de
  estado ya implementado.
- **Comentarios:** texto plano (no MDX), orden `createdAt asc`.

## 6. Filtros y vistas guardadas

- Filtros ad-hoc en cliente sobre el tablero ya cargado (tag, texto) + query
  params en la URL para que una vista sea enlazable.
- `SavedView.criteria`:

```json
{ "tagIds": ["..."], "text": "casa", "order": "manual", "includeArchived": false }
```

- `order`: `"manual" | "dueDate" | "priority"`. Se guarda con la vista.

## 7. Reutilización y refactor necesario

| Pieza | Estado | Trabajo |
|---|---|---|
| `MarkdownEditor` | Autoguarda contra el documento (`500 ms`) | Parametrizar la persistencia por callback; el comportamiento visible no cambia |
| `TagPicker` (`src/app/haze/`) | Acoplado a la entidad `haze` | Generalizar (`tags`, `onChange`) y mover a `src/components/TagPicker.tsx`; Haze pasa a usarlo |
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
