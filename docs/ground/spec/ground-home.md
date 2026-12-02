---
status: done
owner: TBD
---

# Ground — Spec de Home (ground-home)

> **Capacidad:** pantalla de inicio de Ground ("Resume Workspace") cuando no hay
> documento activo: acceso rápido a documentos recientes, estantería de
> proyectos, creación rápida y retorno desde cualquier documento.

Convenciones: `R#` = requisito, `X#` = no-requisito (out of scope), `T#` = test de aceptación (E2E Playwright, 1:1 con `tests/e2e/18-ground-home.spec.ts`).

**E2E:** [`tests/e2e/18-ground-home.spec.ts`](../../../tests/e2e/18-ground-home.spec.ts) — un archivo por spec; cada `T#` de abajo es un `test()` de ese archivo.

## §1 Entrada, retorno y sidebar

- **R1:** Al navegar a `/ground` sin parámetro `?doc=`, Ground no selecciona automáticamente el primer proyecto ni el primer documento; muestra **Ground Home** en el área principal.
- **R2:** Si la URL incluye `?doc=<id>` válido, se abre directamente ese documento (comportamiento de `doc-tree.md` R8). Si `?doc=<id>` no existe (404), muestra Ground Home sin error.
- **R3:** Estando en un documento abierto, el usuario puede volver a Ground Home haciendo clic en el título/marca **Ground** del header o mediante un botón **Inicio** situado en la parte superior del sidebar. Al volver a Home se limpia `?doc=` de la URL.
- **R4:** En desktop (`≥ 768 px`), el sidebar izquierdo permanece abierto por defecto en Ground Home y es colapsable manualmente con el toggle del header (`sidebar-toggle.md`). En móvil (`< 768 px`), el drawer inicia cerrado.

- **X1:** No hay widgets de Haze ni de tareas de Summit en Ground Home (pertenece solo al espacio de escritura/proyectos).
- **X2:** No hay fijar/pinear documentos ni reordenar manualmente la sección de recientes.

Tests:

- **T1** (ground-home-default-entry): con proyectos y documentos existentes, abrir `/ground` sin `?doc=` muestra Ground Home (no abre el primer documento) y el sidebar abierto en desktop.
- **T2** (ground-home-return-from-doc): con un documento abierto (`?doc=...`), click en **Ground** en el header o **Inicio** en el sidebar vuelve a Ground Home y limpia `?doc=` de la URL.

## §2 Seguir donde lo dejaste (Recientes)

- **R5:** Ground Home muestra la sección **"Seguir donde lo dejaste"** con los **4 documentos más recientes** (mínimo 3–4 si existen) ordenados por `updatedAt` descendente.
- **R6:** Cada tarjeta de documento reciente muestra: título (o "Sin título"), extracto breve en texto limpio (1–2 líneas, sin sintaxis Markdown cruda), badge con el nombre del proyecto al que pertenece y fecha relativa de última modificación (con fecha exacta en tooltip `title`).
- **R7:** Click en una tarjeta reciente abre ese documento en el editor (`?doc=<id>`), activando su proyecto en el sidebar.

Tests:

- **T3** (ground-home-recent-docs): editar varios documentos → volver a Ground Home → aparecen ordenados por `updatedAt` descendente con badge de proyecto, extracto y fecha relativa; click en uno lo abre en el editor.

## §3 Estantería de Proyectos y creación rápida

- **R8:** Ground Home muestra la sección **"Proyectos"** con una tarjeta por cada proyecto (nombre, número de documentos y fecha relativa de última actividad) más una tarjeta/botón **"+ Nuevo proyecto"**.
- **R9:** Click en una tarjeta de proyecto expande ese proyecto en el sidebar y abre su último documento editado (`updatedAt` más reciente). Si el proyecto no tiene documentos, crea un documento raíz nuevo ("Nuevo documento") y abre su editor con el título enfocado.
- **R10:** Ground Home incluye un botón **"+ Nuevo documento"**: si existe un solo proyecto, crea el documento directamente en él; si existen varios proyectos, abre un selector de proyecto para elegir destino y luego crea y abre el documento.
- **R11:** **Estado vacío:** si no existe ningún proyecto, Ground Home oculta las secciones de recientes y proyectos y muestra un estado vacío centrado con llamada a la acción **"+ Crear primer proyecto"**.

- **X3:** No hay búsqueda de contenido dentro de Ground Home (la búsqueda global vive en `⌘K`).

Tests:

- **T4** (ground-home-project-shelf): click en una tarjeta de proyecto → expande el proyecto en el sidebar y abre su último documento editado; si está vacío, crea uno y abre el editor.
- **T5** (ground-home-quick-new-doc): click en "+ Nuevo documento" con 2 proyectos → selector → elegir proyecto → crea y abre el nuevo documento.
- **T6** (ground-home-empty-state): sin proyectos en la BD, `/ground` muestra el estado vacío con "+ Crear primer proyecto"; al crearlo, transiciona normalmente.
- **T7** (ground-home-quick-new-doc-single-project): click en "+ Nuevo documento" con 1 proyecto → crea el documento directamente en ese proyecto (sin selector) y abre su editor.

## Reglas de integración

- **I1:** Nuevo endpoint `GET /api/ground/home` (o equivalente agregado en una sola petición) que devuelve `{ recentDocs, projects }` con `docCount`, `lastActivityAt`, `latestDocId` y `excerpt` generado en servidor, evitando peticiones N+1 desde el cliente.
- **I2:** Al aprobar e implementar esta spec, alinear `doc-tree.md` (R9/R10) y `project-tree.md` (R5/R8) para que el estado sin documento seleccionado muestre Ground Home en lugar del placeholder genérico "Selecciona un documento".
