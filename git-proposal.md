# Path — Propuesta de reestructuración del git history

> **Estado:** pendiente de revisión. No ejecutar sin autorización explícita.
>
> **Fecha:** 2026-10-30

## Contexto

El repo tiene 4 commits en `main`:

```
5e9f27e chore(release): borrar PLAN.md de sesión (spec done)
7b347e4 chore(release): doc alignment + PLAN.md sesión
12139cd fix(release): T1 cleanup — git checkout package.json + verify clean tree
0e37e5e feat(release): pipeline de release & deployment (R1-R17, T1-T9)
47b2ff2 chore: init docs workspace
```

El commit `0e37e5e` es un mega-commit que incluye todo el repo (README, docs,
src, prisma, tests, scripts, Docker, CI, AGENTS.md, .gitignore) en un solo
commit. Esto rompe la granularidad deseada: un commit por cambio lógico.

## Objetivo

- Resetear el history a un commit inicial con el repo tal cual.
- Add a `AGENTS.md` la convención de branching (una rama por spec, commits
  atómicos, mensajes en inglés).
- No reestructurar el history por spec (ground-view, theme, ghost-preview,
  breadcrumb, dnd, mdx-editor, sidebar, pipeline) — eso es un trabajo aparte
  con `git filter-repo`.

## Detalles detectados

### `src/generated/prisma/` (120+ archivos)

El commit actual trackea el Prisma client generado (Prisma 7 genera en
`src/generated/prisma/`). Esto es un build artifact — no debería estar en git.
El `.gitignore` actual no lo excluye.

**Fix:** añadir `src/generated/` al `.gitignore` + `git rm -r --cached src/generated/prisma`.

### `.test-cwd` (basura)

Archivito de 1 línea (`"test"`) que entró por error. No debería estar en git.

**Fix:** añadir `.test-cwd` al `.gitignore` + `git rm --cached .test-cwd`.

### `next-env.d.ts`

El `.gitignore` ya lo excluye (`next-env.d.ts`), pero el commit actual lo
trackea. Debería salir del tracking.

**Fix:** `git rm --cached next-env.d.ts`.

## Plan

### Step 1 — Non-destructivo (parada)

- Añadir `src/generated/`, `.test-cwd` al `.gitignore`.
- `git rm -r --cached src/generated/prisma` (quitar del tracking, no del working tree).
- `git rm --cached .test-cwd next-env.d.ts`.
- Mostrar `git status` + `git diff --cached` para revisión.
- **Parada:** esperar autorización para seguir.

### Step 2 — Destructivo (parada)

- `git update-ref -d HEAD` (borra el history, deja el working tree intacto).
- `git status` → todo untracked.
- **Parada:** esperar autorización para seguir.

### Step 3 — Commits

1. `init: project` — todo el repo tal cual (README, docs, src, prisma, tests,
   scripts, Docker, CI, AGENTS.md, .gitignore, package.json, docker-compose.\*.yml,
   .github/workflows/, .env.example, .dockerignore, tsconfig.json,
   tailwind.config.ts, postcss.config.mjs, playwright.config.ts,
   next.config.mjs, prisma.config.cjs, public/, data/).
   - **Excluye:** `src/generated/` (build artifact), `.test-cwd` (basura),
     `next-env.d.ts` (ya en .gitignore), `node_modules/`, `.next/`, `.env*`,
     `data/`, `playwright-report/`, `test-results/`, `tsconfig.tsbuildinfo`.
2. `docs(agents): branching convention` — la sección "Convención de branching"
   en `AGENTS.md`.

### Step 4 — Verificación

- `git log --oneline` → 2 commits.
- `git status` → limpio.
- `npx tsc --noEmit` → verde.
- `npx playwright test tests/e2e/25-release-pipeline.spec.ts` → 9/9 verdes
  (verificar que el pipeline sigue funcionando).

## Fuera de alcance

- Reestructurar el history por spec (ground-view, theme, ghost-preview,
  breadcrumb, dnd, mdx-editor, sidebar, pipeline). Eso implica reescribir ~20
  specs como ramas separadas. `git filter-repo` es la herramienta, pero es un
  trabajo aparte.
- Push del repo a GitHub (no hay remote configurado).

## Riesgos

- `git update-ref -d HEAD` es irreversible sin refs. Si algo sale mal, no hay
  forma de volver atrás sin un backup.
- El commit inicial es un mega-commit de ~115 archivos. No es atómico, pero es
  el estado actual del repo. No hay forma de hacer commits atómicos sin
  reestructurar el history por spec (fuera de alcance).
