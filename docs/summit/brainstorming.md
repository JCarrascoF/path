# Summit — Brainstorming MVP

**Estado:** `brainstorming` — no es spec, no autoriza implementación.
**Origen:** sesión de definición con el usuario (22 preguntas cerradas; decisiones numeradas `D#`).
**Siguiente paso:** pasar por [`definition-flow.md`](../definition-flow.md) → definir `docs/summit/functional.md` + `technical.md` y redactar la spec de capacidad en `docs/summit/spec/` con estado `defined`.

Este documento registra **qué se decidió y por qué**, para no re-derivar el MVP al escribir la spec. Las alternativas descartadas se conservan aquí porque explican el porqué del alcance.

---

## 1. Idea de producto

Summit es la sub-app de **ejecución**: un único tablero kanban con columnas personalizables, cards arrastrables, detalle por card con descripción MDX y comentarios, tags transversales (los mismos de Haze y Ground), fecha límite y prioridad.

La pieza distintiva: **las cards nacen de un documento de Ground**. El documento es a la vez origen y lector del estado real de sus tareas — lista derivada de solo lectura, más un nodo `<Task />` inline que renderiza en vivo.

Frontera con la visión ([`product/vision.md`](../product/vision.md):31, :45-48): Summit cumple "tareas con estado, fechas y prioridad" y la extracción de tareas desde el documento deja de ser una promesa futura para entrar en el MVP.

---

## 2. Decisiones cerradas

### 2.1 Modelo mental y frontera con Ground

| # | Decisión | Notas y alternativas descartadas |
|---|---|---|
| **D1** | **`Card` = tarea.** Una sola entidad; no hay `Task` separada de la tarjeta visual. | Descartado `Card` como agrupador de subtareas y `Card` como vista de una entidad tarea aparte. |
| **D2** | **Relación 1:N documento → cards**, mediante FK **nullable e inmutable** `sourceDocumentId` en la card. Un documento puede originar N cards. | Descartado N:N (card que referencia varios documentos): no hay caso de uso. |
| **D2b** | El documento de Ground muestra una **lista derivada de solo lectura** de sus cards (query, sin sincronización). | Es índice inverso, **no** bidireccionalidad: Ground no escribe estado ni contenido. |
| **D2c** | Si el documento de Ground se borra, la card **sobrevive**: `sourceDocumentId` pasa a `null` (`onDelete: SetNull`), nunca cascada. La card mantiene su columna, tags, comentarios y estado; solo pierde la procedencia. | Descartado `Cascade`: borrar un documento destruiría trabajo de ejecución. |
| **D2d** | En la lista derivada del documento, las cards **archivadas se muestran atenuadas al final**, con marca explícita. `Archivada ≠ hecha`: una card en columna final se muestra normal. | Descartado ocultarlas (se pierde la memoria de la investigación) y el toggle "mostrar archivadas" (UI de estado dentro del documento). |
| **D3** | **Dos puntos de creación:** acción "crear tarea" dentro del documento de Ground y selector de documento en el detalle de la card en Summit. En ambos casos el origen se fija al crear. | Descartado "solo desde Ground" (obliga a cambiar de app) y "solo desde Summit" (rompe el flujo de escritura). |
| **D4** | Al crear desde Ground, el **título** es el texto seleccionado en el editor si existe; si no, queda vacío. La **descripción nunca se hereda**. | La descripción de una tarea no es el párrafo que la origina. |

### 2.2 Tablero

| # | Decisión | Notas y alternativas descartadas |
|---|---|---|
| **D5** | **Un único tablero global.** Las "vistas por ámbito" (casa, producto) se obtienen **filtrando**, no creando boards. | Consecuencia aceptada: todas las columnas son compartidas entre ámbitos. Descartados boards múltiples y boards derivados de proyectos de Ground. |
| **D5b** | **Barra de filtros ad-hoc** (tag + texto) **+ "guardar vista"**: `SavedView` con `name` y `criteria`. Sin gestor de vistas (crear, aplicar, borrar). | Descartado el gestor completo (renombrar, ordenar, editar criterios). |
| **D6** | **CRUD completo de columnas** (crear, renombrar, reordenar, borrar). **Sin límite** de columnas; scroll horizontal si no caben. | Reglas duras: borrar una columna **exige reubicar sus cards** (diálogo con destino, sin borrado en cascada) y siempre queda **≥1 columna**. |
| **D7** | `Column.isDone` booleana. Puede haber **varias** columnas finales ("Hecho", "Descartado"). Al entrar se fija `completedAt`; al salir se limpia. | Descartado el estado tipado `todo/doing/done`: rigidiza las columnas que D6 libera. |
| **D19** | Estado inicial: seed con `Backlog` / `En curso` / `Hecho` (esta última `isDone`). | Descartados "una sola columna" y "tablero vacío". |

