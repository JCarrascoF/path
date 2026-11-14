# Path — Flujo de definición

**Versión:** 1.0
**Objetivo:** Definir el proceso canónico que debe seguir cualquier definición nueva (producto, funcionalidad, convención, decisión técnica) antes de implementarse. Este documento es la referencia obligatoria citada desde `AGENTS.md`.

**Principio:** primero se define (documenta), después se implementa (código). Ninguna funcionalidad entra en el repo sin pasar por este flujo.

## Pasos

### 1. Decisión de producto

- **Dónde:** `docs/product/vision.md` (visión global del producto) o `docs/product/functional.md` (decisiones transversales a la app) o `docs/<sub-app>/functional.md` (específico de una sub-app).
- **Qué:** el *por qué* y el *qué*: para qué existe, qué UX se espera, qué decisiones se toman (incluyendo lo que queda out of scope y su default).
- **Regla de localización:** una decisión va a `docs/product/` si es **transversal** a la app (no se enmarca en una sub-app concreta); va a `docs/<sub-app>/` si es interna a esa sub-app. Ver `docs/product/functional.md §1`.
- **Criterio de salida:** cualquier lector del doc entiende la funcionalidad y sus límites sin leer código.

### 2. Decisión técnica

- **Dónde:** `docs/product/technical.md` (transversal a la app) o `docs/<sub-app>/technical.md` (específico de una sub-app).
- **Qué:** el *cómo*: stack implicado, arquitectura, modelo de datos, API. Solo lo necesario para que la implementación no requiera decisiones no documentadas.
- **Criterio de salida:** la implementación es consecuencia directa de esta sección, sin ambigüedad.

### 3. Spec de aceptación

- **Dónde:** `docs/product/spec/<feature>.md` (transversal a la app) o `docs/<sub-app>/spec/<feature>.md` (específico de una sub-app).
- **Qué:** requisitos en formato fijo:
  - `R#` = requisito (debe ser verdad).
  - `X#` = no-requisito (out of scope explícito).
  - `T#` = test de aceptación E2E (Playwright).
- **Regla 1:1:** cada `T#` tiene un test 1:1 en `tests/e2e/NN-*.spec.ts` (y viceversa).
- **Criterio de salida:** cada requisito relevante tiene al menos un test asociado; lo no testable está declarado explícitamente como `X#` o como no-requisito duro.
- **Registro:** la spec se crea con `status: defined` en su front-matter y se registra en `docs/PLAN.md` (índice de specs + bloque de unidades de trabajo, marcando la unidad de código U1 pendiente hasta que se inicie el paso 4). Al pasar a `in-progress` (paso 4, cuando se empieza a codear), se actualiza el estado en `docs/PLAN.md`.
- **Cierre de sesión tras la definición:** al terminar los pasos 1–3 (spec `defined`, registrada), la sesión debe **cerrar reportando** al usuario que la spec está canónica y que el siguiente paso es **abrir una nueva sesión e iniciar la implementación X** (pasos 4–7). Nunca se deja "en el aire", nunca se asume que el usuario ya quiere empezar a codear. La definición (pasos 1–3) **jamás** se auto-continúa al paso 4.

### 4. Implementación

- **Dónde:** código (`src/`).
- **Qué:** la mínima implementación que cumple los `R#` y no viola los `X#`.
- **Criterio de salida:** los tests de la spec pasan.
- **Transición:** la spec pasa de `defined` → `in-progress` en `docs/PLAN.md` **al empezar a codear**. La transición es **explícita**: el usuario debe indicarlo en el flujo (no se asume); la spec `defined` nunca auto-continúa al paso 4. Se crea `PLAN.md` en la raíz con las unidades de trabajo de la spec.

### 5. Verificación

- **Qué:** `npx playwright test` (⚠️ resetea la BD dev; backup previo si hay datos de trabajo).
- **Criterio de salida:** suite E2E completa en verde.

### 6. Doc alignment

