"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api, type Haze } from "@/lib/api";
import AppSwitcher from "@/components/AppSwitcher";
import HazeEditor from "./HazeEditor";
import TagPicker from "./TagPicker";
import ProjectPicker from "./ProjectPicker";
import FullscreenButton from "./FullscreenButton";
import NewHazeButton from "./NewHazeButton";
import { OverviewView } from "./overview/OverviewView";

/**
 * Haze Capture — vista de captura (haze-view.md §1, §2, §3, §4).
 * Layout: card centrada con editor + footer (tags a la izquierda, "Add to Ground project" a la derecha).
 * Fullscreen: botón arriba a la derecha, efímero de sesión.
 * H13: botón "Save" en el footer persiste el contenido del editor (R3, X2).
 *       `Enter` en el editor = Save. `Esc` = a `/haze/overview` (con flush si hay contenido no guardado).
 */
export default function HazeCapture() {
  const [haze, setHaze] = useState<Haze | null>(null);
  const [tagsOpen, setTagsOpen] = useState(false);
  const [projectOpen, setProjectOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const router = useRouter();

  // R29: abrir un haze desde Overview (?haze=id) o desde un link directo.
  const searchParams = useSearchParams();
  const openHazeId = searchParams.get("haze");

  // haze-capture-overlay.md R30, R33: overlay siempre activo en Capture
  // (haze nuevo o existente). Toda la app (header + canvas) queda bajo el cristal.
  const isCaptureOverlay = true;

  useEffect(() => {
    if (!openHazeId) return;
    api.getHaze(openHazeId).then(setHaze).catch(() => setHaze(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openHazeId]);

  // haze-capture-overlay.md R35: el counter de remount se gestiona aquí en la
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

  const [editorValue, setEditorValue] = useState("");
  const editorValueRef = useRef("");
  const dirtyRef = useRef(false);
  const hazeRef = useRef(haze);
  hazeRef.current = haze;

  // H13: Save = persistir el valor actual del editor. Si el haze no existe,
  // se crea con el contenido (R3); si existe, se actualiza solo si hay cambio.
  const saveNow = useCallback(async () => {
    const next = editorValueRef.current;
    const h = hazeRef.current;
    if (h) {
      if (next === h.contentMdx) return;
      const updated = await api.updateHaze(h.id, { contentMdx: next });
      setHaze(updated);
      dirtyRef.current = false;
    } else if (next.length > 0) {
      const created = await api.createHaze({ contentMdx: next });
      setHaze(created);
      dirtyRef.current = false;
    }
  }, []);

  const saveNowRef = useRef(saveNow);
  saveNowRef.current = saveNow;
  const onEditorSaved = useCallback((updated: Haze | null) => {
    setHaze(updated);
  }, []);

  const afterGround = useCallback(() => {
    // Flujo de captura continua (R16): nuevo haze vacío, reset UI.
    setHaze(null);
    setTagsOpen(false);
    setProjectOpen(false);
    setFullscreen(false);
  }, []);

  // haze-capture-overlay.md R34, X31: Esc en Capture → a Overview sin flush.
  // Descarta lo no guardado. No hay prompt de confirmación.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (projectOpen || tagsOpen) return; // los pickers manejan su propio Esc
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) {
        return; // el editor/pickers manejan el Esc por ellos mismos
      }
      router.push("/haze/overview");
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectOpen, tagsOpen]);

  return (
    <main className="relative flex h-screen flex-col overflow-hidden bg-neutral-50 dark:bg-neutral-950">
      {/* haze-capture-overlay.md R30, I6: Overview real bajo el overlay, siempre
          en Capture. No se desmonta al volver (R37, haze-view.md R22). */}
      {isCaptureOverlay && (
        <div className="pointer-events-none absolute inset-0 flex flex-col overflow-hidden">
          <OverviewView />
        </div>
      )}
      {isCaptureOverlay && (
        <div
          data-testid="haze-capture-overlay"
          aria-hidden="true"
          className="pointer-events-auto absolute inset-0 z-20 bg-black/30"
        />
      )}

      {/* haze-capture-overlay.md R30, I6: el overlay bloquea solo la vista Overview
          (picker de captura y chrome del header quedan por encima). */}
      <header className="relative z-30 flex items-center justify-between border-b border-neutral-200 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-neutral-900">
        <AppSwitcher current={{ label: "Haze", path: "/haze" }} />
        <div className="flex items-center gap-2">
          <NewHazeButton disabled />
          <FullscreenButton fullscreen={fullscreen} onToggle={() => setFullscreen((v) => !v)} />
        </div>
      </header>

      <section
        className={`flex flex-1 items-center justify-center overflow-hidden p-6 ${fullscreen ? "bg-neutral-100 dark:bg-neutral-900" : ""}`}
      >
        <div
          className={`relative z-30 flex flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-950 ${
            fullscreen ? "h-full w-full" : "h-[min(70vh,600px)] w-[min(90vw,600px)]"
          }`}
        >
          <div className="flex-1 overflow-hidden p-4">
            <HazeEditor
              key={editorKey}
              haze={haze}
              onSaved={onEditorSaved}
              onValueChange={(v) => {
                setEditorValue(v);
                editorValueRef.current = v;
                if (v !== haze?.contentMdx) dirtyRef.current = true;
              }}
            />
          </div>

          <footer className="flex items-center justify-between border-t border-neutral-200 px-4 py-2 dark:border-neutral-800">
            <div className="flex items-center gap-2">
              <TagPicker
                haze={haze}
                onTagsChange={(tagIds) => {
                  if (!haze) return;
                  api.updateHaze(haze.id, { tagIds }).then(setHaze).catch(console.error);
                }}
                open={tagsOpen}
                setOpen={setTagsOpen}
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
                onClick={() => void saveNow()}
                disabled={haze === null && editorValue.trim().length === 0}
              >
                Save
              </button>
              <button
                className="rounded-md bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
                onClick={() => setProjectOpen(true)}
                disabled={(haze?.contentMdx ?? "").length === 0}
              >
                Add to Ground project
              </button>
            </div>
          </footer>
        </div>
      </section>

      {projectOpen && haze && haze.contentMdx.length > 0 && (
        <ProjectPicker
          onClose={() => setProjectOpen(false)}
          onConfirm={async (target) => {
            setProjectOpen(false);
            try {
              await api.groundHaze(haze.id, target);
              afterGround();
            } catch (e) {
              console.error(e);
            }
          }}
        />
      )}
    </main>
  );
}
