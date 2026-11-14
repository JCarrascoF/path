# Path — Índice de specs activas

> **Regla para agentes:** este archivo indexa **solo** specs activas
> (`draft`, `defined`, `in-progress`). El estado de cada spec vive en el
> `status:` de su front-matter; no se duplica aquí.
>
> - **Antes de implementar:** confirma en el front-matter de la spec que está
>   `defined` y revisa `docs/definition-flow.md` (pasos 3-7).
> - **Al pasar a `in-progress`:** añade la fila al índice y el bloque de
>   unidades de trabajo de la spec.
> - **Al cerrar (paso 7):** elimina la fila y el bloque de unidades. No se
>   registran aquí cierres, fechas de cierre ni historial — lo conserva git.
> - **No añadas aquí** decisiones de producto o técnico: van en
>   `docs/<sub-app>/functional.md` y `docs/<sub-app>/technical.md`.
> - `PLAN.md` en la raíz es el plan de ejecución de la sesión; no es permanente.

## Specs activas

| Spec | Sub-app | Status | Unidades pendientes |
| ---- | ------- | ------ | ------------------- |
| [`ground/spec/project-tree.md`](ground/spec/project-tree.md) | Ground | `in-progress` | Rename de proyecto (R6 / T5); cobertura de error-states (R10 / T8) |
| [`ground/spec/editor-persistence.md`](ground/spec/editor-persistence.md) | Ground | `in-progress` | Buscador Ctrl+K (R5 / T3) |
| [`ground/spec/mdx-editor.md`](ground/spec/mdx-editor.md) | Ground | `in-progress` | Cobertura de sanitize (R5 / T6) |

El resto de specs vigentes están `done` en su front-matter
(`docs/ground/spec/doc-tree.md`, `sidebar-toggle.md`, `theme.md`;
`docs/product/spec/app-migration.md`, `release-pipeline.md`).
