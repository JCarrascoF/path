# 🌫️ Documento de Especificación: Fase 2 "The Haze"

**Subproducto:** Captura rápida de ideas
**Objetivo:** Espacio de captura extra-rápida y ágil de conceptos/ideas/notas, revisión rápida y organización de esas ideas, y el puente Haze → Ground para empezar a darle sentido a la idea.
**MVP Goal:** "Poder capturar ideas sin fricción, organizarlas con tags y filtros, y pasarlas a Ground como documentos de un proyecto en una sola interacción."

**Fuentes:** decisiones H1 cerradas (registradas en `spec/capture.md`, `spec/overview.md` y `spec/desks.md`). Los detalles de implementación (API, modelo, editor) viven en `docs/haze/technical.md` (H3).

---

## 1. Alcance del MVP (Scope)

### ✅ Qué SÍ incluye

1. **Vista Capture** (`/haze/capture`):
   - Haze central con editor WYSIWYG minimalista, input pre-focalizado al abrir la vista.
   - Editor WYSIWYG: mismo set de plugins que Ground, sin toolbar visible (ver §3.1).
   - Autosave: el haze se crea en la DB al primer carácter; haze vacío = no existe.
   - Botón fullscreen del haze (no del navegador), efímero de sesión.
   - Auto-scroll cuando el caret está en el 80% inferior del viewport.
   - Tag picker fuzzy con creación inline de tags.
   - Botón "Add to Ground project" (ground individual).
2. **Vista Overview** (landing de Haze, `/haze`):
   - Grid de cards de tamaño uniforme, responsive, de todos los hazes.
   - Topbar sticky de filtros: texto, tags (tri-state), fecha.
   - Edición desde Overview = abrir Capture con el haze cargado.
   - Batch: selección por checkbox → barra con tags, botón Merge, botón Ground.
3. **Grounding Haze → Ground**:
   - Ground individual y en batch (un solo proyecto para todo el batch).
   - Creación de proyecto al vuelo al groundear.
4. **Tags globales** compartidos con el resto de la app.
5. **Tema light/dark** con la misma paleta y mechanism que Ground.
6. **Adjuntos (imágenes y archivos)** siguiendo la capacidad transversal en [`docs/product/spec/attachments.md`](../product/spec/attachments.md).

### ❌ Qué NO incluye (Out of Scope para Fase 2)

Lista cerrada (proviene de la decisión D4 y de los sub-puntos decididos):

- Sharing / multiusuario.
- Búsqueda semántica / IA.
- Export de hazes.
- Reordenar hazes manualmente píxel a píxel dentro de un mismo escritorio.
- Reordenación por drag & drop en móvil (`< 640px`); en desktop (`>= 640px`) sí se permite colocar libremente hazes como papeles dentro del escritorio y moverlos entre escritorios (`spec/desks.md`).
- Multi-proyecto en batch ground (A4: un solo proyecto).
- Rename de tags.
- Eliminación de tags de la DB (solo se elimina la relación `HazeTag`; ver A6).
- Shift-click para rango de selección (C5).
- Undo de merge / batch ground / grounding (A5 E2, B6).
- Recovery de haze no-guardado tras re-abrir la app (B2 E11: se pierde si no está en localStorage/sessionStorage).
- Atajos de teclado de formato en Haze (B2 E12). Los atajos de flujo son `Cmd/Ctrl+Enter` (guardar y volver a Overview) y `Esc` (flush y volver a Overview).
- Filtro "grounded/ungrounded" (no aplica: al groundear el haze se borra, ver A3).
- Paginación clásica en móvil (en desktop `>= 640px` se divide en escritorios sin scroll según `spec/desks.md`).
- Persistencia de filtros de Overview entre sesiones.
- Persistencia del fullscreen (B3: efímero).

---

## 2. Modelos de usuario

### 2.1. Modelo de datos

`Haze { id, contentMdx, createdAt, updatedAt }` + relación M:N con `Tag`.

- **Sin título.** El contenido es MDX (no MD plano): el harness MDX ya está integrado en Ground y se reutiliza en Haze para no tener dos formatos distintos (A1).
- **Tags:** `Tag { id, name }` global a la app, `name` único case-insensitive (match en lowercase; la UI muestra el nombre original). Relación `HazeTag { hazeId, tagId }`. Sin límite de tags por haze. Validación del nombre: 1–50 chars, alfanumérico + espacio + guion + guion bajo, con trimming (A6).

### 2.2. Ciclo de vida

