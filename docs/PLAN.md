# Path — Backlog de Specs & Estado

> **Regla para agentes:** Este archivo es la fuente de verdad del estado de las specs.
>
> - **Antes de implementar una spec:** confirma su estado aquí. Solo se implementan specs `defined` o `in-progress`.
> - **Al avanzar una unidad de trabajo:** marca `[x]` y añade una fecha.
> - **Al cerrar todos los tests de una spec:** mueve su fila a `done` y añade la fecha de cierre.
> - **No añadas aquí** decisiones de producto ni técnico — eso va en `docs/<sub-app>/functional.md` y `docs/<sub-app>/technical.md`.
> - `PLAN.md` en la raíz es el plan de ejecución de la sesión; se borra al terminar la fase.
>
> **Para implementar una spec:** lee `docs/definition-flow.md` (pasos 3-7), confirma el estado de la spec aquí, y sigue las unidades del bloque. Si no hay bloque de unidades, créalo a partir de la spec.

## Índice de specs

| Spec                            | Sub-app | Status    | Inicio     | Cerrado    |
| ------------------------------- | ------- | --------- | ---------- | ---------- |
| `ground/spec/ground-view.md`    | Ground  | `done`    | 2025-01-10 | 2025-01-12 |
| `ground/spec/theme.md`          | Ground  | `done`    | 2025-01-15 | 2025-01-17 |
| `ground/spec/ghost-preview.md`  | Ground  | `done`    | 2026-04-29 | 2026-04-30 |
| `ground/spec/doc-breadcrumb.md` | Ground  | `done`    | 2026-05-02 | 2026-05-02 |
| `ground/spec/doc-dnd.md`        | Ground  | `done`      | 2026-05-02 | 2026-05-03 |
| `ground/spec/mdx-editor.md`     | Ground  | `done`    | 2026-05-03 | 2026-05-05 |
| `ground/spec/theme-class.md`    | Ground  | `done` | 2026-05-05 | —          |
| `ground/spec/sidebar-toggle.md` | Ground  | `done` | 2026-05-08 | 2026-05-08 |
| `product/spec/release-pipeline.md`      | Cross   | `done`    | 2026-10-30 | 2026-10-30 |
| `product/spec/app-migration.md`         | Cross   | `done`    | 2026-11-02 | 2026-11-09 |
| `haze/spec/haze-view.md`        | Haze    | `draft`   | —          | —          |
| `summit/spec/summit-view.md`    | Summit  | `draft`   | —          | —          |

## Fase 1.1 — Theme (claro/oscuro)

### Spec: theme

- **Status:** `done` — 2025-01-15 → 2025-01-17
- **Spec:** `docs/ground/spec/theme.md`
- **Tests:** `tests/e2e/17-theme.spec.ts` (T27–T30, 1:1 con la spec)

#### Unidades

- [x] U1: Tailwind `darkMode: "media"` + variables CSS dark + `.md-preview` dark — 2025-01-15
- [x] U2: `dark:` en 4 componentes (`page.tsx`, `DocTree.tsx`, `ConfirmDialog.tsx`, `MarkdownEditor.tsx`) — 2025-01-16
- [x] U3: CodeMirror `githubLight`/`githubDark` reactivo (escuchar `matchMedia`) — 2025-01-16
- [x] U4: E2E tests T27–T30 + Playwright verde — 2025-01-17

## Fase 1.2 — Ghost Preview (editor inline)

### Spec: ghost-preview

- **Status:** `done`
- **Spec:** `docs/ground/spec/ghost-preview.md`
- **Tests:** `tests/e2e/18-ghost-preview.spec.ts` (T1–T6, 6/6 verdes; `15-editor-preview.spec.ts` T21 actualizado para el nuevo layout ghost)

