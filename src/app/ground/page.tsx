"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import {
  api,
  buildDocTree,
  type Document,
  type Project,
} from "@/lib/api";
import ConfirmDialog from "@/components/ConfirmDialog";
import { SearchParams, useSearchParam } from "@/components/SearchParams";
import AppSwitcher from "@/components/AppSwitcher";
import DocTree from "@/components/DocTree";
import DocTasks from "./DocTasks";
import { citedCardIds } from "@/lib/docTasks";
import MarkdownEditor, {
  type EditorMode,
  type EditorSaveState,
} from "@/components/MarkdownEditor";

/* -------------------------------------------------------------------------- */
/* Editor mode: WYSIWYG por defecto + Split toggleable (mdx-editor.md R1–R3)  */
/* Persistencia: localStorage["ground.editorMode"] (R4)                       */
/* -------------------------------------------------------------------------- */

const EDITOR_MODE_KEY = "ground.editorMode";

function readStoredMode(): EditorMode {
  try {
    const v = localStorage.getItem(EDITOR_MODE_KEY);
    if (v === "wysiwyg" || v === "split") return v;
  } catch {
    /* SSR / storage no disponible */
  }
  return "wysiwyg";
}

/* -------------------------------------------------------------------------- */
/* Breadcrumb del header (doc-tree.md §5, R13–R16)                         */
/* -------------------------------------------------------------------------- */

/** Sube por `parentId` (key por `id`) y devuelve los títulos de la ruta. */
function docPathTitles(docs: Document[], docId: string | null): string[] {
  if (!docId) return [];
  const byId = new Map(docs.map((d) => [d.id, d]));
  const titles: string[] = [];
  let cur: Document | undefined = byId.get(docId);
  while (cur) {
    titles.unshift(cur.title || "(sin título)");
    cur = cur.parentId ? byId.get(cur.parentId) : undefined;
  }
  return titles;
}

/**
 * Enlace profundo `?doc=<id>` (navigation.md R7): la URL selecciona el proyecto
 * y el documento. El resto de la app lee el parámetro a través del wrapper.
 */