1. **Creación:** el haze existe en la DB a partir del primer carácter (autosave con debounce + flush on unload). No hay concepto de "draft" aparte.
2. **Edición:** en la misma vista Capture; `updatedAt` se actualiza.
3. **Grounding:** el haze se **borra** en la misma transacción que se crea el doc de Ground. No hay `groundedAt`/`groundedDocId`, no hay histórico, no hay re-grounding. El registro de "lo que fue grounded" no aporta nada: si está en Ground, se puede mover dentro de Ground (A3).
   - **Implicación en la transacción:** (a) crear doc de Ground, (b) borrar haze + relaciones `HazeTag`. Si (a) falla, no se toca nada. Si (a) OK y (b) falla, (a) se revierte y el haze sigue vivo.
4. **Merge:** los hazes origen se **borran** al generar el haze resultante.

---

## 3. Vista Capture

### 3.1. Editor

- Reutiliza `@mdxeditor/editor` (el harness MDX de Ground): mismo set de plugins que Ground, con la barra de herramientas vacía (B1). Slash-command disponible.
- El contenido del haze es MDX; al groundear, el doc se crea con `title` derivado de la primera línea no vacía del contenido (markdown eliminado, truncado a 100 caracteres + `…`) y `contentMdx` resultante (la primera línea se retira del cuerpo salvo que sea un bloque especial —imagen inline o JSX— o se trunque, en cuyo caso se conserva tal cual). Por construcción del editor, el contenido siempre es MDX válido (no hay sanitización al groundear, A7 E10).

### 3.2. Al abrir la app

- La landing de Haze es Overview (`/haze`), con el botón primario `+ Nuevo haze` visible en el header (y FAB `+` en móvil) para abrir Capture (`/haze/capture`). Sin atajos de formato (B2 E12); `Enter` inserta salto de línea, `Cmd/Ctrl+Enter` guarda y vuelve a Overview (`/haze`), y `Esc` hace flush y vuelve a Overview (`/haze`).
- Si un haze anterior tenía contenido no-guardado, se pierde si no está en localStorage/sessionStorage — el autosave con debounce + flush on unload minimiza esa ventana (B2 E11).

### 3.3. Fullscreen

- Botón/icono en la esquina superior derecha que alterna fullscreen (el haze ocupa toda la ventana) y vista normal.
- Efímero de sesión: no persiste. Solo aplica a Capture (B3).

### 3.4. Auto-scroll

- Solo cuando el caret está en el 80% inferior del viewport (B5).

### 3.5. Tag picker

- Botón "tags" en la parte inferior izquierda de la card. Click abre un input en esa posición (dentro del botón, extendido a lo ancho) con foco.
- Al escribir, fuzzy search de todos los tags de la DB (umbral 0.6). Lista de 4 items visibles, scrollable (B4).
- Orden y preselección:
  - Exact match (case-insensitive) arriba y pre-seleccionado.
  - "Create 'X' tag" en la última posición, salvo que haya exact match.
  - La opción "Create" solo aparece cuando hay texto escrito; con query vacío no aparece la opción Create — el campo de búsqueda es a la vez el input del posible create (G1). Si el query no produce matches, la opción "Create" es la preseleccionada.
  - `Enter`: con exact match, selecciona ese tag; sin exact match, crea el tag con el nombre del query (G2).
- Selección: click en un tag lo marca/desmarca (toggle). Click fuera del input → los tags seleccionados se muestran como pills horizontales (con su `Tag.color` si lo tienen) a la derecha del botón (que sigue disponible para añadir/quitar). Al crear un tag o desde el selector rápido de cada fila en la lista del picker se puede asignar/quitar un color de la paleta predefinida de 8 colores (`Tag.color`). Borrar una pill: hover muestra "delete"; click elimina el tag de ese haze (solo se elimina la relación `HazeTag`, A6).

### 3.6. "Add to Ground project"

- Botón en la parte inferior derecha (el más accesible). Click abre un input con fuzzy search de los proyectos existentes en Ground (mismo mecanismo que el tag picker, B4). Solo se puede seleccionar uno.
- Opción "Create 'X' project" siempre disponible.
- Al confirmar: 1 llamada → transacción que crea el doc de Ground y borra el haze + `HazeTag` (B6, A3).
  - Si se selecciona un proyecto existente: el doc se crea en él.
  - Si se elige "Create 'X' project": se crea el proyecto (o se usa el existente si ya hay uno con ese nombre case-insensitive, A7 E8) y el doc en él.
  - El doc creado es raíz (`parentId = null`), con título derivado de la primera línea del contenido del haze y hereda los tags del haze (tags globales, B6 E16).
- Tras el ground, la UI abre un haze nuevo (flujo de captura continua).

### 3.7. Overlay sobre toda la app + botón "Nuevo haze"

