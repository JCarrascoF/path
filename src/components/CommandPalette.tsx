"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  FileText,
  Kanban,
  Lightbulb,
  Plus,
  Search,
  Settings,
  SunMoon,
  Tag,
} from "lucide-react";
import { api } from "@/lib/api";
import { deriveTitleFromHaze } from "@/lib/hazeToDoc";
import { useI18n } from "@/lib/i18n";
import { cycleThemePreference } from "@/lib/theme";
import { openSettingsModal } from "./SettingsModal";
import { openTagManagerModal } from "./TagManagerModal";
import { SUBAPP_SHORTCUTS } from "@/lib/subapp-shortcuts";
import { FOCUS_RING } from "./ui/Button";

type PaletteItem = {
  id: string;
  group: "actions" | "subapps" | "docs" | "hazes" | "cards";
  label: string;
  subtitle?: string;
  shortcut?: string;
  searchText?: string;
  matchRank?: number;
  onSelect: () => void;
};

function matchesAllTerms(text: string, terms: string[]): boolean {
  const lower = text.toLowerCase();
  return terms.every((term) => lower.includes(term));
}

function extractMatchSnippet(
  contentMdx: string,
  terms: string[],
  maxLen = 48
): string | undefined {
  const lines = contentMdx.split(/\r?\n/);
  for (const rawLine of lines) {
    const normalized = rawLine.trim().replace(/\s+/g, " ");
    if (!normalized) continue;
    const lower = normalized.toLowerCase();
    let firstIdx = -1;
    let firstLen = 0;
    for (const term of terms) {
      const idx = lower.indexOf(term);
      if (idx !== -1 && (firstIdx === -1 || idx < firstIdx)) {
        firstIdx = idx;
        firstLen = term.length;
      }
    }
    if (firstIdx === -1) continue;
    if (normalized.length <= maxLen) return normalized;

    const center = firstIdx + Math.floor(firstLen / 2);
    const half = Math.floor(maxLen / 2);
    let start = Math.max(0, center - half);
    let end = start + maxLen;
    if (end > normalized.length) {
      end = normalized.length;
      start = Math.max(0, end - maxLen);
    }
    const prefix = start > 0 ? "…" : "";
    const suffix = end < normalized.length ? "…" : "";
    return `${prefix}${normalized.slice(start, end).trim()}${suffix}`;
  }
  return undefined;
}

const OPEN_PALETTE_EVENT = "path:open-command-palette";

export function openCommandPalette() {
  window.dispatchEvent(new Event(OPEN_PALETTE_EVENT));
}

/**
 * Botón móvil para abrir CommandPalette sin depender de `⌘K` / `Ctrl+K`
 * (mobile-usability.md R16).
 */
export function CommandPaletteButton() {
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={openCommandPalette}
      aria-label={t("cmd.openSearch")}
      data-testid="mobile-search-button"
      className={`md:hidden inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary ${FOCUS_RING}`}
    >
      <Search className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}

/**
 * Paleta global de comandos y búsqueda (`⌘K` / `Ctrl+K`, navigation.md §4).
 */
