### 📄 Documento 2: Especificación Técnica (MVP)

**Título:** Ground: Arquitectura Técnica y Especificación del MVP
**Versión:** 1.0
**Objetivo:** Definir el "Qué" técnico para el desarrollo de la Fase 1 y 2.

#### 1. Stack Tecnológico Sugerido (Baseline)

- **Frontend:** Next.js (React) + Tailwind CSS.
  - _Editor MD:_ CodeMirror 6 o Monaco (configuración ligera).
  - _State Management:_ Zustand o React Query (para gestionar datos de servidor y cache).
- **Backend:** Node.js (Fastify o Express) o Next.js API Routes.
- **Base de Datos:** PostgreSQL (con Prisma ORM) o Supabase.
- **IA (LLM):** API de un LLM ligero (ej. Llama 3 8B, Mistral, o GPT-3.5-turbo vía API) para sugerencias.
- **Hosting:** Vercel (Frontend) + Railway/Render (Backend) o Supabase (BD + Auth).

#### 2. Modelo de Datos (Schema)

```prisma
// Prisma Schema (Ejemplo)

model Project {
  id          String   @id @default(cuid())
  title       String
  description String?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  documents   Document[]
  tasks       Task[]
  notes       Note[] // Notas crudas vinculadas
}

model Document {
  id          String   @id @default(cuid())
  title       String
  contentMd   String   @db.Text
  projectId   String
  parentId    String?  // Para jerarquía anidada
  sortOrder   Int      @default(0)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  project     Project  @relation(fields: [projectId], references: [id], onDelete: Cascade)
  parent      Document? @relation("DocHierarchy", fields: [parentId], references: [id], onDelete: SetNull)
  children    Document[] @relation("DocHierarchy")
}

model Task {
  id          String   @id @default(cuid())
  title       String
  description String?
  status      TaskStatus @default(PENDING)
  dueDate     DateTime?
  projectId   String   @relation(fields: [projectId], references: [id], onDelete: Cascade)
  sourceDocId String?  // Opcional: referencia al doc donde nació
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  project     Project  @relation(fields: [projectId], references: [id])
}

model Note {
  id          String   @id @default(cuid())
  content     String   @db.Text // La idea cruda
  tags        String[] // Array de tags simples
  isGrounded  Boolean  @default(false) // ¿Se ha procesado ya?
  projectId   String?  // Si se ha asignado a un proyecto
  relatedTo   String?  // ID de otra nota (similitud)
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

#### 3. Endpoints de API (MVP)

**Proyectos & Docs**

- `GET /api/projects` - Lista de proyectos.
- `POST /api/projects` - Crear proyecto.
- `GET /api/projects/:id` - Detalle proyecto + Árbol de docs.
- `POST /api/projects/:id/documents` - Crear doc en proyecto.
- `PUT /api/documents/:id` - Actualizar contenido MD o título.
- `DELETE /api/documents/:id` - Eliminar doc.

**Notas (Sky)**

- `GET /api/notes` - Lista de notas crudas (filtro por `isGrounded`).
- `POST /api/notes` - Guardar idea rápida.
  - _Body:_ `{ content, tags? }`
  - _Logic:_ Tras guardar, disparar job async al LLM.
- `POST /api/notes/:id/ground` - Marcar como procesada y opcionalmente mover a proyecto.
  - _Body:_ `{ projectId?, newTitle? }`

**Tareas (Steps)**

- `GET /api/tasks?projectId=xxx` - Lista de tareas del proyecto.
- `POST /api/projects/:id/tasks` - Crear tarea.
  - _Body:_ `{ title, description?, dueDate? }`
  - _Logic:_ Si no hay título, intentar extraerlo del `sourceDocId`.

#### 4. Lógica de IA (LLM Integration)

**Trigger 1: Post-Captura (Sky)**

- **Input:** Texto de la nueva `Note`.
- **Prompt:** "Analiza esta nota. 1. Genera 3 tags relevantes. 2. Busca en la base de datos notas similares (embeddings o keyword search simple) y devuelve sus IDs."
- **Output:** `{ tags: ["web", "ui"], similarNoteIds: ["123"] }`
- **Acción:** Guardar tags. Si hay similares, mostrar badge "Posible duplicado" en la UI de gestión.

**Trigger 2: Post-Edición de Doc (Ground)**

- **Input:** Contenido MD del documento activo.
- **Prompt:** "Resume este documento en 3 puntos clave. Sugiere una estructura de headings si parece desordenado."
- **Output:** JSON con resúmenes o sugerencias.
- **UI:** Botón "AI Assist" en el editor que muestra un panel lateral con las sugerencias.

#### 5. Definición de MVP (Scope de Desarrollo)

**Fase 1: The Ground (Documentación)**

1.  Autenticación simple (Email/Magic Link).
2.  CRUD de Proyectos.
3.  CRUD de Documentos Markdown con jerarquía (nested).
4.  Editor MD funcional con autosave.
5.  Vista de árbol de archivos.

**Fase 2: The Sky (Captura)**

1.  Pantalla de capturas rápida.
2.  Guardado de notas.
3.  Lista de notas crudas.
4.  Botón "Ground" que crea un nuevo Proyecto vacío y mueve la nota al primer doc.

**Fase 3: The Steps (Tareas)**

1.  CRUD de tareas.
2.  Vinculación a proyecto.
3.  Vista de lista de tareas con ordenación por fecha.

#### 6. Reglas de Negocio Clave

1.  **Sincronización Tarea-Doc:** Si una tarea se crea con `sourceDocId`, el `title` de la tarea debe ser sincronizado con el `title` del doc si el doc cambia (o al menos alertar).
2.  **Jerarquía de Docs:** Un doc sin `parentId` es raíz. Un doc con `parentId` es hijo. La UI debe mostrar esto como un árbol.
3.  **Grounding:** Pasar de `Note` a `Project` no debe borrar la nota, sino actualizar su `projectId` y `isGrounded = true`.
