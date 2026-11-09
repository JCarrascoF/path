# Path

Sistema single-user y self-hosted para trabajo intelectual. Flujo: **Idea (Haze) → Documento (Ground) → Tareas (Summit)**. Ground es la base; MVP sin IA/LLM y con contenido Markdown/MDX portable.

## Convención de branching

- `main` solo se mueve vía merge de ramas. No se hace push directo a `main`.
- Una spec `in-progress` = una rama. Nomenclatura:
  - `feat/<scope>` — feature nueva (spec)
  - `fix/<scope>` — bug
  - `docs/<scope>` — solo docs
  - `chore/<scope>` — infraestructura (CI, pipeline, tooling)
- Commits atómicos dentro de la rama: uno por cambio lógico, mensaje
  `<type>(<scope>): <desc>` (~50 chars, imperativo, minúsculas, sin punto final).
- El PR lleva el diff completo de la rama: código + tests T#1:1 + doc alignment.
- Tags `vX.Y.Z` solo de `main` (ver `docs/product/spec/release-pipeline.md` R5).
- **Idioma:** commit messages, branch names, PR titles/descriptions y toda la
  comunicación en el repo (code comments, logs, error messages) se escriben en
  inglés. La documentación de diseño (`docs/`) puede estar en español.

## Documentación canónica

- Definición: `docs/definition-flow.md` (flujo obligatorio para decisiones nuevas).
- Producto: `docs/product/vision.md`.
- Cross-app (comportamientos globales de la app): `docs/product/functional.md` y `docs/product/technical.md`.
- Ground: `docs/ground/functional.md`, `technical.md` y `spec/`.
- Estado de specs: `docs/PLAN.md`.
- Haze y Summit: sus documentos correspondientes bajo `docs/` cuando estén definidos.

## Flujo de trabajo

- Antes de implementar, lee `docs/PLAN.md`, `docs/definition-flow.md` y la documentación funcional, técnica y spec de la funcionalidad. Implementa solo specs `defined` o `in-progress`; `draft` no se implementa.
- La definición y la implementación son etapas separadas. Al terminar una definición, informa que está lista y que para implementar hay que iniciar una nueva sesión y pedirlo explícitamente. No empieces a implementar por iniciativa propia.
- Al empezar una implementación autorizada, crea/actualiza `PLAN.md` en la raíz con unidades concretas y marca la spec `in-progress` en `docs/PLAN.md`. Actualiza el avance por unidad. Al cerrar, sigue el paso de cierre de `docs/definition-flow.md`.

## Alcance de cambios

- Antes de editar, resume el objetivo solicitado y declara los archivos que prevés modificar; identifica también lo que queda fuera de alcance.
- Haz el cambio mínimo que satisface el objetivo. No amplíes el alcance ni cambies comportamiento o UI no solicitados sin autorización explícita.
- Si parece necesario tocar archivos o comportamientos fuera del alcance declarado, detente: explica la necesidad, las alternativas y pide autorización antes de continuar.
- No reescribas archivos/componentes completos para resolver un problema localizado. Si una reescritura fuese imprescindible, justifícala y pide autorización antes.
- Antes de cerrar, compara los cambios realizados con el alcance acordado. Justifica cualquier diferencia; revierte lo que no se haya autorizado.

## Verificación y documentación

- Usa Playwright para pruebas E2E. Mantén la relación 1:1 entre `T#` de cada spec y `tests/e2e/*.spec.ts`.
- Ejecuta las pruebas relevantes tras los cambios; no declares un resultado que no hayas comprobado. Ante un fallo, distingue hechos de hipótesis y prueba una causa cada vez.
- Mantén alineados los documentos existentes con los cambios de comportamiento. La base de datos de desarrollo/pruebas puede reiniciarse al ejecutar tests; esta excepción nunca aplica a producción ni a entornos no identificados con certeza como desarrollo/pruebas.