export default function CommandPalette() {
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [docs, setDocs] = useState<{ id: string; title: string; projectName: string }[]>([]);
  const [hazes, setHazes] = useState<{ id: string; title: string; contentMdx: string }[]>([]);
  const [cards, setCards] = useState<{ id: string; title: string; columnName: string }[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    const onOpen = () => setOpen(true);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener(OPEN_PALETTE_EVENT, onOpen);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener(OPEN_PALETTE_EVENT, onOpen);
    };
  }, []);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setActiveIndex(0);
      return;
    }
    requestAnimationFrame(() => inputRef.current?.focus());

    let cancelled = false;
    Promise.all([
      api.getProjects().then(async (projects) => {
        const detailed = await Promise.all(projects.map((p) => api.getProject(p.id)));
        return detailed.flatMap((p) =>
          p.docs.map((d) => ({
            id: d.id,
            title: d.title || t("cmd.untitled"),
            projectName: p.name,
          }))
        );
      }),
      api.getHazes().then((list) =>
        list.map((h) => ({
          id: h.id,
          title: deriveTitleFromHaze(h.contentMdx) || t("cmd.untitled"),
          contentMdx: h.contentMdx,
        }))
      ),
      api.getBoard().then((board) =>
        board.columns.flatMap((col) =>
          col.cards.map((c) => ({
            id: c.id,
            title: c.title || t("cmd.untitled"),
            columnName: col.name,
          }))
        )
      ),
    ])
      .then(([d, h, c]) => {
        if (cancelled) return;
        setDocs(d);
        setHazes(h);
        setCards(c);
      })
      .catch(() => {
        /* noop */
      });

    return () => {
      cancelled = true;
    };
  }, [open, t]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    const terms = q.split(/\s+/).filter(Boolean);
    const closeAnd = (fn: () => void) => () => {
      setOpen(false);
      fn();
    };

    const all: PaletteItem[] = [
      {
        id: "subapp-haze",
        group: "subapps",
        label: "Haze",
        shortcut: "1",
        onSelect: closeAnd(() => router.push("/haze")),
      },
      {
        id: "subapp-ground",
        group: "subapps",
        label: "Ground",
        shortcut: "2",
        onSelect: closeAnd(() => router.push("/ground")),
      },
      {
        id: "subapp-summit",
        group: "subapps",
        label: "Summit",
        shortcut: "3",
        onSelect: closeAnd(() => router.push("/summit")),
      },
      {
        id: "action-new-haze",
        group: "actions",
        label: t("cmd.action.newHaze"),
        onSelect: closeAnd(() => router.push("/haze/capture")),
      },
      {
        id: "action-theme",
        group: "actions",
        label: t("cmd.action.theme"),
        onSelect: closeAnd(() => cycleThemePreference()),
      },
      {
        id: "action-tags",
        group: "actions",
        label: t("cmd.action.tags"),
        onSelect: closeAnd(() => openTagManagerModal()),
      },
      {
        id: "action-settings",
        group: "actions",
        label: t("cmd.action.settings"),
        onSelect: closeAnd(() => openSettingsModal()),
      },
      ...docs.map((d) => ({
        id: `doc-${d.id}`,
        group: "docs" as const,
        label: d.title,
        subtitle: d.projectName,
        onSelect: closeAnd(() => router.push(`/ground?doc=${d.id}`)),
      })),
      ...hazes.map((h) => {
        const titleLower = h.title.toLowerCase();
        const missingTitleTerms = terms.filter((term) => !titleLower.includes(term));
        const titleMatched = missingTitleTerms.length === 0;
        return {
          id: `haze-${h.id}`,
          group: "hazes" as const,
          label: h.title,
          subtitle: !titleMatched
            ? extractMatchSnippet(h.contentMdx, missingTitleTerms)
            : undefined,
          searchText: `${h.title}\n${h.contentMdx}`,
          matchRank: titleMatched ? 0 : 1,
          onSelect: closeAnd(() => router.push(`/haze/capture?haze=${h.id}`)),
        };
      }),
      ...cards.map((c) => ({
        id: `card-${c.id}`,
        group: "cards" as const,
        label: c.title,
        subtitle: c.columnName,
        onSelect: closeAnd(() => router.push(`/summit/card/${c.id}`)),
      })),
    ];

    const filtered =
      terms.length > 0
        ? all.filter((item) =>
            matchesAllTerms(
              item.searchText ?? `${item.label} ${item.subtitle ?? ""}`,
              terms
            )
          )
        : all;

    // Priorizar elementos de la sub-app actual (R12) y coincidencias en título.
    const currentGroup = pathname.startsWith("/ground")
      ? "docs"
      : pathname.startsWith("/summit")
        ? "cards"
        : "hazes";

    return [...filtered]
      .sort((a, b) => {
        if (a.group === currentGroup && b.group !== currentGroup) return -1;
        if (b.group === currentGroup && a.group !== currentGroup) return 1;
        return (a.matchRank ?? 0) - (b.matchRank ?? 0);
      })
      .slice(0, 20);
  }, [query, docs, hazes, cards, pathname, router, t]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const iconFor = (item: PaletteItem) => {
    if (item.group === "docs") return <FileText className="h-4 w-4 text-ink-muted" />;
    if (item.group === "hazes") return <Lightbulb className="h-4 w-4 text-ink-muted" />;
    if (item.group === "cards") return <Kanban className="h-4 w-4 text-ink-muted" />;
    if (item.id === "action-tags") return <Tag className="h-4 w-4 text-ink-muted" />;
    if (item.id === "action-settings") return <Settings className="h-4 w-4 text-ink-muted" />;
    if (item.id === "action-theme") return <SunMoon className="h-4 w-4 text-ink-muted" />;
    if (item.group === "actions") return <Plus className="h-4 w-4 text-ink-muted" />;
    return <Search className="h-4 w-4 text-ink-muted" />;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 pt-[15vh] p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("cmd.placeholder")}
        className="w-full max-w-lg overflow-hidden rounded-xl border border-default bg-surface shadow-xl"
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            setOpen(false);
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            setActiveIndex((i) => (items.length ? (i + 1) % items.length : 0));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActiveIndex((i) =>
              items.length ? (i - 1 + items.length) % items.length : 0
            );
          } else if (e.key === "Enter" && items[activeIndex]) {
            e.preventDefault();
            items[activeIndex].onSelect();
          } else if (
            query.length === 0 &&
            !e.metaKey &&
            !e.ctrlKey &&
            !e.altKey &&
            SUBAPP_SHORTCUTS[e.key] !== undefined
          ) {
            e.preventDefault();
            setOpen(false);
            router.push(SUBAPP_SHORTCUTS[e.key]);
          }
        }}
      >
        <div className="flex items-center gap-2 border-b border-subtle px-3 py-2.5">
          <Search className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
          <input
            ref={inputRef}
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("cmd.placeholder")}
            aria-label={t("cmd.placeholder")}
            className="w-full bg-transparent text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none"
          />
        </div>

        <ul role="listbox" className="max-h-80 overflow-y-auto p-1.5">
          {items.length === 0 ? (
            <li className="px-3 py-6 text-center text-sm text-ink-muted">
              {t("cmd.empty")}
            </li>
          ) : (
            items.map((item, idx) => (
              <li key={item.id} role="option" aria-selected={idx === activeIndex}>
                <button
                  type="button"
                  onClick={item.onSelect}
                  onMouseEnter={() => setActiveIndex(idx)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors ${FOCUS_RING} ${
                    idx === activeIndex
                      ? "bg-accent-soft text-accent-ink"
                      : "text-ink-primary hover:bg-surface-hover"
                  }`}
                >
                  {iconFor(item)}
                  <span className="flex-1 truncate font-medium">{item.label}</span>
                  {item.subtitle && (
                    <span className={`shrink-0 truncate text-xs text-ink-muted ${item.group === "hazes" ? "max-w-[45%]" : ""}`}>
                      {item.subtitle}
                    </span>
                  )}
                  {item.shortcut && query.length === 0 && (
                    <kbd
                      aria-hidden="true"
                      className="shrink-0 rounded border border-subtle bg-surface-subtle px-1.5 py-0.5 font-mono text-[11px] text-ink-muted"
                    >
                      {item.shortcut}
                    </kbd>
                  )}
                </button>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}
