# Haze — Análisis del brainstorm y mapa de definición

**Estado:** cerrado 2026-11-14 (doc de sesión; no es un doc canónico). Unidades H1–H4 completadas y cerradas. El análisis de las fallas de transposición generadas durante el ciclo se recogió en `docs/product/spec-transposition-flaw-analysis.md` y se corrigió en `docs/definition-flow.md` (R1–R4) y los docs de Haze.
**Fuente:** `docs/haze/brainstorm.md` + flujo canónico `docs/definition-flow.md`
**Objetivo:** (1) reflejar el flujo de ideas como documentos estructurados, (2) listar los corner-cases / decisiones pendientes antes de implementar nada.

---

## 1. Qué propone el brainstorm (síntesis)

- **Objetivos de Haze:** captura extra-rápida de ideas/notas, revisión rápida y organización, y el puente Haze → Ground.
- **Dos vistas:**
  - **Capture:** al abrir la app, haze central con input WYSIWYG "a pelo", minimalista. Botón de fullscreen del haze (no del navegador). Auto-scroll con contenido creciente. Tag picker fuzzy con creación inline. Botón "Add to Ground project" (fuzzy, una selección, crea doc en Ground sin interacción extra).
  - **Overview:** grid de hazes de tamaño uniforme, scrolleable, con topbar sticky de filtros (texto fuzzy, tags con estado tri-state, fecha: Last 24h / 7d / datepicker). Edición = abrir Capture con el haze cargado. Batch: selección por checkbox → barra con tags (OR), botón Merge, botón Ground.
- **Cross-cutting:** modo light/dark compartiendo paleta con Ground; cards straight-rounded.

## 2. Documentos que hay que generar (flujo canónico, pasos 1–3)

| Paso | Documento | Qué va dentro |
|---|---|---|
| 1 (producto) | `docs/haze/functional.md` | Finalidades, el por qué de cada decisión del brainstorm, scope MVP (qué sí / qué no), flujos de usuario (capturar, editar, filtrar, batch, merge, grounding), out of scope con su default |
| 2 (técnico) | `docs/haze/technical.md` | Modelo de datos (Haze, Tag, HazeTag; cómo encajan con `Project`/`Document`), API (CRUD hazes, merge, ground), endpoint fuzzy (tags/projects/text), reglas de negocio (merge, estado tras grounding), decisiones de implementación del editor WYSIWYG minimizado y del fuzzy |
| 3 (spec) | `docs/haze/spec/haze-view.md` | `R#`/`X#`/`T#` con regla 1:1 hacia `tests/e2e/*`, status `defined`, registro en `docs/PLAN.md` (Fase 2) |
| — | `docs/product/vision.md` | Una línea apuntando a las docs de Haze (hoy ya las cita; verificar que sigue siendo cierta) |

> `docs/PLAN.md` ya reserva la Fase 2 con estos 3 documentos pendientes — coincide exactamente con este plan.

## 3. Corner-cases y decisiones pendientes

**Ver [`docs/haze/corner-cases.md`](corner-cases.md)** — 23 puntos agrupados en 4 áreas (A: modelo/estado, B: Capture, C: Overview, D: cross-cutting), cada uno con pregunta + default propuesto + tag 🅣/🅟/🅥 + riesgo si se posterga.

**Puntos blocking** (bloquean functional/technical): A1, A2, A3, A6, B1, B4, D1, D2.

## 4. Proceso propuesto (por unidades)

| Unidad | Contenido | Salida |
|---|---|---|
| **H1** ✅ | Decidir los corner-cases de `corner-cases.md` **con el usuario** (preguntas agrupadas, defaults propuestos) | Lista de decisiones en `corner-cases.md` (✅/❌/🔁) — cerrado, con línea de "Decisión final" por punto (R1) |
| **H2** ✅ | Escribir `docs/haze/functional.md` (paso 1): alcance, flujos, scope/defaults, out-of-scope | `functional.md` |
| **H3** ✅ | Escribir `docs/haze/technical.md` (paso 2): modelo de datos, API, fuzzy, editor, reglas de negocio | `technical.md` |
| **H4** ✅ | Escribir `docs/haze/spec/haze-view.md` (paso 3): R#/X#/T#, marcar `defined` en `docs/PLAN.md` Fase 2 | spec `defined` + PLAN actualizado (spec hoy `done`) |
| — | **Cierre de sesión:** reportar spec canónica; implementación en sesión nueva y explícita | hecho |

H1 es la que "saca" los corner-cases de verdad: sin esas decisiones, functional/technical/spec se escriben con supuestos.