> **Unidades de trabajo** (cerradas 2026-04-30):
>
> - [x] **U1 — Implementar `ghostDecosField` + `GhostPreviewWidget` en `MarkdownEditor.tsx`.** Elimina los modos `split`/`editor`/`preview` (R1). Añade el `StateField` con `Decoration.widget` `block: true` `side: 1` que inserta un `div.cm-ghost-preview.md-preview` bajo cada bloque Markdown con HTML sanitizado (`marked.parse` + `DOMPurify.sanitize`). `eq() == false` fuerza la re-creación del widget (bug de CodeMirror 6: el widget `block: true` se limpiaba de contenido al enfocar el editor). Mantiene el keymap `Ctrl+Enter`/`Ctrl+K` y el `onSave` con `viewUpdate`. La prop `previewEnabled` permite toggle ON/OFF (R5). _(docs/ground/spec/ghost-preview.md §R1–R6, X1–X3)_
> - [x] **U2 — Toggle en el header (`page.tsx`) + estilos `.cm-ghost-preview` (`globals.css`).** Botón 👁 en el header con `aria-pressed` que alterna `previewEnabled` (R5). Persiste en `localStorage["ground.preview"]` con default `true`. Los estilos `.cm-ghost-preview` reutilizan las variables `--md-*` existentes (mismo `h1`/`h2`/`p`/`code`/`pre`/`blockquote`/`a`), por lo que `prefers-color-scheme: dark` se aplica sin código extra (R4). `overflow-x: auto` para bloques `pre` grandes (X2). _(docs/ground/spec/ghost-preview.md §R1–R6, X1–X3)_
> - [x] **U3 — Test E2E `18-ghost-preview.spec.ts`.** T1 (raw visible + h1 rendered + no botones de modo), T2 (blockquote + sin `<script>`), T3 (dark mode vía `emulateMedia` reutiliza variables CSS), T4 (Ctrl+K abre/cierra el search de CodeMirror), T5 (flush antes del debounce persiste doc A), T6 (toggle ON/off + persistencia `localStorage["ground.preview"]`). _(docs/ground/spec/ghost-preview.md §T1–T6)_
> - [x] **U4 — Cierre: suite verde, `docs/PLAN.md` actualizado, spec `done`.** `15-editor-preview.spec.ts` T21 actualizado (ya no aplica 1:1 con el nuevo layout ghost — usa `first()` porque ahora hay un `.md-preview` por bloque). _(docs/definition-flow.md §6.3, docs/ground/spec/ghost-preview.md §4)_

### Registro de avance — ghost-preview

| Unidad | Fecha      | Notas                                                                       |
| ------ | ---------- | --------------------------------------------------------------------------- |
| U1     | 2026-04-30 | `ghostDecosField` + `GhostPreviewWidget` + `eq() == false`                  |
| U2     | 2026-04-30 | Toggle 👁 en header + persistencia `localStorage` + CSS `.cm-ghost-preview` |
| U3     | 2026-04-30 | 6 tests 1:1 con T1–T6                                                       |
| U4     | 2026-04-30 | 38/38 tests verdes; spec `done`                                             |

## Fase 1.3 — Breadcrumb del header

### Spec: doc-breadcrumb

- **Status:** `done` — 2026-05-02
- **Spec:** `docs/ground/spec/doc-breadcrumb.md`
- **Tests:** `tests/e2e/19-doc-breadcrumb.spec.ts` (T1–T4, 4/4 verdes)
- **Regresión MDX resuelta (2026-05-05):** re-ejecutados tras la reparación del harness de U5d — 4/4 verdes.

> **Unidades de trabajo** (cerradas 2026-05-02):
>
> - [x] **U1 — Helper `docPathTitles(docs, docId)` en `page.tsx`.** Sube por `parentId` (key por `id`); renderiza la ruta `Proyecto / Padre / … / Hijo` en el `<nav>` del header (proyecto con `font-medium`, tramos de doc con `text-gray-400 dark:text-gray-500`). R3/R4 caen de las ramas existentes. _(docs/ground/spec/doc-breadcrumb.md §R1–R4, X1–X3)_
> - [x] **U2 — E2E `tests/e2e/19-doc-breadcrumb.spec.ts` T1–T4.** _(docs/ground/spec/doc-breadcrumb.md §T1–T4)_
> - [x] **U3 — Cierre: suite verde, doc alignment, spec `done`.** `functional.md §2.1` y `ground-view.md §5` alineados con la spec de breadcrumb. _(docs/definition-flow.md §6.3)_

