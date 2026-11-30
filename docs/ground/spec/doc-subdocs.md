---
status: in-progress
owner: TBD
---

# Ground — Spec de subdocumentos en el documento padre (doc-subdocs)

> **Capacidad:** mostrar los hijos directos de un documento dentro de la vista del
> documento padre (estilo Notion), mediante una sección derivada bajo el título
> con visibilidad configurable por documento, y/o un bloque embebido `<Subdocs />`
> en el MDX.

Convenciones: `R#` = requisito, `X#` = no-requisito (out of scope), `T#` = test de aceptación (E2E Playwright, 1:1 con `tests/e2e/41-doc-subdocs.spec.ts`).

**E2E:** [`tests/e2e/41-doc-subdocs.spec.ts`](../../../tests/e2e/41-doc-subdocs.spec.ts) — un archivo por spec; cada `T#` de abajo es un `test()` de ese archivo.

## §1 Sección derivada bajo el título

- **R1:** Todo documento con ≥ 1 hijo directo y `showSubdocs === true` muestra una sección derivada de subdocumentos **debajo del título** y antes del cuerpo del editor.
- **R2:** Si el documento no tiene hijos directos, la sección derivada **no** se muestra.
- **R3:** Si el contenido MDX del documento contiene `<Subdocs />` (o `<Subdocs>`), la sección derivada bajo el título se **oculta automáticamente** para no duplicar la lista.
- **R4:** La lista muestra únicamente los **hijos directos** del documento, ordenados por `sortOrder` ascendente (el mismo orden que en el árbol lateral).
- **R5:** Hacer clic en un subdocumento de la lista abre ese subdocumento en el editor (equivale a seleccionarlo en el sidebar).
- **R6:** La lista es reactiva al estado del árbol en Ground: crear, renombrar, reordenar o eliminar un hijo en el sidebar actualiza la lista sin recargar la página.

- **X1:** No se muestran descendientes de segundo nivel (nietos) ni un árbol anidado dentro de la lista.
- **X2:** No hay creación, renombrado, borrado ni drag & drop inline dentro de la lista de subdocumentos (esas acciones permanecen en el árbol lateral).

## §2 Visibilidad configurable por documento

- **R7:** Cada documento tiene un campo persistido `showSubdocs` (`boolean`, valor por defecto `true`) en base de datos y expuesto en la API (`/api/docs/:id` `GET`/`PUT` y `/api/projects/:id`).
- **R8:** El usuario puede alternar `showSubdocs` desde el botón de ajustes en la línea del título (accesible también en móvil) y desde la opción «Mostrar subdocumentos» / «Ocultar subdocumentos» en el menú contextual del sidebar.
- **R9:** El valor de `showSubdocs` persiste tras recargar la página.

## §3 Bloque embebido `<Subdocs />` en MDX

- **R10:** El editor MDX de Ground reconoce el componente `<Subdocs />` (sin atributos obligatorios) y lo renderiza en el lugar exacto del texto con la misma lista clicable de hijos directos.
- **R11:** Si el documento con `<Subdocs />` no tiene hijos directos, el bloque muestra un estado vacío explícito («Sin subdocumentos») con opción de quitarlo, sin romper el documento.
- **R12:** El usuario puede insertar `<Subdocs />` desde el botón de ajustes del documento (en la línea del título), desde el menú contextual en el sidebar o escribiéndolo en modo Split.

- **X3:** En exportación a Markdown plano, `<Subdocs />` no se expande en la lista de hijos (mismo comportamiento lossy/placeholder que `<Task />`).

## §4 Tests de aceptación

- **T1** (`derived-list-open`): documento padre con hijos H1 y H2 muestra la sección derivada bajo el título en orden `[H1, H2]`; clic en H2 abre H2 en el editor.
- **T2** (`derived-list-empty`): documento sin hijos no muestra la sección derivada.
- **T3** (`toggle-visibility`): ocultar la sección derivada en el padre la oculta y persiste tras recargar (`showSubdocs: false`); volver a activarla desde el menú contextual la muestra de nuevo.
- **T4** (`embedded-block`): insertar `<Subdocs />` en el MDX renderiza los hijos dentro del editor, oculta automáticamente la sección derivada bajo el título, y clic en un hijo lo abre.
- **T5** (`reactive-updates`): crear, renombrar o eliminar un hijo en el sidebar actualiza al instante la lista en el documento padre abierto.
