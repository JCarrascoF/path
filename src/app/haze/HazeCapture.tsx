"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Sparkles } from "lucide-react";
import { api, type Haze } from "@/lib/api";
import { useAutoTagConfigured, waitForAutoTagIdle } from "@/lib/useAutoTagConfigured";
import AppSwitcher from "@/components/AppSwitcher";
import { CommandPaletteButton } from "@/components/CommandPalette";
import HazeEditor from "./HazeEditor";
import TagPicker from "@/components/TagPicker";
import ProjectPicker from "./ProjectPicker";
import FullscreenButton from "./FullscreenButton";
import NewHazeButton from "./NewHazeButton";
import AttachmentTray from "@/components/AttachmentTray";
import {
  getCachedHaze,
  TARGET_DESK_KEY,
  TARGET_DESK_OVERFLOW_KEY,
  useHazesCount,
} from "./overview/OverviewView";

async function resolveCaptureDeskId(): Promise<string | undefined> {
  try {
    const overflow = sessionStorage.getItem(TARGET_DESK_OVERFLOW_KEY) === "1";
    if (overflow) {
      sessionStorage.setItem(TARGET_DESK_OVERFLOW_KEY, "0");
      const created = await api.createHazeDesk();
      sessionStorage.setItem(TARGET_DESK_KEY, created.id);
      return created.id;
    }
    const targetId = sessionStorage.getItem(TARGET_DESK_KEY);
    return targetId || undefined;
  } catch {
    return undefined;
  }
}
import { useI18n } from "@/lib/i18n";
import { useImagePaste } from "@/lib/useImagePaste";
import { Button, FOCUS_RING } from "@/components/ui/Button";
import { AlertBanner } from "@/components/ui/EmptyState";

/**
 * Haze Capture — vista de captura (capture.md §1–§4).
 * Layout: card centrada con editor + footer (tags a la izquierda, "Add to Ground project" a la derecha).
 * Fullscreen: botón arriba a la derecha, efímero de sesión.
 * Botón "Save" en el footer persiste el contenido del editor (R3, X2).
 * `Enter` en el editor inserta salto de línea. `Cmd/Ctrl+Enter` y `Esc`
 * hacen flush si hay contenido no guardado y navegan a `/haze` (Overview).
 *
 * `openHazeId` llega como prop desde `capture/page.tsx` (R29): la página lo
 * extrae vía `useSearchParam("haze")` dentro del componente `<SearchParams>`
 * (boundary `<Suspense>` exigido por Next 15) y lo pasa aquí sin que este
 * componente dependa de hooks de `next/navigation`.
 */
