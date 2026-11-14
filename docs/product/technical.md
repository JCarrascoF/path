# Path — Técnico Cross-App

**Objetivo:** Definir el *cómo* de la aplicación como unidad: decisiones técnicas **transversales** a la app (tema, estructura de rutas, datos compartidos, despliegue, migración).

**Alcance:** este documento es el paso 2 del [flujo de definición](../definition-flow.md) para decisiones **transversales**. Las decisiones internas a una sub-app viven en `docs/<sub-app>/technical.md` y no se repiten aquí.

## 1. Localización de decisiones transversales

Regla de frontera (idéntica a la de [`functional.md §1`](functional.md#1-localización-de-decisiones-transversales)): `docs/product/` para decisiones transversales de la app; `docs/<sub-app>/` para decisiones internas.

Las *convenciones de repo* (flujo de definición, registro de specs, etc.) siguen en la raíz: `docs/definition-flow.md`, `docs/PLAN.md`.

## 2. Stack y estructura global

- **Framework:** Next.js (App Router) + React + TypeScript.
- **Styling:** Tailwind CSS, `darkMode: "class"` (ver §3).
- **DB:** PostgreSQL vía Prisma. El schema vive en `prisma/schema.prisma` y es compartido por todas las sub-apps (los modelos `Project` / `Document` de Ground están hoy ahí; Haze y Summit añadirán los suyos en el mismo archivo).
- **Tests E2E:** Playwright en `tests/e2e/NN-*.spec.ts`, 1:1 con specs `T#`.

## 3. Tema

**Decisión vigente:** `darkMode: "class"` en `tailwind.config.ts`. La clase `.dark` se aplica en `<html>` por `usePrefersDark()` en `src/app/providers.tsx` y se persiste en `localStorage` para sobreponer la preferencia de sistema. Los tokens de color son variables CSS en `src/app/globals.css` (`:root` y `:root.dark`).

**Especificación:** [`ground/spec/theme-class.md`](../ground/spec/theme-class.md) (done) — la spec actual está en Ground porque el mechanism se implementó como parte de la Fase 1. Cuando Haze se implemente, la spec se *re-escopará* a transversal y se moverá a `docs/product/spec/theme-class.md`.

## 4. Release & Deployment

- **Definición técnica:** [`release-pipeline.md`](release-pipeline.md)
- **Spec de aceptación:** [`spec/release-pipeline.md`](spec/release-pipeline.md) (done)
- **Tests E2E:** `tests/e2e/25-release-pipeline.spec.ts`

## 5. Migración de App + Contenido

- **Definición técnica:** [`app-migration.md`](app-migration.md)
- **Spec de aceptación:** [`spec/app-migration.md`](spec/app-migration.md) (done)
- **Tests E2E:** `tests/e2e/26-app-migration.spec.ts`
- **Variante offline (mecanismo actual):** transporta la imagen de la app + el dump de la BD sin registry remoto; es una decisión de implementación vigente, no una limitación del objetivo general.

## 6. Convenciones de código transversales

- **Idioma:** código, commits, PRs, logs y errores en inglés. Documentación de diseño (`docs/`) puede estar en español.
- **Nomenclatura de ramas:** `feat/<scope>`, `fix/<scope>`, `docs/<scope>`, `chore/<scope>` — ver `AGENTS.md`.
- **Commits atómicos:** `<type>(<scope>): <desc>`, ~50 chars, imperativo, minúsculas, sin punto final.
