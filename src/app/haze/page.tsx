"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useRouter } from "next/navigation";
import { api, type Haze } from "@/lib/api";
import HazeEditor from "./HazeEditor";
import TagPicker from "./TagPicker";
import ProjectPicker from "./ProjectPicker";
import FullscreenButton from "./FullscreenButton";

/**
 * Haze Capture — vista de captura (haze-view.md §1, §2, §3, §4).
 * Layout: card centrada con editor + footer (tags a la izquierda, "Add to Ground project" a la derecha).
 * Fullscreen: botón arriba a la derecha, efímero de sesión.
 */
export default function HazeCapture() {
  const router = useRouter();
  const [haze, setHaze] = useState<Haze | null>(null);
  const [tagsOpen, setTagsOpen] = useState(false);
  const [projectOpen, setProjectOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  // R29: abrir un haze desde Overview (?haze=id) o desde un link directo.
  const searchParams = useSearchParams();
  const openHazeId = searchParams.get("haze");

  useEffect(() => {
    if (!openHazeId) return;
    api.getHaze(openHazeId).then(setHaze).catch(() => setHaze(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openHazeId]);

  const hasContent = (haze?.contentMdx ?? "").length > 0;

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

  return (
    <main className="flex h-screen flex-col overflow-hidden bg-neutral-50 dark:bg-neutral-950">
      <header className="flex items-center justify-between border-b border-neutral-200 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-neutral-900">
        <button
          className="flex items-center gap-2 text-sm font-semibold text-neutral-800 hover:text-neutral-900 dark:text-neutral-200 dark:hover:text-white"
          onClick={() => router.push("/haze/overview")}
        >
          <span className="text-lg">◐</span>
          <span>Haze</span>
        </button>
        <FullscreenButton fullscreen={fullscreen} onToggle={() => setFullscreen((v) => !v)} />
      </header>

      <section className={`flex flex-1 items-center justify-center p-6 ${fullscreen ? "bg-neutral-100 dark:bg-neutral-900" : ""}`}>
        <div
          className={`flex flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-950 ${
            fullscreen ? "h-full w-full" : "h-[min(70vh,600px)] w-[min(90vw,600px)]"
          }`}
        >
          <div className="flex-1 overflow-hidden p-4">
            <HazeEditor haze={haze} onSaved={onEditorSaved} />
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
            <button
              className="rounded-md bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
              onClick={() => setProjectOpen(true)}
              disabled={!hasContent}
            >
              Add to Ground project
            </button>
          </footer>
        </div>
      </section>

      {projectOpen && hasContent && haze && (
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
