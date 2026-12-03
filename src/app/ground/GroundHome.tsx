"use client";

import { useEffect, useState } from "react";
import { FileText, Folder, Plus } from "lucide-react";
import { api, type GroundHomeData, type GroundHomeProject } from "@/lib/api";
import { useI18n, type Locale } from "@/lib/i18n";
import { Button, FOCUS_RING } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Dialog } from "@/components/ui/Dialog";

function formatRelativeDate(iso: string, locale: Locale): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const diffSec = Math.round(diffMs / 1000);
  const rtf = new Intl.RelativeTimeFormat(locale === "en" ? "en" : "es", {
    numeric: "auto",
  });
  if (Math.abs(diffSec) < 60) return rtf.format(-diffSec, "second");
  const diffMin = Math.round(diffSec / 60);
  if (Math.abs(diffMin) < 60) return rtf.format(-diffMin, "minute");
  const diffHr = Math.round(diffMin / 60);
  if (Math.abs(diffHr) < 24) return rtf.format(-diffHr, "hour");
  const diffDay = Math.round(diffHr / 24);
  if (Math.abs(diffDay) < 30) return rtf.format(-diffDay, "day");
  return new Date(iso).toLocaleDateString(locale === "en" ? "en-US" : "es-ES");
}

type Props = {
  refreshKey: number;
  onOpenDoc: (docId: string, projectId: string) => void;
  onOpenProject: (project: GroundHomeProject) => void;
  onCreateProject: () => void;
  onCreateDocInProject: (projectId: string) => void;
};

