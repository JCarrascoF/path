---
status: in-progress
owner: TBD
---

# Ground — Spec del árbol de proyectos (project-tree)

> **Capacidad:** panel "Proyectos" del sidebar: crear, seleccionar, renombrar y
> eliminar proyectos, y sus estados vacío/error. El árbol de documentos tiene su
> propia spec (`doc-tree.md`).

Convenciones: `R#` = requisito, `X#` = no-requisito (out of scope), `T#` = test de aceptación (E2E Playwright, 1:1 con `tests/e2e/10-project-tree.spec.ts`).

**E2E:** [`tests/e2e/10-project-tree.spec.ts`](../../../tests/e2e/10-project-tree.spec.ts) — un archivo por spec; cada `T#` de abajo es un `test()` de ese archivo.

## §1 Crear proyecto

- **R1:** El usuario puede crear un proyecto con nombre desde el botón "+" del panel "Proyectos".
- **R2:** El nombre vacío (o solo espacios) no crea proyecto; el botón "Crear" queda deshabilitado.
- **R3:** Tras crear, el proyecto aparece en la lista y queda seleccionado automáticamente.

- **X1:** No hay ordenación, búsqueda ni iconos de proyectos.
- **X2:** No hay proyectos compartidos ni autenticación.

Tests:

- **T1** (create-project): crear "P1" → aparece en la lista, está seleccionado, header muestra "P1".
- **T2** (create-project): botón "Crear" deshabilitado con nombre vacío.

## §2 Selección de proyecto

- **R4:** Click en un proyecto lo activa y carga sus documentos en el árbol. Los demás proyectos permanecen en sus propias filas del panel y **no** se muestran dentro del árbol de documentos del proyecto activo (salvo como destino temporal durante un drag & drop de documento).
- **R5:** Seleccionar un proyecto distinto en el sidebar solo activa y despliega su árbol de documentos; **no** selecciona automáticamente el primer documento ni cambia el área principal (se mantiene Ground Home o el documento actualmente abierto de otro proyecto) hasta que el usuario seleccione explícitamente un documento o vuelva a Home.

- **X3:** No hay "último proyecto" automático ni multi-selección.

Tests:

- **T3** (select-project): con P1 y P2 creados, click en P2 → P2 activo, header "P2", árbol de P2 visible (sin documentos de P1 ni el nombre de P1 duplicado dentro del árbol de P2).
- **T4** (select-project): documento abierto en P1, click en P2 → P2 se despliega en el sidebar sin auto-seleccionar ningún documento de P2 y el documento de P1 permanece abierto en el área principal.

## §3 Renombrar proyecto

- **R6:** Doble click en el proyecto, o "Renombrar" desde el menú contextual (click derecho), abre un input pre-cargado y seleccionado; Enter (o blur) confirma y el nombre se actualiza en la lista. Cancelar con Escape no renombra.

Tests:

- **T5** (project-rename): doble click en proyecto → "Otro nombre" + Enter → actualizado en lista y header.

## §4 Eliminar proyecto

- **R7:** 🗑 abre diálogo "Borrar «nombre»" con aviso de borrado en cascada; confirmar elimina el proyecto y todo su contenido.
- **R8:** Si el proyecto activo se borra, la app vuelve a Ground Home (`ground-home.md`).

Tests:

- **T6** (project-delete): proyecto con docs → diálogo, confirmar → desaparece de la lista y los docs no son alcanzables.

## §5 Estados vacíos y de error

- **R9:** Sin proyectos o sin selección, el área de contenido muestra Ground Home (`ground-home.md`).
- **R10:** Un fallo de carga de proyectos muestra "Error al cargar". **Estado: pendiente de cobertura E2E** — el requisito está implementado, pero no hay test que lo verifique; su test permanece `test.fixme`.

Tests:

- **T7** (empty-states): DB vacía → Ground Home (estado vacío, `ground-home.md`).
- **T8** (error-states, `test.fixme`): con proyecto activo, fallo de API → "Error al cargar el proyecto".

## Pendiente

Mientras quede una entrada aquí, la spec no puede marcarse `done`.

- **R10 / T8** (error-states): implementado, sin cobertura E2E; `T8` es
  `test.fixme`.

## Notas de implementación

- `ProjectDrop` (zona de drop sobre el nombre del proyecto) vive en el panel de proyectos pero su comportamiento DnD está especificado en `doc-tree.md` §9.
- El proyecto activo se deduce de `otherProjects` en `DocTree` (ver `doc-tree.md` §9).
