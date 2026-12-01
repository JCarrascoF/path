---
status: done
owner: TBD
---

# Path — Spec de acceso seguro a search params

> Next 15 exige que `useSearchParams()` se renderice dentro de un `<Suspense>`
> boundary: sin él, `next build` falla en el prerender con
> `useSearchParams() should be wrapped in a suspense boundary`. Hoy lo resuelve
> el componente `<SearchParams>` en `src/components/SearchParams.tsx`, que
> monta el `<Suspense>` boundary (ver [`haze/spec/capture.md §6`](../../haze/spec/capture.md)
> R22–R29).
>
> Convenciones: `R#` = requisito, `X#` = no-requisito, `T#` = criterio de
> verificación.

**E2E:** **sin archivo Playwright.** La capacidad es de build/lint y no tiene
superficie observable en navegador; sus `T#` se verifican con comandos (§4) y con
los E2E de Haze ya existentes. Es la excepción declarada a "un archivo E2E por
spec".

## §1 Componente y hook

- **R1:** `src/components/SearchParams.tsx` exporta un componente
  `<SearchParams>` que renderiza internamente el `<Suspense>` boundary con
  `fallback={null}` y expone los valores al subárbol por contexto.
- **R2:** El mismo módulo exporta `useSearchParam(name)`, que devuelve
  `string | null` y **no** depende de `next/navigation`.
- **R3:** Usar `useSearchParam` fuera del componente `<SearchParams>` falla de
  forma explícita (error en desarrollo), no devuelve `null` en silencio.
- **R4:** El boundary no introduce parpadeo ni un fallback visible: el resultado
  de renderizar una página con el componente es idéntico al patrón manual actual.

- **X1:** No se cubren Server Components que reciben `searchParams` por prop (es
  otro patrón de Next, sin boundary).
- **X2:** El componente no escribe la URL ni mantiene estado global: solo lee y
  provee valores.

## §2 Prohibición del hook directo

- **R5:** Ningún módulo de `src/` importa `useSearchParams` de `next/navigation`
  salvo `src/components/SearchParams.tsx`. Cualquier otro import es un error de
  lint.
- **R6:** El mensaje de la regla explica el motivo y la alternativa ("usa
  `<SearchParams>` + `useSearchParam`, ver esta spec").

- **X3:** La regla cubre el alcance de `next lint` (`src/`), no `tests/`.
- **X4:** No hay reglas equivalentes para `usePathname` ni `useRouter`.

## §3 Migración de Haze

- **R7:** `src/app/haze/capture/page.tsx` usa `<SearchParams>` + `useSearchParam("haze")`
  en lugar del wrapper manual y deja de importar `useSearchParams`.
- **R8:** El comportamiento observable es: `/haze` muestra la vista Overview
  (landing de Haze) y `/haze/capture?haze=<id>` abre el haze existente con ese id.

- **X5:** No se migran páginas que no usan search params.

## §4 Verificación

- **T1** (lint-prohibe-import-directo): con un módulo de `src/` que importe
  `useSearchParams` de `next/navigation`, `npm run lint` **falla** señalando la
  regla. Verificación: archivo temporal añadido y eliminado en la misma sesión.
- **T2** (build-sin-error): `npm run build` completa sin el error de boundary de
  `useSearchParams`.
- **T3** (haze-sin-regresion): los E2E de Haze (`tests/e2e/30-haze-capture.spec.ts`)
  siguen en verde, incluido el deep link `/haze/capture?haze=<id>`.
- **T4** (hook-fuera-del-provider): renderizar `useSearchParam` fuera de
  `<SearchParams>` produce el error de R3. Verificación manual documentada en el
  PR (no hay runner unitario en el repo).