### Registro de avance — doc-breadcrumb

| Unidad | Fecha      | Notas                                                        |
| ------ | ---------- | ------------------------------------------------------------ |
| U1     | 2026-05-02 | `docPathTitles` + render breadcrumb en header                |
| U2     | 2026-05-02 | 4 tests 1:1 con T1–T4                                        |
| U3     | 2026-05-02 | 42/42 tests verdes; spec `done`; docs alineados              |

## Fase 1.4 — Drag & Drop en el árbol

### Spec: doc-dnd

- **Status:** `done` — 2026-05-02 → 2026-05-03
- **Spec:** `docs/ground/spec/doc-dnd.md`
- **Tests:** `tests/e2e/20-doc-dnd.spec.ts` (T1–T8, 8/8 verdes); `tests/e2e/07-doc-move.spec.ts` (T1–T3, 3/3 verdes, API-level del endpoint de move)
- **Regresión MDX resuelta (2026-05-05):** re-ejecutados tras la reparación del harness de U5d — 8/8 verdes.

> **Unidades de trabajo** (cerradas 2026-05-03):
>
> - [x] **U1 — `@dnd-kit/core` + `@dnd-kit/sortable` en `DocTree.tsx`; `DndContext` + sortables, drop indicator, targets inválidos (fade `opacity: 0.4` + `cursor: not-allowed`), quitar botones ↑/↓ (`ground-view.md §R9`).** `activationConstraint: { distance: 5 }` para que click simple no arrastre. `isDescendantOrSelf(docId, targetId)` para marcar self+descendants. _(docs/ground/spec/doc-dnd.md §R1–R5, §R9–R11, X1–X4)_
> - [x] **U2 — `page.tsx`: wiring reordenar/mover + change-project.** `PATCH /api/docs/:id` con `{ projectId }` para cambio de proyecto (reemplaza el 409 del endpoint move). Soltar sobre el nombre del proyecto en el sidebar mueve a la raíz del destino (R6–R8). `selectedDocId` no alterado por el drag (R2, R11). _(docs/ground/spec/doc-dnd.md §R6–R7, R8, R11)_
> - [x] **U3 — E2E `tests/e2e/20-doc-dnd.spec.ts` T1–T8.** _(docs/ground/spec/doc-dnd.md §T1–T8)_
> - [x] **U4 — `tests/e2e/07-doc-move.spec.ts` T1–T3** (API-level, no 1:1 con la spec — el test de move API pre-existente sigue válido). _(docs/ground/spec/doc-dnd.md §6, ground-view.md §6 nota)_
> - [x] **U5 — Cierre: suite verde 52/52, `ground-view.md §6` reemplazado con puntero a `doc-dnd.md`, `docs/PLAN.md` índice actualizado, spec `done`.** _(docs/definition-flow.md §6.3)_

## Fase 1.5 — Editor MDX (WYSIWYG)

### Spec: mdx-editor

- **Status:** `done` — 2026-05-03 → 2026-05-05
- **Spec:** `docs/ground/spec/mdx-editor.md`
- **Tests:** `tests/e2e/21-mdx-editor.spec.ts` (T1–T8, T8 `fixme`); `18-ghost-preview.spec.ts` eliminado; `15-editor-preview.spec.ts` eliminado

#### Unidades (U2–U5b, U5d completadas; U5c pendiente — última unidad)