function Ground({ openDocId }: { openDocId: string | null }) {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [docs, setDocs] = useState<Document[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  // Contador que refresca la lista de tareas sin recargar ni navegar (R8).
  const [tasksNonce, setTasksNonce] = useState(0);
  // Inserción imperativa de `<Task>` en el editor (R10).
  const [insertRequest, setInsertRequest] = useState<{ markdown: string; nonce: number } | null>(
    null
  );
  // R12: nodos `<Task>` quitados del texto, pendientes de decidir.
  const [removedTasks, setRemovedTasks] = useState<string[]>([]);
  const [confirm, setConfirm] = useState<null | {
    title: string;
    body: string;
    confirmLabel: string;
    onConfirm: () => void;
  }>(null);
  const [saveState, setSaveState] = useState<EditorSaveState>({
    docId: null,
    status: "idle",
  });
  const [editorMode, setEditorMode] = useState<EditorMode>(readStoredMode);

  // Deep link `?doc=` (R7): se resuelve antes de la primera carga del proyecto.
  const [ready, setReady] = useState(!openDocId);
  const pendingSelectRef = useRef<string | null>(null);
  const noAutoSelectRef = useRef(false);
  // Último `doc` de la URL ya aplicado. Sin esto, la sincronización de la URL
  // (que también reescribe `?doc=`) volvería a resolver el parámetro anterior y
  // desharía el cambio de documento o de proyecto.
  const appliedParamRef = useRef<string | null>(null);

  useEffect(() => {
    if (!openDocId || openDocId === appliedParamRef.current) return;
    // La URL apunta al documento que ya está abierto: nada que resolver.
    if (openDocId === selectedIdRef.current) {
      appliedParamRef.current = openDocId;
      return;
    }
    appliedParamRef.current = openDocId;
    let cancelled = false;
    api
      .getDoc(openDocId)
      .then((doc) => {
        if (cancelled) return;
        pendingSelectRef.current = doc.id;
        setActiveProjectId(doc.projectId);
      })
      .catch(() => {
        if (cancelled) return;
        // Documento inexistente: Ground sin selección y sin error (R7).
        noAutoSelectRef.current = true;
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [openDocId]);

  // Persistencia del modo (R4).
  useEffect(() => {
    try {
      localStorage.setItem(EDITOR_MODE_KEY, editorMode);
    } catch {
      /* noop */
    }
  }, [editorMode]);

  const selectedDoc = docs.find((d) => d.id === selectedDocId) ?? null;

  // `refreshAfter` puede invocar un `load` capturado con un proyecto anterior
  // (p. ej. mover un doc a otro proyecto termina después del cambio de vista).
  // Se compara siempre contra el proyecto vigente para no pisar la lista nueva.
  const activeProjectIdRef = useRef(activeProjectId);
  activeProjectIdRef.current = activeProjectId;

  const load = useCallback(async () => {
    const p = await api.getProjects();
    setProjects(p);
    const current = activeProjectIdRef.current;
    const pid = current && p.some((x) => x.id === current) ? current : p[0]?.id ?? null;
    if (pid && pid !== current) setActiveProjectId(pid);
    if (!pid) {
      setDocs([]);
      setSelectedDocId(null);
      return;
    }
    const withDocs = await api.getProject(pid);
    // Cambio de proyecto durante la carga: la respuesta ya no es la vigente.
    if (activeProjectIdRef.current !== pid) return;
    const list = withDocs.docs.map((d) => ({ ...d, projectId: pid }));
    setDocs(list);
    const first = list[0];
    const pending = pendingSelectRef.current;
    pendingSelectRef.current = null;
    setSelectedDocId((cur) => {
      if (pending && list.some((d) => d.id === pending)) return pending;
      if (cur && list.some((d) => d.id === cur)) return cur;
      return noAutoSelectRef.current ? null : first?.id ?? null;
    });
  }, []);

  const selectedIdRef = useRef(selectedDocId);
  selectedIdRef.current = selectedDocId;

  useEffect(() => {
    if (!ready) return;
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProjectId, ready]);

  // La URL sigue al documento abierto (R7: sincronización).
  useEffect(() => {
    if (!ready) return;
    const target = selectedDocId ? `/ground?doc=${selectedDocId}` : "/ground";
    router.replace(target, { scroll: false });
  }, [selectedDocId, ready, router]);

  const refreshAfter = (fn: () => Promise<unknown>) =>
    fn().catch((e) => console.error(e)).finally(() => load());

  /**
   * Crea una card con el documento como origen y refresca la lista derivada
   * (docs/ground/spec/doc-tasks.md R6–R8): el título es el texto seleccionado y
   * la card nace al final de la primera columna de Summit (R7). Sin navegación
   * ni recarga, para no perder el foco ni el scroll del editor.
   */
  /** R10: insertar `<Task>` crea la card (R6/R7) y persiste su `cardId`. */
  const insertTask = async (docId: string, selectedText: string) => {
    try {
      const card = await createCardFor(docId, selectedText);
      if (!card) return;
      setInsertRequest((current) => ({
        markdown: `<Task cardId="${card.id}" />\n`,
        nonce: (current?.nonce ?? 0) + 1,
      }));
      setTasksNonce((n) => n + 1);
    } catch (e) {
      console.error(e);
    }
  };

  const createCardFor = async (docId: string, selectedText: string) => {
    const board = await api.getBoard();
    const first = board.columns[0];
    if (!first) return null;
    const title = selectedText.trim();
    return api.createCard({
      columnId: first.id,
      ...(title ? { title } : {}),
      sourceDocumentId: docId,
    });
  };

  const createTask = async (docId: string, selectedText: string) => {
    try {
      await createCardFor(docId, selectedText);
      setTasksNonce((n) => n + 1);
    } catch (e) {
      console.error(e);
    }
  };

  /**
   * Guarda el contenido y detecta los `<Task>` que desaparecieron del texto
   * (docs/ground/spec/doc-tasks.md R12): el modal ofrece quitar solo el bloque
   * (por defecto) o archivar también la tarea.
   */
  const saveDocContent = async (
    docId: string,
    previous: string,
    next: string
  ) => {
    await api.updateDoc(docId, { contentMdx: next });
    const before = citedCardIds(previous);
    const after = new Set(citedCardIds(next));
    const removed = before.filter((id) => !after.has(id));
    if (removed.length > 0) setRemovedTasks(removed);
  };

  const doDeleteDoc = (id: string, title: string, descendants: number) => {
    setConfirm({
      title: "Borrar documento",
      body:
        descendants > 0
          ? `Se eliminará "${title}" y sus ${descendants} descendiente(s).`
          : `Se eliminará "${title}".`,
      confirmLabel: "Borrar",
      onConfirm: () =>
        refreshAfter(async () => {
          await api.deleteDoc(id);
          if (selectedIdRef.current === id) setSelectedDocId(null);
        }),
    });
  };

  const doCreateProject = () => {
    const name = window.prompt("Nombre del proyecto");
    if (!name?.trim()) return;
    refreshAfter(async () => {
      const p = await api.createProject(name.trim());
      setActiveProjectId(p.id);
    });
  };

  const doDeleteProject = (id: string, name: string) => {
    setConfirm({
      title: "Borrar proyecto",
      body: `Se eliminará "${name}" y todos sus documentos.`,
      confirmLabel: "Borrar",
      onConfirm: () =>
        refreshAfter(async () => {
          await api.deleteProject(id);
          if (selectedIdRef.current) setSelectedDocId(null);
        }),
    });
  };

  const onEditorSaveStateChange = (s: EditorSaveState) => setSaveState(s);

  const openDoc = (id: string) => {
    setSelectedDocId(id);
  };

  const nodes = buildDocTree(docs);
  const otherProjects = projects.filter((p) => p.id !== activeProjectId);

  const statusLabel: Record<EditorSaveState["status"], string> = {
    idle: "",
    dirty: "sin guardar",
    saving: "guardando…",
    saved: "guardado",
    error: "error",
  };

  return (
    <main className="flex h-screen overflow-hidden">
      <aside
        className={`shrink-0 border-r border-neutral-200 bg-white transition-all dark:border-neutral-800 dark:bg-neutral-950 ${
          sidebarOpen ? "w-64" : "w-0 border-r-0 overflow-hidden"
        }`}
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between px-4 py-3">
            <AppSwitcher current={{ label: "Ground", path: "/ground" }} />
            <div className="flex items-center gap-2">
              <button
              onClick={doCreateProject}
              className="text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100"
            >
              + Proyecto
            </button>
            </div>
          </div>

          <nav className="flex-1 overflow-y-auto py-2">
            <div className="mb-2 px-2">
              {projects.map((p) => (
                <div
                  key={p.id}
                  className={`group flex items-center justify-between rounded px-3 py-1.5 ${
                    p.id === activeProjectId
                      ? "bg-neutral-100 dark:bg-neutral-800"
                      : "hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  }`}
                >
                  <button
                    onClick={() => setActiveProjectId(p.id)}
                    aria-current={p.id === activeProjectId ? "true" : undefined}
                    className="flex-1 truncate text-left text-sm font-medium text-neutral-800 dark:text-neutral-200"
                  >
                    {p.name}
                  </button>
                  <button
                    onClick={() => doDeleteProject(p.id, p.name)}
                    className="text-xs text-neutral-400 opacity-0 hover:text-red-600 group-hover:opacity-100 dark:hover:text-red-400"
                    aria-label={`Borrar proyecto ${p.name}`}
                  >
                    ×
                  </button>
                </div>
              ))}
              {activeProjectId && (
                <button
                  onClick={() =>
                    refreshAfter(async () => {
                      const doc = await api.createDoc(activeProjectId);
                      setSelectedDocId(doc.id);
                    })
                  }
                  className="mt-1 w-full rounded px-3 py-1 text-left text-xs text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
                >
                  + Nuevo documento
                </button>
              )}
            </div>

            {activeProjectId && (
              <DocTree
                nodes={nodes}
                selectedId={selectedDocId}
                onSelect={openDoc}
                onCreateChild={(parentId) =>
                  refreshAfter(async () => {
                    const doc = await api.createChildDoc(parentId);
                    setSelectedDocId(doc.id);
                  })
                }
                onDelete={(docId, descendants) => {
                  const d = docs.find((x) => x.id === docId);
                  doDeleteDoc(docId, d?.title || "(sin título)", descendants);
                }}
                onRename={(docId, title) =>
                  refreshAfter(async () => {
                    await api.updateDoc(docId, { title });
                  })
                }
                onReorder={(docId, targetParentId, newSortOrder) =>
                  refreshAfter(async () => {
                    await api.moveDoc(docId, { newParentId: targetParentId, newSortOrder });
                  })
                }
                onMoveToProject={(docId, projectId) =>
                  refreshAfter(async () => {
                    await api.moveDocToProject(docId, projectId);
                  })
                }
                otherProjects={otherProjects}
              />
            )}
          </nav>
        </div>
      </aside>

      <section className="flex flex-1 flex-col overflow-hidden">
        <header className="flex items-center justify-between border-b border-neutral-200 px-4 py-3 dark:border-neutral-800">
          <div className="flex items-center gap-3">
            <button
              className="text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label={sidebarOpen ? "Ocultar barra lateral" : "Mostrar barra lateral"}
              aria-pressed={sidebarOpen}
            >
              ≡
            </button>
            {selectedDoc && (
              <nav aria-label="breadcrumb" className="flex items-center gap-1 text-sm">
                {(() => {
                  const active = projects.find((p) => p.id === activeProjectId);
                  const path = docPathTitles(docs, selectedDocId);
                  return (
                    <>
                      <span className="font-medium text-neutral-800 dark:text-neutral-200">
                        {active?.name ?? "(sin proyecto)"}
                      </span>
                      {path.map((t, i) => (
                        <span key={`${t}-${i}`} className="flex items-center gap-1">
                          <span className="text-gray-400 dark:text-gray-500">/</span>
                          <span className="text-neutral-700 dark:text-neutral-300">{t}</span>
                        </span>
                      ))}
                    </>
                  );
                })()}
              </nav>
            )}
          </div>
          <div className="flex items-center gap-4">
            {selectedDoc && (
              <span
                className={`text-xs ${
                  saveState.status === "error"
                    ? "text-red-500"
                    : saveState.status === "saving"
                      ? "text-amber-500"
                      : "text-neutral-500"
                }`}
              >
                {statusLabel[saveState.status]}
              </span>
            )}
            <button
              className="flex items-center gap-2 rounded-lg border border-neutral-300 bg-white px-2 py-1 text-xs text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
              onClick={() =>
                setEditorMode((m) => (m === "wysiwyg" ? "split" : "wysiwyg"))
              }
              aria-label="Cambiar modo de editor"
            >
              <span
                className={`rounded px-1.5 py-0.5 ${
                  editorMode === "wysiwyg"
                    ? "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
                    : "text-neutral-500"
                }`}
              >
                WYSIWYG
              </span>
              <span
                className={`rounded px-1.5 py-0.5 ${
                  editorMode === "split"
                    ? "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
                    : "text-neutral-500"
                }`}
              >
                Split
              </span>
            </button>
          </div>
        </header>

        <div className="flex flex-1 flex-col overflow-hidden">
          {selectedDoc ? (
            <div className="flex-1 overflow-hidden p-4">
              <div className="flex h-full flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-950">
                <div className="border-b border-neutral-200 px-4 py-2 dark:border-neutral-800">
                  <input
                    key={selectedDoc.id}
                    defaultValue={selectedDoc.title}
                    placeholder="Título"
                    className="w-full bg-transparent text-lg font-medium text-neutral-900 placeholder:text-neutral-400 focus:outline-none dark:text-white"
                    onBlur={(e) => {
                      const t = e.target.value;
                      if (t && t !== selectedDoc.title) {
                        api
                          .updateDoc(selectedDoc.id, { title: t })
                          .then(load)
                          .catch(console.error);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter")
                        (e.target as HTMLInputElement).blur();
                    }}
                  />
                </div>
                <div className="flex-1 overflow-y-auto px-4 py-3">
                  <MarkdownEditor
                    docId={selectedDoc.id}
                    contentMdx={selectedDoc.contentMdx}
                    mode={editorMode}
                    onSaveStateChange={onEditorSaveStateChange}
                    insertRequest={insertRequest}
                    onSave={(contentMdx) =>
                      saveDocContent(selectedDoc.id, selectedDoc.contentMdx, contentMdx)
                    }
                  />
                </div>
                <DocTasks
                  docId={selectedDoc.id}
                  contentMdx={selectedDoc.contentMdx}
                  refreshKey={tasksNonce}
                  onCreateTask={(selectedText) =>
                    void createTask(selectedDoc.id, selectedText)
                  }
                  onInsertTask={(selectedText) =>
                    void insertTask(selectedDoc.id, selectedText)
                  }
                />
              </div>
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center p-8">
              <p className="text-neutral-500">
                Selecciona un documento o crea uno.
              </p>
            </div>
          )}
        </div>
      </section>

      {removedTasks.length > 0 && (
        <ConfirmDialog
          title="Has quitado una tarea del texto"
          confirmLabel="Archivar también"
          body="La card sigue existiendo en Summit. Puedes quitarla solo del texto o archivar también la tarea (reversible desde la papelera de Summit)."
          onCancel={() => setRemovedTasks([])}
          onConfirm={() => {
            const ids = removedTasks;
            setRemovedTasks([]);
            ids.forEach((id) => {
              api.archiveCards([id]).catch(console.error);
            });
            setTasksNonce((n) => n + 1);
          }}
        />
      )}

      {confirm && (
        <ConfirmDialog
          title={confirm.title}
          body={confirm.body}
          confirmLabel={confirm.confirmLabel}
          onConfirm={confirm.onConfirm}
          onCancel={() => setConfirm(null)}
        />
      )}
    </main>
  );
}

function GroundRoute() {
  return <Ground openDocId={useSearchParam("doc")} />;
}

export default function Page() {
  return (
    <SearchParams>
      <GroundRoute />
    </SearchParams>
  );
}
