<p align="center">
  <img src="public/logo.png" alt="Path" width="240" />
</p>

<h1 align="center">Path</h1>

<p align="center">
  <a href="README.en.md">English version →</a>
</p>

<p align="center">
  <strong>Sistema operativo para el trabajo intelectual.</strong><br />
  Captura ideas, documéntalas y ejecútalas — todo en un solo lugar.
</p>

<p align="center">
  <a href="https://github.com/JCarrascoF/path/actions/workflows/main.yml"><img src="https://github.com/JCarrascoF/path/actions/workflows/main.yml/badge.svg" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-blue.svg" alt="License: Apache 2.0" /></a>
  <a href="https://github.com/JCarrascoF/path/releases"><img src="https://img.shields.io/github/package-json/v/JCarrascoF/path?path=package.json&label=version" alt="Version" /></a>
  <img src="https://img.shields.io/badge/self--hosted-single--user-orange" alt="Self-hosted, single-user" />
</p>

---

## Qué es

Path transforma ideas crudas en acciones concretas a través de tres sub-apps conectadas:

| Sub-app | Qué hace |
|---|---|
| **Haze** | Captura rápida de ideas y notas en escritorios espaciales 2D, con tags, link previews y auto-etiquetado IA local opcional |
| **Ground** | Documentación Markdown/MDX jerárquica con subdocumentos, adjuntos, tags y tareas embebidas |
| **Summit** | Tablero kanban para ejecutar tareas con prioridad, fechas, comentarios, vistas guardadas y acciones en lote |

**Flujo:** `Idea (Haze) → Documento (Ground) → Tareas (Summit)`

> "Una interfaz para escupir ideas, un espacio para darles sentido, y una mecánica para ejecutarlas, todo en un solo lugar coherente."

Path es **single-user y self-hosted**: lo corres en tu propio servidor, tus datos viven en tu máquina y el contenido es Markdown/MDX portable. Incluye soporte opcional de **IA 100 % local** vía sidecar `llama.cpp` (`COMPOSE_PROFILES=ai`) — nada se envía a terceros.

Ver [`docs/product/vision.md`](docs/product/vision.md) para la visión completa.

## Capturas

<p align="center">
  <img src="public/screenshots/ground-editor.png" alt="Editor de Ground" width="100%" />
</p>

<p align="center">
  <img src="public/screenshots/haze.png" alt="Haze" width="49%" />
  <img src="public/screenshots/summit.png" alt="Summit" width="49%" />
</p>

## Inicio rápido

Requisitos: Docker y Node.js 22+.

### Desarrollo

```bash
cp .env.example .env
npm ci
docker compose -f docker-compose.dev.yml up -d
```

| URL | Qué es |
|---|---|
| http://localhost:3000 | App (hot reload) |
| http://localhost:8080 | Adminer (user/pw `path`/`path`) |

### Producción

```bash
cp .env.example .env
docker compose -f docker-compose.prod.yml up -d
```

Por defecto despliega `ghcr.io/jcarrascof/path:latest` en `127.0.0.1:3001` con PostgreSQL 16 interno. Para activar el auto-etiquetado local en Haze, añade `COMPOSE_PROFILES=ai` en `.env`. Ver [`docs/operations.md`](docs/operations.md) para la guía completa.

## Características

- **Ground (documentación):** árbol de proyectos y documentos en Markdown/MDX con modos renderizado/raw/split, subdocumentos, adjuntos y tareas embebidas
- **Haze (captura):** captura rápida sin fricción organizada en escritorios espaciales 2D, previews de enlaces y auto-etiquetado opcional con modelos locales
- **Summit (ejecución):** tablero kanban con prioridades, fechas límite, comentarios, vistas guardadas, archivo y acciones en lote
- **Transversal:** búsqueda rápida (`Ctrl/Cmd+K`), adjuntos híbridos (imágenes y archivos), gestión de tags con color, tema claro/oscuro, idioma `ES`/`EN` y diseño usable en móvil (PWA)
- **MCP embebido** (opcional): clientes externos (Claude Desktop, Cursor, …) pueden leer y escribir Haze, Ground y Summit vía `/api/mcp` con `PATH_MCP_TOKEN`
- **Portabilidad:** export/import completo en JSON/ZIP y empaquetado de la app para transporte offline
- **Tres entornos Docker** (`dev` / `test` / `prod`) con bases de datos y puertos aislados

## Stack

Next.js 15 (App Router, React 18) · Tailwind CSS · PostgreSQL 16 · Prisma 7 · MDXEditor · TanStack Query v5 · dnd-kit · Fuse.js · MCP SDK · Playwright · Vitest · llama.cpp (IA local opcional)

## Releases

La versión de la app vive en `package.json` y se publica como release de GitHub (tag `vX.Y.Z`) e imagen Docker `ghcr.io/jcarrascof/path:vX.Y.Z`. Las prereleases usan el formato `vX.Y.Z-<suffix>` (p. ej. `v0.2.0-beta.0`):

```bash
npm version prerelease --preid=beta --no-git-tag-version
```

Ver [`docs/operations.md`](docs/operations.md) para el flujo completo.

## Documentación

- [`docs/product/vision.md`](docs/product/vision.md) — visión del producto
- [`docs/definition-flow.md`](docs/definition-flow.md) — proceso canónico de definición
- [`docs/operations.md`](docs/operations.md) — despliegue, releases, backups, operación
- [`docs/`](docs/) — documentación funcional, técnica y specs de cada sub-app

## Contribuir

¡Las contribuciones son bienvenidas! Ver [CONTRIBUTING.md](CONTRIBUTING.md) (flujo de trabajo, commits y tests) y [SECURITY.md](SECURITY.md) (cómo reportar vulnerabilidades).

## Licencia

[Apache-2.0](LICENSE) — Copyright 2026 JCarrascoF.
