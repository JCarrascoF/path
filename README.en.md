<p align="center">
  <img src="public/logo.png" alt="Path" width="240" />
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

Path turns raw ideas into concrete actions through three connected sub-apps:

| Sub-app | What it does | Status |
|---|---|---|
| **Haze** | Fast capture of ideas and notes, zero friction | ✅ |
| **Ground** | Hierarchical Markdown/MDX documentation, with embedded links and tasks | ✅ |
| **Summit** | Kanban board to execute tasks with priority and dates | ✅ |

**Flow:** `Idea (Haze) → Document (Ground) → Tasks (Summit)`

> "A place to spit out ideas, a space to give them meaning, and a mechanic to execute them — all in one coherent place."

Path is **single-user and self-hosted**: run it on your own server, your data stays on your machine, nothing is sent to third parties. Optional 100% local AI auto-tagging is included (via `COMPOSE_PROFILES=ai`); content is portable Markdown/MDX.

See [`docs/product/vision.md`](docs/product/vision.md) for the full vision.

## Screenshots

<p align="center">
  <img src="public/screenshots/ground-editor.png" alt="Ground editor" width="100%" />
</p>

<p align="center">
  <img src="public/screenshots/haze.png" alt="Haze" width="49%" />
  <img src="public/screenshots/summit.png" alt="Summit" width="49%" />
</p>

## Quick start

Requirements: Docker and Node.js 22+.

```bash
npm ci
docker compose -f docker-compose.dev.yml up -d
```

| URL | What it is |
|---|---|
| http://localhost:3000 | App (hot reload) |
| http://localhost:8080 | Adminer (user/pw `path`/`path`) |

> The app requires PostgreSQL 16. The dev compose file starts the database automatically. For production, deploy the published image `ghcr.io/<your-user>/path` — see [`docs/operations.md`](docs/operations.md).

## Features

- **Hierarchical MDX documentation** (Ground) with visual editor, live preview and tasks embedded in the document
- **Fast capture** (Haze) of ideas and notes with tags and filters
- **Kanban board** (Summit) with priority, dates, tags and archived view
- **Cross-app links**: every task is born from the document that originates it; every idea can land in a document
- **Embedded MCP** (optional): external clients (Claude Desktop, Cursor, …) can read and write Haze, Ground and Summit via `/api/mcp`
- **Portability**: versioned JSON data export/import and app packaging for offline transport
- **Three Docker environments** (dev / test / prod) with separate databases and ports

## Stack

Next.js 15 (App Router, React 18) · Tailwind CSS · PostgreSQL 16 · Prisma 7 · MDXEditor · TanStack Query v5 · dnd-kit · Fuse.js · MCP SDK · Playwright

## Releases

The app version lives in `package.json` and is published as a GitHub release (tag `vX.Y.Z`) and Docker image `ghcr.io/<your-user>/path:vX.Y.Z`. Prereleases use the `vX.Y.Z-<suffix>` format (e.g. `v0.2.0-beta.0`):

```bash
npm version prerelease --preid=beta --no-git-tag-version
```

See [`docs/operations.md`](docs/operations.md) for the full flow.

## Documentation

- [`docs/product/vision.md`](docs/product/vision.md) — product vision
- [`docs/definition-flow.md`](docs/definition-flow.md) — canonical definition process
- [`docs/operations.md`](docs/operations.md) — deployment, releases, backups, operations (Spanish)
- [`docs/`](docs/) — functional and technical docs for each sub-app

## Contributing

Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) (workflow, commits and tests) and [SECURITY.md](SECURITY.md) (how to report vulnerabilities).

## License

[Apache-2.0](LICENSE) — Copyright 2026 JCarrascoF.
