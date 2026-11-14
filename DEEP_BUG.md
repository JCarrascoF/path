# Deep Bug: DnD — Fase 1.4 Doc DnD

## Estado de la investigación

T3 está validado después de cambiar el test para esperar el PATCH, comprobar `D.parentId === B.id` por API y esperar el árbol visible: pasó 3/3 repeticiones. La causa era que la espera anterior (`indent(D) > 0`) también se satisfacía cuando D seguía en raíz.

T5 pasó 3/3 ejecuciones. T6 falló repetidamente cuando el test seleccionaba P2 antes de que acabara el PATCH: en los fallos P1 seguía activo, P2 permanecía invalidado/inactivo y no se hacía GET de P2. Una consulta directa confirmó que la base ya tenía A y B en la raíz de P2. Al esperar el PATCH antes de seleccionar P2, T6 pasó 5/5 repeticiones. La evidencia apunta a una carrera de sincronización test/navegación; no demuestra un defecto del endpoint ni una race de React Query aislada.

## Lo que muestra el código actual

Revisado en `src/components/DocTree.tsx` y `src/app/page.tsx`:

- `collision` usa `pointerWithin(args)`, con `closestCenter(args)` como fallback solo cuando el puntero no está sobre ningún droppable. Si hay varios destinos, prioriza `proj:`; para documentos, ordena los candidatos por profundidad del árbol.
- `ProjectDrop` registra `proj:<projectId>` mediante `useDroppable`.
- `handleDragEnd` mueve a un documento no hermano bajo el documento destino: `onReorder(id, overDoc.id, childCount)`.
- La instrumentación de diagnóstico sigue presente en `DocTree.tsx` y `page.tsx`; `diag-t3.spec.ts` la consume.

Por tanto, las propuestas antiguas de cambiar `closestCenter` a `pointerWithin`, hacer droppable `ProjectDrop` y corregir un `targetParentId` calculado como el padre del destino no describen trabajo pendiente en el código actual.

## Evidencia histórica de DIAG-T3 (una ejecución)

La nota original registró rects A/B/D, el recorrido de 10 pasos, eventos `over=D`, `over=C`, `over=B`, y que `handleDragEnd` usó B. El registro del mutation indicó `newParentId="B"`; el DOM mostró D a profundidad mayor que B. Esto demuestra que el recorrido tuvo éxito en esa ejecución, no por qué el test original difirió.

**Límites de esa evidencia:**

- El `status: 200` de `__apiLog` se asigna en el bloque de éxito del mutation; no es una lectura independiente del status HTTP.
- La comprobación de indentación demuestra profundidad, no relación padre-hijo exacta. Para confirmar `D.parentId === B` hace falta inspeccionar la respuesta/datos del árbol o el DOM con una asociación correcta de IDs.
- Instrumentar callbacks puede alterar el timing. Que el test de diagnóstico lea logs tras `mouse.up()` no descarta efectos de los pushes síncronos durante el drag ni diferencias de preparación previas.

## Evidencia T5/T6

- En los fallos de T6, el log DnD mostró el `overId` `proj:<P2>`; `PATCH /api/docs/:id` finalizó correctamente. El GET directo a P2 devolvió A y B con `parentId: null`.
- Antes del ajuste, inmediatamente tras `selectProject(P2)`, el estado aún mostraba P1 activo; la query de P2 estaba invalidada e inactiva, y no se observó un GET de P2 en el tráfico del navegador. Así que el timeout de la aserción no probaba que B faltara en la base, sino que la UI nunca había navegado al destino en ese run.
- El test ahora espera la respuesta del PATCH antes de seleccionar P2, confirma por API que A y B son raíces y espera que el breadcrumb/nav muestre P2 antes de comprobar filas. Pasó 5/5 repeticiones.
- T5 también espera el PATCH; pasó 3/3 ejecuciones y observa A en raíz de P2.

Esto acota la intermitencia a la secuencia asíncrona del test (drop → PATCH/invalidación → cambio de proyecto). No hemos probado que React Query sea la causa raíz aislada; el ajuste de sincronización evita la ventana problemática y los datos/API son correctos.

## Drifts detectados en las notas anteriores

1. `PLAN.md` describía `closestCenter`, `ProjectDrop` con `useDraggable` y re-parenting bajo el padre de B. Son incompatibles con el código actual; ya se actualizaron como estado histórico/no confirmado.
2. La frase «la instrumentación no cambia el timing» no está respaldada: compartir los 10 pasos del puntero no hace idénticos los callbacks ni el timing.
3. La versión anterior de T3 solo comparaba indentación; el test actual también verifica por API que `D.parentId === B.id`.
4. La antigua atribución de T6 a una race de React Query era prematura; los datos actuales señalan que el test intentaba navegar mientras el movimiento seguía en curso.
5. El cálculo del log del DOM buscaba el título del padre comparando `parentId` con `title`, campos distintos; esa línea de diagnóstico no identifica correctamente al padre por título.

## Qué falta para determinar la causa

Pendiente: ejecutar la suite T1–T8 completa para validar que las sincronizaciones actualizadas no introducen regresiones. La causa histórica de T3 está cerrada; T6 queda estable con el PATCH sincronizado, aunque la secuencia interna exacta que hacía que el click de navegación se perdiera no se ha aislado más allá de esa ventana temporal.

`tests/helpers/db.ts` ejecuta `TRUNCATE` sobre `documents` y `projects`. Según `AGENTS.md`, esto es esperado y no requiere confirmación para la base efímera de desarrollo/pruebas; no aplicar la excepción a otros entornos.

## Instrumentación temporal activa

- `src/components/DocTree.tsx`: pushes a `window.__overLog` y `window.__apiLog` en callbacks DnD.
- `src/app/page.tsx`: pushes a `window.__apiLog` en el mutation de reorder.
- `tests/e2e/diag-t3.spec.ts`: test de diagnóstico; conservar mientras sea útil.

La instrumentación debe retirarse al cerrar la investigación si deja de ser necesaria.

## Referencias

- `tests/e2e/11-doc-tree.spec.ts` — T17–T24; T19 y T22 verifican la relación persistida por API.
- `tests/e2e/diag-t3.spec.ts` — reproducción diagnóstica de T3.
- `src/components/DocTree.tsx` — colisiones y callbacks drag.
- `src/app/page.tsx` — mutation/API wiring.
- `docs/ground/spec/doc-tree.md` — requisitos R20–R29 y tests T17–T24.
