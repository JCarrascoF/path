---
status: done
owner: TBD
---

# Haze — Spec de Overview (overview)

> **Capacidad:** ver y operar la lista de hazes: grid, filtros, selección,
> acciones por card y barra de batch (tags, merge, ground batch).
> La captura y su overlay están en [`capture.md`](capture.md); la organización
> en escritorios sin scroll en desktop está en [`desks.md`](desks.md).

Convenciones: `R#` = requisito, `X#` = no-requisito (out of scope), `T#` = test de aceptación (E2E Playwright, 1:1 con `tests/e2e/31-haze-overview.spec.ts`).

**E2E:** [`tests/e2e/31-haze-overview.spec.ts`](../../../tests/e2e/31-haze-overview.spec.ts) — un archivo por spec; cada `T#` de abajo es un `test()` de ese archivo.

## §1 Masonry y acciones por card

- **R1:** Layout tipo escritorio orgánico responsive (en `< 640px` columna única; en `>= 640px` distribución 2D sin carriles ni filas rígidas con ancho proporcional al contenido, separación mínima garantizada sin solapar texto e inclinación sutil determinista que se endereza en hover/foco, sin `min-height` fijo uniforme). Incluye botón **Mezclar** en `FiltersBar` (`sm+`) para renovar la distribución 2D manteniendo los filtros y el orden lógico. Orden por defecto: `createdAt` descendente (configurable vía R14).
- **R2:** En cada card: click fuera del checkbox y botones de acción abre Capture con ese haze cargado; el checkbox hace toggle de selección sin propagar el click; las acciones de card (**Copiar**, **Ground**, **Fullscreen** y **Borrar**) permanecen ocultas en reposo en desktop y se revelan al hacer *hover* o recibir foco por teclado (**Ground** como pill/icono sutil, sin botón primario sólido fijo). En viewports táctiles aplica menú `···` o el patrón de primer tap de [`mobile-usability.md`](../../product/spec/mobile-usability.md) R11. **Copiar** copia el contenido del haze al portapapeles sin abrir Capture; Fullscreen alterna el ring visual y el botón pasa a ✕; Ground ejecuta el ground individual de `capture.md` §4 (el haze se borra, se crea el doc y la UI **permanece** en Overview, con el fullscreen reseteado).
- **R11:** Cada `HazeCard` destaca visualmente la primera línea no vacía como título; el cuerpo muestra texto limpio sin sintaxis cruda ni escapes residuales de Markdown (`#`, `**`, `[]`, `\=`, `\_`, etc.), colapsando saltos de línea vacíos múltiples, y las notas cortas (1–2 líneas sin imagen) usan tipografía ligeramente más grande y aireada. Cuando el cuerpo se trunca (`line-clamp-6`), aplica un *fade-out* sutil en el borde inferior. Si existe `previewImageUrl`, la imagen se renderiza a sangre en la parte superior de la card sin borde duro. Muestra la fecha de creación en formato relativo con `tabular-nums` (y fecha exacta en tooltip `title`), y el pie de card (tags del usuario, contador de adjuntos y fecha) se integra sin línea divisoria (`border-t`). Borrar pide confirmación y elimina vía `DELETE /api/hazes/:id`.
- **R12:** El checkbox de selección de `HazeCard` permanece oculto en reposo (`opacity-0`) y se muestra únicamente al hacer *hover* sobre la card, al recibir foco por teclado, o cuando ya existe al menos un haze seleccionado (`selected.length > 0`).
- **R13:** Si el haze contiene al menos una URL externa (`http(s)://`), el backend extrae de forma asíncrona/best-effort su `linkPreview` (`url`, `domain`, `title?`, `description?`, `imageUrl?`) para la primera URL. `HazeCard` lo renderiza como un bloque compacto separado del texto propio de la nota, con enlace/botón directo para abrir la URL externa en nueva pestaña sin abrir Capture. Si no hay metadata Open Graph (p. ej. origen bloqueado o fallo), degrada silenciosamente a URL limpia (sin `https://www.`, sin parámetros de tracking como `igsh`/`stkn`/`utm_*`, sin escapes `\=` y sin duplicar la misma URL en título y cuerpo). No existen "tipos de nota" ni badges de tipo; cualquier clasificación se hace con tags.
- **R16:** En `HazeCard`, el footer (pills de tags, contador de adjuntos y fecha relativa) no ocupa altura en reposo (`opacity-0`, posicionado como extensión inferior superpuesta) y se despliega hacia abajo solapando sobre las cards contiguas al hacer *hover*, recibir foco o en el primer tap táctil (`touchHovered`) sin alterar el *masonry*; cada pill renderiza su `Tag.color` (neutra si `color === null`). Además, la card muestra una **barra de color en L (4 px en borde izquierdo e inferior)** como ayuda visual de escaneo: color sólido si el haze tiene 1 tag con color, gradiente especular (`linear-gradient(to bottom, ...)` en el borde izquierdo y `linear-gradient(to left, ...)` en el borde inferior, encontrándose en el último color en la esquina inferior izquierda) entre los colores de todos los tags con color asociados si tiene 2 o más, o ausente si ninguno tiene color; el footer expandible en hover continúa la franja inferior con el mismo gradiente especular.

