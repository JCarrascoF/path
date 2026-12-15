"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { SummitCard } from "@/lib/api";

export type SummitCardDisplayPrefs = {
  tags: boolean;
  priority: boolean;
  dueDate: boolean;
  comments: boolean;
  attachments: boolean;
  sourceDoc: boolean;
};

export const SUMMIT_CARD_PREFS_STORAGE_KEY = "path.summitCardDisplay";

export const DEFAULT_SUMMIT_CARD_PREFS: SummitCardDisplayPrefs = {
  tags: true,
  priority: true,
  dueDate: true,
  comments: true,
  attachments: true,
  sourceDoc: false,
};

let listeners: (() => void)[] = [];
let cachedRaw: string | null = null;
let cachedPrefs: SummitCardDisplayPrefs = DEFAULT_SUMMIT_CARD_PREFS;

function readPrefs(): SummitCardDisplayPrefs {
  if (typeof window === "undefined") return DEFAULT_SUMMIT_CARD_PREFS;
  try {
    const raw = localStorage.getItem(SUMMIT_CARD_PREFS_STORAGE_KEY);
    if (raw === cachedRaw) return cachedPrefs;
    cachedRaw = raw;
    if (!raw) {
      cachedPrefs = DEFAULT_SUMMIT_CARD_PREFS;
      return cachedPrefs;
    }
    const parsed = JSON.parse(raw) as Partial<SummitCardDisplayPrefs>;
    cachedPrefs = {
      tags: typeof parsed.tags === "boolean" ? parsed.tags : DEFAULT_SUMMIT_CARD_PREFS.tags,
      priority:
        typeof parsed.priority === "boolean" ? parsed.priority : DEFAULT_SUMMIT_CARD_PREFS.priority,
      dueDate:
        typeof parsed.dueDate === "boolean" ? parsed.dueDate : DEFAULT_SUMMIT_CARD_PREFS.dueDate,
      comments:
        typeof parsed.comments === "boolean" ? parsed.comments : DEFAULT_SUMMIT_CARD_PREFS.comments,
      attachments:
        typeof parsed.attachments === "boolean"
          ? parsed.attachments
          : DEFAULT_SUMMIT_CARD_PREFS.attachments,
      sourceDoc:
        typeof parsed.sourceDoc === "boolean"
          ? parsed.sourceDoc
          : DEFAULT_SUMMIT_CARD_PREFS.sourceDoc,
    };
    return cachedPrefs;
  } catch {
    return DEFAULT_SUMMIT_CARD_PREFS;
  }
}

function subscribe(listener: () => void) {
  listeners.push(listener);
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}

function getServerSnapshot(): SummitCardDisplayPrefs {
  return DEFAULT_SUMMIT_CARD_PREFS;
}

export function setSummitCardPrefs(patch: Partial<SummitCardDisplayPrefs>) {
  const next = { ...readPrefs(), ...patch };
  const raw = JSON.stringify(next);
  cachedRaw = raw;
  cachedPrefs = next;
  try {
    localStorage.setItem(SUMMIT_CARD_PREFS_STORAGE_KEY, raw);
  } catch {
    /* noop */
  }
  listeners.forEach((l) => l());
}

export function useSummitCardPrefs(): [
  SummitCardDisplayPrefs,
  (patch: Partial<SummitCardDisplayPrefs>) => void,
] {
  const prefs = useSyncExternalStore(subscribe, readPrefs, getServerSnapshot);
  const update = useCallback((patch: Partial<SummitCardDisplayPrefs>) => {
    setSummitCardPrefs(patch);
  }, []);
  return [prefs, update];
}

/**
 * Visibilidad de cada indicador de la card del tablero según las prefs de
 * display (board.md R18/R20). Fuente única consumida por `Board` y
 * `CardIndicators` para que las condiciones no se disparen.
 */
export function summitIndicatorVisibility(
  card: SummitCard,
  prefs: SummitCardDisplayPrefs,
): { dueDate: boolean; comments: boolean; attachments: boolean; sourceDoc: boolean } {
  return {
    dueDate: prefs.dueDate && Boolean(card.dueDate),
    comments: prefs.comments && (card.commentsCount ?? 0) > 0,
    attachments: prefs.attachments && (card.attachmentsCount ?? 0) > 0,
    sourceDoc: prefs.sourceDoc && Boolean(card.sourceDocumentId),
  };
}
