# 📂 Documento de Especificación: Fase 1 "The Ground"

**Subproducto:** Gestor de Documentación Markdown
**Objetivo:** Crear un espacio de trabajo sólido, jerárquico y editable donde el usuario pueda estructurar ideas, lo que servirá de base para las futuras fases de captura y tareas.
**MVP Goal:** "Poder crear un proyecto, añadir documentos con jerarquía, editarlos en Markdown con preview en vivo y guardarlos de forma persistente."

---

## 1. Alcance del MVP (Scope)

### ✅ Qué SÍ incluye

1.  **Gestión de Proyectos:**
    - Crear, listar y renombrear proyectos.
    - Un proyecto es el "contenedor padre" de los documentos.
2.  **Gestión de Documentos (Docs):**
    - Crear, renombrar y eliminar documentos dentro de un proyecto.
    - **Jerarquía:** Capacidad de crear sub-documentos (hijos) dentro de otros documentos (padres).
    - Reordenar documentos mediante drag-and-drop (o botones subir/bajar para simplificar el MVP).
3.  **Editor Markdown:**
    - Editor de texto simple con sintaxis Markdown.
    - **Live Preview:** Vista dividida o alternancia (Edición / Vista Renderizada).
    - **Autoguardado (Auto-save):** Persistencia del contenido sin necesidad de botón "Guardar" explícito (con indicador visual de estado: Guardando / Guardado).
4.  **Vista de Árbol (Tree View):**
    - Panel lateral izquierdo que muestra la estructura jerárquica de los documentos del proyecto activo.

### ❌ Qué NO incluye (Out of Scope para Fase 1)

- Captura rápida de ideas ("Sky").
- Gestión de tareas ("Steps").
- Integración de IA/LLM (por ahora, el editor es puro).
- Colaboración en tiempo real.
- Exportación a PDF (salvo copy-paste).
- Búsqueda global dentro del contenido (solo título por ahora).

---

## 2. Especificaciones de Producto (UX/UI)

### 2.1. Estructura de Pantalla

La interfaz se divide en tres zonas principales:

| Zona                    | Descripción                                                                                                                                                          |
| :---------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Sidebar (Izquierda)** | **Navegación Global.** Lista de Proyectos. Al seleccionar un proyecto, despliega el **Tree View** de sus documentos.                                                 |
| **Header (Superior)**   | **Contexto Actual.** Muestra el nombre del Proyecto y el camino actual del documento (ej: `Proyecto > Sección 1 > Subdoc`). Botón "+" para crear nuevo doc o subdoc. |
| **Main Area (Centro)**  | **El Editor.** Ocupa el mayor espacio. Contiene el input de Markdown y el preview.                                                                                   |

### 2.2. Interacciones Clave

#### A. Creación de Estructura

1.  **Crear Proyecto:** Botón "New Project" en el sidebar. Pide título.
2.  **Crear Documento:**
    - Botón "+" junto al proyecto activo (crea doc raíz).
    - Botón "+" junto a un documento seleccionado (crea sub-doc).
    - _Default:_ Título "Untitled Document".
3.  **Reordenar:**
    - _Opción Simple (MVP):_ Iconos de flecha (↑ ↓) para mover el doc actual arriba/abajo dentro de su nivel.
    - _Opción Avanzada (V2):_ Drag-and-drop en el árbol.

#### B. Edición de Contenido

1.  **Modo de Entrada:**
    - Default: **Split View** (Izquierda MD, Derecha Render).
    - Toggle: Switch para pasar a "Solo Editor" o "Solo Vista".
2.  **Sintaxis Soportada (Mínimo):**
    - Encabezados (H1-H6).
    - Listas (ordenadas y desordenadas).
    - Texto en negrita/cursiva.
    - Enlaces.
    - Bloques de código (code blocks).
    - Cita (blockquote).
3.  **Autoguardado:**
    - Debounce de 1-2 segundos tras dejar de escribir.
    - Indicador de estado en el header:
      - 💾 `Saving...` (gris, animado)
      - ✅ `Saved` (verde, fijo)

### 2.3. Paleta y Estilo