### 2.3 Card

| # | Decisión | Notas y alternativas descartadas |
|---|---|---|
| **D8** | Campos: título (obligatorio), descripción, tags, comentarios, **fecha límite** y **prioridad** (`low`/`medium`/`high`), ambas opcionales, con **ordenación y filtrado** en el MVP. | Se descarta dejar fuera fechas/prioridad: la visión las promete. |
| **D8b** | **Orden explícito seleccionable**: `Manual` (default) / `Fecha límite` / `Prioridad`, persistido en la `SavedView`. Fuera de `Manual`, **se desactiva reordenar dentro de la columna** (arrastrar solo cambia de columna). | Resuelve la ambigüedad entre orden manual y sort. Descartado "arrastrar limpia el sort" (magia silenciosa). |
| **D12** | **Archivar** (`archivedAt`) con vista de archivadas desde la que se puede **borrar definitivamente**. Archivada es **ortogonal** a `completedAt`. | Descartado el borrado duro directo. |
| **D12b** | **Selección múltiple + acciones batch** (archivar / borrar). | Supera la restricción de Ground (`docs/ideas.md`, multi-drag): aquí la selección no se combina con DnD, que solo mueve una card. |
| **D14** | Filtro de texto sobre **título + descripción**. | Descartado buscar en comentarios: son bitácora, no identificadores. |
| **D25** | **`sortOrder` entero denso con reindexado** de la columna destino al soltar. Endpoint de movimiento: columna destino + posición. | Con decenas de cards por columna el reindexado es irrelevante, y evita las colisiones de huecos/fraccionales y el lexorank. El drag mueve siempre **una** card (D12b). |

### 2.4 Detalle de la card

| # | Decisión | Notas y alternativas descartadas |
|---|---|---|
| **D9** | El detalle se abre en **ruta real** `/summit/card/:id` renderizada como **panel sobre el tablero** (intercepting route de App Router). | Da URL enlazable (necesaria para el link desde Ground) sin perder el tablero. Descartados modal puro y ruta a pantalla completa. |
| **D10** | **Comentarios editables y borrables**, sin indicador "editado". Orden cronológico ascendente; autor implícito (single-user). | Descartados append-only y hilos de respuestas. |
| **D13** | **Descripción en MDX**, reutilizando el editor y los descriptores de Ground. **Comentarios en texto plano.** | Coherencia con el resto de la app sin convertir cada comentario en un documento en miniatura. |
| **D18** | **DnD con `dnd-kit`** (ya instalado y usado en `src/components/DocTree.tsx`). Ratón + táctil. Sin alternativa por teclado en el MVP. | Añadir librería nueva queda descartado; ya existe el mecanismo en el repo. |
| **D26** | La descripción **hereda el autoguardado** del editor (debounce 500 ms) **+ indicador** "guardando…/guardado". | Sin botón de guardar, igual que Ground. Requiere **parametrizar la persistencia** de `MarkdownEditor` (hoy cableada al documento) vía callback. |

### 2.5 Tags (pieza transversal)

| # | Decisión | Notas y alternativas descartadas |
|---|---|---|
| **D11** | Summit **no define `Tag`**: reutiliza la entidad transversal existente (`prisma/schema.prisma`:31), su API (`src/app/api/tags/`), su validación (`validateTagName`) y su reutilización case-insensitive (`findTagIgnoreCase`), mediante tabla pivote `CardTag`. **Sin pantalla de gestión de tags.** | Descartados tags como texto libre por card. |
| **D11b** | `Tag` gana **color opcional** (paleta predefinida). | **Decisión transversal**, se registra en [`product/functional.md`](../product/functional.md), no en la spec de Summit. |
| **D11c** | Solo **Summit pinta** el color; Haze y Ground lo ignoran por ahora. | Deuda explícita registrada en `docs/product/functional.md`. Aceptado el coste de inconsistencia temporal. |
| **D27** | **Se replica el comportamiento de `TagPicker` de Haze** (`src/app/haze/TagPicker.tsx`): fuzzy sobre tags existentes, coincidencia exacta arriba y preseleccionada, entrada explícita **"crear tag"** (nunca creación silenciosa), pills con `×` y navegación por teclado. **Sin límite de tags por card.** | Requiere **generalizar** `TagPicker` (props `tags`/`onChange`) y subirlo a `src/components/`: hoy está acoplado a la entidad `haze`. |