- **X1:** Sin paginación clásica por número de página en móvil (`< 640px`); en desktop (`>= 640px`) la separación espacial en escritorios sin scroll se rige por [`desks.md`](desks.md).
- **X2:** No hay posicionamiento manual X/Y píxel a píxel dentro de un mismo escritorio (el movimiento entre escritorios se rige por [`desks.md`](desks.md)).
- **X3:** No hay drag & drop entre hazes.

Tests:

- **T1** (overview-grid): con 5 hazes de distinta longitud, `/haze` muestra 5 cards en layout masonry con alturas naturales distintas; la primera es la más reciente por `createdAt`.
- **T6** (card-fullscreen-and-ground): en hover sobre una card se revelan las acciones; fullscreen → ring y botón ✕; "Ground" → picker → confirmar → el haze se borra, aparece el doc y la UI sigue en Overview con el fullscreen reseteado.
- **T14** (overview-url-cleanup-and-link-preview): un haze con URL con parámetros de tracking/escapes (`?stkn\=...`) y `linkPreview` muestra el bloque compacto de preview y botón para abrir la URL sin `\=` ni duplicación; otro sin metadata OG degrada a URL limpia.
- **T17** (overview-card-copy-and-sanitized-excerpt): en hover sobre `HazeCard`, el botón Copiar copia el contenido al portapapeles; los escapes `\=` y saltos de línea vacíos múltiples no aparecen en el extracto.
- **T18** (overview-card-tag-colors-and-gradient): una card con 1 tag con color muestra la franja izquierda sólida (`data-testid="haze-color-bar"`) y su pill oculta en reposo (`opacity: 0`), revelándose en hover (`opacity: 1`); una card con 2 tags con color muestra franja izquierda con `linear-gradient`; una card sin tags con color no renderiza franja.
- **T19** (overview-quick-colored-tag-pills): con tags con color definidos, `FiltersBar` muestra sus pills rápidas coloreadas y hacer click en una filtra los hazes por ese tag.
- **T20** (overview-desk-shuffle): en desktop, pulsar el botón **Mezclar** renueva las coordenadas 2D de las cards en el escritorio sin perder los hazes visibles.

## §2 Filtros

- **R3:** Barra de filtros (`FiltersBar`) estilizada con pills ligeras/flotantes bajo la topbar; incluye filtro de texto libre por contenido.
- **R4:** Filtro de tags **tri-state**: `selected` = AND (el haze debe tener **todas** las tags seleccionadas); `excluded` = NOT-any (el haze no debe tener **ninguna** de las excluidas). Un tag puede estar en uno de los tres estados.
- **R5:** Filtros de fecha mutuamente excluyentes: "Last 24h", "Last 7 days" (ventana de 7×24 h desde ahora) y rango manual desde/hasta.
- **R14:** Selector compacto de ordenación en `FiltersBar` con 5 opciones: **Personalizado** (default para el modo escritorios, ver [`desks.md`](desks.md)), **Más recientes** (`createdAt` desc), **Más antiguas** (`createdAt` asc), **Más largas** (longitud del texto visible desc) y **Más cortas** (longitud del texto visible asc). Se persiste en `sessionStorage` junto con los filtros.
- **R15:** Pill toggle **`Sin tag`** en `FiltersBar` que filtra para mostrar únicamente hazes sin ningún tag (`untagged=true`). Es mutuamente excluyente con `Tags (N)` (activar `Sin tag` limpia `selected`/`excluded`, y seleccionar/excluir un tag desactiva `Sin tag`).
- **R17:** `FiltersBar` muestra hasta 3–5 pills rápidas de tags con color (3 en `sm`, 4 en `md`, 5 en `lg+`) como leyenda visual de la paleta y filtro rápido en un clic (toggle en `selected`, desactivando `Sin tag`).

- **X4:** No hay búsqueda semántica.
- **X5:** No hay persistencia de filtros entre sesiones (sí dentro de la sesión, vía `sessionStorage`, para conservarlos al volver de Capture).

Tests:

- **T2** (overview-filter-text): hazes "hola mundo" y "foo bar" → filtrar "hola" → solo aparece "hola mundo".
- **T3** (overview-filter-tags-tri-state): `selected` "a" → ambos hazes; `selected` "a"+"b" → solo `["a","b"]` (AND); `excluded` "a" → ninguno; `excluded` "d" (inexistente) → ambos.
- **T5** (overview-filter-date-last7d): un haze de ahora y otro de hace 8 días → "Last 7 days" muestra solo el reciente.
- **T15** (overview-sort-by-date-and-size): cambiar ordenación entre `Más recientes`, `Más antiguas`, `Más largas` y `Más cortas` reordena las cards en `/haze` y persiste en `sessionStorage` al volver de Capture.
- **T16** (overview-filter-untagged): activar `Sin tag` muestra solo hazes sin tags y limpia la selección activa de `Tags (N)`.

## §3 Selección y barra de batch

- **R6:** La selección persiste al cambiar de filtro. El botón "clear selection" de la barra la vacía.
- **R7:** Al volver de Capture, Overview conserva scroll y filtros (se guardan en `sessionStorage`).
- **R8:** La barra de batch aparece bajo la topbar al seleccionar hazes. Muestra los tags OR de la selección y un botón "tags" que abre el picker tri-state de R4 (sin crear tags) y aplica la selección a los filtros. El botón "Ground" aplica el ground de `capture.md` §4 a todos los hazes seleccionados con un solo proyecto; al terminar, la UI permanece en Overview y la selección se limpia.
- **R9:** El botón "Merge" convierte los hazes seleccionados en uno: contenido unido en el orden de selección con separador `\n---\n`; hereda `createdAt` del más antiguo, `updatedAt` = ahora y los tags = unión sin duplicados; los originales se borran. Está deshabilitado si la selección es menor que 2.
- **R10:** El botón de nuevo haze (`aria-label="Nuevo haze"`, `variant="primary"`, con icono `+` y etiqueta visible en desktop) está en el header de Overview (`/haze`), habilitado; al pulsarlo navega a `/haze/capture` (haze nuevo) y el editor queda focalizado.

- **X6:** No hay shift-click para seleccionar rangos.
- **X7:** No hay undo de merge ni de batch ground.
- **X8:** No hay multi-proyecto en batch ground ni límite de N hazes por merge.

Tests:

- **T4** (overview-selection-persist): seleccionar 2 por checkbox → filtrar por texto → siguen marcados; "clear selection" los deselecciona.
- **T7** (batchbar-tags-button): seleccionar 2 hazes → barra visible → "tags" abre el picker tri-state → elegir un tag aplica el filtro.
- **T8** (merge): 2 hazes ("hola", "mundo") → "Merge" → un haze con `contentMdx = "hola\n---\nmundo"`, `createdAt` del más antiguo, `updatedAt` = ahora, tags unidos; los originales se borran.
- **T9** (merge-disabled): con 1 seleccionado, "Merge" tiene `disabled`.
- **T10** (ground-batch): 3 hazes con tags `["a","b","a"]` → "Ground" en la barra → proyecto → los 3 hazes se borran, aparecen 3 docs con los tags heredados y la UI permanece en Overview con la selección limpia.
- **T11** (overview-plus-button-opens-new-haze): en `/haze` el botón de nuevo haze está visible y habilitado → click → URL `/haze/capture` y editor focalizado.
- **T12** (overview-card-title-relative-date-and-delete): una card con varias líneas destaca la primera línea, muestra fecha relativa con tooltip exacto, y al pulsar borrar en hover + confirmar desaparece de Overview y de `GET /api/hazes`.
- **T13** (overview-checkbox-hover-and-selection): sin selección activa, el checkbox de `HazeCard` tiene `opacity: 0` en reposo, pasa a `opacity: 1` al hacer hover sobre la card y, tras marcar una card, los checkboxes de las demás cards permanecen visibles (`opacity: 1`) sin hover.

## Reglas de integración

- **I1:** Componentes en `src/app/haze/overview/` (`OverviewView`, `FiltersBar`, `BatchBar`) y `src/app/haze/HazeCard.tsx`. `OverviewView` se monta una vez en `src/app/haze/layout.tsx`, compartido por `/haze` (Overview) y `/haze/capture` (bajo el overlay).
- **I2:** Estado de Overview (`filters`, `selected`, `fullscreenCardId`, `groundTarget`) es local al componente y se persiste en `sessionStorage` (`haze.overview.*`) para sobrevivir a montar/desmontar bajo el overlay.
- **I3:** Los endpoints de filtrado/merge/batch son los de `capture.md` I3 (`/api/hazes/*`); el ground batch reutiliza `POST /api/hazes/ground-batch`.
- **I4:** Helpers E2E compartidos con `capture.md` (`tests/helpers/haze.ts`).