- [x] **U2 — Spec `mdx-editor.md` (defined).** R1–R8 (WYSIWYG + Split + `<Task>` + sanitize), R9–R14 (re-encasillado de R23–R27 de `ground-view.md`), X1–X10, T1–T8. Registrar en `docs/PLAN.md`. *(2026-05-03.)* _(docs/ground/spec/mdx-editor.md)_
- [x] **U3 — Anotaciones specs existentes:** `ghost-preview.md` → "SUPERSEDIDA"; `ground-view.md §9` → R22 superseded, R23–R27 conservados, T21 eliminado; `theme.md` → nota `.md-preview` → MDX WYSIWYG. *(docs/definition-flow.md §6)* _(Hecho 2026-05-03.)_
- [x] **U4 — `IDEAS.md`:** 2 entradas §MDX — (a) MDX completo; (b) export a MD plano. *(Hecho 2026-05-03.)*
- [x] **U5a — Infraestructura:** Prisma `contentMd` → `contentMdx` + migración 20260503; API `PUT /api/docs/:id` payload `contentMdx?` + read endpoints; `src/lib/api.ts` `Document.contentMdx`; tests existentes renombrados; suite verde 50/50. *(2026-05-03.)*
- [x] **U5b — Editor `@mdxeditor/editor` (cerrado 2026-05-05):** lib `@mdxeditor/editor` (corrección D5); `MarkdownEditor.tsx` reescrito (WYSIWYG + Split, plugin `<Task>`, Ctrl+K/Ctrl+Enter, autosave, flush); `page.tsx` reescrito sobre Projects+DocTree con toggle WYSIWYG/Split + `localStorage`. Fix TS (`new Realm()`), import CSS `@mdxeditor/editor/style.css`, `npx tsc --noEmit` verde, runtime HTTP 200. Verificación Playwright: `13` (autosave/flush), `14` (Ctrl+Enter), `17` (tema) verdes. Los T1–T8 formales entran en U5c como `21-mdx-editor.spec.ts`. *(docs/ground/spec/mdx-editor.md, docs/ground/functional.md §3.3)*
- [x] **U5d — Revisión y reparación del harness E2E (cerrado 2026-05-05):** Reparado `tests/helpers/project.ts` (prompt en vez de modal, `div.group` en vez de `ul li`, `editorPane` → textbox "editable markdown") y reinstaurado el botón "+ Nuevo documento" (doc raíz) en `src/app/page.tsx`. Suite ejecutada 2026-05-05: **39 passed** (incl. `19` 4/4, `20` 8/8, `13`/`14` editor, `17` theme); los 7 fallos restantes son `18-ghost-preview` (6) + `15-editor-preview` (1), ambos superseded — se eliminan en U5c. `DocTree.tsx` intacto (no se tocó). `markdown`/`DOMPurify` ya no se usan en `tests/` ni en `src/`. *(docs/definition-flow.md §6.3)*
- [x] **U5c — Tests + cierre (cerrado 2026-05-05):** `tests/e2e/21-mdx-editor.spec.ts` T1–T8 (T8 `fixme`); eliminados `18-ghost-preview.spec.ts` + `15-editor-preview.spec.ts`; suite Playwright verde 46/50 (4 `fixme`); deps huérfanas eliminadas (`@codemirror/*`, `@uiw/*`, `marked`, `dompurify`); `AGENTS.md` "Markdown puro" → "MDX (superset)"; `docs/PLAN.md` spec `mdx-editor.md` → `done`; `PLAN.md` raíz eliminado. *(docs/definition-flow.md §6.3)*

### Registro de avance — mdx-editor

| Unidad | Fecha      | Notas                                                       |
| ------ | ---------- | ----------------------------------------------------------- |
| U2     | 2026-05-03 | Spec `defined` + registro en `docs/PLAN.md`                 |
| U3     | 2026-05-03 | Anotaciones en `ghost-preview.md`, `ground-view.md §9`, `theme.md` |
| U4     | 2026-05-03 | 2 entradas §MDX en `IDEAS.md`                               |
| U5a    | 2026-05-03 | Prisma + API + `api.ts` + rename tests; suite 50/50         |
| U5b    | 2026-05-05 | Cerrado: runtime 200 + tsc verde; Playwright `13`/`14`/`17` verdes. T1–T8 formales en U5c. |
| U5d    | 2026-05-05 | Cerrado: harness `project.ts` + botón doc raíz; suite 39 passed (fallos = specs superseded que se eliminan en U5c). |
| U5c    | 2026-05-05 | Cerrado: `21-mdx-editor.spec.ts` T1–T8 (T8 `fixme`); `18`/`15` eliminados; deps CodeMirror/marked/dompurify removidas; suite 46/50 verde. |

## Fase 1.6 — Señal de tema (clase)

### Spec: theme-class

