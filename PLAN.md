# Plan de sesión — Transposición de fallas (R1–R4)

**Spec/origen:** `docs/product/spec-transposition-flaw-analysis.md` (R1–R4)
**Rama:** `feat/haze`
**Estado:** cerrado 2026-11-14

## Unidades

- [x] **U1 — `docs/definition-flow.md`:** nuevo § "Transposición entre niveles" (R1–R3, refuerzados para agent-following) + paso 6 con R4 + tabla de tamaños.
- [x] **U2 — R1 en `docs/haze/corner-cases.md`:** línea "Decisión final" en A3 (❌ default: opción a — se borra; ver `functional.md §2.2`); header marcado canónico.
- [x] **U3 — R2 en Haze (G1, G2, G4):** `functional.md §3.5` (quitar "query vacío", añadir Enter-crea-tag) + `technical.md §3` (nota filtro `tagIds`).
- [x] **U4 — H6 routing:** `technical.md §7` alineado a la impl (`/haze?haze=id`).
- [x] **U5 — R3 en `docs/PLAN.md`:** eliminar fila `haze-gaps-2.md` del índice; añadir nota de fase no-spec.
- [x] **U6 — R4 + H7:** cerrar `analysis.md` (estado final, unidades H1–H4 marcadas) + verificación de la cadena origen→destino (re-lectura, sin divergencias).
- [x] **U7 — Cierre:** verificación final (docs alineados, sin código tocado), `review-implementacion.md` marcado como ejecutado, `docs/PLAN.md` actualizado.

## Notas

- No hay cambio de código: G1/G2/G4 y el routing ya estaban implementados; solo se alinean los docs.
- Decisión H6 resuelta: opción (a) — doc a la impl (query param `/haze?haze=id`).
- Refuerzos añadidos a las reglas (más allá del borrador del análisis): (1) R1 exige "Decisión final" también en los sub-puntos con default propio; (2) R2 exige cita back-reference en el doc de destino (p. ej. "(G2, `gaps.md`)"); (3) R4 lista las comprobaciones concretas de la verificación de cadena.
- Cambios en el working tree: `docs/definition-flow.md`, `docs/haze/corner-cases.md`, `docs/haze/functional.md`, `docs/haze/technical.md`, `docs/haze/analysis.md`, `docs/haze/review-implementacion.md`, `docs/PLAN.md`. Sin commits.
