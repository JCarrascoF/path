# Trabajo activo de definición e implementación

Este archivo es el registro de trabajo **actual**, no un catálogo de features ni un historial. Las specs vigentes viven bajo `docs/<sub-app>/spec/` o `docs/product/spec/`; cada una es la fuente de su propio estado en el frontmatter.

## Reglas

- Incluir únicamente specs que estén en `draft`, `defined` o `in-progress` y existan en el árbol actual.
- No incluir specs `done`, fechas de inicio/cierre, informes de avance, commits ni descripciones de trabajo terminado. Git conserva la historia.
- Mantener una fila por spec activa. El estado se consulta en su frontmatter; no duplicarlo aquí.
- Al cerrar una spec, quitar su fila. La spec permanece como contrato vigente.
- Las unidades detalladas de una implementación viven en `PLAN.md` raíz, que es temporal y solo existe mientras se implementa.
- Antes de programar, confirmar estado `defined` o `in-progress`, leer `docs/definition-flow.md` y la documentación funcional/técnica de la capacidad.
- El trabajo que se acepta pero queda diferido, o que no tiene spec todavía, vive en [`pending.md`](pending.md): este archivo indexa solo specs activas.

## Specs activas

| Spec | Próximo paso |
|---|---|
| [`ground/spec/project-tree.md`](ground/spec/project-tree.md) | Rename de proyecto (R6/T5) y cobertura de error-states (R10/T8) |
| [`ground/spec/editor-persistence.md`](ground/spec/editor-persistence.md) | Buscador Ctrl+K (R5/T3) |
| [`ground/spec/mdx-editor.md`](ground/spec/mdx-editor.md) | Cobertura de sanitize (R5/T6) |