### 2.6 `<Task>` inline en MDX (creación desde el documento)

Contexto: `docs/ground/spec/mdx-editor.md` §2 define `<Task title="…">` como **render puro** (R7: "no crea entidades de la BD, no se extrae a Summit"). El MVP cambia esa definición.

#### 2.6.1 Qué queda inválido en `mdx-editor.md` (y por qué)

Esto no es una nota al margen: es parte del alcance del MVP. La spec vigente de Ground dice lo contrario de lo que vamos a hacer, y hay que reescribirla **en el mismo cambio** que implementa Summit, no después.

| Requisito vigente | Texto actual | Estado tras el MVP |
|---|---|---|
| **R6** | El componente `<Task>` se puede insertar y se renderiza como bloque (título + estado) | **Válido en el espíritu, inválido en el origen de los datos**: el estado ya no es texto, se lee de la card. |
| **R7** | "El componente `<Task>` es un **render puro** en Ground: **no crea entidades de la BD, no se extrae a Summit** (Fase 3)" | **Inválido.** El MVP hace exactamente lo que R7 prohíbe: crea entidades y lee de Summit. R7 debe **sustituirse**, no matizarse. |
| **X5** | No hay edición in-place de propiedades del componente (solo el título como texto) | **Inválido**: el título deja de ser texto editable en el componente y pasa a editarse en la card. |
| **X6** | No hay otros componentes embebidos (solo `<Task>`) | **Sigue válido**: `<Task>` continúa siendo el único componente. |
| **X7** | No hay validación/autocomplete de componentes en MDX crudo | **Sigue válido.** |

Qué **no** cambia, para que la reescritura no se lleve por delante lo que sí funciona:

- El componente sigue siendo **nuestro** (descriptor de plugin en `src/components/MarkdownEditor.tsx`:52), no un estándar MDX/GFM.
- Sigue prohibido el MDX arbitrario: sin JSX libre ni expresiones JavaScript (`X1`). `<Task>` es el único componente y tiene props cerradas.
- El render sigue **sanitizado** (`R5`).

Forma de la reescritura: el modelo que impone D15 es de **puntero único** — el MDX guarda `cardId`, y título/columna/estado se leen de la card en el render. Así el requisito nuevo puede afirmar algo más fuerte que el antiguo: *no existe doble fuente de verdad*, en lugar de *no hay relación con Summit*.

| # | Decisión | Notas y alternativas descartadas |
|---|---|---|
| **D15** | **MVP completo:** `<Task cardId="…" />` **renderiza en vivo** (título y columna leídos de la card, sin duplicar estado) **y** permite **crear la card inline** escribiendo el componente en el editor. | Elimina la doble fuente de verdad: el MDX guarda un puntero, no el título. Implica reescribir R6/R7 de la spec de Ground y añade dependencia Summit → Ground. |
| **D16** | La card creada inline va al **final de la primera columna**. | Descartado preguntar la columna al confirmar (interrumpe la escritura) y crear una columna "Entrada" reservada (rompe D6). |
| **D17** | Borrar el nodo inline abre un **diálogo con ambas salidas explícitas**: "borrar solo el texto" o "borrar también la card". Opción no destructiva por defecto. | Descartado borrado en cascada silencioso. |
| **D28** | El render en vivo pinta **título + columna + punto de prioridad + marca de vencida** en una línea contenida. Sin tags. | Coherente con la lista derivada. Si la card referenciada ya no existe, el nodo renderiza un estado explícito ("tarea eliminada") sin romper el documento. |
| **D29** | La **lista derivada muestra todas** las cards del documento; las que además aparecen como nodo inline llevan una **marca discreta** ("en el texto"). | Un índice que omite entradas es peor que uno redundante. Requiere detectar los `cardId` presentes en el `contentMdx` (parse en render). |

### 2.7 Interacción y gestión de columnas

| # | Decisión | Notas y alternativas descartadas |
|---|---|---|
| **D21** | Las columnas se **reordenan arrastrándolas por su cabecera** en el canvas. | Alta, renombrado, marcado `isDone` y borrado viven en un menú de la propia cabecera (`⋯`). En táctil, el drag de columna se activa con `long-press` para no competir con el scroll horizontal. |
| **D24** | **Añadir columna**: botón `+` al final del canvas. **Resto de acciones**: menú `⋯` en el extremo derecho de la cabecera, visible al **hover** (y también con foco de teclado y en táctil). Contiene renombrar, borrar y selección de estado (`isDone`). | Sin pantalla de configuración del tablero. |

