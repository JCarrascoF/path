# Ground — Especificación Técnica

**Versión:** 1.0
**Objetivo:** Definir el "qué" técnico para el desarrollo de las tres fases del sistema. Este documento es canónico para el stack, el modelo de datos y la API.

## 1. Stack Tecnológico

> **Ruta:** Ground se sirve en `/ground`. El root `/` redirige a `/haze` (ver `docs/haze/technical.md §7`). Los tests E2E navegan a `/ground` vía `APP` en `tests/helpers/project.ts`.

| Capa | Decisión | Notas |
|---|---|---|
| Frontend | **Next.js 14 (App Router) + React + Tailwind CSS** | Un solo contenedor sirve UI + API |
| Editor MDX | **MDXEditor** (`mdx-editor` npm — React, MDX-native, componentes, MIT) | Renderizado por defecto + selector Renderizado / Raw / Split. Alternativas evaluadas: Novel (TipTap, HTML-canónico, round-trip MD débil), Milkdown (MD plano, no MDX, sin componentes) |
| Render MDX | In situ (editor) + sanitize de componentes | No hay HTML persistente. Los componentes (`<Task>`) se registran como plugins; la salida se sanitiza |
| State | **TanStack Query** (React Query) | Datos de servidor + cache |
| Backend | Next.js **API Routes** | Sin backend separado |
| BD | **PostgreSQL 16 + Prisma ORM** | Self-hosted, sin Supabase |
| LLM | **Fuera de scope** | No hay IA en el MVP |
| Infra | **Docker Compose** (app + db + adminer) | Ver §4 |
| Auth | **Fuera de scope Fase 1** | Single-user. Decisión pendiente para Fase 3 |

## 1.5 Tema claro/oscuro

**Decisión:** seguir `prefers-color-scheme` del SO, sin toggle. La señal se expone como clase en `<html>` (`html.dark` / `html.light`), puesta por un hook `usePrefersDark()` basado en `matchMedia`: la app responde al cambio de preferencia sin recarga y las librerías de UI aplican sus tokens dark nativos bajo la clase.

- Tailwind: `darkMode: "class"` en `tailwind.config.ts`. Los componentes usan utilidades `dark:` donde el color cambia entre temas.
- `globals.css` define dos juegos de CSS custom properties (`:root` / `:root.dark`) para el preview Markdown (`.md-preview`) y la superficie WYSIWYG.
- MDXEditor: el tema se aplica vía la clase `.dark` en el contenedor del editor (patrón estándar de la lib). La lib define sus tokens dark bajo `.dark .mdxeditor` y `.mdxeditor .dark`; no necesita `prefers-color-scheme`. El texto WYSIWYG en dark usa el dark nativo de la lib (`var(--slate-12)` dark), no `var(--foreground)` de la app.
- Paleta (MVP, sin redesign): dark = `#1f1f1f` fondo, `#171717` sidebar, `#e6e6e6` texto, bordes `#30363d`, code bg `#161b22`, link `#58a6ff`.

**Out of scope (MVP):** override manual, persistencia de preferencia, transiciones/animaciones, paleta de code blocks propia, sincronización entre pestañas.

## 2. Modelo de Datos

### Schema Prisma

Fuente de verdad: `prisma/schema.prisma`. Se reproduce aquí para lectura; si
divergen, manda el archivo.

