# 🏔️ Documento de Especificación: Fase 3 "The Summit"

**Subproducto:** Ejecución (tablero kanban)
**Objetivo:** Convertir el trabajo documentado en Ground en tareas ejecutables: un tablero kanban único donde las cards nacen de un documento, se mueven por columnas personalizables y conservan el vínculo con el documento que las originó.
**MVP Goal:** "Poder crear tareas desde un documento de Ground, gestionarlas en un tablero kanban con columnas propias, y ver desde el documento el estado real de las tareas que produjo."

**Fuentes:** el contrato de aceptación vive en las specs de §6; el modelo de datos, API y arquitectura en [`technical.md`](technical.md).

---

## 1. Alcance del MVP (Scope)

### ✅ Qué SÍ incluye

1. **Tablero kanban único.**
   - Una sola superficie de trabajo global; los "ámbitos" (casa, producto) se obtienen **filtrando**, no creando tableros.
   - Columnas personalizables: crear, renombrar, reordenar y borrar, sin límite y con scroll horizontal.
   - Cards arrastrables entre columnas y entre posiciones.
2. **Cards.**
   - Título obligatorio; descripción MDX; tags; fecha límite y prioridad opcionales.
   - Archivar, desarchivar y borrar definitivamente.
   - Selección múltiple con acciones en bloque (mover de columna, prioridad, fecha límite, tags, archivar y borrar) y arrastre múltiple en el tablero.
3. **Detalle de la card.**
   - Panel abierto sobre el tablero, con URL propia `/summit/card/:id`.
   - Descripción en MDX con autoguardado; comentarios en texto plano.
4. **Tags.**
   - Los mismos tags transversales de Haze y Ground, con color.
5. **Filtros y vistas.**
   - Filtro ad-hoc por tag y por texto; guardar el filtro actual como vista con nombre.
   - Orden explícito de las cards: manual, por fecha límite o por prioridad.
6. **Integración con Ground (origen de las tareas).**
   - Crear una tarea desde el documento, que hereda como título el texto seleccionado.
   - Elegir documento de origen desde el detalle de la card en Summit.
   - Ver en el documento la lista de tareas que produjo, con su estado real.
   - Insertar en el documento el componente `<Task />`, que crea la card y muestra su estado en vivo.
7. **Adjuntos (imágenes y archivos).**
   - Adjuntar imágenes inline y archivos en las cards siguiendo [`docs/product/spec/attachments.md`](../product/spec/attachments.md).

### ❌ Qué NO incluye (Out of Scope para Fase 3)

- Subtareas o checklists dentro de la card; dependencias entre cards; recurrencia; calendario.
- Plantillas de card.
- Colaboración, asignados, menciones y notificaciones (producto single-user).
- Métricas e historial: tiempo por columna, WIP limits, burndown, registro de actividad.
- Búsqueda full-text con ranking; búsqueda dentro de comentarios.
- Sincronización de contenido entre card y documento (la card **referencia**, no copia).
- `<Task />` en contenido exportado a MD plano (un `.md` no tiene base de datos detrás).
- Alternativa por teclado al drag-and-drop.
- Render del color de tag en Haze y Ground.
- Gestión global de vistas guardadas (renombrar, reordenar, editar criterios).

---

## 2. Modelo de usuario

### 2.1. Card

Una card **es** una tarea: no hay una entidad separada de la tarjeta visual.

- **Campos:** título (obligatorio), descripción (MDX), tags, fecha límite, prioridad (`low` / `medium` / `high`), comentarios.
- **Posición:** vive en una columna, en una posición manual dentro de ella.
- **Origen:** puede estar vinculada a un documento de Ground (origen nullable e inmutable).
- **Ciclo de vida:** activa → archivada → borrada definitivamente, o borrado directo desde activa (con confirmación). Archivar es ortogonal a estar terminada.

### 2.2. Columna

- Nombre libre; orden propio; marca booleana de **columna final**.
- Puede haber varias columnas finales ("Hecho", "Descartado").
- Entrar en una columna final marca la card como terminada; salir la desmarca.
- Borrar una columna **exige** decidir a qué columna se mueven sus cards. Siempre debe quedar al menos una.
- Estado inicial del tablero: `Backlog` / `En curso` / `Hecho` (esta última final).

### 2.3. Tablero

- Uno solo, global, compartido por todos los ámbitos. Las columnas son comunes a todo el trabajo.
- No hay concepto de "proyecto" en Summit: la agrupación se hace por tags, filtros y vistas guardadas.

### 2.4. Relación con el documento de Ground

- Un documento puede originar **N cards**; cada card tiene **un** documento de origen como máximo.
- El origen se fija al crear la card y no cambia.
- El documento **no guarda** el estado de sus tareas: lo lee. No existe doble fuente de verdad.
- Si el documento se borra, la card sobrevive y pierde la procedencia.