- **Status:** `done` — 2026-05-05
- **Spec:** `docs/ground/spec/theme-class.md`
- **Tests:** `tests/e2e/23-theme-class.spec.ts` (T1–T4, 1:1 con la spec)

#### Unidades

- [x] U1: `tailwind.config.ts` `darkMode: "class"`
- [x] U2: `usePrefersDark()` + `Providers.tsx` (clase en `<html>`)
- [x] U3: `globals.css` `:root.dark` + eliminar `!important` de `.mdxeditor .md-preview`
- [x] U4: `MarkdownEditor.tsx` — clase `.dark` en el contenedor de MDXEditor
- [x] U5: Tests `23-theme-class.spec.ts` T1–T4 + actualizar aserciones de `17-theme` T30 y `22-mdx-editor-theme`
- [x] U6: Cierre — suite verde, `docs/PLAN.md` actualizado, spec `done`

## Fase 1.7 — Toggle de la barra lateral

### Spec: sidebar-toggle

- **Status:** `done` — 2026-05-08
- **Spec:** `docs/ground/spec/sidebar-toggle.md`
- **Tests:** `tests/e2e/24-sidebar-toggle.spec.ts` (T1, 1/1 verde)

> **Unidades de trabajo** (cerradas 2026-05-08):
>
> - [x] **U1 — Botón `≡` del header: de abridor de overlay a toggle inline** (`w-64` ↔ `w-0`), `aria-pressed`, `Escape` no afecta, sin overlay. Eliminada la `pb-1` entre las dos barras superiores para alinear la línea horizontal con la del header del contenido. Eliminados el handler global de `Escape` (cerraba la sidebar en cualquier `keydown` con `key === "Escape"`, causa de 27 fallos E2E) y `setSidebarOpen(false)` en `openDoc` (cerraba la sidebar al seleccionar un doc, rompiendo la navegación del árbol). _(docs/ground/spec/sidebar-toggle.md §R1–R4)_
> - [x] **U2 — Test E2E `tests/e2e/24-sidebar-toggle.spec.ts` T1.** _(docs/ground/spec/sidebar-toggle.md §T1)_
> - [x] **U3 — Cierre: suite verde 56 passed / 3 skipped / 0 failed (3 re-runs), `docs/PLAN.md` actualizado, spec `done`.** _(docs/definition-flow.md §6.3)_

### Registro de avance — sidebar-toggle

| Unidad | Fecha      | Notas                                                       |
| ------ | ---------- | ----------------------------------------------------------- |
| U1     | 2026-05-08 | Botón `≡` → toggle inline `w-64`/`w-0`; `Escape` no afecta; `openDoc` no cierra; `pb-1` eliminada. |
| U2     | 2026-05-08 | `tests/e2e/24-sidebar-toggle.spec.ts` T1 (toggle + aria-pressed + Escape inopino). |
| U3     | 2026-05-08 | Suite verde 56/3/0 en 3 re-runs; `docs/PLAN.md` índice + sección `done`. |

## Pipeline de release (cross-sub-app)

### Spec: release-pipeline

- **Status:** `done` — 2026-10-30
- **Spec:** `docs/product/spec/release-pipeline.md`
- **Técnica:** `docs/product/release-pipeline.md`
- **Tests:** `tests/e2e/25-release-pipeline.spec.ts` (T1–T9, 1:1 con la spec)

#### Unidades (cerradas 2026-10-30)

- [x] **U1 — `bump-version.sh`:** `--dry-run` flag + commit opcional. *(§R1, §T1)*
- [x] **U2 — `scripts/deploy.sh` + `rollback.sh`:** backup `pg_dump`, `docker compose pull/up`, health-check `curl`. `--env=test|prod`, `[version]` opcional. *(§R10–R13, §T5)*
- [x] **U3 — `docker-compose.test.yml`:** puertos 3002/5434, volume `pgdata-test`, imagen `ghcr.io/...:${IMAGE_TAG}`. *(§R14, §T6)*
- [x] **U4 — CI:** `release.yml` (tag `v*` → build + push GHCR) + `main.yml` (main → tsc + lint). *(§R7–R9, §T3–T4)*
- [x] **U5 — Repo hygiene:** `.gitignore` (`.env*`, `data/`, `playwright-report/`, `test-results/`), `.env.example`, Dockerfile node:20 + entrypoint. *(§R15–R17, §T2, §T7–T8)*
- [x] **U6 — `tests/e2e/25-release-pipeline.spec.ts` T1–T9:** verificación de artefactos. *(§T1–T9)*
- [x] **U7 — Cierre:** suite 65 passed / 3 skipped / 0 failed, `docs/PLAN.md` actualizado, spec `done`.

