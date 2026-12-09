# Haze — Especificación Técnica

**Versión:** 1.0
**Objetivo:** Definir el "cómo" técnico de Haze para que la implementación no requiera decisiones no documentadas. Complementa `docs/haze/functional.md` (el "qué"/"por qué") y `docs/ground/technical.md` (stack, infra).

## 1. Stack

Haze usa el stack de Ground sin cambios (ver `docs/ground/technical.md §1`): Next.js App Router, TanStack Query, Prisma + PostgreSQL, Next.js API Routes. Sin dependencias nuevas salvo una lib de fuzzy (§5).

## 2. Modelo de datos

### Schema Prisma (añadido al schema existente)

```prisma
model Tag {
  id        String     @id @default(cuid())
  name      String     // único case-insensitive: índice @@unique([name(lower)]) — ver tabla abajo
  color     String?    // clave de paleta predefinida (8 colores) o null
  createdAt DateTime   @default(now())
  hazeTags  HazeTag[]

  @@map("tags")
}
```

> **Unicidad case-insensitive (H9):** la unicidad de `Tag.name` es case-insensitive. Se implementa con un **índice único funcional** `@@unique([name(lower)])` (equivalente en PostgreSQL: `lower(name)`), **no** con `@unique` (que es case-sensitive en Prisma y no permite unicidad case-insensitive sin un índice funcional). La validación en la app (1–50 chars, alfanumérico + espacio + guion + guion bajo, trimming) sigue vigente.

```prisma
model HazeDesk {
  id        String   @id @default(cuid())
  name      String?  // nombre corto opcional; null = mostrar número de orden (1, 2, 3...)
  order     Int
  createdAt DateTime @default(now())
  hazes     Haze[]

  @@index([order])
  @@map("haze_desks")
}

model Haze {
  id          String       @id @default(cuid())
  contentMdx  String       @default("")
  linkPreview Json?        // { url, domain, title?, description?, imageUrl? } — best-effort Open Graph de la primera URL externa
  deskId      String
  posX        Float?
  posY        Float?
  posZ        Int          @default(0)
  desk        HazeDesk     @relation(fields: [deskId], references: [id])
  createdAt   DateTime     @default(now())
  updatedAt   DateTime     @updatedAt
  hazeTags    HazeTag[]
  attachments Attachment[]

  @@index([deskId])
  @@index([createdAt(sort: Desc)])
  @@map("hazes")
}

model HazeTag {
  hazeId String
  tagId  String
  haze   Haze  @relation(fields: [hazeId], references: [id], onDelete: Cascade)
  tag    Tag   @relation(fields: [tagId], references: [id], onDelete: Cascade)

  @@id([hazeId, tagId])
  @@index([tagId])
  @@map("haze_tags")
}
```

### Decisiones sobre el modelo

| Decisión | Racional |
|---|---|
| `cuid()` para IDs | Consistente con el schema actual de Ground (`Project`/`Document` usan `cuid()`) |
| `Tag.name` único case-insensitive | Un índice único funcional `LOWER(name)` en PostgreSQL (`@@unique([name(lower)])`), **no** `@unique` (case-sensitive). La UI muestra el nombre original; el match es en lowercase |
| `Haze` sin proyecto, sin título, sin estado `grounded` | El haze no pertenece a un proyecto ni tiene título (A1). No hay `groundedAt`/`groundedDocId`: al groundear el haze se **borra** (A3), por lo que no hay estado que persistir |
| `HazeTag` con PK compuesta `(hazeId, tagId)` | La relación M:N ya es única por construcción; `onDelete: Cascade` en ambos lados mantiene la integridad |
| Sin `Note`, `ProjectId` ni `mergedFrom` | El modelo antiguo `Note` de `docs/ground/technical.md §2` queda descartado: `Haze` lo reemplaza. No hay `mergedFrom`: el merge borra los hazes origen sin historial (A5) |

### Relación con `Document`