export default function HazeCapture({ openHazeId }: { openHazeId: string | null }) {
  const initialCached = openHazeId ? getCachedHaze(openHazeId) : null;
  const [haze, setHaze] = useState<Haze | null>(initialCached);
  const [tagsOpen, setTagsOpen] = useState(false);
  const [projectOpen, setProjectOpen] = useState(false);
  const [retagging, setRetagging] = useState(false);
  const autoTagConfigured = useAutoTagConfigured();
  const [fullscreen, setFullscreen] = useState(false);
  const router = useRouter();
  const { t } = useI18n();
  const hazesCount = useHazesCount();

  // R29: abrir un haze desde Overview (?haze=id) o desde un link directo.
  useEffect(() => {
    if (!openHazeId) return;
    api.getHaze(openHazeId).then(setHaze).catch(() => setHaze(null));
  }, [openHazeId]);

  // capture.md §6, R25: el counter de remount se gestiona aquí en la
  // página, pero se usa openHazeId (no haze?.id) para distinguir la
  // transición existente → nuevo de nuevo → nuevo (no cambia el key en ese
  // caso). openHazeId cambia de inmediato con router.push; haze?.id solo
  // cambia cuando el fetch del haze llega (y para haze nuevo nunca llega).
  const hazeIdRef = useRef<string | null>(openHazeId);
  const newCounterRef = useRef(0);
  useEffect(() => {
    if (openHazeId === null && hazeIdRef.current !== null) {
      newCounterRef.current += 1;
    }
    hazeIdRef.current = openHazeId;
  }, [openHazeId]);
  const editorKey = openHazeId ?? `new-${newCounterRef.current}`;

  const [editorValue, setEditorValue] = useState(initialCached?.contentMdx ?? "");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [attachmentsNonce, setAttachmentsNonce] = useState(0);
  const [attachmentsCount, setAttachmentsCount] = useState(initialCached?.attachmentsCount ?? 0);
  const editorValueRef = useRef(initialCached?.contentMdx ?? "");
  const dirtyRef = useRef(false);
  const hazeRef = useRef(haze);
  hazeRef.current = haze;

  const ensureHazeId = useCallback(async (): Promise<string | null> => {
    if (hazeRef.current) return hazeRef.current.id;
    const deskId = await resolveCaptureDeskId();
    const created = await api.createHaze({ contentMdx: editorValueRef.current, deskId });
    hazeRef.current = created;
    setHaze(created);
    return created.id;
  }, []);

  // Save = persistir el valor actual del editor. Si el haze no existe,
  // se crea con el contenido (R3); si existe, se actualiza solo si hay cambio.
  const saveNow = useCallback(async (): Promise<boolean> => {
    const next = editorValueRef.current;
    const h = hazeRef.current;
    setError(null);
    try {
      if (h) {
        if (next === h.contentMdx) return true;
        setSaveState("saving");
        const updated = await api.updateHaze(h.id, { contentMdx: next });
        setHaze(updated);
        dirtyRef.current = false;
        setSaveState("saved");
      } else if (next.length > 0) {
        setSaveState("saving");
        const deskId = await resolveCaptureDeskId();
        const created = await api.createHaze({ contentMdx: next, deskId });
        setHaze(created);
        dirtyRef.current = false;
        setSaveState("saved");
      }
      return true;
    } catch (e) {
      console.error("[HazeCapture]", e);
      setSaveState("error");
      setError(t("haze.errorSave"));
      return false;
    }
  }, [t]);

  const saveNowRef = useRef(saveNow);
  saveNowRef.current = saveNow;
  const onEditorSaved = useCallback((updated: Haze | null) => {
    setHaze(updated);
    setSaveState("saved");
    setError(null);
  }, []);

  const overlayRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const closingRef = useRef(false);
  const exitTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
    };
  }, []);

  const animateExitAndNavigate = useCallback(
    (kind: "save" | "ground") => {
      if (closingRef.current) return;
      closingRef.current = true;

      if (
        typeof window === "undefined" ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        router.push("/haze");
        return;
      }

      const overlay = overlayRef.current;
      const card = cardRef.current;
      const easing = "var(--motion-ease-out)";
      const durationCss =
        kind === "ground"
          ? "var(--motion-duration-normal)"
          : "var(--motion-duration-fast)";
      const durationMs = kind === "ground" ? 280 : 180;

      if (overlay) {
        overlay.style.transition = `opacity ${durationCss} ease-out`;
        overlay.style.opacity = "0";
      }

      if (card) {
        let toTransform =
          kind === "ground"
            ? "translateY(-18px) scale(0.94)"
            : "translateY(10px) scale(0.96)";

        if (kind === "save" && openHazeId) {
          const sourceEl = document.querySelector(
            `[data-haze-id="${CSS.escape(openHazeId)}"]`
          );
          if (sourceEl) {
            const target = sourceEl.getBoundingClientRect();
            const current = card.getBoundingClientRect();
            if (current.width > 0 && current.height > 0) {
              const dx =
                target.left + target.width / 2 - (current.left + current.width / 2);
              const dy =
                target.top + target.height / 2 - (current.top + current.height / 2);
              const sx = Math.max(0.25, target.width / current.width);
              const sy = Math.max(0.18, target.height / current.height);
              toTransform = `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`;
            }
          }
        }

        card.style.willChange = "transform, opacity";
        card.style.transition = `transform ${durationCss} ${easing}, opacity var(--motion-duration-fast) ease-out`;
        card.style.transform = toTransform;
        card.style.opacity = "0";
      }

      exitTimerRef.current = window.setTimeout(() => {
        router.push("/haze");
      }, durationMs);
    },
    [openHazeId, router]
  );

  const afterGround = useCallback(() => {
    setTagsOpen(false);
    setProjectOpen(false);
    setFullscreen(false);
    animateExitAndNavigate("ground");
  }, [animateExitAndNavigate]);

  const goOverview = useCallback(async () => {
    if (closingRef.current) return;
    if (dirtyRef.current) {
      // R17 (mobile-usability.md): si el flush falla, no se navega — el
      // usuario se queda en captura con el error visible para reintentar.
      const saved = await saveNowRef.current();
      if (!saved) return;
    }
    animateExitAndNavigate("save");
  }, [animateExitAndNavigate]);

  // capture.md §5–§6, R21, R26: Esc o Cmd/Ctrl+Enter en Capture (incluso con
  // foco en el editor, salvo con picker abierto) hace flush si hay cambios sin
  // guardar y vuelve a Overview. Fase capture en window + stopImmediatePropagation
  // para evitar que Lexical/MDXEditor inserte un salto de línea antes de navegar.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const isEsc = e.key === "Escape";
      const isCmdEnter =
        e.key === "Enter" && (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey;
      if (!isEsc && !isCmdEnter) return;
      if (projectOpen || tagsOpen) return; // los pickers manejan su propio teclado
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      void goOverview();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [projectOpen, tagsOpen, goOverview]);

  const handleCardPaste = useImagePaste({
    entityType: "haze",
    entityId: haze?.id ?? null,
    ensureEntityId: ensureHazeId,
    onUploaded: () => setAttachmentsNonce((n) => n + 1),
    onError: (err) => {
      console.error("[HazeCapture]", err);
      setError(t("haze.errorSave"));
    },
  });

  useLayoutEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const overlay = overlayRef.current;
    const card = cardRef.current;
    const easing = "cubic-bezier(0.22, 1, 0.36, 1)";
    let raf1 = 0;
    let raf2 = 0;

    if (overlay) {
      overlay.style.transition = "none";
      overlay.style.opacity = "0";
      void overlay.getBoundingClientRect();
      raf1 = requestAnimationFrame(() => {
        overlay.style.transition = `opacity 240ms ${easing}`;
        overlay.style.opacity = "1";
      });
    }

    if (!card) {
      return () => cancelAnimationFrame(raf1);
    }

    const sourceEl = openHazeId
      ? document.querySelector(`[data-haze-id="${CSS.escape(openHazeId)}"]`)
      : null;

    let fromTransform = "translateY(14px) scale(0.95)";
    let fromOpacity = "0";

    if (sourceEl) {
      const from = sourceEl.getBoundingClientRect();
      const to = card.getBoundingClientRect();
      if (to.width > 0 && to.height > 0) {
        const dx = from.left + from.width / 2 - (to.left + to.width / 2);
        const dy = from.top + from.height / 2 - (to.top + to.height / 2);
        const sx = Math.max(0.25, from.width / to.width);
        const sy = Math.max(0.18, from.height / to.height);
        fromTransform = `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`;
        fromOpacity = "0.25";
      }
    }

    card.style.transition = "none";
    card.style.transform = fromTransform;
    card.style.opacity = fromOpacity;
    card.style.willChange = "transform, opacity";
    void card.getBoundingClientRect();

    const cleanup = () => {
      card.style.transition = "";
      card.style.transform = "";
      card.style.opacity = "";
      card.style.willChange = "";
    };
    const timer = window.setTimeout(cleanup, 400);

    raf2 = requestAnimationFrame(() => {
      card.style.transition = `transform 340ms ${easing}, opacity 280ms ease-out`;
      card.style.transform = "translate(0px, 0px) scale(1, 1)";
      card.style.opacity = "1";
    });

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      clearTimeout(timer);
      cleanup();
    };
  }, [openHazeId]);

  return (
    <main
      data-testid="haze-capture-viewport"
      className="pointer-events-auto relative z-10 flex h-dvh flex-col overflow-hidden bg-transparent"
    >
      <div
        ref={overlayRef}
        data-testid="haze-capture-overlay"
        aria-hidden="true"
        onClick={() => {
          if (!projectOpen && !tagsOpen) void goOverview();
        }}
        className="pointer-events-auto absolute inset-0 z-20 bg-black/45 backdrop-blur-sm dark:bg-black/55"
      />

      {/* capture.md §6, R22, I5: el overlay bloquea solo la vista Overview
          (picker de captura y chrome del header quedan por encima). */}
      <header
        className="topbar-safe fixed inset-x-0 top-0 z-40 flex items-center justify-between gap-2 border-b border-subtle bg-topbar px-3 md:px-4"
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void goOverview()}
            aria-label={t("haze.backToOverview")}
            data-testid="haze-capture-back"
            className={"md:hidden inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary " + FOCUS_RING}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <AppSwitcher current={{ label: "Haze", path: "/haze" }} />
        </div>
        <div className="flex items-center gap-1.5 md:gap-2">
          <span
            aria-live="polite"
            className={`text-xs ${
              saveState === "error"
                ? "text-danger"
                : saveState === "saving"
                  ? "text-warning"
                  : "text-ink-muted"
            }`}
          >
            {saveState === "saving"
              ? t("haze.saving")
              : saveState === "saved"
                ? t("haze.saved")
                : saveState === "error"
                  ? t("haze.error")
                  : ""}
          </span>
          <CommandPaletteButton />
          <button
            type="button"
            onClick={() => void goOverview()}
            className={`rounded-md px-2 py-1 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary ${FOCUS_RING}`}
          >
            {t("haze.overview")} ({hazesCount})
          </button>
          <span className="hidden md:inline-flex">
            <NewHazeButton disabled />
          </span>
          <FullscreenButton fullscreen={fullscreen} onToggle={() => setFullscreen((v) => !v)} />
        </div>
      </header>
      <div className="topbar-safe shrink-0" aria-hidden="true" />

      <section
        onClick={(e) => {
          if (e.target === e.currentTarget && !projectOpen && !tagsOpen) {
            void goOverview();
          }
        }}
        className={`relative z-30 flex flex-1 items-start justify-center overflow-hidden p-3 md:items-center md:p-6 ${fullscreen ? "bg-surface-subtle" : ""}`}
      >
        <div
          ref={cardRef}
          data-testid="haze-capture-card"
          onPaste={handleCardPaste}
          className={`relative z-30 flex flex-col overflow-hidden rounded-xl border border-subtle bg-surface shadow-xl ${
            fullscreen
              ? "h-full w-full"
              : "max-h-full h-[min(65dvh,560px)] w-full md:h-[min(70vh,600px)] md:w-[min(90vw,600px)]"
          }`}
        >
          <div
            className="flex-1 overflow-hidden p-4 cursor-text"
            onClick={(e) => {
              const target = e.target as HTMLElement | null;
              if (target?.closest("[contenteditable='true']")) return;
              const editable = e.currentTarget.querySelector<HTMLElement>(
                "[contenteditable='true']"
              );
              editable?.focus();
            }}
          >
            <HazeEditor
              key={editorKey}
              haze={haze}
              onSaved={onEditorSaved}
              onUploadImage={async (file) => {
                const id = await ensureHazeId();
                if (!id) throw new Error("Failed to create haze");
                const att = await api.uploadAttachment("haze", id, file);
                setAttachmentsNonce((n) => n + 1);
                return att.url;
              }}
              onValueChange={(v) => {
                setEditorValue(v);
                editorValueRef.current = v;
                if (v !== haze?.contentMdx) {
                  dirtyRef.current = true;
                  setSaveState("idle");
                }
              }}
            />
          </div>

          <div className="px-4 pb-2">
            <AttachmentTray
              entityType="haze"
              entityId={haze?.id ?? null}
              ensureEntityId={ensureHazeId}
              refreshKey={attachmentsNonce}
              compact
              onCountChange={setAttachmentsCount}
            />
          </div>

          {error && <AlertBanner className="px-4 pb-2">{error}</AlertBanner>}

          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-subtle bg-surface-subtle/50 px-3 py-2.5 md:px-4">
            <div className="flex items-center gap-2">
              <TagPicker
                selected={haze?.tags ?? []}
                disabled={!haze}
                allowColor
                onTagUpdated={(updated) => {
                  setHaze((prev) =>
                    prev
                      ? {
                          ...prev,
                          tags: prev.tags.map((tg) =>
                            tg.id === updated.id
                              ? { ...tg, color: updated.color ?? null }
                              : tg
                          ),
                        }
                      : prev
                  );
                }}
                onChange={(tagIds) => {
                  if (!haze) return;
                  setError(null);
                  api.updateHaze(haze.id, { tagIds }).then(setHaze).catch((err) => {
                    console.error("[HazeCapture]", err);
                    setError(t("haze.errorTags"));
                  });
                }}
                open={tagsOpen}
                setOpen={setTagsOpen}
              />
              {autoTagConfigured && haze && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  data-testid="capture-retag-btn"
                  aria-label={t("haze.retag")}
                  title={t("haze.retag")}
                  disabled={retagging}
                  onClick={async () => {
                    if (!haze || retagging) return;
                    setRetagging(true);
                    setError(null);
                    try {
                      await api.retagHaze(haze.id);
                      await waitForAutoTagIdle();
                      const refreshed = await api.getHaze(haze.id);
                      setHaze(refreshed);
                    } catch (err) {
                      console.error("[HazeCapture]", err);
                    } finally {
                      setRetagging(false);
                    }
                  }}
                >
                  {retagging ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span className="hidden sm:inline">{t("haze.retag")}</span>
                </Button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void goOverview()}
                disabled={haze === null && editorValue.trim().length === 0}
              >
                {t("haze.save")}
              </Button>
              <Button
                data-app="ground"
                variant="primary"
                size="sm"
                onClick={() => setProjectOpen(true)}
                disabled={(haze?.contentMdx ?? "").length === 0 && attachmentsCount === 0}
              >
                {t("haze.addToGround")}
              </Button>
            </div>
          </footer>
        </div>
      </section>

      {projectOpen && haze && (haze.contentMdx.length > 0 || attachmentsCount > 0) && (
        <ProjectPicker
          onClose={() => setProjectOpen(false)}
          onConfirm={async (target) => {
            setProjectOpen(false);
            setError(null);
            try {
              await api.groundHaze(haze.id, target);
              afterGround();
            } catch (e) {
              console.error("[HazeCapture]", e);
              setError(t("haze.errorGroundOne"));
            }
          }}
        />
      )}
    </main>
  );
}
