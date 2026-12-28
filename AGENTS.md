# Path

Sistema single-user y self-hosted para trabajo intelectual. Flujo: **Idea (Haze) → Documento (Ground) → Tareas (Summit)**. Ground es la base; MVP sin IA/LLM y con contenido Markdown/MDX portable.

## Convención de branching

- `main` solo se mueve vía merge de ramas. No se hace push directo a `main`.
- Una spec `in-progress` = una rama. Nomenclatura:
  - `feat/<scope>` — feature nueva (spec)
  - `fix/<scope>` — bug
  - `docs/<scope>` — solo docs
  - `test/<scope>` — solo tests
  - `chore/<scope>` — infraestructura (CI, pipeline, tooling)
  - `chore/release-vX.Y.Z` — release ad-hoc desde `main` (bump de versión)
- Commits atómicos dentro de la rama: uno por cambio lógico, mensaje
  `<type>(<scope>): <desc>` (~50 chars, imperativo, minúsculas, sin punto final).
  - `<type>`: `feat`, `fix`, `docs`, `test`, `refactor`, `chore`.
  - `<scope>` de dominio (como en `git log`): `haze`, `ground`, `summit`, `editor`, `nav`, `product`, `version`, `ci`, `repo`.
- El PR lleva el diff completo de la rama: código + tests T#1:1 + doc alignment.
- Tags `vX.Y.Z` solo de `main` (ver `docs/product/spec/release-pipeline.md` R5).
- **Idioma:** commit messages, branch names, PR titles/descriptions y toda la
  comunicación en el repo (code comments, logs, error messages) se escriben en
  inglés. La documentación de diseño (`docs/`) puede estar en español.

## Versionado y releases

- `package.json` (`version`) es la única fuente de verdad para la versión de la app.
- Las ramas `feat/*`, `fix/*`, `docs/*` y `chore/*` (no-release) **NO** deben incluir bump de versión en `package.json`.
- El versionado (SemVer) se hace exclusivamente en una rama dedicada `chore/release-vX.Y.Z` creada desde `main` cuando se decida publicar (agrupando una o varias PRs ya mergeadas y validadas en `main`).
- **Flujo estándar de release:** cuando el usuario pida preparar, cortar o publicar una versión/release, ejecuta este procedimiento ligero (sin `PLAN.md`, sin Playwright E2E ni smoke local de Docker, ya que solo cambia la versión y `release.yml` ejecuta el smoke al construir la imagen):
  1. Comprueba `main` actualizado (`git fetch` / `main` al día) y revisa los commits/PRs desde el último tag (`git describe --tags --abbrev=0` y `git log <last-tag>..HEAD --oneline`).
  2. Evalúa SemVer según los commits desde el último tag:
     - `minor`: hay algún `feat` retrocompatible.
     - `patch`: solo `fix`, `refactor`, `perf`, `docs`, `test` o `chore` retrocompatibles.
     - `major`: posibles cambios incompatibles (esquema PostgreSQL/Prisma, formato Markdown/MDX o API).
  3. **Procede directamente sin preguntar** si `main` está limpio y al día, el SemVer (`minor` o `patch`) es inequívoco y no hay anomalías. **Detente y pregunta al usuario solo si ocurre algo anómalo o ambiguo**, por ejemplo:
     - Posible `major` / breaking change (migraciones de Prisma, cambios de API o formato Markdown/MDX).
     - No hay commits nuevos desde el último tag, o solo hay cambios internos (`docs`/`chore`/`test`) donde es dudoso si cortar `patch` o no publicar.
     - Working tree sucio, `main` divergente o desactualizado respecto a `origin/main`, o ya existe una rama/PR `chore/release-*` abierta o el tag destino.
     - El usuario pidió una versión concreta que contradice el SemVer inferido, o existe duda real de SemVer.
  4. Crea la rama `chore/release-vX.Y.Z` desde `main`.
  5. Ejecuta `npm version <major|minor|patch> --no-git-tag-version` (**sin crear tag** en la rama).
  6. Valida con `npx tsc --noEmit` y `npm run lint`.
  7. Haz commit `chore(version): bump to vX.Y.Z`, pushea la rama y abre la PR contra `main`.
- Tras mergear la PR de release a `main`, `.github/workflows/main.yml` (`auto-tag`) crea y pushea automáticamente el tag `vX.Y.Z` sobre `main` si no existe en `origin` y dispara `release.yml` (ver `docs/product/spec/release-pipeline.md` R8).

## Documentación canónica