- **Fondo Editor:** Blanco o gris muy claro (#F5F5F5) para reducir fatiga visual.
- **Sidebar:** Fondo neutro (gris claro) para distinguir de la zona de trabajo.
- **Tipografía:**
  - _Editor:_ Monoespaciada (ej. `JetBrains Mono` o `Fira Code`) para el MD.
  - _Preview:_ Sans-serif legible (ej. `Inter` o `Roboto`) para el render.

---

## 3. Especificaciones Técnicas

### 3.1. Modelo de Datos (Schema SQL/ORM)

Necesitamos un modelo recursivo para los documentos.

```prisma
model Project {
  id        String   @id @default(uuid())
  name      String
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  docs      Document[]
}

model Document {
  id          String   @id @default(uuid())
  title       String   @default("Untitled")
  contentMd   String   @db.Text @default("")
  projectId   String
  parentId    String?  // FK a otro Document (recursivo)
  sortOrder   Int      @default(0)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  project     Project  @relation(fields: [projectId], references: [id], onDelete: Cascade)
  parent      Document? @relation("DocStructure", fields: [parentId], references: [id], onDelete: SetNull)
  children    Document[] @relation("DocStructure")

  @@index([projectId])
  @@index([parentId])
}
```

- _Nota:_ `sortOrder` es crucial para mantener el orden manual. Al crear un hijo, el `sortOrder` es 0. Al mover, se reindexa.

### 3.2. Endpoints de API (REST)

| Método   | Endpoint                 | Descripción                           | Body/Payload                      |
| :------- | :----------------------- | :------------------------------------ | :-------------------------------- |
| `POST`   | `/api/projects`          | Crear proyecto                        | `{ name: "Mi Proyecto" }`         |
| `GET`    | `/api/projects/:id/tree` | Obtener árbol completo de docs        | -                                 |
| `POST`   | `/api/projects/:id/docs` | Crear doc raíz                        | `{ title: "Intro" }`              |
| `POST`   | `/api/docs/:id/children` | Crear sub-doc                         | `{ title: "Subsection" }`         |
| `PUT`    | `/api/docs/:id`          | Actualizar título o contenido         | `{ title?, contentMd? }`          |
| `PATCH`  | `/api/docs/:id/move`     | Mover doc (cambiar padre o orden)     | `{ newParentId?, newSortOrder? }` |
| `DELETE` | `/api/docs/:id`          | Eliminar doc (y sus hijos en cascada) | -                                 |

### 3.3. Implementación del Editor Markdown

- **Librería Sugerida:** `CodeMirror 6` o `React-Markdown-Editor` (basado en CodeMirror/Monaco).
- **Lógica de Autoguardado:**

  ```javascript
  // Pseudocódigo React
  const [content, setContent] = useState(initialContent);
  const [status, setStatus] = useState("saved");

  useEffect(() => {
    if (status === "saved") return;

    const timer = setTimeout(() => {
      setStatus("saving");
      api
        .updateDoc(docId, { contentMd: content })
        .then(() => setStatus("saved"))
        .catch(() => setStatus("error"));
    }, 2000); // Debounce 2s

    return () => clearTimeout(timer);
  }, [content, status]);
  ```

- **Renderizado:**
  - Usar una librería de parsing MD (ej. `marked` o `remark`) para convertir `contentMd` a HTML seguro.
  - Aplicar estilos CSS para que el render se vea limpio (haciendo que H1 sea grande, bloques de código tengan fondo gris, etc.).

### 3.4. Gestión del Árbol (Frontend Logic)

- **Estructura de Datos en Estado:**
  - Mantener el árbol en memoria como una estructura recursiva:
  ```json
  {
    "id": "doc-1",
    "title": "Root",
    "children": [
      { "id": "doc-2", "title": "Child 1", "children": [] },
      {
        "id": "doc-3",
        "title": "Child 2",
        "children": [{ "id": "doc-4", "title": "Grandchild", "children": [] }]
      }
    ]
  }
  ```
- **Operaciones:**
  - _Add:_ Insertar en el array `children` del nodo padre.
  - _Remove:_ Filtrar el nodo por ID de los `children` del padre.
  - _Move:_ Quitar de `children` del padre actual, actualizar `parentId`, insertar en `children` del nuevo padre.

---

## 4. Plan de Iteración Inmediata (Sprint 0)

Para empezar a codear hoy:

1.  **Setup del Proyecto:**
    - Inicializar Next.js/Tailwind.
    - Configurar conexión a BD (Supabase/Postgres) con Prisma.
2.  **Migraciones:**
    - Ejecutar migraciones para `Project` y `Document`.
3.  **Backend Básico:**
    - Implementar `POST /projects` y `GET /projects`.
    - Implementar `GET /projects/:id/tree` (devolver la lista plana de docs y montar el árbol en el frontend, o devolver el árbol ya montado desde API. _Recomendación: devolver lista plana + montar en frontend para flexibilidad_).
4.  **Frontend Shell:**
    - Sidebar estático con lista de proyectos.
    - Área principal vacía.
5.  **Feature 1 (CRUD Docs):**
    - Botón "Crear Doc" que lanza API.
    - Listado de docs en sidebar (sin jerarquía aún, solo raíz).
    - Click en doc abre editor simple (textarea).
6.  **Feature 2 (Jerarquía y Editor MD):**
    - Añadir opción "Crear Subdoc".
    - Integrar Editor MD con Preview.
    - Implementar Auto-save.

---

## 5. Criterios de Aceptación (Definition of Done)

Para que la Fase 1 se considere completa y utilizable para dogfooding:

- [ ] Puedo crear un proyecto nuevo.
- [ ] Puedo crear un documento raíz dentro del proyecto.
- [ ] Puedo crear un sub-documento dentro del documento raíz.
- [ ] El árbol lateral refleja correctamente la jerarquía (Padre/Hijo).
- [ ] Puedo editar el contenido Markdown y ver el preview actualizado en tiempo real.
- [ ] Si recargo la página, el contenido y la estructura se mantienen (Persistencia).
- [ ] El autoguardado funciona sin pérdidas de datos.
- [ ] Puedo eliminar un documento y sus hijos se eliminan con él.

Este documento es tu biblia para los próximos 2-3 días de desarrollo. ¿Quieres que profundicemos en algún endpoint específico o en la librería de editor MD que elegirías?
