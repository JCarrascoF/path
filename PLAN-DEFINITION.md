# PLAN-DEFINITION — Ground

**Versión:** 1.0
**Estado:** Aprobado para generar `PLAN.md`
**Fuentes:** `product.md`, `first-draft.md`, `tech-definition.md`, `phase-1.md`, `docker-serving-md`

---

## 1. Visión y USP

**Ground** es un sistema operativo para el trabajo intelectual. Resuelve la disonancia entre la velocidad de la captura mental y la necesidad de estructura y ejecución.

> "Una interfaz para escupir ideas, un espacio para darles sentido, y una mecánica para ejecutarlas, todo en un solo lugar coherente."

**No es** un gestor de notas. Es un pipeline: **Sky → Ground → Steps**.

### Principios

1. **Separación estricta de estados mentales** — captura, documentación y ejecución son modos distintos con UIs distintas.
2. **Minimalismo funcional** — sin fantasía visual. Markdown puro para portabilidad.
3. **Single-user self-hosted** — MVP para un único usuario en servidor propio.

---

## 2. Arquitectura Conceptual (las 3 patas)

| Módulo | Nombre | Función | Estado del usuario | Fase |
|---|---|---|---|---|
| **Captura** | **Sky** | Volcado rápido de ideas, recuerdos, conceptos | Veloz, creativo, no lineal | 2 |
| **Documentación** | **Ground** | Espacio de trabajo: estructura, jerarquía, MD | Concentrado, analítico | **1** |
| **Ejecución** | **Steps** | Tareas con estado, fechas, prioridad | Operativo, urgente, lineal | 3 |

### Flujo de valor

```
Idea (Sky) → agrupación/merge → Proyecto (Ground) → Doc MD estructurado → Tareas (Steps)
```

**Order de implementación: Ground → Sky → Steps.** Ground primero porque es la base estructural sobre la que aterrizan las ideas y de la que nacen las tareas.

---

## 3. Stack Tecnológico

| Capa | Decisión | Notas |
|---|---|---|
| Frontend | **Next.js 14 (App Router) + React + Tailwind CSS** | Un solo contenedor sirve UI + API |
| Editor MD | **CodeMirror 6** | Ligero, extensible. Alternativa: Monaco |
| Render MD | `marked` + `DOMPurify` | Parseo seguro |
| State | **TanStack Query** (React Query) | Datos de servidor + cache |
| Backend | Next.js **API Routes** | Sin backend separado |
| BD | **PostgreSQL 16 + Prisma ORM** | Self-hosted, sin Supabase |
| LLM | **Fuera de scope** | No hay IA en el MVP |
| Infra | **Docker Compose** (app + db + adminer) | Ver §6 |
| Auth | **Fuera de scope Fase 1** | Single-user. Decisión pendiente para Fase 3 |

---

