"use client";

import { useMemo, useState } from "react";
import { api, type Haze } from "@/lib/api";
import ProjectPicker from "../ProjectPicker";
import { Button, FOCUS_RING } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { AlertBanner } from "@/components/ui/EmptyState";
import { useI18n } from "@/lib/i18n";

/**
 * BatchBar — barra bajo la topbar al seleccionar hazes (overview.md §3, R8–R9).
 * Muestra tags OR (R23), botón Merge (deshabilitado si < 2, R24/R26),
 * botón Ground (abre ProjectPicker; D5: tras el ground batch la UI
 * permanece en Overview y la selección se limpia).
 */
type Props = {
  selectedHazes: Haze[];
  orTags: string[];
  onClearSelection: () => void;
  onOpenTagPicker: () => void;
};

export default function BatchBar({ selectedHazes, orTags, onClearSelection, onOpenTagPicker }: Props) {
  const [projectOpen, setProjectOpen] = useState(false);
  const [merging, setMerging] = useState(false);
  const [grounding, setGrounding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { t } = useI18n();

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
