# Path — Ideas futuras

Registro de ideas no comprometidas. No son specs, no se implementan sin pasar por `definition-flow.md`. Cada idea se documenta aquí para revisarla en el momento adecuado.

## Editor & keybindings

- **Atajo para el toggle de ghost preview** (`ghost-preview.md` X4): cuando se defina el mapa de keybindings global, asignar una tecla (candidate: `Alt+P`).

## Árbol de documentos (DnD)

- **Cambiar el proyecto activo durante un drag** (`doc-dnd.md` X3): mantener un documento arrastrado sobre el nombre de otro proyecto durante un breve intervalo cambia el proyecto seleccionado y revela su árbol para continuar el drag y soltar el documento en una posición concreta. Actualmente, soltar sobre el nombre del proyecto mueve el documento a su raíz; para anidarlo hay que seleccionar el proyecto y hacer un segundo drag. Esta mejora requiere mantener el drag vivo mientras cambia el árbol montado del proyecto activo; evaluar una arquitectura DnD común a nivel de página y los riesgos de UX antes de definirla como spec.

## Multi-selección

- **Multi-drag** (`doc-dnd.md` X1): selección de múltiples docs con Shift/Ctrl, ghost multi, reindexación batch. Fuera de scope MVP; requiere rediseño de la lógica de `sortOrder` y del endpoint `PATCH /api/docs/:id/move`.

## Almacenamiento de contenido

- **Docs en el filesystem, BD como índice:** hoy `Document.contentMdx` vive en una columna `text` de Postgres. Alternativa: guardar el contenido MDX en `data/docs/<project-id>/<doc-id>.mdx` y la BD solo metadatos (title, sortOrder, parentId, timestamps). La app lee/ escribe archivos; la BD indexa. Beneficios: portabilidad por `cp -r`/`rsync`, edición externa sin tocar la app, backup de contenido separado de la BD, robustez si la BD se corrompe. Coste: doble fuente de verdad (archivos + BD), necesidad de sincronizar en cada write, index de búsqueda full-text a construir aparte. Implicación directa para `app-migration`: el flujo de migración se simplifica a copiar el tree de docs + dump ligero de la BD (estructura). Requiere revisión de `prisma/schema.prisma`, `src/server/actions/docs.ts` (todo read/write de contenido), y `tests/e2e/` (fixture de BD con docs).

- **Export PDF** (`functional.md` out of scope): hoy solo copy-paste. Revisar si `marked` + `@react-pdf/renderer` o `html2pdf` encajan con la visión "Markdown puro" o si es mejor exportar a HTML imprimible.
