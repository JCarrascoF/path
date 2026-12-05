# Contributing to Path

Thanks for your interest in contributing! Path is a single-user, self-hosted system for intellectual work — this guide covers the workflow, conventions and checks that keep it consistent.

## Before you start

1. Read the vision and the active specs:
   - [`docs/product/vision.md`](docs/product/vision.md) — product vision
   - [`docs/definition-flow.md`](docs/definition-flow.md) — how new capabilities are specified
   - [`docs/PLAN.md`](docs/PLAN.md) — active specs and what's pending
2. If the capability is not yet specified, follow the definition flow first — the spec is approved before any implementation starts.

## Branches and commits

- Branch names:
  - `feat/<scope>` — new feature (spec)
  - `fix/<scope>` — bug fix
  - `docs/<scope>` — docs only
  - `chore/<scope>` — infrastructure (CI, pipeline, tooling)
- One spec in progress = one branch.
- Commits are atomic: one logical change per commit, message `<type>(<scope>): <description>` (~50 chars, imperative, lowercase, no trailing period).
- The PR carries the full branch diff: code + tests (1:1 with the spec) + doc alignment.

## Tests

- Playwright E2E specs are kept **1:1 with the specs** in `docs/<sub-app>/spec/*.md`.
- Run the relevant tests after your changes:

  ```bash
  npm test          # Playwright E2E (ephemeral Postgres container)
  npm run test:unit # Vitest unit tests
  ```

- Unit tests live in `tests/unit/`, E2E in `tests/e2e/`.

## Pull requests

- Open the PR against `main`. The PR title/description is written in English.
- `main` only moves via merge of branches — no direct pushes.
- CI must be green (`tsc --noEmit` + `next lint`) before the merge.
- Keep the README and the docs aligned with the change — no stale decisions in canonical docs.

## Code style

- TypeScript, strict typing, ESLint (`npm run lint`).
- Code comments, logs and error messages in English; `docs/` can be in Spanish.
- Keep changes minimal and scoped to the request.