No hay relación en el schema entre `Haze` y `Document`: el ground crea un `Document` nuevo en el proyecto destino y borra el haze. No hay `sourceHazeId` — el registro de "de dónde vino el doc" no aporta nada en single-user (A3). Los tags del doc son los mismos tags globales que tenía el haze (mismo `Tag`), por lo que la continuidad se preserva vía tags, no vía FK.

## 3. API

### Endpoints

| Método | Path | Body | Comportamiento |
|---|---|---|---|
| `GET` | `/api/hazes` | — | Lista hazes + sus tags + `linkPreview` + `deskId` + coordenadas espaciales (`posX`, `posY`, `posZ`). Query params: `q` (fuzzy sobre contenido, opcional), `tagsSelected` (ids, AND), `tagsExcluded` (ids, NOT-any: el haze **no debe tener ninguna** de las excluded), `untagged=true` (solo hazes sin tags; excluyente con `tagsSelected`/`tagsExcluded`), `dateFrom` / `dateTo` (ISO, sobre `createdAt`, ambos inclusive). Orden base: `createdAt` desc (la ordenación por fecha asc/desc y tamaño se aplica en cliente sobre la lista filtrada). El fuzzy de `q` se aplica server-side in-memory (Fuse, umbral 0.6, `ignoreLocation`) sobre `contentMdx` **después** de la consulta SQL — aceptable para el volumen single-user (< 1000 hazes). Nota: los quickfilters `last24h` / `last7d` son toggles mutuamente excluyentes en la UI y se resuelven a `dateFrom`/`dateTo` en el cliente (`last24h` → `dateFrom = now − 24h`, `dateTo = now`; `last7d` → `dateFrom = now − 7×24h`, `dateTo = now`); activar uno desactiva el otro y el datepicker de rango, y viceversa. |
| `POST` | `/api/hazes` | `{ contentMdx: string, tagIds?: string[], deskId?: string }` | Crea haze (al primer carácter, autosave) con `posX = null, posY = null, posZ = 0`. Asigna `deskId` al especificado (o al primer escritorio por `order` si se omite). Dispara extracción best-effort de `linkPreview` si hay URL externa. Devuelve `{ id, deskId }` |
| `PATCH` | `/api/hazes/:id` | `{ contentMdx?: string, tagIds?: string[], deskId?: string, posX?: number \| null, posY?: number \| null, posZ?: number }` | Actualiza contenido, tags, `deskId` y/o coordenadas normalizadas (`posX, posY ∈ [0..1]`, `posZ`). Si cambia `deskId` y no se envían `posX`/`posY`, los limpia a `null`. `tagIds` es el conjunto completo de tags del haze (replace, no diff). Si cambia la primera URL externa de `contentMdx`, actualiza `linkPreview` (o lo limpia a `null` si ya no hay URLs). |
| `GET` | `/api/haze-desks` | — | Lista los escritorios ordenados por `order` asc (`{ id, name, order, hazeCount, hazes: { id, color, contentWeight, tagIds, posX, posY, posZ }[] }[]`). Garantiza al menos un escritorio por defecto si la tabla está vacía; el resumen ligero `hazes` permite renderizar el minimapa 2D fiel a las posiciones reales de todas las miniaturas sin cargar el contenido completo. |
| `POST` | `/api/haze-desks` | `{ name?: string }` | Crea un nuevo escritorio al final (`order = max + 1`). Devuelve `{ id, name, order }`. |
| `PATCH` | `/api/haze-desks/:id` | `{ name?: string \| null, resetLayout?: boolean }` | Renombra un escritorio (`null`/vacío limpia el nombre) y/o si `resetLayout: true` limpia `posX = null, posY = null, posZ = 0` de todos los hazes de ese escritorio (acción **Reordenar**). |
| `DELETE` | `/api/haze-desks/:id` | — | Elimina un escritorio vacío. `400` si es el único escritorio o si tiene hazes, `404` si no existe. |
| `POST` | `/api/haze-desks/move-hazes` | `{ hazeIds: string[], targetDeskId: string }` | Mueve en transacción los hazes indicados a `targetDeskId` (limpiando `posX = null, posY = null`) y elimina escritorios origen que queden vacíos (salvo que solo quede uno). |
| `POST` | `/api/haze-desks/merge` | `{ sourceDeskIds: string[], targetDeskId: string }` | Combina en transacción todos los hazes de `sourceDeskIds` hacia `targetDeskId` (limpiando `posX/posY` de los movidos) y elimina los escritorios origen. |
| `POST` | `/api/haze-desks/group-by-tags` | — | Redistribuye en transacción los hazes entre escritorios según su tag principal (y los `Sin tag` al primer escritorio), limpiando `posX = null, posY = null` y eliminando escritorios vacíos. Si algún grupo desborda el viewport, el cliente invoca `split-overflow`. |
| `POST` | `/api/haze-desks/split-overflow` | `{ sourceDeskId: string, chunks: { name: string \| null, hazeIds: string[] }[] }` | Divide en transacción los hazes desbordados sin posición manual de `sourceDeskId` creando nuevos escritorios consecutivos (`order` desplazado/insertado tras `sourceDeskId`) y moviendo cada chunk con `posX = null, posY = null`. |
| `POST` | `/api/hazes/merge` | `{ hazeIds: string[] }` | Merge transaccional (§4). `hazeIds.length < 2` → `400`. Devuelve `{ id }` del haze resultante |
| `POST` | `/api/hazes/:id/ground` | `{ projectId?: string, projectName?: string }` | Ground individual transaccional (§4). `projectId` o `projectName` (create al vuelo, A7). Devuelve `{ docId }` |
| `POST` | `/api/hazes/ground-batch` | `{ hazeIds: string[], projectId?: string, projectName?: string }` | Ground batch transaccional (§4). Mismo contrato que individual pero para varios hazes, un solo proyecto. Devuelve `{ docIds: string[] }` |
| `GET` | `/api/tags` | — | Lista todos los tags (`{ id, name, color }[]`). Orden: `name` asc |
| `POST` | `/api/tags` | `{ name: string, color?: string \| null }` | Crea tag. Valida 1–50 chars + charset y clave de paleta `color` si se envía. Si ya existe (case-insensitive) devuelve el existente (`200`, no `201`). |
| `PATCH` | `/api/tags/:id` | `{ color: string \| null }` | Actualiza `Tag.color` contra la paleta predefinida (o `null` para quitarlo). Devuelve `{ id, name, color }`. |

