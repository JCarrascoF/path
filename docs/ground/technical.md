# Ground — Especificación Técnica

**Versión:** 1.0
**Objetivo:** Definir el "qué" técnico para el desarrollo de las tres fases del sistema. Este documento es canónico para el stack, el modelo de datos y la API.

## 1. Stack Tecnológico

| Capa | Decisión | Notas |
|---|---|---|
| Frontend | **Next.js 14 (App Router) + React + Tailwind CSS** | Un solo contenedor sirve UI + API |
| Editor MDX | **MDXEditor** (`mdx-editor` npm — React, MDX-native, componentes, MIT) | WYSIWYG por defecto + Split toggleable. Alternativas evaluadas: Novel (TipTap, HTML-canónico, round-trip MD débil), Milkdown (MD plano, no MDX, sin componentes) |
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

```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}

model Project {
  id          String   @id @default(uuid())
  name        String
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  documents   Document[]
  tasks       Task[]
  notes       Note[]
}

model Document {
  id          String   @id @default(uuid())
  title       String   @default("Untitled")
  contentMdx  String   @db.Text @default("")
  projectId   String
  parentId    String?
  sortOrder   Int      @default(0)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  project     Project   @relation(fields: [projectId], references: [id], onDelete: Cascade)
  parent      Document? @relation("DocHierarchy", fields: [parentId], references: [id], onDelete: SetNull)
  children    Document[] @relation("DocHierarchy")

  sourceTasks Task[]

  @@index([projectId])
  @@index([parentId])
}

model Task {
  id          String   @id @default(uuid())
  title       String
  description String?
  status      TaskStatus @default(PENDING)
  dueDate     DateTime?
  projectId   String
  sourceDocId String?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  project     Project  @relation(fields: [projectId], references: [id], onDelete: Cascade)
  sourceDoc   Document? @relation(fields: [sourceDocId], references: [id], onDelete: SetNull)
}

model Note {
  id          String   @id @default(uuid())
  content     String   @db.Text
  tags        String[]
  isGrounded  Boolean  @default(false)
  projectId   String?
  relatedTo   String?
  mergedFrom  String[] // IDs de notas absorbidas en merge
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  project     Project? @relation(fields: [projectId], references: [id], onDelete: SetNull)
}

enum TaskStatus {
  PENDING
  IN_PROGRESS
  DONE
  CANCELLED
}
```

### Decisiones sobre el modelo

| Decisión | Racional |
|---|---|
| `uuid()` para IDs | Consistente con `functional.md`; cuid() descartado |
| `Note.mergedFrom: String[]` | Preserva historia de merges sin perder contexto |
| `Task.sourceDocId` con `onDelete: SetNull` | Si se borra el doc, la tarea sobrevive sin contexto |
| `Document.sourceTasks` | Relación inversa para sync doc↔tarea (Fase 3) |
| `Note.tags: String[]` | Array nativo de Postgres, sin tabla de tags |
| `Project.notes` | Notas crudas vinculadas al proyecto (Fase 2) |
| `Document.contentMdx` (MDX canónico) | MDX = superset de MD. Portabilidad 1:1 para MD plano; lossy/placeholder para docs con componentes (export a MD plano → `IDEAS.md`). Backward-compat: MD plano ya escrito es MDX válido, no hay migración de contenido, solo rename de columna |

### Reglas de negocio

1. **Grounding:** `POST /notes/:id/ground` NO borra la nota. Actualiza `projectId` y `isGrounded = true`, y crea un nuevo `Document` en el proyecto con el contenido de la nota.
2. **Jerarquía de docs:** `parentId = null` es raíz. La UI monta el árbol desde una lista plana.
3. **Sync tarea-doc** (Fase 3): si `Task.sourceDocId` existe y el doc cambia título, la tarea hereda el nuevo título (o al menos se alerta en UI).
4. **Ordenación:** `sortOrder` se reindexa entre hermanos al mover.

## 3. API

### Fase 1 — Proyectos & Docs

| Método | Endpoint | Body | Descripción |
|---|---|---|---|
| `POST` | `/api/projects` | `{ name }` | Crear proyecto |
| `GET` | `/api/projects` | — | Lista de proyectos |
| `GET` | `/api/projects/:id` | — | Detalle + lista plana de docs |
| `PUT` | `/api/projects/:id` | `{ name? }` | Renombrar |
| `DELETE` | `/api/projects/:id` | — | Eliminar (cascade docs) |
| `POST` | `/api/projects/:id/docs` | `{ title? }` | Crear doc raíz |
| `POST` | `/api/docs/:id/children` | `{ title? }` | Crear sub-doc |
| `PUT` | `/api/docs/:id` | `{ title?, contentMdx? }` | Actualizar |
| `PATCH` | `/api/docs/:id/move` | `{ newParentId?, newSortOrder? }` | Mover/reordenar dentro del mismo proyecto |
| `PATCH` | `/api/docs/:id` | `{ projectId }` | Mover documento a la raíz de otro proyecto (reindexa ambos proyectos) |
| `DELETE` | `/api/docs/:id` | — | Eliminar (cascade hijos) |

> **Tree:** la API devuelve lista plana (`GET /api/projects/:id` → `docs: [{id, title, parentId, sortOrder, ...}]`). El frontend monta el árbol recursivamente. El DnD mueve a otro proyecto soltando en el nombre de proyecto; la colocación dentro de ese proyecto requiere seleccionarlo y realizar otro drag.

### Fase 2 — Notas (Haze)

| Método | Endpoint | Body | Descripción |
|---|---|---|---|
| `GET` | `/api/notes?grounded=true/false` | — | Lista (filtro por estado) |
| `POST` | `/api/notes` | `{ content, tags? }` | Guardar idea rápida |
| `PUT` | `/api/notes/:id` | `{ content?, tags? }` | Editar |
| `POST` | `/api/notes/:id/ground` | `{ projectId?, newTitle? }` | Grounding: crea doc en proyecto, marca nota |
| `POST` | `/api/notes/:id/merge` | `{ targetNoteId }` | Merge: concatena contenido, actualiza `mergedFrom` |
| `DELETE` | `/api/notes/:id` | — | Eliminar |

### Fase 3 — Tareas (Summit)

| Método | Endpoint | Body | Descripción |
|---|---|---|---|
| `GET` | `/api/tasks?projectId=&status=` | — | Lista (filtros) |
| `POST` | `/api/projects/:id/tasks` | `{ title?, description?, dueDate?, sourceDocId? }` | Crear (si no title, hereda del doc) |
| `PUT` | `/api/tasks/:id` | `{ title?, description?, status?, dueDate? }` | Actualizar |
| `DELETE` | `/api/tasks/:id` | — | Eliminar |

## 4. Infraestructura (Docker-first)

### Compose

```yaml
services:
  app:
    build: .
    ports: ["3000:3000"]
    environment:
      DATABASE_URL: postgresql://user:pass@db:5432/grounddb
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

### Migración de app + contenido (export/import)

El objetivo es exportar y restaurar la app junto con su contenido; el detalle del flujo está en [`product/app-migration.md`](../product/app-migration.md) y [`product/spec/app-migration.md`](../product/spec/app-migration.md) (R#/X#/T#). La implementación actual usa un paquete offline autocontenido (imagen Docker + dump de Postgres), descrito por la variante en `docs/ideas.md`; ese mecanismo es una decisión de implementación vigente, no una limitación del objetivo general.