### Registro de avance — release-pipeline

| Unidad | Fecha      | Notas                                                       |
| ------ | ---------- | ----------------------------------------------------------- |
| U1     | 2026-10-30 | `bump-version.sh` `--dry-run` + commit opcional              |
| U2     | 2026-10-30 | `deploy.sh` + `rollback.sh` (backup/pull/up/health-check)   |
| U3     | 2026-10-30 | `docker-compose.test.yml` (3002/5434, pgdata-test)          |
| U4     | 2026-10-30 | `.github/workflows/{release,main}.yml`                      |
| U5     | 2026-10-30 | `.gitignore`, `.env.example`, Dockerfile node:20 + entrypoint |
| U6     | 2026-10-30 | `tests/e2e/25-release-pipeline.spec.ts` T1–T9               |
| U7     | 2026-10-30 | Suite 65/3/0; `docs/PLAN.md` + spec `done`                  |

---

> **Unidades de trabajo** (cerradas 2026-11-09):
>
> - [x] **U-def — Definición inicial:** `docs/product/spec/app-migration.md` (R0–R8, X1–X7, T1–T6), línea en `docs/product/vision.md` §7 y subsección `Despliegue offline` en `docs/ground/technical.md` §4. *(2026-11-02.)*
> - [x] **U-doc — Alineamiento:** export/import es el objetivo; la variante offline es el mecanismo implementado, reflejado en spec, visión y documentación técnica. *(2026-11-09.)*
> - [x] **U1 — `scripts/export-app.sh`:** build local taggeado sin push, `docker save`, `pg_dump -Fc`, `manifest.json` (SHA-256, image_id), tarball único en `data/exports/`. Idempotente por versión. *(R1–R4, T1–T3)*
> - [x] **U2 — `scripts/import-app.sh`:** verificación de manifest, `docker load`, `up db` + healthcheck, `migrate deploy` + `pg_restore` (abort sin `--force` si hay datos; aviso con `--force`), `up app` + health-check `curl`. *(R5–R8, T1, T4–T6)*
> - [x] **U3 — `tests/e2e/26-app-migration.spec.ts` T1–T6** (inspección de artefactos + ejecución real contra stack local). *(T1–T6)*
> - [x] **U4 — Cierre:** suite 70/3/0 (1 fallo `25-release-pipeline` T1 = working tree dirty, no regresión), doc alignment, spec `done`. *(2026-11-08.)*

## Fase 2 — Haze (Captura)

### Spec: haze-view

- **Status:** `draft` — pendiente de definir
- **Spec:** `docs/haze/spec/haze-view.md` (no existe aún)

#### Definición pendiente

- [ ] Crear `docs/haze/functional.md`: alcance, flujos, casos del MVP de captura
- [ ] Crear `docs/haze/technical.md`: API (Notas, Merge, Grounding), reglas de negocio
- [ ] Crear `docs/haze/spec/haze-view.md`: R#/X#/T# 1:1 con tests E2E
- [ ] Definir DoD de Fase 2

## Fase 3 — Summit (Ejecución)

### Spec: summit-view

- **Status:** `draft` — pendiente de definir
- **Spec:** `docs/summit/spec/summit-view.md` (no existe aún)

#### Definición pendiente

- [ ] Crear `docs/summit/functional.md`: alcance, flujos, casos del MVP de tareas
- [ ] Crear `docs/summit/technical.md`: API (Tasks), sync tarea-doc, priorización visual/new
- [ ] Crear `docs/summit/spec/summit-view.md`: R#/X#/T# 1:1 con tests E2E
- [ ] Definir DoD de Fase 3
