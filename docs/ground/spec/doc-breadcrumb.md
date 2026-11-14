---
status: done
owner: TBD
---

# Ground — Spec del breadcrumb del header

Convenciones: `R#` = requisito, `X#` = no-requisito (out of scope), `T#` = test de aceptación (E2E Playwright, 1:1 con `tests/e2e/NN-*.spec.ts`).

## §1 Breadcrumb del documento activo

- **R1:** El header (barra superior) muestra la ruta completa del documento seleccionado: `Proyecto / Padre / … / Hijo`, separada por ` / `. El primer tramo es el nombre del proyecto activo.
- **R2:** Si el documento seleccionado es raíz (sin padre), el breadcrumb muestra `Proyecto / Doc`.
- **R3:** Si no hay documento seleccionado, el header muestra solo el nombre del proyecto.
- **R4:** Si no hay proyecto activo, el header muestra `Ground` (comportamiento actual, sin breadcrumb).

- **X1:** No hay navegación al hacer click en un tramo del breadcrumb (no es un menu, es un label).
- **X2:** No hay truncación ni "…" para jerarquías profundas (el breadcrumb se trunca visualmente por CSS `truncate` del contenedor, sin lógica de colapsado).
- **X3:** No hay breadcrumb para el proyecto (el proyecto es el "root" del árbol; no hay jerarquía de proyectos en el MVP).

Tests:

- **T1** (breadcrumb-2): proyecto P con doc raíz A (sin hijos) → header muestra `P / A`.
- **T2** (breadcrumb-3): proyecto P con A > B (B hijo de A), B seleccionado → header muestra `P / A / B`.
- **T3** (breadcrumb-no-doc): proyecto P activo sin documento seleccionado → header muestra `P` (solo el nombre del proyecto, sin ` / `).
- **T4** (breadcrumb-4): proyecto P con A > B > C, C seleccionado → header muestra `P / A / B / C`.

## Notas de implementación

- La ruta se construye subiendo por `Document.parentId` hasta `null` (la lista de docs es plana en `projectWithDocs.docs`).
- El tramo del proyecto se renderiza con la clase actual (`font-medium`); los tramos de doc con la clase actual de doc (`text-gray-400 dark:text-gray-500`).
- El contenedor `<nav>` ya tiene `truncate`; no se añade lógica nueva de truncado.
