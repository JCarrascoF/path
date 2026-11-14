# Trabajo pendiente

Registro canónico del trabajo **que todavía no tiene spec**: ideas aceptadas, deuda
conocida y decisiones diferidas. Existe para que un pendiente no viva solo en una
conversación o en un comentario del código.

## Reglas

- **No duplica specs.** Un requisito pendiente de una capacidad que ya tiene spec se
  declara en el `## Pendiente` de esa spec, que queda `in-progress` y consta en
  [`PLAN.md`](PLAN.md). Aquí solo entra lo que **no tiene spec** o lo que se sacó de
  una spec al decidir no implementarlo ahora.
- **Cada entrada dice**: qué falta, por qué queda pendiente, qué documentos lo
  enmarcan hoy y cuál es el próximo paso (normalmente, escribir la spec).
- **Ciclo de vida**: cuando el trabajo pasa a spec, se borra la entrada y se enlaza la
  spec; cuando se implementa, se borra. No se guardan fechas, estados de avance ni
  historial: eso lo conserva git.
- **Nada de esto se implementa sin pasar por** [`definition-flow.md`](definition-flow.md):
  una entrada aquí es una entrada al flujo, no una autorización.

## Pendientes

### Tema — bootstrap antes del primer pintado

- **Qué falta:** evitar el flash de tema incorrecto en la primera carga: el tema debe
  resolverse antes de que el navegador pinte (hoy la clase se aplica al montar React).
- **Por qué pendiente:** es una decisión transversal (no de Ground ni de Haze) y quedó
  fuera del alcance de la integración de Haze.
- **Documentos que lo enmarcan:**
  - [`product/technical.md §3`](product/technical.md) — reparto Ground (señal/paleta) /
    Product (bootstrap) y el estado actual.
  - [`ground/spec/theme.md`](ground/spec/theme.md) — contrato de la señal de tema y la
    paleta que el bootstrap debe respetar.
  - [`ground/technical.md §1.5`](ground/technical.md) — mecanismo (`prefers-color-scheme`
    → clase en `<html>` + tokens CSS).
- **Próximo paso:** escribir la spec transversal `docs/product/spec/theme-initial-render.md`
  (R/X/T con su E2E) y, una vez aprobada, implementarla en una rama aparte.

### E2E — deuda de lint en `tests/`

- **Qué falta:** los cuerpos de `tests/e2e/*` arrastran variables sin usar y un
  `require()` (`d`, `fresh`, `haze1`, `node:fs`) que `npm run lint` no reporta porque
  `next lint` solo cubre `src/`.
- **Por qué pendiente:** no afecta a CI ni al comportamiento; limpiarlo toca asserts ya
  verdes y conviene hacerlo junto con una revisión de esos specs.
- **Documentos que lo enmarcan:** [`definition-flow.md`](definition-flow.md) (paso 8) y
  `tests/e2e/*` afectados.
- **Próximo paso:** decidir si los tests entran en el lint del repo (config) o se limpian
  a mano; si se decide, va en una unidad de trabajo propia.
