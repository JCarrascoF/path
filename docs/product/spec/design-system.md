---
status: done
owner: TBD
---

# Path — Spec de Design System y coherencia UI/UX

> **Relación con [`docs/product/functional.md §2.5`](../functional.md#25-sistema-de-diseño-y-coherencia-uiux):**
> esta spec define el contrato completo de tokens visuales, primitivas UI,
> iconografía y patrones transversales de interacción y accesibilidad para
> Haze, Ground y Summit.
>
> **Relación con [`docs/ground/spec/theme.md`](../../ground/spec/theme.md):**
> respeta el mecanismo de tema (`html.dark` vía `usePrefersDark()`, `:root` /
> `:root.dark` en `globals.css`) y no sobrescribe los tokens internos de
> `@mdxeditor/editor`.

Convenciones: `R#` = requisito, `X#` = no-requisito (out of scope), `T#` = test de aceptación
(Playwright, 1:1 con `tests/e2e/36-design-system.spec.ts`).

---

## §1 Tokens semánticos y paleta única

- **R1 (Escala neutra única y superficies):** toda la UI usa una única escala neutra (`neutral-*` / tokens semánticos en `src/app/globals.css` expuestos en `tailwind.config.ts`) en 3 niveles de superficie (`canvas` = `--background`, `surface` = `white`/`neutral-900`, `elevated` = `white`/`neutral-900` con borde y sombra). Ningún componente en `src/app/` o `src/components/` utiliza clases `gray-*`, `slate-*`, `zinc-*` o `stone-*` (salvo estilos internos de terceros).
- **R2 (Acento conceptual por sub-app y paleta semántica):** cada sub-app aplica un matiz propio alineado con su concepto sobre neutros cálidos (`Haze`: perla/niebla; `Ground`: tierra/terracota cálido; `Summit`: piedra/grafito hacia cumbre), reflejado en acciones primarias, selecciones activas y fondo de topbar (`--topbar-bg`). El resto de color cromático se reserva exclusivamente para enlaces/foco e interacción/selección/drop (`--interactive`, `--interactive-ring`, `--interactive-soft` en `globals.css` y `tailwind.config.ts`), estados semánticos (`danger`, `warning`, `success`), indicadores de prioridad/vencimiento y la paleta de `Tag.color` en Haze y Summit (con contraste legible en light y dark, y luminancia configurable en Ajustes → Tags).
- **R3 (Cobertura light/dark y canvas unificado):** todo token y clase de color/estado (incluidos los indicadores de guardado de Ground y los `input[type="date"]` de Haze `FiltersBar`) tiene contraste legible en `:root` y `:root.dark`. Las tres sub-apps comparten el mismo fondo base de canvas (`--background` / token de canvas).

## §2 Geometría, tipografía, primitivas e iconografía

- **R4 (Header unificado):** el `<header>` superior de Haze (`/haze`, `/haze/capture`), Ground (`/ground`) y Summit (`/summit`) tiene altura fija `h-11` (`44px`), borde inferior consistente y `AppSwitcher` en la esquina superior izquierda.
- **R5 (Radios, elevación y escala tipográfica):**
  - Radios: `rounded-md` para controles (`Button`, `Input`, `Select`) y tarjetas compactas de tablero; `rounded-lg` para paneles principales, columnas, cards de overview, popovers y diálogos/drawers.
  - Elevación: `shadow-md` en popovers/menús desplegables; `shadow-lg` en modales y drawers laterales.
  - Tipografía cerrada en 5 roles: título de documento/vista (`text-lg font-medium`), título de diálogo (`text-base font-semibold`), cuerpo/navegación/cards (`text-sm`), controles compactos y metadatos (`text-xs`), y etiquetas de sección/badges (`text-[11px]`, eliminando `text-[10px]`).
- **R6 (Primitivas compartidas):** los controles repetidos se centralizan en `src/components/ui/` (al menos `Button`, `Input`, `Badge`, `Dialog`, `Popover`, `EmptyState`) y componentes transversales como `TagBadge` (`src/components/TagBadge.tsx`, pills de tag con soporte de `Tag.color` y cap de luminancia), consumidos por `src/components/` y las tres sub-apps con variantes uniformes.
- **R7 (Iconografía SVG uniforme):** todos los iconos de acción e indicadores de UI usan `lucide-react` con tamaño y trazo consistentes. No quedan glifos de texto (`+`, `×`, `✕`, `≡`, `⋯`, `⛶`, `↗`, `✓`, `✗`, `→`) ni el emoji `🏷` como iconos de interfaz.

## §3 Interacción, accesibilidad y feedback

- **R8 (Foco visible y acciones en hover):** todos los elementos interactivos muestran anillo de foco visible en navegación por teclado (`focus-visible:ring-2 focus-visible:ring-blue-500`). Las acciones reveladas por hover (p. ej. botón de borrar proyecto en Ground) también se muestran con `focus-visible` y en viewports táctiles (`max-md:`). Los campos de texto (`Input`, `Textarea` y `<input>`/`<textarea>` editables) pierden el foco al pulsar `Esc` (cuando `Esc` no cierra antes un overlay contenedor ni cancela una edición inline).
- **R9 (Comportamiento uniforme de overlays y tarjetas):**
  - Todo popover y diálogo (`AppSwitcher`, `ColumnMenu`, `TagPicker`, `FiltersBar` tag popover, `ProjectPicker`, `ConfirmDialog`, `CardPanel`) cierra con `Esc` y con click fuera/backdrop.
  - Todo diálogo modal/drawer (`ConfirmDialog`, `ProjectPicker`, `CardPanel`, diálogo de nuevo proyecto) expone `role="dialog"` y `aria-modal="true"`.
  - Las tarjetas clicables (`HazeCard`, `DraggableCard`) son operables por teclado y exponen rol/semántica accesible.
- **R10 (Diálogos propios y confirmaciones destructivas):**
  - La creación de proyecto en Ground usa un diálogo propio de la app en lugar de `window.prompt()`.
  - El borrado de una vista guardada en Summit (`FilterBar`) solicita confirmación previa mediante `ConfirmDialog`.
- **R11 (Feedback de estado, guardado, errores y DnD):**
  - Las operaciones asíncronas fallidas en Haze (`HazeCapture`, `OverviewView`, `BatchBar`, `ProjectPicker`, `TagPicker`) muestran un mensaje de error visible con `role="alert"`, alineado con Ground y Summit.
  - `HazeCapture` muestra un indicador discreto de guardado (`aria-live="polite"`) alineado con Ground y `CardPanel`.
  - `EmptyState` y los estados de carga comparten tono y tipografía unificados (`text-sm text-ink-muted`).
  - Todo drag-and-drop en la app (`DocTree` en Ground; cards y columnas en Summit vía `src/lib/dnd.ts`) comparte estándar visual y físico: origen atenuado (`DND_SOURCE_CLASS` / `DND_CONTAINER_SOURCE_CLASS`), destino resaltado con tokens `interactive` (`DND_DROP_TARGET_CLASS` / `DND_DROP_RING_CLASS`, y `data-[over=true]` en cuerpos de columna), `DragOverlay` elevado (`DND_OVERLAY_CLASS`) con `dropAnimation` ligada a `--motion-duration-normal` / `--motion-ease-out` (desactivada con `prefers-reduced-motion: reduce`), y sensores unificados (`MouseSensor` 5 px + `TouchSensor` 250 ms / 8 px).
  - **Aterrizaje desde el puntero (actualización optimista):** todo DnD que use `DragOverlay` con `dropAnimation` (`getDndDropAnimation()`) **debe aplicar el cambio de posición/contenedor en estado de forma síncrona (optimista) dentro de `onDragEnd`** antes de lanzar la persistencia asíncrona (revirtiendo o refrescando si la API falla), de modo que el elemento origen en el DOM ya ocupe el hueco destino en el mismo frame y `DragOverlay` anime desde la posición del puntero al soltar hasta el destino (nunca de vuelta al origen). Cuando el `DragOverlay` sea una vista previa no equivalente al nodo real (p. ej. columnas de Summit), se desactiva `dropAnimation` (`null`) manteniendo la actualización optimista.
  - **Cálculo de hueco sin oscilación:** cuando las piezas de una lista o columna se desplacen con `transform` para abrir hueco durante el arrastre, los umbrales de posición deben medirse sobre las coordenadas de layout sin desplazamiento (`offsetTop` / rects iniciales) con histéresis, y los contenedores ajustados al contenido deben ampliar su `paddingBottom` sincronizado con `--motion-duration-fast` para no recortar elementos ni solapar el pie.

---

## §4 Exclusiones (Out of Scope)

- **X1:** No se rediseñan flujos de negocio ni layouts estructurales (p. ej. columnas de Summit, sidebar de Ground, grid de Haze Overview).
- **X2:** No se sobrescriben los tokens internos de `@mdxeditor/editor` (ver [`docs/ground/spec/theme.md`](../../ground/spec/theme.md) X5).
- **X3:** No se redefine la paleta de tema: la selección manual (`system`/`light`/`dark`) y la persistencia son responsabilidad de [`docs/ground/spec/theme.md`](../../ground/spec/theme.md) R10–R12, fuera del alcance de esta spec.
- **X4:** No se implementa el render de `Tag.color` en Ground (pendiente P4 en [`docs/product/functional.md`](../functional.md)).
- **X5:** No se añade alternativa por teclado al drag-and-drop de Summit (pendiente P5 en `docs/product/functional.md`).

---

## §5 Criterios de aceptación (Tests)

Archivo E2E: `tests/e2e/36-design-system.spec.ts` (1:1 con `T#`).

| Test | Requisitos | Verificación |
|---|---|---|
| **T1** (`unified-headers`) | R4 | En `/haze`, `/haze/capture`, `/ground` y `/summit`, el `<header>` superior mide `44px` (`h-11`) y contiene el trigger de `AppSwitcher`. |
| **T2** (`single-neutral-palette-and-theme`) | R1, R2, R3 | En light y dark, el fondo base y las superficies de `/haze`, `/ground` y `/summit` usan los tokens del sistema (sin divergencias de canvas ni texto ilegible en estados de Ground o inputs date de Haze). |
| **T3** (`svg-icons-no-emoji-glyphs`) | R7 | En `AppSwitcher`, `TagPicker`, `FiltersBar`, `ground` y `summit`, los botones de icono renderizan `<svg>` de `lucide-react` y no contienen el emoji `🏷` ni glifos sueltos de control. |
| **T4** (`focus-visible-and-hover-actions`) | R8 | Al tabular por controles de Haze, Ground y Summit, el foco es visible; en Ground, el botón de eliminar proyecto es accesible por teclado sin hover. |
| **T5** (`overlays-escape-and-outside-click`) | R9 | El popover de tags en Haze `FiltersBar` y el modal `ProjectPicker` (`role="dialog"`, `aria-modal="true"`) se cierran con `Esc` y al hacer click fuera. |
| **T6** (`ground-create-project-dialog`) | R10 | Crear un proyecto en Ground abre un diálogo propio (`role="dialog"`) en lugar de `window.prompt()` y crea el proyecto al confirmar. |
| **T7** (`summit-delete-saved-view-confirm`) | R10 | Borrar una vista guardada en Summit abre `ConfirmDialog` antes de eliminarla; cancelar la conserva y confirmar la elimina. |
| **T8** (`haze-save-and-error-feedback`) | R11 | En Haze, al editar se muestra el estado de guardado (`aria-live="polite"`) y ante un error de red simulado (`route.abort()` / HTTP 500) al guardar o hacer Ground/Merge se muestra un aviso visible con `role="alert"`. |

**Verificación estática adicional (en cierre de implementación):**
- Comprobación en `src/app/` y `src/components/` de ausencia de clases `gray-*`, `slate-*`, `zinc-*`, `stone-*` (cubre **R1**, **R5**, **R6**).
- `npm run lint`, `npm run build` y suite Playwright completa sin regresiones.