### Notas

- **`DELETE /api/hazes/:id`:** borrado individual desde `HazeCard` en Overview (ver [`spec/overview.md`](spec/overview.md) R11/T12); el borrado también ocurre vía ground (A3) o merge (A5).
- **`tagIds` contra `Tag` (G4):** `POST /api/hazes` y `PATCH /api/hazes/:id` filtran `tagIds` contra la tabla `Tag` antes de crear las relaciones `HazeTag`; los ids inexistentes se ignoran silenciosamente (sin error). La UI solo envía ids existentes; el filtro protege el endpoint expuesto.
- **Tags en el ground:** el endpoint `ground` y `ground-batch` no reciben `tagIds`: los tags del doc son los que ya tiene el haze (B6 E16).
- **Título del doc al ground:** derivado de la primera línea no vacía del contenido (markdown eliminado, truncado a 100 caracteres + `…`), vía `deriveDocFromHaze` en `src/lib/hazeToDoc.ts` (A7 sub). Si el contenido está vacío o la primera línea no produce texto usable, el título es `"Untitled"`.
- **Proyecto al vuelo (A7 E8):** si `projectName` coincide case-insensitive con un proyecto existente, se usa el existente (no se crea duplicado).
- **Paleta de colores de tags (`src/lib/tagColors.ts`):** 8 claves predefinidas (`slate`, `blue`, `emerald`, `amber`, `rose`, `violet`, `cyan`, `orange`) con estilos para pill (fondo suave, borde/texto contrastado en light/dark) y color sólido/gradiente para la franja inferior de `HazeCard`. `GET /api/hazes` y `GET/PATCH /api/hazes/:id` incluyen `color` en cada item de `tags`.
- **Extracción de `linkPreview`:** helper server-side (`src/lib/linkPreviewServer.ts`; extracción/limpieza de URL client-safe en `src/lib/hazeLinkPreview.ts`) que detecta la primera URL `http(s)://` en `contentMdx`, valida contra SSRF (rechaza IPs privadas/loopback/link-local y puertos no estándar), hace `fetch` con timeout corto (p. ej. 3 s) y parsea `<meta property="og:*">` / `<title>` para guardar `{ url, domain, title?, description?, imageUrl? }` en `Haze.linkPreview`. Se ejecuta en segundo plano tras responder al guardado (o con caché/evitación de re-fetch si `linkPreview.url` no cambió) para no bloquear nunca el autosave; si falla o el origen bloquea el scraping, persiste `{ url, domain }` o `null` y la UI degrada a URL limpia.

