"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Dot } from "lucide-react";
import { api, type Project } from "@/lib/api";
import Fuse from "fuse.js";
import { Dialog } from "@/components/ui/Dialog";
import { Button, FOCUS_RING } from "@/components/ui/Button";
import { AlertBanner } from "@/components/ui/EmptyState";
import { useI18n } from "@/lib/i18n";

/**
 * ProjectPicker — modal fuzzy de proyectos reutilizable (capture.md §4, R13–R15).
 * Mismo mecanismo que TagPicker (R7). Solo 1 selección.
 * "Create 'X' project" siempre disponible; si X coincide case-insensitive con
 * un proyecto existente, se usa el existente (R15).
 *
 * No hace ground: resuelve la selección y la entrega vía `onConfirm` como
 * `{ projectId }` (existente) o `{ projectName }` (nuevo), y el caller decide
 * la acción (ground individual, ground batch, etc.).
 */
type Props = {
  title?: string;
  onClose: () => void;
  onConfirm: (target: { projectId?: string; projectName?: string }) => void;
};

const FUZZY_THRESHOLD = 0.6;

export default function ProjectPicker({ title, onClose, onConfirm }: Props) {
  const { t } = useI18n();
  const resolvedTitle = title ?? t("project.searchOrCreate");
  const [projects, setProjects] = useState<Project[]>([]);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createName, setCreateName] = useState<string | null>(null);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    api.getProjects().then(setProjects).catch((err) => {
      console.error("[ProjectPicker]", err);
      setError(t("project.errorLoad"));
    });
  }, [t]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Cerrar con Escape.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const q = query.trim().toLowerCase();
  const fuse = new Fuse(projects, { keys: ["name"], threshold: FUZZY_THRESHOLD, ignoreLocation: true });
  const matches = q ? fuse.search(q) : projects.map((p) => ({ item: p, score: 0 }));
  const matched: Project[] = q ? matches.map((m) => m.item) : projects;

  // Lista ordenada: exact match arriba, luego fuzzy; "Create" siempre al final.
  // El nombre de "Create" usa el query original (sin lowercase) para que el
  // proyecto se cree con el case que el usuario escribió.
  type Item = { kind: "existing"; project: Project } | { kind: "create"; name: string };
  const items: Item[] = [
    ...(matched as Project[]).map((p) => ({ kind: "existing" as const, project: p })),
    ...(query.trim() ? [{ kind: "create" as const, name: query.trim() }] : []),
  ];

  const selectExisting = (p: Project) => {
    setSelectedId(p.id);
    setCreateName(null);
  };

  const resolveCreatePayload = (name: string) => {
    // Si coincide case-insensitive con un proyecto existente, usar el existente (R15).
    const existing = projects.find((p) => p.name.toLowerCase() === name.toLowerCase());
    return existing ? { projectId: existing.id } : { projectName: name };
  };

  const selectCreate = (name: string) => {
    const payload = resolveCreatePayload(name);
    if ("projectId" in payload) {
      const existing = projects.find((p) => p.id === payload.projectId);
      if (existing) selectExisting(existing);
    } else {
      setCreateName(name);
      setSelectedId(null);
    }
  };

  const confirm = () => {
    if (createName) {
      onConfirm({ projectName: createName });
    } else if (selectedId) {
      onConfirm({ projectId: selectedId });
    }
  };

  const selected = createName
    ? t("project.create").replace("{name}", createName)
    : projects.find((p) => p.id === selectedId)?.name;

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightIdx((i) => Math.min(i + 1, items.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const item = items[highlightIdx];
      if (!item) return;
      if (item.kind === "existing") {
        onConfirm({ projectId: item.project.id });
      } else {
        onConfirm(resolveCreatePayload(item.name));
      }
    }
  };

  return (
    <Dialog
      onClose={onClose}
      align="top"
      ariaLabel={resolvedTitle}
      className="w-[28rem] overflow-hidden"
    >
      {error && <AlertBanner className="px-4 pt-3">{error}</AlertBanner>}
      <input
        ref={inputRef}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setHighlightIdx(0);
          setSelectedId(null);
          setCreateName(null);
        }}
        onKeyDown={onKeyDown}
        placeholder={resolvedTitle}
        aria-label={t("project.searchPlaceholder")}
        className="w-full border-b border-subtle bg-transparent px-4 py-3 text-sm text-ink-primary placeholder:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
      />
      <ul className="max-h-64 overflow-y-auto py-1 text-sm" data-testid="project-picker-list">
        {items.length === 0 && (
          <li className="px-4 py-3 text-ink-muted">{t("common.noResults")}</li>
        )}
        {items.map((item, i) => {
          const isCreate = item.kind === "create";
          const label = isCreate ? t("project.create").replace("{name}", item.name) : item.project.name;
          const isSelected =
            isCreate ? createName === item.name : selectedId === item.project.id;
          const isExact = !isCreate && q === item.project.name.toLowerCase();
          return (
            <li key={isCreate ? `create-${item.name}` : item.project.id}>
              <button
                className={`flex w-full items-center gap-2 px-4 py-2 text-left text-ink-primary ${FOCUS_RING} ${
                  i === highlightIdx ? "bg-surface-hover" : ""
                } ${isSelected ? "font-semibold" : ""} ${isExact ? "font-semibold" : ""}`}
                onClick={() => (isCreate ? selectCreate(item.name) : selectExisting(item.project))}
              >
                {isSelected ? (
                  <Check className="h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" />
                ) : (
                  <Dot className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
                )}
                {label}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="flex items-center justify-between border-t border-subtle px-4 py-3">
        <span className="text-xs text-ink-muted">
          {selected ? t("project.selected").replace("{name}", selected) : t("project.selectPrompt")}
        </span>
        <div className="flex items-center gap-2">
          <Button variant="link" size="xs" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" size="sm" onClick={confirm} disabled={!selected}>
            {t("common.confirm")}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
