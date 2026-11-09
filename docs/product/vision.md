# Path — Visión y Concepto del Producto

**Versión:** 1.0
**Objetivo:** Definir el "por qué" y el "cómo" del producto desde la perspectiva del usuario. Este es el documento canónico de visión. Los documentos de cada sub-app viven en `docs/ground/`, `docs/haze/` y `docs/summit/`.

## 1. Resumen Ejecutivo

**Path** es un sistema operativo para el trabajo intelectual que resuelve la disonancia entre la velocidad de la captura mental y la necesidad de estructura y ejecución. No es un simple gestor de notas; es un pipeline que transforma ideas crudas (**Haze**) en documentos estructurados (**Ground**) y finalmente en acciones ejecutables (**Summit**).

La herramienta se basa en la metáfora de **materializar**: tomar lo que flota en la cabeza (bruma), darle forma, documentarlo con claridad y extraer las tareas concretas que lo hacen tangible.

### USP

> "Una interfaz para escupir ideas, un espacio para darles sentido, y una mecánica para ejecutarlas, todo en un solo lugar coherente."

## 2. Filosofía de Diseño

- **Separación estricta de estados mentales:**
  - **Haze (Captura):** Rápida, limpia, sin fricción. Cero ruido visual.
  - **Ground (Procesamiento/Doc):** Reflexiva, estructurada, enfocada. Aquí se piensa, se edita y se organiza.
  - **Summit (Ejecución):** Operativa, temporal, orientada a resultados.
- **Minimalismo Funcional:** Sin "fantasía" visual innecesaria. La documentación usa **MDX** (superset de Markdown) para mantener la portabilidad y la claridad: el Markdown plano sigue siendo MDX válido y exporta 1:1; los componentes embebidos son la extensión controlada. (Fase 1: MD plano + un conjunto pequeño de componentes. Ver `docs/PLAN.md` / spec `mdx-editor.md`.)
- **Single-user self-hosted:** El MVP está diseñado para un único usuario en un servidor propio.

## 3. Arquitectura de Conceptos (las 3 patas)

| Módulo | Nombre | Función principal | Estado del usuario | Fase |
| :--- | :--- | :--- | :--- | :--- |
| **Captura** | **Haze** | Volcado rápido de ideas, recuerdos, conceptos | Veloz, creativo, no lineal | 2 |
| **Documentación** | **Ground** | Espacio de trabajo. Estructura, jerarquía, MD | Concentrado, analítico, ordenado | **1** |
| **Ejecución** | **Summit** | Tareas con estado, fechas y prioridad | Operativo, urgente, lineal | 3 |

**Orden de implementación: Ground → Haze → Summit.** Ground primero porque es la base estructural sobre la que aterrizan las ideas y de la que nacen las tareas.

## 4. Flujo de Valor (User Journey)

1. **Disparo (Haze):** El usuario tiene una idea. Entra en la app, ve un campo de texto grande y limpio.
   - _Acción:_ Escribe y guarda en segundos.
2. **Aterrizaje (Ground):** El usuario entra en modo gestión.
   - _Proceso:_ Revisa sus notas crudas. El sistema (LLM) sugiere agrupaciones.
   - _Decisión:_ El usuario decide que estas ideas forman un proyecto.
   - _Acción:_ Crea un **Proyecto** (Carpeta Padre) y transfiere/edita las ideas en **Documentos Markdown**.
3. **Estructuración (Ground):** El usuario trabaja el documento.
   - _Acción:_ Escribe, usa el LLM para resumir secciones, organiza en jerarquía.
4. **Extracción (Summit):** De dentro del documento, se generan tareas.
   - _Acción:_ "Crear tarea" desde el contexto del doc. La tarea hereda título/descripción.
5. **Ejecución (Summit):** El usuario gestiona las tareas.
   - _Acción:_ Cambiar estado, ver prioridades basadas en fechas límite.

## 5. Principios de UI/UX

- **UI de Captura:** Pantalla casi vacía. Input central. Sin menús laterales. Un solo botón de acción ("Ground it").
- **UI de Documentación:** Dos paneles. Izquierda: Árbol de proyectos/docs. Derecha: Editor MD con live preview. Minimalista pero potente.
- **UI de Tareas:** Lista simple. Ordenada por fecha/proyecto. Resaltado visual para urgencia.

## 6. Decisiones Pendientes

