<p align="center">
  <img src="public/logo.png" alt="Path" width="150" />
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

Path conecta tres sub-apps en un flujo único: **`Idea (Haze) → Documento (Ground) → Tareas (Summit)`**

| Sub-app | Qué hace |
|---|---|
| **Haze** | Captura rápida en escritorios espaciales 2D, con tags, link previews y auto-etiquetado IA local opcional |
| **Ground** | Documentación Markdown/MDX jerárquica con subdocumentos, adjuntos y tareas embebidas |
| **Summit** | Tablero kanban con prioridad, fechas, comentarios, vistas guardadas y acciones en lote |

> **Single-user y self-hosted:** tus datos viven en tu servidor en Markdown/MDX portable. Sin nube ni lock-in; la IA es 100 % local y opcional (`llama.cpp`).

## Capturas

<p align="center">
  <img src="public/screenshots/haze.png" alt="Haze — escritorios espaciales 2D" width="100%" />
</p>

<p align="center">
  <img src="public/screenshots/ground-editor.png" alt="Ground — editor Markdown/MDX" width="49%" />
  <img src="public/screenshots/summit.png" alt="Summit — tablero kanban" width="49%" />
</p>

## Lo que lo diferencia

- **Contenido portable:** Markdown/MDX estándar, exportación/importación completa en JSON/ZIP y empaquetado offline
- **IA 100 % local (opcional):** auto-etiquetado en Haze vía sidecar `llama.cpp` (`COMPOSE_PROFILES=ai`), sin enviar datos fuera
- **MCP embebido (opcional):** clientes externos (Claude Desktop, Cursor, …) operan Haze, Ground y Summit vía `/api/mcp`
- **Pensado para el día a día:** búsqueda rápida (`Ctrl/Cmd+K`), adjuntos híbridos, tema claro/oscuro, `ES`/`EN` y PWA móvil

## Inicio rápido

Requisitos: Docker y Node.js 22+.

```bash
cp .env.example .env
```

- **Desarrollo** (hot reload en `:3000`, Adminer en `:8080`):
  ```bash
  npm ci && docker compose -f docker-compose.dev.yml up -d
  ```
- **Producción** (`ghcr.io/jcarrascof/path:latest` en `127.0.0.1:3001` con PostgreSQL 16):
  ```bash
  docker compose -f docker-compose.prod.yml up -d
  ```

Ver [`docs/operations.md`](docs/operations.md) para despliegue, backups, IA local y releases.

## Stack

Next.js 15 · PostgreSQL 16 · Prisma 7 · MDXEditor · Tailwind CSS · MCP SDK · Playwright · Vitest · llama.cpp

## Documentación y comunidad

- [`docs/product/vision.md`](docs/product/vision.md) — visión del producto
- [`docs/definition-flow.md`](docs/definition-flow.md) — proceso canónico de definición
- [`docs/`](docs/) — specs funcionales y técnicas por sub-app
- [CONTRIBUTING.md](CONTRIBUTING.md) · [SECURITY.md](SECURITY.md) · [Apache-2.0](LICENSE)
