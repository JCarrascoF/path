# 📂 Documento de Especificación: Fase 1 "The Ground"

**Subproducto:** Gestor de Documentación MDX
**Objetivo:** Crear un espacio de trabajo sólido, jerárquico y editable donde el usuario pueda estructurar ideas, lo que servirá de base para las futuras fases de captura y tareas.
**MVP Goal:** "Poder crear un proyecto, añadir documentos con jerarquía, editarlos en MDX (Markdown + componentes) con edición WYSIWYG y guardarlos de forma persistente."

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
3.  **Editor MDX (WYSIWYG):**
    - Editor **WYSIWYG por defecto**: se escribe sobre el texto ya renderizado (estilo Typora), sin MD crudo visible.
    - **Modo Split toggleable**: el usuario puede alternar a una vista dividida (MDX crudo + render); la preferencia se persiste (`localStorage`).
    - **MD plano (GFM) + componentes MVP:** el contenido canónico es MDX — Markdown plano más un conjunto pequeño de componentes embebidos (MVP: `<Task>`).
    - **Autoguardado (Auto-save):** Persistencia del contenido sin necesidad de botón "Guardar" explícito (con indicador visual de estado: Guardando / Guardado).
4.  **Vista de Árbol (Tree View):**
    - Panel lateral izquierdo que muestra la estructura jerárquica de los documentos del proyecto activo.

### ❌ Qué NO incluye (Out of Scope para Fase 1)

- Captura rápida de ideas ("Haze").
- Gestión de tareas ("Summit") como tablero: el kanban vive en Summit. Ground solo **muestra** las tareas que un documento originó y permite **crearlas** (§2.4, `spec/doc-tasks.md`).
- **MDX completo** (arbitrario JSX + expresiones JavaScript): solo el subconjunto GFM + el conjunto controlado de componentes.
- **Export a MD plano** de docs con componentes (1:1 para MD plano; lossy/placeholder para componentes).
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
| **Header (Superior)**   | **Contexto Actual.** Muestra la ruta del documento activo como breadcrumb (`Proyecto / Sección 1 / Subdoc`). Botón "+" para crear nuevo doc o subdoc. Ver `spec/doc-tree.md`. |
| **Main Area (Centro)**  | **El Editor MDX.** Ocupa el mayor espacio. WYSIWYG por defecto (edición sobre el render) + modo Split toggleable. Ver `spec/mdx-editor.md`.                    |

### 2.2. Interacciones Clave

#### A. Creación de Estructura

1.  **Crear Proyecto:** Botón "New Project" en el sidebar. Pide título.
2.  **Crear Documento:**
    - Botón "+" junto al proyecto activo (crea doc raíz).
    - Botón "+" junto a un documento seleccionado (crea sub-doc).
    - _Default:_ Título "Untitled Document".
3.  **Reordenar y mover documentos:** drag-and-drop en el árbol para reordenar documentos, moverlos bajo otro documento del mismo proyecto o moverlos a la raíz de otro proyecto soltándolos sobre su nombre. Para colocar un documento movido dentro del árbol de destino, primero se selecciona el proyecto destino y luego se hace un segundo drag. Cambiar el proyecto activo mientras se arrastra queda fuera del MVP.

#### B. Edición de Contenido

1.  **Modo de Entrada:**
    - **Default: WYSIWYG.** El usuario escribe sobre el texto renderizado (los bloques se ve como el resultado final mientras se escribe).
    - **Toggle Split:** el usuario puede activar el modo Split (MDX crudo + render lado a lado). La preferencia se persiste en `localStorage` y se aplica a todos los docs.
2.  **Sintaxis Soportada (Mínimo):**
    - Encabezados (H1-H6).
    - Listas (ordenadas y desordenadas).
    - **Listas de tareas** (checkboxes; GFM).
    - Texto en negrita/cursiva.
    - Enlaces.
    - Bloques de código (code blocks).
    - Cita (blockquote).
    - **Componente `<Task cardId="…">`**: bloque embebido que **referencia** una card de Summit y muestra su estado real (título, columna, prioridad, vencimiento). El título se edita en Summit, no en el componente. Ver `spec/doc-tasks.md` y `spec/mdx-editor.md §2`.
3.  **Autoguardado:**
    - Debounce de 1-2 segundos tras dejar de escribir.
    - Indicador de estado en el header:
      - 💾 `Saving...` (gris, animado)
      - ✅ `Saved` (verde, fijo)

### 2.3. Paleta y Estilo