---

## 3. Fuera del MVP (documentado para valorar después)

Acordado en D20: nada de esto entra en el MVP, pero queda registrado para evaluarlo cuando el MVP esté cerrado. Al pasar a spec, cada ítem se traslada a [`docs/ideas.md`](../ideas.md).

**Planificación**
- Subtareas / checklists dentro de la card.
- Dependencias entre cards.
- Recurrencia y calendario.

**Contenido**
- Adjuntos e imágenes.
- Plantillas de card.

**Colaboración**
- Multi-usuario, asignados, menciones, notificaciones (fuera por definición del producto single-user).

**Métricas**
- Historial de actividad, tiempo por columna, WIP limits, burndown. Requieren registrar eventos, no solo estado.

**Búsqueda**
- Full-text con ranking; búsqueda en comentarios.

**Unión con Ground**
- `<Task>` en contenido **exportado a MD** (un `.md` no tiene BD detrás).
- Sincronización de contenido entre card y documento (la bidireccionalidad descartada en D2).

**UI**
- Alternativa por teclado al DnD (accesibilidad).
- Color de tags renderizado en Haze y Ground.
- Gestor de vistas guardadas (renombrar, reordenar, editar criterios).

---

## 4. Deuda y cambios en documentos canónicos

| Documento | Cambio requerido |
|---|---|
| [`docs/product/functional.md`](../product/functional.md) | Nueva decisión transversal: `Tag.color` (paleta predefinida). Y deuda: color no renderizado en Haze/Ground (D11c). |
| [`docs/product/functional.md`](../product/functional.md) | Deuda: Summit sin alternativa de teclado al DnD (D18). |
| [`docs/product/spec/navigation.md`](../product/spec/navigation.md) | Summit pasa de "cuando exista" a sub-app real en `/summit`; el menú del header la incluye. |
| [`docs/ground/spec/mdx-editor.md`](../ground/spec/mdx-editor.md) | R7 y X5 se **sustituyen** (detalle en §2.6.1): `<Task>` deja de ser render puro y referencia cards reales por `cardId`. R6 se reescribe en su origen de datos; R5/X1/X6/X7 se conservan. |
| [`docs/ground/functional.md`](../ground/functional.md) | Nueva superficie: lista derivada de tareas del documento y acción "crear tarea". |
| [`docs/product/vision.md`](../product/vision.md) | El orden `Ground → Haze → Summit` deja de ser estrictamente secuencial: Summit exige un cambio en Ground para su MVP. |
| `prisma/schema.prisma` | Nuevos modelos (`Column`, `Card`, `CardTag`, `Comment`, `SavedView`) + `Tag.color`. |

---

## 5. Preguntas abiertas

**Ninguna.** Las seis que quedaron abiertas están cerradas y registradas como decisión:

| Pregunta original | Cerrada en |
|---|---|
| Menú de gestión de columnas | **D24** |
| Estrategia de orden intra-columna | **D25** |
| Guardado de la descripción MDX | **D26** |
| Tags por card y creación de tags | **D27** |
| Qué pinta el render en vivo de `<Task>` | **D28** |
| Solapamiento entre lista derivada y nodos inline | **D29** |

Las decisiones de detalle que quedan (nombres de endpoints, forma exacta de los tipos, textos de UI) pertenecen a la spec, no a este brainstorming.

---

## 6. Criterio de éxito del MVP

El MVP se considera terminado cuando un usuario puede, en una sesión:

1. Crear, renombrar, reordenar (arrastrando la cabecera) y borrar columnas, marcando cuáles son finales (borrar exige reubicar cards).
2. Crear cards manualmente desde Summit y desde Ground — con el botón "crear tarea" (título desde la selección) y con `<Task />` inline.
3. Ver en el documento de Ground la lista derivada de sus tareas y el estado en vivo de cada una.
4. Arrastrar cards entre columnas (ratón y táctil) y columnas entre sí.
5. Abrir el detalle en `/summit/card/:id` como panel: escribir descripción MDX, asignar tags con color, fijar fecha límite y prioridad, comentar, editar y borrar comentarios.
6. Filtrar por tag y por texto, guardar una vista, ordenar por fecha o prioridad (desactivando reordenamiento manual mientras el sort está activo).
7. Seleccionar varias cards y archivarlas o borrarlas en batch; desarchivar y borrar definitivamente desde la vista de archivadas.
8. Recargar y encontrar todo persistido, con URLs de card enlazables.
