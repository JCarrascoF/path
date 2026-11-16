"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { useSearchParam } from "@/components/SearchParams";
import Board from "./Board";

/** Escribe el estado del tablero en la URL conservando el resto (filtering.md R4). */
export type SetBoardParams = (updates: Record<string, string | null>) => void;

/**
 * Tablero con su estado leído de la URL. Lo usan tanto `/summit` como el acceso
 * directo a `/summit/card/:id`, que monta el tablero detrás del panel. Debe
 * renderizarse dentro de `<SearchParams>` (`src/components/SearchParams.tsx`).
 */
export default function SummitBoardRoute() {
  const text = useSearchParam("text");
  const tags = useSearchParam("tags");
  const order = useSearchParam("order");
  const archived = useSearchParam("archived");
  const router = useRouter();

  const setParams = useCallback<SetBoardParams>(
    (updates) => {
      const next = new URLSearchParams(window.location.search);
      for (const [key, value] of Object.entries(updates)) {
        if (value === null || value === "") next.delete(key);
        else next.set(key, value);
      }
      const suffix = next.toString();
      router.replace(suffix ? `/summit?${suffix}` : "/summit", { scroll: false });
    },
    [router]
  );

  return <Board text={text} tags={tags} order={order} archived={archived} setParams={setParams} />;
}