- Al abrir `/haze/capture` (haze nuevo) **o** `/haze/capture?haze=<id>` (haze existente), la vista Capture se muestra **encima** de la vista Overview real, con un overlay `bg-black/45` que grisea **toda la app** (header de Haze + canvas) y la hace inoperable. El overlay cubre `<main>` completo; la card de haze (editor + footer) queda por encima, interactuable.
- El botón de nuevo haze se muestra en el header de Haze como botón **independiente** (no dentro del `AppSwitcher`). El `AppSwitcher` no se modifica (`product/spec/navigation.md R3` intacto).
- El botón de nuevo haze tiene dos estados según la vista:
  - **Capture** (haze nuevo o existente): visible en desktop pero **no interactuable** (`disabled` + `aria-disabled`). El overlay lo bloquea geométricamente y semánticamente. No hay lógica de flush: desde Capture no se puede pulsar. Para crear un haze nuevo hay que salir a Overview (`Esc`) y pulsar nuevo haze ahí.
  - **Overview** (`/haze`): interactuable (`variant="primary"`, icono `+` y etiqueta `Nuevo haze` en desktop; FAB `+` adicional en móvil). Click → `router.push("/haze/capture")` (no hay dirty en Overview).
- **`Esc` en Capture = a Overview (`/haze`), con flush.** Si hay cambios sin guardar, hace flush antes de volver. No hay prompt de confirmación.
- El overlay **bloquea** el `AppSwitcher` (no se puede switchar a Ground desde Capture) y el `FullscreenButton` de Capture durante haze nuevo. Si el user ya está en fullscreen, el overlay se mantiene bajo el fullscreen (no se ve, pero sigue activo).
- La entrada y la salida de Capture tienen transición animada (overlay fade + card transform/opacity; sin animación con `prefers-reduced-motion: reduce`). No hay atajo de teclado para "nuevo haze", no hay modo "pin" para quitar el overlay. La URL define el modo (`/haze` Overview, `/haze/capture` y `/haze/capture?haze=<id>` Capture).

---

## 4. Vista Overview

### 4.1. Grid y Escritorios

- Todos los hazes a pantalla completa, en un lienzo tipo **escritorio con notas** (en móvil 1 columna scrolleable; en tablet/desktop distribución 2D orgánica **rectangular expandida** —sin forma de rombo ni agrupación estricta en torno a un punto— con aire adaptativo según la densidad, ancho proporcional al contenido, separación sin solapamiento de texto e inclinación sutil `-2.1°` a `+2.2°` que se endereza en hover).
- En móvil (`< 640px`), columna única scrolleable.
- En tablet/desktop (`>= 640px`), lienzo tipo **escritorio con notas** sin scroll vertical, dividido en **escritorios** con un dock centrado plegable de miniaturas (minimapa 2D fiel a la posición real y colores de tags) integrado en la barra superior (`spec/desks.md`):
  - **Modo Personalizado (default):** escritorios persistentes donde el usuario puede colocar cada nota libremente como un papel (`posX`/`posY`/`posZ` persistidos en BD, sin mover las demás notas y con *Smart Settle* al soltar: 0% solape si hay hueco cercano, o ≤ 25% manteniendo títulos visibles si está lleno), mover notas a otro escritorio (drag & drop sobre miniaturas —con auto-despliegue si el dock está plegado— o "Mover a escritorio…"), pulsar **Reordenar** para restaurar o variar la distribución automática, combinar escritorios, groundear un escritorio completo o agrupar por tags bajo demanda. No hay autorrelleno al vaciar un escritorio; los escritorios vacíos desaparecen automáticamente.
  - **Modo Filtrado / Ordenado:** al aplicar filtros o seleccionar ordenación (`Más recientes`, `Más antiguas`, `Más largas`, `Más cortas`), esa vista prima y repagina dinámicamente el resultado en escritorios temporales sin scroll, con retorno en un clic a la vista personalizada (y miniaturas atenuadas resaltando coincidencias cuando hay filtro activo).

### 4.2. Card

- Contenido del haze con extracto saneado (sin escapes Markdown residuales ni saltos de línea vacíos múltiples) y *fade-out* sutil al truncarse.
- **Formateo de URLs y link preview:** si el haze contiene al menos una URL externa, se extrae de forma asíncrona/best-effort su metadata Open Graph (`title`, `description`, `domain`, `imageUrl`) para la primera URL y se muestra como un bloque compacto dentro de la card (con acción directa para abrir el enlace). Si el sitio bloquea o falla la extracción, se degrada silenciosamente a URL limpia (sin `https://www.`, sin parámetros de tracking ni duplicación entre título y cuerpo). No existen "tipos de nota": todas las cards son hazes; cualquier clasificación se hace con tags.
- Tags abajo a la izquierda y fecha relativa en `tabular-nums` abajo a la derecha dentro de un pie expandible (en reposo no ocupan espacio en la card; al hacer hover, foco o primer tap en móvil se despliegan hacia abajo solapando sobre las cards contiguas sin mover el masonry; tags solo lectura), cada pill pintada con su `Tag.color` (neutra si `null`). Como ayuda visual, la card muestra una barra en L (4 px en borde izquierdo e inferior): color sólido si hay 1 tag con color, gradiente especular (`to bottom` en el lateral y `to left` en el borde inferior, tanto en reposo como en el pie expandible en hover) entre los colores de todos los tags asociados si hay 2 o más, o ausente si ninguno tiene color.
- Checkbox esquina superior izquierda: toggle de selección sin propagar (C5).
- Acciones en hover/foco: **Copiar** (contenido del haze), **Borrar**, **Fullscreen** y **Ground**.
- Click en la card (fuera del checkbox y botones) = abrir Capture con el haze cargado (C5).