- **Fondo Editor:** Blanco o gris muy claro (#F5F5F5) para reducir fatiga visual.
- **Sidebar:** Fondo neutro (gris claro) para distinguir de la zona de trabajo.
- **Tema claro/oscuro (MVP):** La app sigue `prefers-color-scheme` del SO. No hay toggle manual, ni override persistente, ni animaciones de transición (todo out of scope para MVP; se decide después si se añade override).
- **Señal de tema (clase en `<html>`):** La app expone la señal de tema como una clase en el DOM (`html.dark` / `html.light`) en lugar de depender solo de `@media (prefers-color-scheme)`, siguiendo el patrón estándar de librerías de UI (Tailwind, Chakra, Radix, Mantine, MDXEditor). Esto permite que las librerías que soportan tema apliquen sus tokens dark nativos sin parches (p. ej., MDXEditor). El tema sigue leyendo `prefers-color-scheme` del SO; no hay toggle manual (ver `spec/theme.md` X12).
- **Tipografía:**
  - _Editor (Split):_ Monoespaciada (ej. `JetBrains Mono` o `Fira Code`) para el MDX crudo.
  - _Editor (WYSIWYG) / Preview:_ Sans-serif legible (ej. `Inter` o `Roboto`) para el render.

### 2.4. Tareas del documento (puente con Summit)

Un documento es el **origen** de tareas y, a la vez, su **lector**. Ground no almacena estado de tareas ni lo sincroniza: lo lee de Summit en el render.

- **Lista derivada de tareas:** el documento muestra las cards cuyo documento de origen es ese documento. Es de solo lectura. Incluye también las archivadas, atenuadas al final, y marca de forma discreta las que además están citadas en el texto.
- **Crear tarea desde el documento:** acción sobre el documento; el título de la card es el texto seleccionado en el editor (o vacío si no hay selección) y la card se crea al final de la primera columna de Summit.
- **Componente `<Task cardId="…">`:** se inserta en el contenido y renderiza la card real en vivo. Si la card ya no existe, el bloque muestra un estado explícito ("tarea eliminada") sin romper el documento. Borrar el nodo pregunta si se borra solo el texto o también la card.
- **Sin copia de contenido:** el MDX guarda el vínculo, nunca el título ni el estado. No hay doble fuente de verdad.

El contrato de aceptación vive en `spec/doc-tasks.md`; el componente como plugin del editor, en `spec/mdx-editor.md §2`.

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
  contentMdx  String   @db.Text @default("")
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
- _Nota:_ `contentMdx` es el campo canónico. MD plano es MDX válido, así que los docs existentes (escritos como MD) no requieren migración de contenido, solo de la columna.

### 3.2. Endpoints de API (REST)

| Método   | Endpoint                 | Descripción                           | Body/Payload                       |
| :------- | :----------------------- | :------------------------------------ | :--------------------------------- |
| `POST`   | `/api/projects`          | Crear proyecto                        | `{ name: "Mi Proyecto" }`          |
| `GET`    | `/api/projects/:id/tree` | Obtener árbol completo de docs        | -                                  |
| `POST`   | `/api/projects/:id/docs` | Crear doc raíz                        | `{ title: "Intro" }`               |
| `POST`   | `/api/docs/:id/children` | Crear sub-doc                         | `{ title: "Subsection" }`          |
| `PUT`    | `/api/docs/:id`          | Actualizar título o contenido         | `{ title?, contentMdx? }`          |
| `PATCH`  | `/api/docs/:id/move`     | Mover doc (cambiar padre o orden)     | `{ newParentId?, newSortOrder? }`  |
| `DELETE` | `/api/docs/:id`          | Eliminar doc (y sus hijos en cascada) | -                                  |

### 3.3. Implementación del Editor MDX

- **Librería Sugerida:** `@mdxeditor/editor` (MDXEditor v4.x, React, MDX-native) — soporta componentes embebidos como plugins. **Nota:** la lib npm `mdx-editor` está abandonada; el paquete activo es `@mdxeditor/editor` (fork, React 18/19). Alternativas evaluadas: Novel (TipTap, HTML-canónico, round-trip MD débil), Milkdown (MD plano, no MDX, sin componentes). Ver `docs/ground/technical.md §1`.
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
        .updateDoc(docId, { contentMdx: content })
        .then(() => setStatus("saved"))
        .catch(() => setStatus("error"));
    }, 500); // Debounce 500ms (spec mdx-editor.md R10)

    return () => clearTimeout(timer);
  }, [content, status]);
  ```

- **Renderizado:**
  - El editor MDX renderiza in situ (WYSIWYG): no hay HTML persistente; el render es una vista del MDX en memoria.
  - Los componentes (`<Task>`) se registran como plugins del editor.
  - La salida del render se sanitiza (componentes y HTML solo de los plugins declarados; nada de HTML arbitrario).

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
6.  **Feature 2 (Jerarquía y Editor MDX):**
    - Añadir opción "Crear Subdoc".
    - Integrar Editor MDX (WYSIWYG + Split toggleable).
    - Implementar Auto-save.

---

## 5. Criterios de Aceptación

Capacidades observables que definen la Fase 1. El contrato de verificación de cada
una son los `T#` de las specs de `spec/` (no se mantiene aquí una lista de estado).

- Puedo crear un proyecto nuevo.
- Puedo crear un documento raíz dentro del proyecto.
- Puedo crear un sub-documento dentro del documento raíz.
- El árbol lateral refleja correctamente la jerarquía (Padre/Hijo).
- Puedo editar el contenido MDX en modo WYSIWYG (escribir sobre el render) y ver el cambio al momento.
- Puedo alternar a modo Split (MDX crudo + render) y la preferencia se recuerda.
- Puedo insertar un componente `<Task>` y ver el estado real de la tarea que crea.
- Puedo ver en un documento la lista de las tareas que originó, con su estado actual.
- Si recargo la página, el contenido y la estructura se mantienen (Persistencia).
- El autoguardado funciona sin pérdidas de datos.
- Puedo eliminar un documento y sus hijos se eliminan con él.