## 4. Transacciones

### Ground individual / batch

```
1. Si `projectName`: lookup proyecto por `LOWER(name)`. Si no existe, `create` con `name=projectName`.
2. Crear doc: `Document { title, contentMdx, projectId, parentId: null, tags: haze.tags }`, con `{ title, contentMdx } = deriveDocFromHaze(haze.contentMdx)`.
   (Los tags se copian vía la relación `Tag` — mismo `Tag` global, no se duplica.)
3. Borrar haze + `HazeTag` relaciones.
```

Todo en una transacción. Si (2) falla, (1) se revierte. Si (3) falla, (1)+(2) se revierten y el haze sigue vivo.

### Merge

```
1. `contentMdx = hazes.map(h => h.contentMdx).join("\n---\n")` (orden de selección = orden de `hazeIds`).
2. `createdAt = min(hazes.createdAt)`, `updatedAt = now()`.
3. `tags = union(hazes.tags)` (sin dup).
4. Crear haze resultante.
5. Borrar hazes origen + `HazeTag`.
```

Todo en una transacción. Si el paso 4 falla, no se toca nada. Si el paso 5 falla, el paso 4 se revierte.

## 5. Fuzzy

Lib: `fuse.js` (o equivalente fzf-style). Umbral 0.6.

| Uso | Campo | Notas |
|---|---|---|
| Tag picker (Capture) | `Tag.name` | Lista de 4 items, scrollable. Exact match (case-insensitive) arriba y pre-seleccionado. "Create 'X' tag" en última posición salvo exact match. Sin resultados → "Create" preseleccionado |
| Project picker (Ground) | `Project.name` | Mismo mecanismo. "Create 'X' project" en última posición. Solo 1 selección |
| Filtro de texto (Overview) | `Haze.contentMdx` | Búsqueda directa (no dropdown). Umbral 0.6. Solo contenido, no tags |

## 6. Editor WYSIWYG

Reutiliza `@mdxeditor/editor` de Ground: mismo set de plugins que Ground, con la barra de herramientas vacía (B1, R2 de la spec). Slash-command disponible como en Ground.

- El componente `HazeEditor` (nuevo en `src/app/haze/`) configura `MDXEditor` con ese set y `toolbarPlugin({ toolbarContents: () => <></> })`. Ground no se toca.
- El contenido del haze es MDX válido por construcción del editor; no hay sanitización al groundear (A7 E10).
- **Autosave:** debounce 1–2 s + flush on `beforeunload` / `visibilitychange`. Al primer carácter, `POST /api/hazes`; en ediciones posteriores, `PATCH /api/hazes/:id`. Haze vacío = no existe en la DB (A2).
- **Auto-scroll:** solo cuando el caret está en el 80% inferior del viewport (B5). Implementación: escucha `scroll` + `selectionchange` en el editor; si `caretOffsetTop > 0.8 * editorHeight`, hacer `editor.scrollToBottom()`.

