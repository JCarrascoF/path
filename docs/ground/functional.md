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
    - **Selector de modo Renderizado / Raw / Split**: el usuario alterna entre WYSIWYG (Renderizado, por defecto), MDX crudo (Raw) o vista dividida (Split); la preferencia se persiste (`localStorage`).
    - **Markdown escapado**: si al pegar texto plano o al abrir un documento/haze se detecta Markdown escapado, se ofrece una confirmación con vista previa (Procesado/Original) y limpieza opcional; nada se reescribe silenciosamente.
    - **Markdown sin escapar**: al pegar texto plano con estructura clara de Markdown (headings, listas, citas, cercas, tablas o heading + formato inline), fuera de bloques/inline de código, se inserta directamente como Markdown renderizado, sin diálogo de confirmación ni escape de marcadores (`spec/mdx-editor.md` R23).
    - **MD plano (GFM) + componentes MVP:** el contenido canónico es MDX — Markdown plano más un conjunto pequeño de componentes embebidos (MVP: `<Task>`).
    - **Autoguardado (Auto-save):** Persistencia del contenido sin necesidad de botón "Guardar" explícito (con indicador visual de estado: Guardando / Guardado).
4.  **Vista de Árbol (Tree View):**
    - Panel lateral izquierdo que muestra la estructura jerárquica de los documentos del proyecto activo.
5.  **Adjuntos (imágenes y archivos):**
    - Adjuntar imágenes inline en el editor MDX y archivos en el documento siguiendo [`docs/product/spec/attachments.md`](../product/spec/attachments.md).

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
| **Sidebar (Izquierda)** | **Navegación Global.** Lista de Proyectos desplegable en árbol: cada proyecto tiene flecha para desplegar/colapsar sus documentos independientemente; click en el nombre despliega/colapsa y activa el proyecto. Ver `spec/project-tree.md` y `spec/doc-tree.md`. |
| **Header (Superior)**   | **Contexto Actual.** Muestra la ruta del documento activo como breadcrumb (`Proyecto / Sección 1 / Subdoc`). Botón "+" para crear nuevo doc o subdoc. Ver `spec/doc-tree.md`. |
| **Main Area (Centro)**  | **Ground Home o Editor MDX.** Sin documento activo muestra **Ground Home** (recientes, estantería de proyectos y creación rápida; ver `spec/ground-home.md`). Con documento activo muestra el editor WYSIWYG (Renderizado, por defecto) con selector de modo Renderizado / Raw / Split. Ver `spec/mdx-editor.md`. |

### 2.2. Interacciones Clave

#### A. Creación de Estructura

1.  **Crear Proyecto:** Botón "New Project" en el sidebar. Pide título.
2.  **Crear Documento:**
    - Botón `+` en la fila de cada proyecto (crea doc raíz en ese proyecto) o desde el menú contextual del proyecto.
    - Botón `+` junto a un documento (crea sub-doc).
    - _Default:_ Título "Nuevo documento".
3.  **Reordenar y mover documentos:** drag-and-drop en el árbol para reordenar documentos, moverlos bajo otro documento del mismo proyecto o moverlos a la raíz de otro proyecto soltándolos sobre su nombre. Para colocar un documento movido dentro del árbol de destino, primero se selecciona el proyecto destino y luego se hace un segundo drag. Cambiar el proyecto activo mientras se arrastra queda fuera del MVP.

#### B. Edición de Contenido

1.  **Modo de Entrada:**
    - **Default: WYSIWYG.** El usuario escribe sobre el texto renderizado (los bloques se ve como el resultado final mientras se escribe).
    - **Selector de modo:** el usuario puede alternar entre `Renderizado` (por defecto), `Raw` (MDX crudo) y `Split` (MDX crudo + render lado a lado). La preferencia se persiste en `localStorage` y se aplica a todos los docs.
    - **Ancho de lectura:** en `Renderizado` (desktop), un switch junto al selector alterna entre columna central por defecto y ancho completo, persistido en `localStorage` (`spec/mdx-editor.md` R9).
    - **Copiar contenido:** botón de un clic junto al título del documento para copiar al portapapeles el cuerpo MDX actual del editor (`spec/mdx-editor.md §5`).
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

### 2.5. Subdocumentos en el documento padre

Un documento padre puede mostrar el índice clicable de sus **hijos directos** dentro de su propia vista (estilo Notion):

- **Sección derivada bajo el título:** visible por defecto cuando el documento tiene hijos directos y configurable por documento (`showSubdocs`). Se oculta automáticamente si el texto ya incluye `<Subdocs />`.
- **Bloque `<Subdocs />` en MDX:** componente opcional embebido en cualquier punto del contenido; lee los hijos directos en vivo sin duplicar datos en el Markdown.

El contrato completo vive en [`spec/doc-subdocs.md`](spec/doc-subdocs.md).

---

## 3. Especificaciones Técnicas

Esta sección existía como copia del detalle técnico y había divergido del código
(`uuid()` frente a `cuid()`, `onDelete` del padre, rutas de proyecto inexistentes).
Para evitar una segunda fuente de verdad, el detalle vive en
[`technical.md`](../ground/technical.md) y en las specs; aquí solo quedan los
punteros, que son los que citan otros documentos.

### 3.1. Modelo de Datos (Schema SQL/ORM)

Schema canónico: `prisma/schema.prisma`, reproducido en [`technical.md §2`](technical.md). Sin modelo `Task` en Ground: la tarea es `Card` y vive en Summit.

### 3.2. Endpoints de API (REST)

Rutas y propósitos reales: [`technical.md §3`](technical.md).

### 3.3. Implementación del Editor MDX

Ver [`technical.md §1`](technical.md) y la spec [`spec/mdx-editor.md`](spec/mdx-editor.md).

### 3.4. Gestión del Árbol (Frontend Logic)

Ver [`technical.md §1`](technical.md) y la spec [`spec/doc-tree.md`](spec/doc-tree.md).

## 4. Criterios de Aceptación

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
