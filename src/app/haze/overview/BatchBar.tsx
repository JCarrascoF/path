"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { api, type Haze, type HazeDesk } from "@/lib/api";
import ProjectPicker from "../ProjectPicker";
import { Button, FOCUS_RING } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Popover } from "@/components/ui/Popover";
import { AlertBanner } from "@/components/ui/EmptyState";
import { useI18n } from "@/lib/i18n";

/**
 * BatchBar — barra bajo la topbar al seleccionar hazes (overview.md §3, R8–R9).
 * Muestra tags OR (R23), indicador de selección en otros escritorios (desks.md R8),
 * botón "Mover a escritorio…" (desks.md R4), botón Merge (deshabilitado si < 2),
 * botón Ground (abre ProjectPicker; tras el ground batch la UI
 * permanece en Overview y la selección se limpia).
 */
type Props = {
  selectedHazes: Haze[];
  orTags: string[];
  desks?: HazeDesk[];
  visibleHazeIds?: Set<string>;
  onClearSelection: () => void;
  onOpenTagPicker: () => void;
  onMoveToDesk?: (targetDeskId: string) => Promise<void>;
  onAfterMutate?: () => Promise<void>;
};

export default function BatchBar({
  selectedHazes,
  orTags,
  desks = [],
  visibleHazeIds,
  onClearSelection,
  onOpenTagPicker,
  onMoveToDesk,
  onAfterMutate,
}: Props) {
  const [projectOpen, setProjectOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [moving, setMoving] = useState(false);
  const [merging, setMerging] = useState(false);
  const [grounding, setGrounding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const moveWrapRef = useRef<HTMLDivElement | null>(null);
  const { t } = useI18n();

  useEffect(() => {
    if (!moveOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (moveWrapRef.current && !moveWrapRef.current.contains(e.target as Node)) {
        setMoveOpen(false);
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [moveOpen]);

  const otherDesksCount = useMemo(() => {
    if (!visibleHazeIds) return 0;
    return selectedHazes.filter((h) => !visibleHazeIds.has(h.id)).length;
  }, [selectedHazes, visibleHazeIds]);

  const hazeIds = selectedHazes.map((h) => h.id);
  const canMerge = selectedHazes.length >= 2;

  const orTagNames = useMemo(() => {
    const map = new Map<string, string>();
    selectedHazes.forEach((h) => h.tags.forEach((t) => map.set(t.id, t.name)));
    return map;
  }, [selectedHazes]);

  const doMerge = async () => {
    setMerging(true);
    setError(null);
    try {
      await api.mergeHazes(hazeIds);
      onClearSelection();
      await onAfterMutate?.();
    } catch (e) {
      console.error("[BatchBar]", e);
      setError(t("haze.errorMerge"));
    } finally {
      setMerging(false);
    }
  };

  const doGround = async (target: { projectId?: string; projectName?: string }) => {
    setProjectOpen(false);
    setGrounding(true);
    setError(null);
    try {
      await api.groundHazes(hazeIds, target);
      onClearSelection();
      await onAfterMutate?.();
    } catch (e) {
      console.error(e);
      setError(t("haze.errorGround"));
    } finally {
      setGrounding(false);
    }
  };

  return (
    <div className="border-b border-subtle bg-surface-subtle px-3 py-2 md:px-4">
      <div className="flex flex-wrap items-center justify-between gap-2 md:gap-3">
        <div className="flex flex-wrap items-center gap-2 md:gap-3">
          <span className="text-xs font-medium text-ink-secondary">
            {selectedHazes.length} {t("haze.selected")}
            {otherDesksCount > 0 && (
              <span
                data-testid="batch-other-desks-count"
                className="ml-1.5 text-[11px] font-normal text-ink-muted"
              >
                ({t("haze.desks.selectedOther").replace("{count}", String(otherDesksCount))})
              </span>
            )}
          </span>
          <div className="flex flex-wrap items-center gap-1">
            {orTags.slice(0, 5).map((id) => (
              <Badge key={id}>{orTagNames.get(id) ?? id}</Badge>
            ))}
            {orTags.length > 5 && <span className="text-[11px] text-ink-muted">+{orTags.length - 5}</span>}
            <button
              className={`rounded-full border border-default px-2 py-0.5 text-[11px] text-ink-secondary hover:bg-surface-hover ${FOCUS_RING}`}
              onClick={onOpenTagPicker}
            >
              {t("haze.tags")}
            </button>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="link" size="xs" onClick={onClearSelection}>
            {t("haze.clearSelection")}
          </Button>
          {onMoveToDesk && desks.length > 0 && (
            <div ref={moveWrapRef} className="relative">
              <Button
                variant="secondary"
                size="sm"
                data-testid="batch-move-desk-btn"
                disabled={moving}
                onClick={() => setMoveOpen((o) => !o)}
              >
                {t("haze.desks.moveTo")}
              </Button>
              {moveOpen && (
                <Popover className="right-0 top-8 z-30 min-w-[160px] p-1">
                  {desks.map((d, idx) => (
                    <button
                      key={d.id}
                      type="button"
                      data-testid="batch-move-desk-option"
                      data-desk-id={d.id}
                      onClick={async () => {
                        setMoveOpen(false);
                        setMoving(true);
                        try {
                          await onMoveToDesk(d.id);
                        } finally {
                          setMoving(false);
                        }
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded px-2.5 py-1.5 text-left text-xs text-ink-primary hover:bg-surface-hover"
                    >
                      <span className="truncate">{d.name ?? String(idx + 1)}</span>
                      <span className="text-[10px] tabular-nums text-ink-muted">{d.hazeCount}</span>
                    </button>
                  ))}
                </Popover>
              )}
            </div>
          )}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void doMerge()}
            disabled={!canMerge || merging}
          >
            {merging ? t("haze.merging") : t("haze.merge")}
          </Button>
          <Button
            data-app="ground"
            variant="primary"
            size="sm"
            onClick={() => setProjectOpen(true)}
            disabled={selectedHazes.length === 0 || grounding}
          >
            {grounding ? t("haze.grounding") : t("haze.ground")}
          </Button>
        </div>
      </div>

      {error && <AlertBanner className="mt-1">{error}</AlertBanner>}

      {projectOpen && (
        <ProjectPicker
          title={t("project.groundTitle")}
          onClose={() => setProjectOpen(false)}
          onConfirm={(target) => void doGround(target)}
        />
      )}
    </div>
  );
}