export default function GroundHome({
  refreshKey,
  onOpenDoc,
  onOpenProject,
  onCreateProject,
  onCreateDocInProject,
}: Props) {
  const { locale, t } = useI18n();
  const [data, setData] = useState<GroundHomeData | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .getGroundHome()
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        console.error("[GroundHome]", err);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  if (!data) {
    return (
      <div data-testid="ground-home" className="flex-1 overflow-y-auto p-6 md:p-10">
        <div className="mx-auto max-w-5xl animate-pulse space-y-6">
          <div className="h-7 w-48 rounded-md bg-surface-subtle" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="h-28 rounded-xl bg-surface" />
            <div className="h-28 rounded-xl bg-surface" />
            <div className="h-28 rounded-xl bg-surface" />
          </div>
        </div>
      </div>
    );
  }

  if (data.projects.length === 0) {
    return (
      <div
        data-testid="ground-home"
        className="content-enter flex flex-1 items-center justify-center p-6 md:p-10"
      >
        <div className="max-w-md rounded-2xl border border-subtle bg-surface p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-accent-soft text-accent-ink">
            <Folder className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-semibold text-ink-primary">
            {t("ground.homeEmptyTitle")}
          </h1>
          <p className="mt-1.5 text-sm text-ink-secondary">
            {t("ground.homeEmptyBody")}
          </p>
          <Button
            variant="primary"
            size="sm"
            className="mt-5"
            onClick={onCreateProject}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{t("ground.homeCreateFirstProject")}</span>
          </Button>
        </div>
      </div>
    );
  }

  const handleQuickNewDoc = () => {
    if (data.projects.length === 1) {
      onCreateDocInProject(data.projects[0].id);
      return;
    }
    setPickerOpen(true);
  };

  return (
    <div data-testid="ground-home" className="flex-1 overflow-y-auto p-6 md:p-10">
      <div className="content-enter mx-auto max-w-5xl space-y-10">
        {/* Header row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-semibold tracking-tight text-ink-primary">
            {t("ground.homeTitle")}
          </h1>
          <Button variant="primary" size="sm" onClick={handleQuickNewDoc}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{t("ground.newDoc")}</span>
          </Button>
        </div>

        {/* Continue where you left off */}
        <section aria-labelledby="ground-home-recent-heading">
          <h2
            id="ground-home-recent-heading"
            className="mb-3 text-xs font-semibold uppercase tracking-wider text-ink-muted"
          >
            {t("ground.homeContinue")}
          </h2>
          {data.recentDocs.length === 0 ? (
            <p className="rounded-xl border border-subtle bg-surface px-4 py-6 text-sm text-ink-muted">
              {t("ground.homeNoDocsYet")}
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {data.recentDocs.map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  data-testid="ground-home-recent-card"
                  onClick={() => onOpenDoc(doc.id, doc.projectId)}
                  className={`group flex flex-col justify-between rounded-xl border border-subtle bg-surface p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-default hover:shadow-md ${FOCUS_RING}`}
                >
                  <div>
                    <div className="flex items-start gap-2">
                      <FileText
                        className="mt-0.5 h-4 w-4 shrink-0 text-accent-ink"
                        aria-hidden="true"
                      />
                      <span className="line-clamp-2 text-sm font-semibold text-ink-primary">
                        {doc.title || t("ground.untitled")}
                      </span>
                    </div>
                    {doc.excerpt && (
                      <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-ink-secondary">
                        {doc.excerpt}
                      </p>
                    )}
                  </div>
                  <div className="mt-4 flex items-center justify-between gap-2">
                    <Badge variant="accent" className="max-w-[60%] truncate">
                      {doc.projectName}
                    </Badge>
                    <time
                      className="shrink-0 text-[11px] text-ink-muted"
                      dateTime={doc.updatedAt}
                      title={new Date(doc.updatedAt).toLocaleString(
                        locale === "en" ? "en-US" : "es-ES"
                      )}
                    >
                      {formatRelativeDate(doc.updatedAt, locale)}
                    </time>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Projects shelf */}
        <section aria-labelledby="ground-home-projects-heading">
          <h2
            id="ground-home-projects-heading"
            className="mb-3 text-xs font-semibold uppercase tracking-wider text-ink-muted"
          >
            {t("ground.homeProjects")}
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.projects.map((proj) => (
              <button
                key={proj.id}
                type="button"
                data-testid="ground-home-project-card"
                onClick={() => onOpenProject(proj)}
                className={`group flex items-center justify-between gap-3 rounded-xl border border-subtle bg-surface p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-default hover:shadow-md ${FOCUS_RING}`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent-ink">
                    <Folder className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink-primary">
                      {proj.name}
                    </p>
                    <p className="text-xs text-ink-muted">
                      {t("ground.homeDocsCount").replace("{count}", String(proj.docCount))}
                    </p>
                  </div>
                </div>
                <time
                  className="shrink-0 text-[11px] text-ink-muted"
                  dateTime={proj.lastActivityAt}
                  title={new Date(proj.lastActivityAt).toLocaleString(
                    locale === "en" ? "en-US" : "es-ES"
                  )}
                >
                  {formatRelativeDate(proj.lastActivityAt, locale)}
                </time>
              </button>
            ))}

            <button
              type="button"
              onClick={onCreateProject}
              className={`flex items-center justify-center gap-2 rounded-xl border border-dashed border-default bg-surface/50 p-4 text-sm font-medium text-ink-secondary transition-colors hover:border-accent hover:bg-surface hover:text-ink-primary ${FOCUS_RING}`}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{t("ground.newProject")}</span>
            </button>
          </div>
        </section>
      </div>

      {pickerOpen && (
        <Dialog
          onClose={() => setPickerOpen(false)}
          ariaLabel={t("ground.homeSelectProject")}
        >
          <h2 className="mb-3 text-base font-semibold text-ink-primary">
            {t("ground.homeSelectProject")}
          </h2>
          <div className="max-h-64 space-y-1 overflow-y-auto">
            {data.projects.map((proj) => (
              <button
                key={proj.id}
                type="button"
                onClick={() => {
                  setPickerOpen(false);
                  onCreateDocInProject(proj.id);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm text-ink-primary hover:bg-surface-hover ${FOCUS_RING}`}
              >
                <span className="truncate font-medium">{proj.name}</span>
                <span className="text-xs text-ink-muted">
                  {t("ground.homeDocsCount").replace("{count}", String(proj.docCount))}
                </span>
              </button>
            ))}
          </div>
        </Dialog>
      )}
    </div>
  );
}