## 7. Routing

| Ruta | Vista | Notas |
|---|---|---|
| `/haze` | Overview | Landing de Haze. Grid + filtros + batch. `src/app/haze/page.tsx` |
| `/haze/capture` | Capture (haze nuevo) | `src/app/haze/capture/page.tsx` |
| `/haze/capture?haze=<id>` | Capture (haze existente) | Edición: mismo componente que `/haze/capture` con el haze cargado vía query param |
| `/ground` | Ground (ex `/`) | Se mueve Ground a `/ground` (D2). `GET /` renderiza directamente la sub-app de inicio configurada (ver `docs/product/spec/navigation.md` R2, `mobile-usability.md` §4) |

- Navegación Haze ↔ Ground: menú desplegable en el nombre de la app del header (`AppSwitcher`, `docs/product/spec/navigation.md`; sustituye el icono de D2 E20).
- **Overview reutilizable bajo el overlay (I5):** `OverviewView` vive en `src/app/haze/overview/OverviewView.tsx` y se monta una sola vez en `src/app/haze/layout.tsx`, compartida entre `/haze` (Overview) y `/haze/capture` (bajo el overlay, ver `capture.md` §6). El estado (`filters`/`selected`/…) sigue siendo local y se lee de `sessionStorage` al montar.
- **Overlay en Capture (I6):** en `src/app/haze/capture/page.tsx`, `HazeCapture` renderiza `<main>` con `<div data-testid="haze-capture-overlay" />` (`absolute inset-0 bg-black/45 pointer-events-auto z-20`) sobre `OverviewView` del layout. El header queda `z-40` (por encima del overlay: AppSwitcher y FullscreenButton operables; el botón de nuevo haze `disabled`). La card de haze + editor + footer queda `z-30` (sobre el overlay, operable). El overlay se aplica **siempre** en Capture (haze nuevo o existente). La entrada y la salida de Capture animan el overlay (fade de opacidad) y la card (transform + opacity) vía `useLayoutEffect` y `animateExitAndNavigate` en `HazeCapture.tsx`; con `prefers-reduced-motion: reduce` no hay animación y la navegación es inmediata (capture.md R33). El botón de nuevo haze es un componente compartido `NewHazeButton` con prop `disabled` (no dentro del `AppSwitcher`, `product/spec/navigation.md R3` intacto): `disabled` durante Capture, `variant="primary"` habilitado en Overview (`/haze`).
- **`Esc` en Capture:** a `/haze` con **flush** automático si hay contenido sin guardar (capture.md R26). No hay prompt de confirmación.
- Sin SSR/SSG para Haze: las vistas son client-side (autosave, filtros en vivo, TanStack Query).

## 8. Out of scope técnico

- Sin paginación en `GET /api/hazes` (D3).
- Sin endpoint de delete manual de hazes (§3).
- Sin endpoint de rename/delete de tags (A6 sub-2/sub-3).
- Sin endpoint de re-grounding (A3, B6 E15).
- Sin undo de merge / ground / batch ground (A5 E2, B6).
- Sin atajos de teclado de *formato* (B2 E12): Ctrl+K no funciona. Hay dos atajos de *flujo*: `Cmd/Ctrl+Enter` = guardar (flush si hay cambios) y navegar a `/haze`, `Esc` = a `/haze` con flush automático si hay contenido sin guardar (no hay prompt de confirmación). `Enter` en el editor inserta un salto de línea.
- Sin shift-click / rango de selección (C5).
- Sin persistencia de filtros entre sesiones (X# §1 functional).
- Sin shared package para tags / tema / MDX: Haze consume los mismos mecanismos de Ground (`usePrefersDark`, `@mdxeditor/editor`, `Tag` en la misma BD) sin extraer a un paquete.
