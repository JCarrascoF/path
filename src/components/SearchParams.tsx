"use client";

import { createContext, Suspense, useContext, type ReactNode } from "react";
// eslint-disable-next-line no-restricted-syntax -- único sitio autorizado a importar el hook (R5/R6)
import { useSearchParams } from "next/navigation";

/**
 * Safe access to `searchParams` (docs/product/spec/search-params-suspense.md).
 *
 * Next 15 requires `useSearchParams()` to render inside a `<Suspense>` boundary;
 * without one, `next build` fails during prerender. This module is the **only**
 * place that imports the hook: the rest of the app uses `useSearchParam`, which
 * reads from context and therefore cannot break the build. The
 * `no-restricted-syntax` rule in `.eslintrc.json` enforces that monopoly (R5/R6).
 */

const SearchParamsContext = createContext<URLSearchParams | null>(null);

function SearchParamsBridge({ children }: { children: ReactNode }) {
  const params = useSearchParams();
  return <SearchParamsContext.Provider value={params}>{children}</SearchParamsContext.Provider>;
}

/**
 * Provides the search params to the subtree. `fallback` is `null` on purpose
 * (R4): a visual fallback would produce a flash that does not exist today.
 */
export function SearchParams({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={null}>
      <SearchParamsBridge>{children}</SearchParamsBridge>
    </Suspense>
  );
}

/**
 * Reads a search param. It must be used inside `<SearchParams>`; outside of it,
 * it throws instead of returning `null` so the mistake cannot go unnoticed (R3).
 */
export function useSearchParam(name: string): string | null {
  const params = useContext(SearchParamsContext);
  if (params === null) {
    throw new Error(
      "useSearchParam() must be used inside <SearchParams> (src/components/SearchParams.tsx).",
    );
  }
  return params.get(name);
}
