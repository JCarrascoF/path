---
status: done
owner: TBD
---

# Summit — Spec del detalle de la card

> Panel de detalle sobre el tablero: campos de la card, descripción MDX, tags y
> comentarios. Ver [`functional.md §3.2`](../functional.md) y
> [`technical.md §5, §7`](../technical.md).
>
> Convenciones: `R#` = requisito, `X#` = no-requisito, `T#` = test de aceptación
> E2E (Playwright, 1:1 con `tests/e2e/34-summit-card-detail.spec.ts`).

**E2E:** [`tests/e2e/34-summit-card-detail.spec.ts`](../../../tests/e2e/34-summit-card-detail.spec.ts)

## §1 Panel y ruta

- **R1:** El detalle se sirve en `/summit/card/:id` y se renderiza como panel sobre
  el tablero, que permanece montado detrás. El panel tiene un ancho base cómodo (`max-w-lg`) y un botón para expandir/contraer su ancho sobre el tablero.
- **R2:** Abrir una card escribe la URL; cerrar el panel vuelve a `/summit`
  conservando filtros, orden y scroll del tablero.
- **R3:** Un acceso directo a `/summit/card/:id` carga el tablero con el panel
  abierto. Si la card no existe, se muestra un estado "no encontrada" con salida
  al tablero.
- **R4:** `Esc` cierra el panel. Los botones atrás/adelante del navegador abren y
  cierran el panel de forma consistente con R2/R3.

- **X1:** No hay vista a pantalla completa del detalle.

Tests:

- **T1** (detail-open): click en una card → URL `/summit/card/:id` y panel visible
  sobre el tablero.
- **T2** (detail-close): cerrar el panel o `Esc` → URL `/summit` y el tablero
  conserva filtro y scroll.
- **T3** (detail-deeplink): abrir `/summit/card/:id` directamente → tablero con el
  panel abierto.
- **T4** (detail-not-found): `/summit/card/inexistente` → estado "no encontrada".

## §2 Campos

- **R5:** El título se edita en la cabecera del panel como campo multilínea prominente (autoajustable al contenido). Puede quedar vacío; un título formado
  solo por espacios se recorta a vacío. Los metadatos de la card (fecha límite, prioridad, columna, documento de origen y tags) se agrupan de forma estructurada y separados visualmente de descripción, adjuntos y comentarios.
- **R6:** La descripción es **MDX** y se autoguarda con el debounce existente
  (500 ms) mostrando indicador "guardando…/guardado". No acepta componentes
  embebidos.
- **R7:** La fecha límite es opcional y se puede fijar, cambiar y quitar.
- **R8:** La prioridad es opcional (`low` / `medium` / `high`) y se puede quitar
  sin asignar otra.
- **R9:** Los tags se gestionan con el selector de tags de la app: búsqueda sobre
  los existentes, entrada explícita "crear tag" y eliminación desde el chip.
  Nunca se crea un tag de forma silenciosa.
- **R10:** El panel permite asignar, cambiar o desvincular (`Sin documento de origen`) el documento de origen en cualquier momento; cuando tiene uno asignado, muestra además el enlace directo a Ground (`/ground?doc=<id>`).
- **R11:** En el tablero, la card muestra la prioridad mediante el borde izquierdo de acento y la fecha límite en la fila inferior de metadatos; una fecha pasada se muestra como vencida.
- **R12:** Los errores de guardado se muestran en el panel y no descartan lo
  escrito.
- **R18:** El panel de detalle ofrece la acción `Borrar` con confirmación explícita; al confirmar, la card se elimina definitivamente, se cierra el panel volviendo a `/summit` y desaparece del tablero.

- **X2:** No hay adjuntos ni imágenes.
- **X3:** No hay campos de estimación, asignado ni etiqueta de estado manual.

Tests:

- **T5** (detail-title): editar el título en el panel → el tablero muestra el nuevo
  título tras recargar.
- **T6** (detail-description-autosave): escribir en la descripción → indicador de
  guardado y contenido persistido tras recargar.
- **T7** (detail-due-priority): fijar fecha y prioridad → se ven en el panel y como
  indicadores en la card; quitar ambos → desaparecen.
- **T8** (detail-due-overdue): fecha en el pasado → la card se muestra vencida.
- **T9** (detail-tags): añadir un tag existente y crear uno nuevo desde el
  selector; quitar un tag desde el chip → persiste tras recargar.
- **T10** (detail-source-doc): elegir documento de origen → enlaza a Ground; cambiarlo a otro documento y luego desvincularlo (`Sin documento de origen`) persiste tras recargar.
- **T13** (detail-panel-expand): pulsar el botón de expandir amplía el ancho del panel; volver a pulsarlo lo restaura.
- **T14** (detail-delete): desde el panel de detalle de una card, pulsar `Borrar` pide confirmación; al confirmar, cierra el panel hacia `/summit` y la card ya no existe en el tablero ni tras recargar.

## §3 Comentarios

- **R13:** Los comentarios se listan en orden cronológico ascendente, con fecha y
  hora. No hay campo de autor (single-user).
- **R14:** Se pueden crear, editar y borrar. No se marca si un comentario fue
  editado.
- **R15:** El contenido es texto plano con saltos de línea preservados; no se
  interpreta como Markdown ni MDX.
- **R16:** Un comentario vacío no se crea.
- **R17:** Borrar un comentario pide confirmación y no afecta al resto.

- **X4:** No hay hilos, respuestas anidadas ni menciones.
- **X5:** No hay notificaciones ni historial de actividad.

Tests:

- **T11** (comment-crud): crear, editar y borrar un comentario → el listado
  refleja cada cambio y el orden se mantiene ascendente.
- **T12** (comment-empty): intentar guardar un comentario vacío → no se crea.
