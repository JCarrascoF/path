"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, ChevronDown, ChevronRight } from "lucide-react";
import { api, type DocTask } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { FOCUS_RING } from "@/components/ui/Button";
import { AlertBanner } from "@/components/ui/EmptyState";

const PRIORITY_COLORS: Record<string, string> = {
  low: "bg-emerald-500",
  medium: "bg-amber-500",
  high: "bg-red-500",
};

function isOverdue(iso: string): boolean {
  const due = new Date(iso);
  const today = new Date();
  const dueDay = Date.UTC(due.getUTCFullYear(), due.getUTCMonth(), due.getUTCDate());
  const todayDay = Date.UTC(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  );
  return dueDay < todayDay;
}

/**
 * Lista derivada de tareas del documento (docs/ground/spec/doc-tasks.md §1).
 * Colapsable con contador en cabecera y estado inicial colapsado si está vacía (R13).
 */
export default function DocTasks({
  docId,
  contentMdx,
  refreshKey,
  onCreateTask,
  onInsertTask,
}: {
  docId: string;
  contentMdx: string;
  refreshKey: number;
  onCreateTask: (selectedText: string) => void;
  onInsertTask: (selectedText: string) => void;
}) {
  const { locale, t } = useI18n();
  const [tasks, setTasks] = useState<DocTask[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setTasks(null);
    setError(null);
    api
      .getDocTasks(docId)
      .then((list) => {
        if (cancelled) return;
        setTasks(list);
        setExpanded(list.length > 0);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : t("ground.errorLoadTasks"));
      });
    return () => {
      cancelled = true;
    };
  }, [docId, refreshKey, t]);

  const countLabel = tasks !== null ? ` (${tasks.length})` : "";

  return (
    <section
      aria-label={t("ground.tasks")}
      className="shrink-0 border-t border-subtle px-4 py-2"
    >
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
          className={`inline-flex items-center gap-1 rounded px-1 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-ink-muted hover:text-ink-primary ${FOCUS_RING}`}
        >
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>
            {t("ground.tasks")}
            {countLabel}
          </span>
        </button>
        <button
          type="button"
          // `preventDefault` conserva el foco y la selección del editor (R8).
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onCreateTask(window.getSelection()?.toString() ?? "")}
          className={`rounded px-1 text-xs text-ink-muted hover:text-ink-primary ${FOCUS_RING}`}
        >
          {t("ground.createTask")}
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onInsertTask(window.getSelection()?.toString() ?? "")}
          className={`rounded px-1 text-xs text-ink-muted hover:text-ink-primary ${FOCUS_RING}`}
        >
          {t("ground.insertTask")}
        </button>
      </div>

      {expanded && (
        <div className="mt-1.5">
          {error && <AlertBanner>{error}</AlertBanner>}

          {!error && tasks === null && (
            <p className="text-xs text-ink-muted">{t("ground.loadingTasks")}</p>
          )}

          {tasks !== null && tasks.length === 0 && (
            <p className="text-xs text-ink-muted">{t("ground.noTasks")}</p>
          )}

          {tasks !== null && tasks.length > 0 && (
            <ul aria-label={t("ground.tasks")} className="max-h-40 space-y-1 overflow-y-auto">
              {tasks.map((task) => {
                const cited = contentMdx.includes(`cardId="${task.id}"`);
                const overdue = task.dueDate ? isOverdue(task.dueDate) : false;
                return (
                  <li
                    key={task.id}
                    data-archived={task.archived ? "true" : undefined}
                    className={`flex items-center gap-2 text-sm ${
                      task.archived ? "opacity-60" : ""
                    }`}
                  >
                    {task.column.isDone && (
                      <CheckCircle2
                        className="h-3.5 w-3.5 shrink-0 text-emerald-500"
                        aria-label={t("ground.completed")}
                      />
                    )}
                    {task.priority && PRIORITY_COLORS[task.priority] && (
                      <span
                        title={task.priority}
                        className={`inline-block h-2 w-2 shrink-0 rounded-full ${PRIORITY_COLORS[task.priority]}`}
                      />
                    )}
                    <a
                      href={`/summit/card/${task.id}`}
                      className={`flex-1 truncate rounded text-ink-primary hover:underline ${FOCUS_RING}`}
                    >
                      {task.title || (
                        <span className="text-ink-muted">{t("cmd.untitled")}</span>
                      )}
                    </a>
                    {task.dueDate && (
                      <span
                        className={`text-[11px] ${
                          overdue ? "font-medium text-danger" : "text-ink-muted"
                        }`}
                      >
                        {new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-ES", {
                          day: "2-digit",
                          month: "2-digit",
                          timeZone: "UTC",
                        }).format(new Date(task.dueDate))}
                      </span>
                    )}
                    <span className="text-xs text-ink-muted">{task.column.name}</span>
                    {cited && (
                      <span className="text-[11px] uppercase tracking-wide text-ink-muted">
                        {t("ground.inText")}
                      </span>
                    )}
                    {task.archived && (
                      <span className="text-[11px] uppercase tracking-wide text-ink-muted">
                        {t("ground.archived")}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