- Definición: `docs/definition-flow.md` (flujo obligatorio para decisiones nuevas).
- Producto: `docs/product/vision.md`.
- Cross-app (comportamientos globales de la app): `docs/product/functional.md` y `docs/product/technical.md`.
- Ground: `docs/ground/functional.md`, `technical.md` y `spec/`.
- Specs vigentes: `docs/<sub-app>/spec/` o `docs/product/spec/`, con estado actual en su frontmatter.
- Trabajo de definición/implementación activo: `docs/PLAN.md`; no es un archivo de historial.
- Trabajo comprometido: `docs/PLAN.md` — *Specs activas* (estado en el frontmatter) y *Pendiente de especificar* (aceptado sin spec; entrada formal al flujo, no autoriza implementar).
- Ideas sin evaluar: `docs/ideas.md`; no es documentación canónica y no se implementan sin pasar por el flujo.
- Haze y Summit: sus documentos correspondientes bajo `docs/`.

## Flujo de trabajo

- Para una solicitud nueva, sigue `docs/definition-flow.md`: extrae intención de la entrada libre, identifica ambigüedades y contexto actual, actualiza la definición funcional/técnica y la spec de capacidad vigente, y presenta la propuesta para aprobación. No conviertas inferencias en decisiones sin aprobación.
- La spec aprobada describe el contrato completo vigente de su capacidad. Actualiza la spec existente cuando cambia una capacidad; no conserves versiones, notas de supersesión ni documentos de tareas temporales. Git conserva el historial.
- La aprobación de la definición no autoriza implementación. Tras la aprobación, cierra la etapa y espera una petición explícita en una nueva sesión.
- Antes de implementar, confirma el estado `defined` en el frontmatter de la spec y revisa `docs/PLAN.md`, el flujo y los documentos funcionales/técnicos. Con autorización explícita, crea rama y `PLAN.md` raíz, cambia la spec a `in-progress` y ejecuta los pasos de verificación y cierre de `docs/definition-flow.md`.
- Si un cambio introduce o modifica tokens de diseño, primitivas compartidas o patrones de interacción reutilizables entre sub-apps (p. ej. DnD, overlays, accesibilidad), ubícalos en `docs/product/` (`technical.md` y `spec/design-system.md`) en lugar de dejarlos solo en la documentación de una sub-app.

## Alcance de cambios

- Antes de editar, resume el objetivo solicitado y declara los archivos que prevés modificar; identifica también lo que queda fuera de alcance.
- Haz el cambio mínimo que satisface el objetivo. No amplíes el alcance ni cambies comportamiento o UI no solicitados sin autorización explícita.
- Si parece necesario tocar archivos o comportamientos fuera del alcance declarado, detente: explica la necesidad, las alternativas y pide autorización antes de continuar.
- No reescribas archivos/componentes completos para resolver un problema localizado. Si una reescritura fuese imprescindible, justifícala y pide autorización antes.
- Antes de cerrar, compara los cambios realizados con el alcance acordado. Justifica cualquier diferencia; revierte lo que no se haya autorizado.

## Verificación y documentación

- Usa Playwright para pruebas E2E. Mantén la relación 1:1 entre `T#` de cada spec y `tests/e2e/*.spec.ts`.
- **No pisar `.next/` de un `npm run dev` activo:** antes de ejecutar `npm run build` o `npm run start`, comprueba si ya hay un servidor dev escuchando en `:3000`. Si lo hay, reutilízalo o usa un `NEXT_DIST_DIR` propio en otro puerto para no corromper `.next/` (Playwright ya usa `.next-test`).
- Ejecuta las pruebas relevantes tras los cambios; no declares un resultado que no hayas comprobado. Ante un fallo, distingue hechos de hipótesis y prueba una causa cada vez.
- **Smoke check del runtime (antes de abrir la PR):** `docker build -t path:smoke . && bash scripts/smoke.sh path:smoke` — boot de la imagen contra un Postgres efímero y `GET /api/health` 200 (incluye el `prisma migrate deploy` del entrypoint). El pipeline de release corre el mismo check en CI antes del push de la imagen; el paso local existe para detectarlo antes de abrir la PR.
- **Datos de prueba en desarrollo:** al implementar o modificar una capacidad, revisa si tiene sentido añadir o actualizar datos representativos en `scripts/seed-dev.ts` (y regenerarlos en dev si la BD local está activa: `./node_modules/.bin/jiti scripts/seed-dev.ts`) para facilitar la prueba manual en el entorno de desarrollo.
- **Seed de dev sincronizado con el schema:** `npm run dev` (`scripts/dev.sh`) aplica migraciones y ejecuta `scripts/seed-dev.ts` en cada arranque: la BD de dev queda solo con los seeds y los cambios manuales en datos de dev son efímeros. Al añadir, renombrar o eliminar un modelo en `prisma/schema.prisma`, actualiza en la misma rama la lista de `deleteMany` de `scripts/seed-dev.ts` y los datos de demo que correspondan, para que el reset siga siendo completo.
- Mantén código, tests y definición vigente alineados; no dejes decisiones anteriores ni registros de cierre en documentos canónicos. La base de datos de desarrollo/pruebas puede reiniciarse al ejecutar tests; esta excepción nunca aplica a producción ni a entornos no identificados con certeza como desarrollo/pruebas.