### 4.3. Filtros (topbar sticky)

- **Texto:** input con búsqueda directa (icono de lupa, botón `×` para limpiar y atajo `/`) que actualiza la vista en vivo. Busca **solo en el contenido** del haze, no en tags (C2, C3 E17).
- **Tags:** popover único (`Tags`, con foco automático al buscador y navegación por teclado) sin poder crear tags. Incluye la opción **`Sin tag`** en la parte superior (mutuamente excluyente con tags seleccionados/excluidos), pills de color tintado en cada tag de la lista y ciclo tri-state (`none → selected → excluded → none`, AND entre `selected`, NOT-any en `excluded`).
- **Ordenación y Reordenar:** selector compacto a la derecha en la barra (junto al botón único **Reordenar**) con las 5 opciones (`Personalizado` por defecto para escritorios, `Más recientes`, `Más antiguas`, `Más largas`, `Más cortas`), persistido en `sessionStorage` junto con los filtros.
- **Fecha:** un único pill `Fecha` que abre un popover con presets rápidos ("Últimas 24 h", "Últimos 7 días") y rango manual (`Desde` / `Hasta`) mutuamente excluyentes, mostrando el resumen activo con `×` para limpiar en un clic.
- **Combinación y limpieza:** los filtros se combinan (`text AND tags AND date`); cuando hay algún filtro activo, aparece un botón `Limpiar` y un contador discreto de resultados (`aria-live="polite"`).
- **Selección:** los filtros no afectan la selección activa de hazes (C3 E18, C6).
- **Persistencia:** la selección persiste al cambiar filtros; hay botón "clear selection" (C6). Los filtros no persisten después de cerrar la pestaña (no `localStorage`; out of scope, §1).

### 4.4. Edición desde Overview

- Abrir un haze (click en la card o botón fullscreen) lleva a Capture con el haze cargado (contenido + tags). Al volver a Overview, se conserva scroll y filtros (C7).

### 4.5. Barra de batch

- Aparece bajo la topbar al seleccionar hazes por checkbox.
- **Tags (izquierda):** muestra los tags que tienen los hazes seleccionados con semántica **OR** (unión). Muestra 4–5 en lista horizontal + botón "tags" (igual que en Capture) para gestionar.
- **Merge (centro-derecha):** convierte todos los hazes seleccionados en uno.
  - Orden de concatenación: orden de selección. Separador `\n---\n` entre contenidos.
  - El haze resultante hereda `createdAt` del más antiguo y `updatedAt` = ahora.
  - Tags = unión de los padres, sin duplicados.
  - Haces origen se borran. Sin undo.
  - Botón deshabilitado si la selección < 2 (A5 E3). Sin límite de N ni de tamaño en el MVP (A5 E4).
- **Ground (derecha):** mismo mecanismo de selección de proyecto que §3.6, aplicado al batch con **un solo proyecto** para todos los hazes del batch (A4, B6). Tras el ground batch, la UI permanece en Overview y la selección se limpia (en contraste con el ground individual, que navega a Overview — R16).

---

## 5. Cross-cutting

### 5.1. Tema

- Mismo mechanism que Ground (`usePrefersDark` + `.dark` en `<html>`), misma paleta light/dark. No hay shared package. No hay FOUC (la clase se aplica antes del render) (D1, D2 E21).

### 5.2. Routing

- Haze vive en `/haze` (Overview) y `/haze/capture` (Capture); Ground en `/ground` (no `/`). La landing por defecto de la app es Haze (`/haze`) (D2).
- Navegación entre sub-apps: un icono en el header de cada vista lleva a la otra (D2 E20).

---

## 6. Notas para la spec (H4)

- Los `X#` de la spec son la lista de out of scope del §1.
- Casos explícitos a traducir en `T#`: blur del tag picker → pills (3.5); blur del project picker sin confirmación = nada (3.6); tri-state de tags (4.3); selection persist al cambiar filtros (4.3); merge con N<2 deshabilitado (4.5); ground de haze vacío → haze no existe, no hay nada que groundear (2.2, A2).