| # | Decisión | Default (si no se resuelve) |
|---|---|---|
| 1 | Auth: ¿single-user sin auth? | **Sí, sin auth** en Fase 1-3 |
| 2 | Editor: **MDX WYSIWYG** (edición sobre el render) + **Split toggleable** | **MDX WYSIWYG** por defecto, `MDXEditor` (React, MDX-native, MIT). El Ghost Preview (CodeMirror + widget inline) queda superseded. Ver spec `docs/ground/spec/mdx-editor.md` |
| 3 | Red: ¿Caddy/Nginx reverse proxy? | Para dogfooding: no. Para acceso externo: Caddy |
| 4 | Backups automáticos | `pg_dump` nightly script (fase post-MVP) |

## 7. Release & Deployment (convención global)

**Objetivo:** el repo git es la única fuente de verdad del producto. Un tag git (`vX.Y.Z`) identifica una versión release del sistema completo (código + schema + imagen Docker), y cualquier máquina con Docker puede desplegar esa versión exacta sin clonar el repo.

### Decisiones

| # | Decisión | Default |
|---|---|---|
| 1 | **Fuente de verdad:** tag git `vX.Y.Z` (inmutable) = release. `package.json.version` refleja el último release. | sí |
| 2 | **Registro de imágenes:** `ghcr.io` (ligado a GitHub, gratuito para repos privados). Imagen: `ghcr.io/<user>/path:latest` + `ghcr.io/<user>/path:vX.Y.Z`. | sí |
| 3 | **CI:** GitHub Actions. Un workflow `release` se dispara por tag `v*` → build + push de la imagen. `main` solo corre lint + typecheck. | sí |
| 4 | **Despliegue:** script local `scripts/deploy.sh [version]` → pull de la imagen taggeada + `prisma migrate deploy` + `docker compose up`. Versión por defecto: la última tag publicada. | sí |
| 5 | **Estado runtime (BD):** fuera del repo; backup = `pg_dump`. `docker compose down -v` destruye datos — siempre backup previo. | sí |
| 6 | **Envs de deploy:** cada entorno tiene su `.env` (fuera del repo) con `IMAGE_TAG`, `DATABASE_URL`, puertos. Envs conocidas: `prod`, `test`. | sí |
| 7 | **Export/import de app + contenido (MVP):** el sistema puede exportar su aplicación y contenido en un artefacto verificable y restaurarlo en otro entorno, con protección frente a sobrescrituras accidentales. La implementación actual empaqueta la imagen y el dump de la BD para permitir transporte offline; este mecanismo no limita el objetivo general del flujo. | sí — ver [`product/app-migration.md`](product/app-migration.md) y spec [`product/spec/app-migration.md`](product/spec/app-migration.md) |

### Out of scope (release pipeline)

- La variante offline actualmente implementada usa transporte manual (`scp`/`rsync`/USB) y no cifra el paquete (single-user, canal de transporte confiable). Esos detalles pertenecen a esa variante, no al objetivo general de export/import; ver `docs/ideas.md`.
- Multi-tenant / multi-servidor de despliegue (single-user, single-node).
- CD automático al desplegar en prod: el deploy es manual (`deploy.sh`). El CI solo construye y publica la imagen.
- Rollback automático: rollback = `deploy.sh vX.Y.Z` (versión anterior).
- Secrets management (Vault etc.): los secrets viven en GitHub Actions secrets + `.env` local.

Ver [`product/release-pipeline.md`](product/release-pipeline.md) (definición técnica), [`product/spec/release-pipeline.md`](product/spec/release-pipeline.md) (spec de aceptación) y [`product/app-migration.md`](product/app-migration.md) para el flujo de export/import. La variante offline actualmente implementada está descrita en [`product/spec/app-migration.md`](product/spec/app-migration.md) y registrada como idea para iterar en `docs/ideas.md`.

## 8. Out of Scope Global (todas las fases)

- **IA / LLM** — No hay integración de inteligencia artificial en el MVP. (Ver `IDEAS.md` §IA/LLM)
- **MDX completo** (cualquier JSX + expresiones) — el MVP limita a MD plano (GFM) + un conjunto pequeño y definido de componentes (ver `IDEAS.md` §MDX).
- **Export a MD plano con componentes** — el MD plano exporta 1:1; un doc con componentes embebidos exporta lossy/placeholder (post-MVP, ver `IDEAS.md` §MDX).
- Multi-usuario / colab en tiempo real.
- Exportación a PDF.
- Búsqueda global por contenido (solo por título).
- Drag-and-drop (botones ↑↓ en MVP).
- Notificaciones push.
- Mobile nativo (responsive web sí).