---

## 3. Vistas

### 3.1. Tablero

- **Cabecera:** selector de vistas guardadas, barra de filtros, selector de orden y control de archivadas.
- **Columnas:** carriles de altura completa en desktop con ancho fluido (mínimo y máximo acotados) y scroll horizontal si exceden el viewport; cabecera con nombre, contador, botón rápido `+` para añadir card, badge discreto si es columna final y menú de acciones (renombrar, borrar, marcar como final) visible al hover, con foco de teclado y en táctil.
- **Añadir columna:** botón `+ Nueva columna` al final del canvas.
- **Cards:** arrastrables con ratón y con dedo. Arrastrar una card no seleccionada mueve solo esa card; arrastrar una card seleccionada mueve todo el bloque seleccionado al punto donde se suelte (respetando el orden activo si no es manual). La selección múltiple se activa desde el menú contextual o `Cmd/Ctrl + Click` en desktop (mostrando checkboxes en todas las cards mientras haya selección activa), y ofrece acciones en bloque en la barra de selección.
- **Reordenar columnas:** arrastrando la cabecera. En táctil, con pulsación larga, para no competir con el scroll horizontal.
- **Estados vacíos:** tablero sin cards, columna sin cards y filtro sin resultados son estados distintos con su propio mensaje.

### 3.2. Detalle de la card

- Se abre como panel sobre el tablero, con URL propia y enlazable.
- Contiene título, descripción MDX (autoguardado con indicador), fecha límite, prioridad, tags, comentarios (editar y borrar, orden cronológico) y acción de borrar la card (con confirmación).
- Desde el detalle se elige el documento de origen (solo si la card no tiene).
- Cerrar el panel devuelve al tablero en el mismo estado.

### 3.3. Filtros, vistas y orden

- **Filtros ad-hoc:** por tag y por texto (título y descripción). Se aplican al instante y se pierden al recargar, salvo que se guarden.
- **Vistas guardadas:** nombre + criterios, incluido el orden. Se crean, se aplican y se borran.
- **Orden explícito:** `Manual` (por defecto) / `Fecha límite` / `Prioridad`. Fuera de `Manual` no se puede reordenar dentro de la columna; arrastrar solo cambia de columna.
- **Archivadas:** ocultas por defecto; `?archived=1` las muestra en su columna,
  atenuadas y marcadas, y permite desarchivar y borrar definitivamente.

### 3.4. Tareas en el documento (Ground)

La superficie en Ground se define en [`../ground/spec/doc-tasks.md`](../ground/spec/doc-tasks.md). Comportamiento de producto:

- El documento muestra la lista de tareas que produjo, incluidas las archivadas (atenuadas, al final) y marcando las que además aparecen citadas en el texto.
- El componente `<Task />` muestra título, columna, prioridad y vencimiento de la card real, y crea la card al insertarse (al final de la primera columna).
- Borrar el nodo pregunta si se borra solo el texto o también la card.

---

## 4. Cross-cutting

- **Tema:** light/dark compartido con la app (ver [`product/functional.md §2.1`](../product/functional.md)).
- **Routing:** `/summit` es una sub-app real, accesible desde el menú del header (ver [`product/spec/navigation.md`](../product/spec/navigation.md)).
- **Tags:** entidad transversal compartida; Summit añade `Tag.color` como decisión transversal (ver [`product/functional.md`](../product/functional.md)) y es la única sub-app que lo pinta en el MVP.

---

## 5. Límites entre capacidades

| Capacidad | Vive en | No incluye |
|---|---|---|
| Tablero y columnas | `spec/board.md` | Detalle de card, filtros |
| Detalle de card | `spec/card-detail.md` | Filtros, integración con Ground |
| Filtros, vistas y orden | `spec/filtering.md` | Búsqueda full-text |
| Tareas en el documento | `ground/spec/doc-tasks.md` | Edición de la card desde el documento |

**Dependencia crítica:** `doc-tasks` requiere `mdx-editor.md` actualizado (el componente `<Task>` deja de ser render puro). Summit depende de `doc-tasks`; el orden de implementación y las ramas se registran en [`../PLAN.md`](../PLAN.md).

---

## 6. Specs y criterios de aceptación

| Spec | Archivo |
|---|---|
| Tablero | [`spec/board.md`](spec/board.md) |
| Detalle de card | [`spec/card-detail.md`](spec/card-detail.md) |
| Filtros y vistas | [`spec/filtering.md`](spec/filtering.md) |
| Tareas en el documento | [`../ground/spec/doc-tasks.md`](../ground/spec/doc-tasks.md) |

Los criterios de aceptación (`R#` / `X#` / `T#`) viven en las specs, no aquí. Cada spec tiene un único archivo E2E asociado en `tests/e2e/`.
