<p align="center">
  <img src="public/logo.png" alt="Path" width="150" />
</p>

<h1 align="center">Path</h1>

<p align="center">
  <a href="README.md">← Versión en español</a>
</p>

<p align="center">
  <strong>An operating system for intellectual work.</strong><br />
  Capture ideas, document them and execute them — all in one place.
</p>

<p align="center">
  <a href="https://github.com/JCarrascoF/path/actions/workflows/main.yml"><img src="https://github.com/JCarrascoF/path/actions/workflows/main.yml/badge.svg" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-blue.svg" alt="License: Apache 2.0" /></a>
  <a href="https://github.com/JCarrascoF/path/releases"><img src="https://img.shields.io/github/package-json/v/JCarrascoF/path?path=package.json&label=version" alt="Version" /></a>
  <img src="https://img.shields.io/badge/self--hosted-single--user-orange" alt="Self-hosted, single-user" />
</p>

---

## What it is

Path connects three sub-apps in a single workflow: **`Idea (Haze) → Document (Ground) → Tasks (Summit)`**

| Sub-app | What it does |
|---|---|
| **Haze** | Fast capture on 2D spatial desks, with tags, link previews and optional local AI auto-tagging |
| **Ground** | Hierarchical Markdown/MDX documentation with subdocs, attachments and embedded tasks |
| **Summit** | Kanban board with priority, due dates, comments, saved views and batch actions |

> **Single-user and self-hosted:** your data lives on your server as portable Markdown/MDX. No cloud, no lock-in; AI is 100% local and optional (`llama.cpp`).

## Screenshots

<p align="center">
  <img src="public/screenshots/haze.png" alt="Haze — 2D spatial desks" width="100%" />
</p>

<p align="center">
  <img src="public/screenshots/ground-editor.png" alt="Ground — Markdown/MDX editor" width="49%" />
  <img src="public/screenshots/summit.png" alt="Summit — Kanban board" width="49%" />
</p>

## Highlights

- **Portable content:** standard Markdown/MDX, full JSON/ZIP export/import and offline app packaging
- **100% local AI (optional):** auto-tagging in Haze via a `llama.cpp` sidecar (`COMPOSE_PROFILES=ai`), nothing leaves your machine
- **Embedded MCP (optional):** external clients (Claude Desktop, Cursor, …) can read and write Haze, Ground and Summit via `/api/mcp`
- **Built for daily use:** quick search (`Ctrl/Cmd+K`), hybrid attachments, light/dark theme, `ES`/`EN` i18n and mobile PWA

## Quick start

Requirements: Docker and Node.js 22+.

```bash
cp .env.example .env
```

- **Development** (hot reload on `:3000`, Adminer on `:8080`):
  ```bash
  npm ci && docker compose -f docker-compose.dev.yml up -d
  ```
- **Production** (`ghcr.io/jcarrascof/path:latest` on `127.0.0.1:3001` with PostgreSQL 16):
  ```bash
  docker compose -f docker-compose.prod.yml up -d
  ```

See [`docs/operations.md`](docs/operations.md) for deployment, backups, local AI and releases.

## Stack

Next.js 15 · PostgreSQL 16 · Prisma 7 · MDXEditor · Tailwind CSS · MCP SDK · Playwright · Vitest · llama.cpp

## Documentation & community

- [`docs/product/vision.md`](docs/product/vision.md) — product vision
- [`docs/definition-flow.md`](docs/definition-flow.md) — canonical definition process
- [`docs/`](docs/) — functional and technical specs per sub-app
- [CONTRIBUTING.md](CONTRIBUTING.md) · [SECURITY.md](SECURITY.md) · [Apache-2.0](LICENSE)