## 4. Modelo de Datos (unificado)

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
  contentMd   String   @db.Text @default("")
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
| `uuid()` para IDs | Consistente con phase-1.md; cuid() descartado |
| `Note.mergedFrom: String[]` | Preserva historia de merges sin perder contexto (punto crítico #2 de first-draft) |
| `Task.sourceDocId` con `onDelete: SetNull` | Si se borra el doc, la tarea sobrevive sin contexto |
| `Document.sourceTasks` | Relación inversa para sync doc↔tarea (Fase 3) |
| `Note.tags: String[]` | Array nativo de Postgres, sin tabla de tags |
| `Project.notes` | Notas crudas vinculadas al proyecto (Fase 2) |

### Reglas de negocio

1. **Grounding**: `POST /notes/:id/ground` NO borra la nota. Actualiza `projectId` y `isGrounded = true`, y crea un nuevo `Document` en el proyecto con el contenido de la nota.
2. **Jerarquía de docs**: `parentId = null` es raíz. La UI monta el árbol desde una lista plana.
3. **Sync tarea-doc** (Fase 3): si `Task.sourceDocId` existe y el doc cambia título, la tarea hereda el nuevo título (o al menos se alerta en UI).
4. **Ordenación**: `sortOrder` se reindexa entre hermanos al mover.

---

## 5. API (consolidada)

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
| `PUT` | `/api/docs/:id` | `{ title?, contentMd? }` | Actualizar |
| `PATCH` | `/api/docs/:id/move` | `{ newParentId?, newSortOrder? }` | Mover/reordenar |
| `DELETE` | `/api/docs/:id` | — | Eliminar (cascade hijos) |

> **Tree:** la API devuelve lista plana (`GET /api/projects/:id` → `docs: [{id, title, parentId, sortOrder, ...}]`). El frontend monta el árbol recursivamente.

### Fase 2 — Notas (Sky)

| Método | Endpoint | Body | Descripción |
|---|---|---|---|
| `GET` | `/api/notes?grounded=true/false` | — | Lista (filtro por estado) |
| `POST` | `/api/notes` | `{ content, tags? }` | Guardar idea rápida |
| `PUT` | `/api/notes/:id` | `{ content?, tags? }` | Editar |
| `POST` | `/api/notes/:id/ground` | `{ projectId?, newTitle? }` | Grounding: crea doc en proyecto, marca nota |
| `POST` | `/api/notes/:id/merge` | `{ targetNoteId }` | Merge: concatena contenido, actualiza `mergedFrom` |
| `DELETE` | `/api/notes/:id` | — | Eliminar |

### Fase 3 — Tareas (Steps)

| Método | Endpoint | Body | Descripción |
|---|---|---|---|
| `GET` | `/api/tasks?projectId=&status=` | — | Lista (filtros) |
| `POST` | `/api/projects/:id/tasks` | `{ title?, description?, dueDate?, sourceDocId? }` | Crear (si no title, hereda del doc) |
| `PUT` | `/api/tasks/:id` | `{ title?, description?, status?, dueDate? }` | Actualizar |
| `DELETE` | `/api/tasks/:id` | — | Eliminar |

---

## 6. Infraestructura (Docker-first)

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


---

## 7. Definición de Productos por Fase

### P1 — "The Ground" (Documentación) ⭐ INICIAL

**Objetivo:** Espacio de trabajo sólido donde el usuario estructura ideas en documentos Markdown jerárquicos.

**Qué SÍ incluye:**

1. CRUD de proyectos (crear, listar, renombrar, eliminar).
2. CRUD de documentos con jerarquía padre/hijo.
3. Reordenación (botones ↑↓ + API de move).
4. Editor Markdown con live preview (split view / solo editor / solo vista).
5. Autosave con debounce 2s + indicador (Saving… / Saved / Error).
6. Vista de árbol en sidebar.
7. Persistencia (reload sin pérdida).

**Qué NO incluye (out of scope):**

- Sky (captura), Steps (tareas), LLM, colab en tiempo real, export PDF, búsqueda global por contenido, drag-and-drop.

**UI/UX:**

| Zona | Descripción |
|---|---|
| Sidebar (izq) | Lista de proyectos. Al seleccionar, despliega tree de docs. |
| Header (arriba) | Breadcrumb `Proyecto > Doc > Subdoc`. Indicador autosave. Botón "+" (doc/subdoc). |
| Main (centro) | Editor MD. Split view por defecto. Toggle: split / editor / vista. |

**Interacciones clave:**

- Crear proyecto: botón "New Project" → prompt de título.
- Crear doc raíz: "+" junto al proyecto activo.
- Crear sub-doc: "+" junto a un doc seleccionado.
- Mover: botones ↑↓ en el tree (reindexa `sortOrder`).
- Editar: split view MD/render. Autosave 2s.
- Eliminar: confirmación dialog (cascade hijos).

**Sintaxis MD soportada (mínimo):** H1-H6, listas, bold/italic, enlaces, code blocks, blockquote.

**Estilo:**

- Editor: monoespaciada (JetBrains Mono / Fira Code).
- Preview: sans-serif (Inter / Roboto).
- Fondo editor: `#F5F5F5`. Sidebar: gris claro.

**Criterios de aceptación (DoD):**

- [ ] Crear proyecto.
- [ ] Crear doc raíz en proyecto.
- [ ] Crear sub-doc bajo doc.
- [ ] Árbol lateral refleja jerarquía correcta.
- [ ] Editar MD con preview en tiempo real.
- [ ] Reload → contenido y estructura persisten.
- [ ] Autosave sin pérdida de datos.
- [ ] Eliminar doc → hijos eliminados en cascada.
- [ ] Reordenar doc (↑↓) → `sortOrder` actualizado y persistido.

---

### P2 — "The Sky" (Captura)

**Objetivo:** Superficie de captura rápida y organizativa.

**Qué SÍ incluye:**

1. Pantalla de captura: campo de texto grande, sin ruido, sin sidebar.
2. Guardado de notas (`POST /api/notes`).
3. Lista de notas crudas (filtro: crudas / groundeables / todas).
4. Tags manuales (chips rápidos).
5. Botón **"Ground it"** → crea proyecto (o asigna a existente) + doc inicial.
6. Merge manual de notas (concatenación + `mergedFrom`).
7. Revert de merge (desvincular notas).

**Qué NO incluye:**

- Clasificación automática por IA.
- Detección de similitud/duplicados.
- Notificaciones push.

**UI/UX:**

- **Pantalla de captura:** textarea central, botón "Ground it", sin menús laterales.
- **Vista de gestión:** tabla/lista por fecha, badges de tags, acciones (edit, merge, ground, delete).

**Criterios de aceptación:**

- [ ] Guardar nota en < 3s.
- [ ] Tags manuales persisten.
- [ ] "Ground it" crea proyecto + doc con contenido de la nota.
- [ ] Merge concatena contenido y preserva `mergedFrom`.
- [ ] Revert de merge restaura notas.

---

### P3 — "The Steps" (Tareas)

**Objetivo:** Ejecución operativa. Tareas con estado, fechas y prioridad visual.

**Qué SÍ incluye:**

1. CRUD de tareas (título, descripción, estado, dueDate).
2. Vinculación a proyecto (obligatoria) y a doc de origen (`sourceDocId`, opcional).
3. Vista de lista de tareas ordenada por fecha/proyecto.
4. **Priorización visual**: resalte gradual según proximidad al dueDate.
5. Cambio de estado (PENDING → IN_PROGRESS → DONE / CANCELLED).
6. Crear tarea desde contexto de doc (hereda título/descripción).

**Qué NO incluye:**

- LLM / "AI Assist".
- Calendario/recordatorios push.
- Múltiples responsables.
- Subtareas.

**UI/UX:**

- Lista simple. Orden: dueDate ascendente, luego por proyecto.
- Resalte: CSS class dinámica por días restantes (≤3 días = rojo, ≤7 = ámbar, >7 = normal).

**Criterios de aceptación:**

- [ ] CRUD tareas completo.
- [ ] Tarea hereda título del doc si `sourceDocId` y sin título propio.
- [ ] Cambio de estado persiste.
- [ ] Resalte visual correcto por proximidad.

---

## 8. Decisiones Pendientes

| # | Decisión | Default (si no se resuelve) |
|---|---|---|
| 1 | Auth: ¿single-user sin auth? | **Sí, sin auth** en Fase 1-3 |
| 2 | Editor MD: CodeMirror 6 vs Monaco | **CodeMirror 6** (ligero) |
| 3 | Red: ¿Caddy/Nginx reverse proxy? | Para dogfooding: no. Para acceso externo: Caddy |
| 4 | Backups automáticos | `pg_dump` nightly script (fase post-MVP) |

---

## 9. Out of Scope Global (todas las fases)

- **IA / LLM** — No hay integración de inteligencia artificial en el MVP. (Ver `IDEAS.md` §IA/LLM)
- Multi-usuario / colab en tiempo real.
- Exportación a PDF.
- Búsqueda global por contenido (solo por título).
- Drag-and-drop (botones ↑↓ en MVP).
- Notificaciones push.
- Mobile nativo (responsive web sí).

---

## Siguiente paso

Con este documento aprobado → generar `PLAN.md` con unidades de implementación.

**Unidades planificadas (Fase 1):**

| Unidad | Contenido |
|---|---|
| U1 | Infra: docker-compose + Dockerfile + .env + Prisma setup |
| U2 | Schema + migraciones (Project, Document) |
| U3 | API: CRUD Projects (5 endpoints) |
| U4 | API: CRUD Docs + jerarquía + move (6 endpoints) |
| U5 | Frontend shell: layout (sidebar + header + main), sidebar con proyectos |
| U6 | Frontend: tree view de docs (montar, expandir/collapse, crear, reordenar) |
| U7 | Editor MD: CodeMirror 6 + split view + live preview + autosave |
| U8 | Polish + DoD: verificación de todos los criterios de aceptación |