- **Qué:** revisar que `AGENTS.md`, `README.md` y demás docs existentes sigan siendo ciertos tras el cambio (índices de docs, convenciones, decisiones pendientes resueltas).
- **Criterio de salida:** no hay doc que contradiga el nuevo comportamiento.

### 7. Cierre

- **Qué:** al terminar una spec (tests verdes + doc alignment verificado):
  1. La spec pasa a `status: done` en su front-matter.
  2. En `docs/PLAN.md`: se elimina la fila del índice y el bloque de unidades de la spec (solo se listan specs activas). El estado `done` queda únicamente en el front-matter de la spec.
  3. `PLAN.md` en la raíz (plan de sesión) se borra.
- **Criterio de salida:** ningún `T#` de la spec en `test.fixme`; `docs/PLAN.md` ya no lista la spec; `PLAN.md` en la raíz no existe; `definition-flow.md` sigue siendo válido (no hay doc que contradiga el flujo).
- **Nota:** el `PLAN.md` de la raíz es el plan de ejecución de la sesión — se crea al empezar una spec `in-progress` y se borra al cerrar. `docs/PLAN.md` indexa solo specs activas (`draft`/`defined`/`in-progress`); no se borra.

## Estados de specs

```
draft ──(revisión de specs aprobada)──▶ defined ──(implementación en curso)──▶ in-progress
                                                  ▲                                   │
                                                  └──(scope se expande)─────(tests verdes + docs alineados)──▶ done
```

| Estado | Significado | Criterio de transición |
|---|---|---|
| `draft` | Se está escribiendo, no se implementa | — |
| `defined` | Spec canónica, lista para implementar | Revisión humana aprobada |
| `in-progress` | Hay code WIP, PR abierto o requisitos pendientes | El usuario indica explícitamente que se empieza a codear |
| `done` | Todos los `T#` verdes (ninguno en `test.fixme`) + doc alignment | Paso 7 completo |

`done` es estricto: si un `R#` no está implementado o un `T#` no está verde, la spec
sigue en `in-progress`, declara el pendiente en su sección `## Pendiente` y consta en
`docs/PLAN.md`. Un requisito que no se va a implementar se elimina de la spec (o se
pasa a otro documento si se quiere conservar como revisión); no se deja en una spec
`done`.

## Aplicación según tamaño

| Tamaño | Paso 1 | Paso 2 | Paso 3 | Paso 6–7 | Notas |
|---|---|---|---|---|---|
| **Grande** (funcionalidad nueva, convención global) | sí | sí | sí | sí (índice + cierre) | Flujo completo. |
| **Medio** (cambio de comportamiento, tema, refactor visible) | línea en doc canónico | sí | sí (nuevos `R#`/`T#` donde sea observable) | sí (índice + cierre) | Los `R#`/`X#`/`T#` de pasos previos siguen siendo canónicos. |
| **Pequeño** (fix, detalle sin cambio observable) | `R#` en spec existente o nota en doc más cercano | — | solo si hay comportamiento nuevo observable | no (no se registra en `docs/PLAN.md` si es un fix sin spec nueva) | Si el cambio no es observable en E2E, `T#` opcional y justificado. |

## Antecedentes

- Este flujo codifica la convención ya establecida en `AGENTS.md` ("E2E tests en Playwright. Specs 1:1 con `tests/*.spec.ts` en `docs/*/spec/`") y la extiende a los pasos de decisión, verificación y cierre.
- **Localización de specs:** `docs/<sub-app>/spec/*.md` para decisiones internas a una sub-app; `docs/product/spec/*.md` para decisiones transversales a la app. La regla de frontera vive en `docs/product/functional.md §1`.
- Specs canónicas vigentes que siguen este formato: `docs/ground/spec/doc-tree.md`, `docs/ground/spec/theme.md`, `docs/product/spec/release-pipeline.md`, `docs/product/spec/app-migration.md`.
- El estado de cada spec vive en su front-matter (`status:`). `docs/PLAN.md` indexa solo las specs activas (`draft`/`defined`/`in-progress`); `PLAN.md` en la raíz es el plan de sesión y no es permanente.