```prisma
generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
}

datasource db {
  provider = "postgresql"
}

model Project {
  id        String     @id @default(cuid())
  name      String
  createdAt DateTime   @default(now())
  updatedAt DateTime   @updatedAt
  docs      Document[]

  @@map("projects")
}

model Document {
  id         String        @id @default(cuid())
  title      String        @default("Untitled")
  contentMdx String        @default("")
  parentId   String?
  projectId  String
  sortOrder  Int           @default(0)
  createdAt  DateTime      @default(now())
  updatedAt  DateTime      @updatedAt
  project    Project       @relation(fields: [projectId], references: [id], onDelete: Cascade)
  parent     Document?     @relation("DocHierarchy", fields: [parentId], references: [id], onDelete: Cascade)
  children   Document[]    @relation("DocHierarchy")
  docTags    DocumentTag[]

  @@index([projectId])
  @@index([parentId])
  @@map("documents")
}

model Haze {
  id         String    @id @default(cuid())
  contentMdx String    @default("")
  createdAt  DateTime  @default(now())
  updatedAt  DateTime  @updatedAt
  hazeTags   HazeTag[]

  @@index([createdAt(sort: Desc)])
  @@map("hazes")
}

model Tag {
  id        String        @id @default(cuid())
  name      String        @unique
  createdAt DateTime      @default(now())
  hazeTags  HazeTag[]
  docs      DocumentTag[]

  @@index([name(sort: Desc)])
  @@map("tags")
}

model DocumentTag {
  doc   Document @relation(fields: [docId], references: [id], onDelete: Cascade)
  tag   Tag      @relation(fields: [tagId], references: [id], onDelete: Cascade)
  docId String
  tagId String

  @@id([docId, tagId])
  @@index([tagId])
  @@map("document_tags")
}

model HazeTag {
  haze  Haze @relation(fields: [hazeId], references: [id], onDelete: Cascade)
  tag   Tag  @relation(fields: [tagId], references: [id], onDelete: Cascade)
  hazeId String
  tagId  String

  @@id([hazeId, tagId])
  @@index([tagId])
  @@map("haze_tags")
}
```

### Decisiones sobre el modelo

| Decisión | Racional |
|---|---|
| `cuid()` para IDs | Ordenable y sin colisiones, coherente con las sub-apps existentes |
| `@@map` en snake_case plural | Convención de nombres en la base de datos (`projects`, `documents`, `haze_tags`) |
| `Document.contentMdx` (MDX canónico) | MDX = superset de MD. Portabilidad 1:1 para MD plano; lossy/placeholder para docs con componentes |
| `Document.parent` con `onDelete: Cascade` | Borrar un documento borra su subárbol; es el comportamiento definido en `functional.md §5` |
| `Haze` sin tabla de notas aparte | La idea capturada es una fila con `contentMdx`; los tags van por pivote |
| `Tag` transversal con pivote por entidad | `HazeTag` y `DocumentTag`; Summit añade `CardTag` (`summit/technical.md §2`) |
| **Sin modelo `Task` en Ground** | La tarea es `Card` y vive en Summit. Ground no duplica entidades de otra sub-app |
| **`Card.sourceDocumentId` con `onDelete: SetNull`** | Si se borra el doc, la tarea sobrevive sin procedencia |
| `<Task>` como componente del editor | Vive en la capa de contenido (`src/components/MarkdownEditor.tsx`), no en el modelo de datos |

### Reglas de negocio

1. **Grounding:** `POST /api/hazes/:id/ground` es una transacción que crea un `Document` raíz en el proyecto destino (título derivado de la primera línea del contenido del haze, hereda los tags del haze) y **elimina el haze** con sus `HazeTag`. Ver [`haze/functional.md §3.6`](../haze/functional.md).
2. **Jerarquía de docs:** `parentId = null` es raíz. La UI monta el árbol desde una lista plana.
3. **Tareas del documento (Fase 3):** no hay sincronización. El documento **lee** las cards cuyo `sourceDocumentId` es él, en el render (lista derivada, `spec/doc-tasks.md` §1). El MDX guarda solo `cardId` en los nodos `<Task>`: ni el título ni el estado se copian al contenido. Ver [`summit/technical.md §2`](../summit/technical.md).
4. **Ordenación:** `sortOrder` se reindexa entre hermanos al mover.

## 3. API

Contratos en `src/app/api/**/route.ts`. Tabla de rutas existentes:

| Método | Endpoint | Propósito |
|---|---|---|
| `GET` | `/api/projects` | Listar proyectos |
| `POST` | `/api/projects` | Crear proyecto |
| `GET` | `/api/projects/:id` | Proyecto con su árbol de documentos |
| `PUT` | `/api/projects/:id` | Renombrar proyecto |
| `DELETE` | `/api/projects/:id` | Borrar proyecto (cascade documentos) |
| `POST` | `/api/projects/:id/docs` | Crear documento raíz en el proyecto |
| `GET` | `/api/docs/:id` | Documento por id (resuelve `?doc=` y enlaces profundos) |
| `PUT` | `/api/docs/:id` | Renombrar / guardar contenido |
| `PATCH` | `/api/docs/:id` | Actualización parcial |
| `DELETE` | `/api/docs/:id` | Borrar documento (cascade hijos) |
| `POST` | `/api/docs/:id/children` | Crear sub-documento |
| `PATCH` | `/api/docs/:id/move` | Mover: `parentId` + `sortOrder` (reindexado) |
| `GET` | `/api/hazes` | Listar hazes (filtros: texto, tags, fecha) |
| `POST` | `/api/hazes` | Crear haze |
| `GET` | `/api/hazes/:id` | Haze con sus tags |
| `PATCH` | `/api/hazes/:id` | Editar contenido y tags |
| `POST` | `/api/hazes/:id/ground` | Grounding a un proyecto (regla 1) |
| `POST` | `/api/hazes/ground-batch` | Grounding en bloque |
| `POST` | `/api/hazes/merge` | Fusionar hazes |
| `GET` | `/api/tags` | Listar tags |
| `POST` | `/api/tags` | Crear tag (validación en `api/tags/lib.ts`) |
| `GET` | `/api/health` | Healthcheck |

### Fase 3 — Tareas en el documento (Summit)

Endpoints de cards (`/api/cards`, `/api/columns`, …) pertenecen a Summit: ver [`summit/technical.md §3`](../summit/technical.md). Ground solo expone la lectura que necesita el documento.

| Método | Endpoint | Body | Descripción |
|---|---|---|---|
| `GET` | `/api/docs/:id/tasks` | — | Lista derivada: cards con `sourceDocumentId = :id` (incluye archivadas al final, orden por columna y posición) |

Crear una tarea desde el documento no necesita endpoint propio: la UI resuelve la
primera columna con `GET /api/summit/board` y usa `POST /api/cards` con
`sourceDocumentId` (ver `spec/doc-tasks.md` §2). El bloque `<Task>` pinta datos
vivos en el render y lee la card con `GET /api/cards/:id`.

### Enlace profundo `?doc=<id>`

`/ground?doc=<id>` abre Ground con ese documento seleccionado y su proyecto
activo (ver [`product/spec/navigation.md §3`](../product/spec/navigation.md)). La
URL se mantiene sincronizada con el documento abierto (`router.replace`). Un id
inexistente o borrado deja Ground sin documento seleccionado y sin error. El
selector vive en `src/app/ground/page.tsx` (wrapper `<SearchParams>`).

## 4. Infraestructura (Docker-first)

### Compose

```yaml
services:
  app:
    build: .
    ports: ["3000:3000"]
    environment:
      DATABASE_URL: postgresql://ground:ground@db:5432/ground?schema=public
    depends_on: [db]
    restart: unless-stopped

  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: user
      POSTGRES_PASSWORD: pass
      POSTGRES_DB: grounddb
    volumes: [postgres_data:/var/lib/postgresql/data]
    restart: always

  adminer:
    image: adminer
    ports: ["8080:8080"]
    restart: always

volumes:
  postgres_data:
```

### Reglas

- `DATABASE_URL` vía env, nunca hardcoded.
- Migraciones: `npx prisma migrate deploy && npm start` en el CMD.
- **No exponer 5432** a internet en producción.
- Dev: volumen `.:/app` para hot-reload con `npm run dev`.
