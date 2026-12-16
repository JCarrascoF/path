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

| Sub-app | Qué hace | Estado |
|---|---|---|
| **Haze** | Captura rápida de ideas y notas, sin fricción | ✅ |
| **Ground** | Documentación Markdown/MDX jerárquica, con enlaces y tareas embebidas | ✅ |
| **Summit** | Tablero kanban para ejecutar tareas con prioridad y fechas | ✅ |

**Flujo:** `Idea (Haze) → Documento (Ground) → Tareas (Summit)`

> "Una interfaz para escupir ideas, un espacio para darles sentido, y una mecánica para ejecutarlas, todo en un solo lugar coherente."

Path es **single-user y self-hosted**: lo corres en tu propio servidor, tus datos viven en tu máquina, nada se envía a terceros. Incluye auto-etiquetado opcional con IA 100 % local (vía `COMPOSE_PROFILES=ai`); el contenido es Markdown/MDX portable.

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

```bash
npm ci
docker compose -f docker-compose.dev.yml up -d
```

| URL | Qué es |
|---|---|
| http://localhost:3000 | App (hot reload) |
| http://localhost:8080 | Adminer (user/pw `path`/`path`) |

> La app requiere PostgreSQL 16. El compose de dev levanta la BD automáticamente. Para producción, despliega la imagen publicada `ghcr.io/<tu-usuario>/path` — ver [`docs/operations.md`](docs/operations.md).

## Características

- **Documentación MDX jerárquica** (Ground) con editor visual, preview en vivo y tareas embebidas en el documento
- **Captura rápida** (Haze) de ideas y notas con tags y filtros
- **Tablero kanban** (Summit) con prioridad, fechas, tags y vista de archivo
- **Enlaces entre sub-apps**: cada tarea nace desde el documento que la origina; cada idea puede aterrizar en un documento
- **MCP embebido** (opcional): clientes externos (Claude Desktop, Cursor, …) pueden leer y escribir Haze, Ground y Summit vía `/api/mcp`
- **Portabilidad**: export/import de datos en JSON versionado y empaquetado de la app para transporte offline
- **Tres entornos Docker** (dev / test / prod) con bases de datos y puertos separados

## Stack

Next.js 15 (App Router, React 18) · Tailwind CSS · PostgreSQL 16 · Prisma 7 · MDXEditor · TanStack Query v5 · dnd-kit · Fuse.js · MCP SDK · Playwright

## Releases

La versión de la app vive en `package.json` y se publica como release de GitHub (tag `vX.Y.Z`) y como imagen Docker `ghcr.io/<tu-usuario>/path:vX.Y.Z`. Las prereleases usan el formato `vX.Y.Z-<suffix>` (p. ej. `v0.2.0-beta.0`):

```bash
npm version prerelease --preid=beta --no-git-tag-version
```

Ver [`docs/operations.md`](docs/operations.md) para el flujo completo.

## Documentación

- [`docs/product/vision.md`](docs/product/vision.md) — visión del producto
- [`docs/definition-flow.md`](docs/definition-flow.md) — proceso canónico de definición
- [`docs/operations.md`](docs/operations.md) — despliegue, releases, backups, operación
- [`docs/`](docs/) — docs funcionales y técnicas de cada sub-app

## Contribuir

¡Las contribuciones son bienvenidas! Ver [CONTRIBUTING.md](CONTRIBUTING.md) (flujo de trabajo, commits y tests) y [SECURITY.md](SECURITY.md) (cómo reportar vulnerabilidades).

## Licencia

[Apache-2.0](LICENSE) — Copyright 2026 JCarrascoF.
