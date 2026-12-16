"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;
import { usePathname, useRouter } from "next/navigation";
import { Check, ChevronLeft, ChevronRight, Copy, Eye, EyeOff, FileText, Home, Link2, Menu, MoreVertical, Pencil, Plus, Settings, Trash2, X } from "lucide-react";
import {
  api,
  buildDocTree,
  type Document,
  type GroundHomeProject,
  type Project,
} from "@/lib/api";
import ConfirmDialog from "@/components/ConfirmDialog";
import { Button, FOCUS_RING } from "@/components/ui/Button";
import { ContextMenu } from "@/components/ui/ContextMenu";
import { Dialog } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { Popover } from "@/components/ui/Popover";
import { SearchParams, useSearchParam } from "@/components/SearchParams";
import AppSwitcher from "@/components/AppSwitcher";
import { CommandPaletteButton } from "@/components/CommandPalette";
import { useI18n } from "@/lib/i18n";
import { useTopbarSwipe } from "@/lib/useTopbarSwipe";
import DocTree from "@/components/DocTree";
import DocTasks from "./DocTasks";
import GroundHome from "./GroundHome";
import AttachmentTray from "@/components/AttachmentTray";
import { useImagePaste } from "@/lib/useImagePaste";
import { citedCardIds } from "@/lib/docTasks";
import MarkdownEditor, {
  type EditorMode,
  type EditorSaveState,
} from "@/components/MarkdownEditor";
import { hasSubdocsBlock, SubdocsContext, SubdocsList } from "@/components/SubdocsNode";

/* -------------------------------------------------------------------------- */
/* Editor mode: WYSIWYG por defecto + Split toggleable (mdx-editor.md R1–R3)  */
/* Persistencia: localStorage["ground.editorMode"] (R4)                       */
/* -------------------------------------------------------------------------- */

const EDITOR_MODE_KEY = "ground.editorMode";
const EDITOR_WIDTH_KEY = "ground.editorWidth";
type EditorWidth = "centered" | "full";

function readStoredMode(): EditorMode {
  try {
    const v = localStorage.getItem(EDITOR_MODE_KEY);
    if (v === "wysiwyg" || v === "raw" || v === "split") return v;
  } catch {
    /* SSR / storage no disponible */
  }
  return "wysiwyg";
}

function readStoredWidth(): EditorWidth {
  try {
    const v = localStorage.getItem(EDITOR_WIDTH_KEY);
    if (v === "centered" || v === "full") return v;
  } catch {
    /* SSR / storage no disponible */
  }
  return "centered";
}

/* -------------------------------------------------------------------------- */
/* Breadcrumb del header (doc-tree.md §5, R13–R16)                         */
/* -------------------------------------------------------------------------- */

/** Sube por `parentId` (key por `id`) y devuelve los nodos de la ruta. */
function docPathItems(
  docs: Document[],
  docId: string | null,
  untitled: string
): { id: string; title: string }[] {
  if (!docId) return [];
  const byId = new Map(docs.map((d) => [d.id, d]));
  const items: { id: string; title: string }[] = [];
  let cur: Document | undefined = byId.get(docId);
  while (cur) {
    items.unshift({ id: cur.id, title: cur.title || untitled });
    cur = cur.parentId ? byId.get(cur.parentId) : undefined;
  }
  return items;
}

/** Smoothly expands and collapses a project's document tree without keeping inactive trees mounted. */
function AccordionTree({
  open,
  children,
}: {
  open: boolean;
  children: React.ReactNode;
}) {
  const [mounted, setMounted] = useState(open);
  const [expanded, setExpanded] = useState(open);

  useEffect(() => {
    if (open) {
      setMounted(true);
      let innerRaf = 0;
      const raf = requestAnimationFrame(() => {
        innerRaf = requestAnimationFrame(() => setExpanded(true));
      });
      return () => {
        cancelAnimationFrame(raf);
        cancelAnimationFrame(innerRaf);
      };
    }
    setExpanded(false);
    const timer = setTimeout(() => setMounted(false), 380);
    return () => clearTimeout(timer);
  }, [open]);

  if (!mounted) return null;

  return (
    <div
      aria-hidden={!open}
      onTransitionEnd={(e) => {
        if (!open && e.target === e.currentTarget && e.propertyName === "grid-template-rows") {
          setMounted(false);
        }
      }}
      className={`grid transition-[grid-template-rows,opacity] duration-[var(--motion-duration-slow)] ease-[var(--motion-ease-out)] motion-reduce:transition-none ${
        expanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
      } ${open ? "" : "pointer-events-none"}`}
    >
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}

/**
 * Enlace profundo `?doc=<id>` (navigation.md R7): la URL selecciona el proyecto
 * y el documento. El resto de la app lee el parámetro a través del wrapper.
 */
function Ground({ openDocId }: { openDocId: string | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useI18n();
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [loadingProjectId, setLoadingProjectId] = useState<string | null>(null);
  const [expandedProjects, setExpandedProjects] = useState<Record<string, boolean>>({});
  const expandedProjectsRef = useRef(expandedProjects);
  expandedProjectsRef.current = expandedProjects;
  const [loadingProjects, setLoadingProjects] = useState<Record<string, boolean>>({});
  const [, setCacheTick] = useState(0);
  const [docs, setDocs] = useState<Document[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const titleFocusProxyRef = useRef<HTMLInputElement>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const asideRef = useRef<HTMLElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const topbarSwipe = useTopbarSwipe("ground", mainRef);
  const drawerSwipeRef = useRef<{
    mode: "open" | "close";
    startX: number;
    startY: number;
    dragging: boolean;
    lockedOut: boolean;
    width: number;
  } | null>(null);
  const [isDraggingDrawer, setIsDraggingDrawer] = useState(false);
  // Umbrales del edge-swipe (mobile-usability.md R18): el gesto de apertura
  // inicia en la franja de borde izquierdo (EDGE_SWIPE_START_X px) y se
  // confirma al superar EDGE_SWIPE_COMMIT_X px o DRAWER_COMMIT_RATIO del ancho.
  const EDGE_SWIPE_START_X = 24;
  const EDGE_SWIPE_COMMIT_X = 48;
  const DRAWER_DEADZONE_PX = 10;
  const DRAWER_COMMIT_RATIO = 0.35;

  // Prevent iOS Safari/PWA native edge-back history navigation when starting
  // an edge-swipe from the left 24px strip or actively dragging the drawer.
  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;
    const onNativeTouchStart = (e: TouchEvent) => {
      if (window.innerWidth >= 768 || e.touches.length !== 1) return;
      const t0 = e.touches[0];
      if (t0.clientX <= EDGE_SWIPE_START_X) {
        const target = e.target as HTMLElement | null;
        if (!target?.closest('button, a, input, textarea, select, [role="button"]')) {
          e.preventDefault();
        }
      }
    };
    const onNativeTouchMove = (e: TouchEvent) => {
      if (drawerSwipeRef.current?.dragging && e.cancelable) {
        e.preventDefault();
      }
    };
    el.addEventListener("touchstart", onNativeTouchStart, { passive: false });
    el.addEventListener("touchmove", onNativeTouchMove, { passive: false });
    return () => {
      el.removeEventListener("touchstart", onNativeTouchStart);
      el.removeEventListener("touchmove", onNativeTouchMove);
    };
  }, []);
  const pendingTitleFocusDocIdRef = useRef<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState<boolean | null>(null);
  const [isDesktop, setIsDesktop] = useState<boolean | null>(null);
  const [drawerTransitionsReady, setDrawerTransitionsReady] = useState(false);
  useIsomorphicLayoutEffect(() => {
    setIsDesktop(window.innerWidth >= 768);
    setSidebarOpen(window.innerWidth >= 768);
    const raf = requestAnimationFrame(() => setDrawerTransitionsReady(true));
    return () => cancelAnimationFrame(raf);
  }, []);
  const isMobileDrawerOpen = sidebarOpen === true;
  const isDesktopSidebarOpen = sidebarOpen !== false;
  const sidebarToggleOpen = isDesktop === false ? isMobileDrawerOpen : isDesktopSidebarOpen;
  // Contador que refresca la lista de tareas sin recargar ni navegar (R8).
  const [tasksNonce, setTasksNonce] = useState(0);
  const [attachmentsNonce, setAttachmentsNonce] = useState(0);
  const handleDocPaste = useImagePaste({
    entityType: "document",
    entityId: selectedDocId,
    onUploaded: () => setAttachmentsNonce((n) => n + 1),
    onError: (err) => console.error("[GroundPage]", err),
  });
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
  const [editorWidth, setEditorWidth] = useState<EditorWidth>(readStoredWidth);
  const [isEscapedReviewOpen, setIsEscapedReviewOpen] = useState(false);

  // Deep link `?doc=` (R7): se resuelve antes de la primera carga del proyecto.
  const [ready, setReady] = useState(!openDocId);
  const pendingSelectRef = useRef<string | null>(null);
  const noAutoSelectRef = useRef(!openDocId);
  const [homeRefreshNonce, setHomeRefreshNonce] = useState(0);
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
        setExpandedProjects((prev) => ({ ...prev, [doc.projectId]: true }));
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

  // Persistencia del modo (R4) y ancho de lectura (R9).
  useEffect(() => {
    try {
      localStorage.setItem(EDITOR_MODE_KEY, editorMode);
    } catch {
      /* noop */
    }
  }, [editorMode]);

  useEffect(() => {
    try {
      localStorage.setItem(EDITOR_WIDTH_KEY, editorWidth);
    } catch {
      /* noop */
    }
  }, [editorWidth]);

  const docsCacheRef = useRef<Map<string, Document[]>>(new Map());

  let selectedDoc = docs.find((d) => d.id === selectedDocId) ?? null;
  if (!selectedDoc && selectedDocId) {
    for (const cachedList of docsCacheRef.current.values()) {
      const found = cachedList.find((d) => d.id === selectedDocId);
      if (found) {
        selectedDoc = found;
        break;
      }
    }
  }
  const selectedDocProjectDocs = selectedDoc
    ? selectedDoc.projectId === activeProjectId
      ? docs
      : docsCacheRef.current.get(selectedDoc.projectId) ?? [selectedDoc]
    : docs;

  useEffect(() => {
    if (
      selectedDoc &&
      pendingTitleFocusDocIdRef.current === selectedDoc.id &&
      titleInputRef.current
    ) {
      pendingTitleFocusDocIdRef.current = null;
      titleInputRef.current.focus();
      titleInputRef.current.select();
    }
  }, [selectedDoc]);

  // `refreshAfter` puede invocar un `load` capturado con un proyecto anterior
  // (p. ej. mover un doc a otro proyecto termina después del cambio de vista).
  // Se compara siempre contra el proyecto vigente para no pisar la lista nueva.
  const activeProjectIdRef = useRef(activeProjectId);
  activeProjectIdRef.current = activeProjectId;

  const load = useCallback(async () => {
    const current = activeProjectIdRef.current;
    const [p, prefetched] = await Promise.all([
      api.getProjects(),
      current ? api.getProject(current).catch(() => null) : Promise.resolve(null),
    ]);
    setProjects(p);
    // Sin selección explícita, no se activa ningún proyecto (ground-home.md R1):
    // solo se conserva el vigente si sigue existiendo.
    const pid = current && p.some((x) => x.id === current) ? current : null;
    const expandedIds = Object.keys(expandedProjectsRef.current).filter(
      (id) => expandedProjectsRef.current[id] && id !== pid && p.some((x) => x.id === id)
    );
    const refreshExpanded = async () => {
      if (expandedIds.length === 0) return;
      await Promise.all(
        expandedIds.map(async (eid) => {
          const eProj = await api.getProject(eid).catch(() => null);
          if (eProj) {
            docsCacheRef.current.set(eid, eProj.docs.map((d) => ({ ...d, projectId: eid })));
          }
        })
      );
      setCacheTick((v) => v + 1);
    };
    if (!pid) {
      if (current) setActiveProjectId(null);
      setDocs([]);
      setSelectedDocId(null);
      await refreshExpanded();
      return;
    }
    const [withDocs] = await Promise.all([
      pid === current && prefetched ? Promise.resolve(prefetched) : api.getProject(pid),
      refreshExpanded(),
    ]);
    // Cambio de proyecto durante la carga: la respuesta ya no es la vigente.
    if (activeProjectIdRef.current !== pid) return;
    const list = withDocs.docs.map((d) => ({ ...d, projectId: pid }));
    docsCacheRef.current.set(pid, list);
    setDocs(list);
    setLoadingProjectId((cur) => (cur === pid ? null : cur));
    const pending = pendingSelectRef.current;
    pendingSelectRef.current = null;
    setSelectedDocId((cur) => {
      if (pending && list.some((d) => d.id === pending)) return pending;
      if (cur) {
        if (list.some((d) => d.id === cur)) return cur;
        for (const [cachedPid, cachedList] of docsCacheRef.current.entries()) {
          if (
            cachedPid !== pid &&
            p.some((x) => x.id === cachedPid) &&
            cachedList.some((d) => d.id === cur)
          ) {
            return cur;
          }
        }
      }
      return null;
    });
    setHomeRefreshNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    const onImported = () => {
      docsCacheRef.current.clear();
      void load();
    };
    window.addEventListener("path:data-imported", onImported);
    return () => window.removeEventListener("path:data-imported", onImported);
  }, [load]);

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
    const base = pathname === "/" ? "/" : "/ground";
    const target = selectedDocId ? `${base}?doc=${selectedDocId}` : base;
    router.replace(target, { scroll: false });
  }, [selectedDocId, ready, router, pathname]);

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
    setDocs((prev) =>
      prev.map((d) => (d.id === docId ? { ...d, contentMdx: next } : d))
    );
    const before = citedCardIds(previous);
    const after = new Set(citedCardIds(next));
    const removed = before.filter((id) => !after.has(id));
    if (removed.length > 0) setRemovedTasks(removed);
  };

  const doDeleteDoc = (id: string, title: string, descendants: number) => {
    setConfirm({
      title: t("ground.deleteDocTitle"),
      body:
        descendants > 0
          ? t("ground.deleteDocBodyDesc").replace("{title}", title).replace("{count}", String(descendants))
          : t("ground.deleteDocBody").replace("{title}", title),
      confirmLabel: t("haze.confirm"),
      onConfirm: () =>
        refreshAfter(async () => {
          await api.deleteDoc(id);
          if (selectedIdRef.current === id) setSelectedDocId(null);
        }),
    });
  };

  const [createProjectOpen, setCreateProjectOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [projectMenu, setProjectMenu] = useState<{
    projectId: string;
    projectName: string;
    x: number;
    y: number;
  } | null>(null);
  const [copiedDocId, setCopiedDocId] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [copiedContent, setCopiedContent] = useState(false);
  const copyContentTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const liveContentRef = useRef<{ docId: string; content: string } | null>(null);
  const [contentNonEmpty, setContentNonEmpty] = useState(
    () => (selectedDoc?.contentMdx?.trim().length ?? 0) > 0,
  );
  const [prevContentDocId, setPrevContentDocId] = useState(selectedDoc?.id);
  if (selectedDoc?.id !== prevContentDocId) {
    setPrevContentDocId(selectedDoc?.id);
    liveContentRef.current = null;
    setContentNonEmpty((selectedDoc?.contentMdx?.trim().length ?? 0) > 0);
  }
  const [docSettingsOpen, setDocSettingsOpen] = useState(false);
  const docSettingsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDocSettingsOpen(false);
    setCopiedContent(false);
    if (copyContentTimerRef.current) clearTimeout(copyContentTimerRef.current);
  }, [selectedDocId]);

  useEffect(() => {
    return () => {
      if (copyContentTimerRef.current) clearTimeout(copyContentTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!docSettingsOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (docSettingsRef.current && !docSettingsRef.current.contains(e.target as Node)) {
        setDocSettingsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDocSettingsOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [docSettingsOpen]);

  const copyDocLink = useCallback((docId: string) => {
    const url = `${window.location.origin}/ground?doc=${docId}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedDocId(docId);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopiedDocId(null), 1500);
  }, []);

  const copyDocContent = useCallback(async (content: string) => {
    if (!content.trim() || !navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(content);
      setCopiedContent(true);
      if (copyContentTimerRef.current) clearTimeout(copyContentTimerRef.current);
      copyContentTimerRef.current = setTimeout(() => setCopiedContent(false), 1800);
    } catch {
      // Clipboard write denied or unavailable; keep UI intact without success state.
    }
  }, []);

  const findDocAnywhere = (docId: string): Document | undefined => {
    const inActive = docs.find((d) => d.id === docId);
    if (inActive) return inActive;
    for (const cachedList of docsCacheRef.current.values()) {
      const found = cachedList.find((d) => d.id === docId);
      if (found) return found;
    }
    return undefined;
  };

  const doDuplicateDoc = (docId: string) => {
    const src = findDocAnywhere(docId);
    if (!src) return;
    refreshAfter(async () => {
      const created = src.parentId
        ? await api.createChildDoc(src.parentId)
        : await api.createDoc(src.projectId);
      await api.updateDoc(created.id, {
        title: `${src.title}${t("ground.copySuffix")}`,
        contentMdx: src.contentMdx,
      });
      setSaveState({ docId: created.id, status: "idle" });
      setSelectedDocId(created.id);
    });
  };

  const doRenameProject = (id: string, currentName: string, nextName: string) => {
    setEditingProjectId(null);
    const trimmed = nextName.trim();
    if (!trimmed || trimmed === currentName) return;
    refreshAfter(() => api.updateProject(id, trimmed));
  };

  const doCreateProject = () => {
    setNewProjectName("");
    setCreateProjectOpen(true);
  };

  const submitCreateProject = () => {
    const trimmed = newProjectName.trim();
    if (!trimmed) return;
    setCreateProjectOpen(false);
    refreshAfter(async () => {
      const p = await api.createProject(trimmed);
      setActiveProjectId(p.id);
      setExpandedProjects((prev) => ({ ...prev, [p.id]: true }));
    });
  };

  const doDeleteProject = (id: string, name: string) => {
    setConfirm({
      title: t("ground.deleteProjectTitle"),
      body: t("ground.deleteProjectBody").replace("{name}", name),
      confirmLabel: t("haze.confirm"),
      onConfirm: () =>
        refreshAfter(async () => {
          const deletedOwnsSelected =
            selectedDoc?.projectId === id ||
            (docsCacheRef.current.get(id) ?? []).some((d) => d.id === selectedIdRef.current);
          await api.deleteProject(id);
          docsCacheRef.current.delete(id);
          if (deletedOwnsSelected) setSelectedDocId(null);
        }),
    });
  };

  const onEditorSaveStateChange = (s: EditorSaveState) => {
    if (s.docId === selectedIdRef.current) setSaveState(s);
  };

  const openDoc = (id: string) => {
    noAutoSelectRef.current = false;
    setSaveState({ docId: id, status: "idle" });
    setSelectedDocId(id);
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      setSidebarOpen(false);
    }
  };

  const goHome = () => {
    noAutoSelectRef.current = true;
    pendingSelectRef.current = null;
    setSelectedDocId(null);
    setHomeRefreshNonce((n) => n + 1);
  };

  const openDocFromHome = (docId: string, projectId: string) => {
    noAutoSelectRef.current = false;
    setSaveState({ docId, status: "idle" });
    setExpandedProjects((prev) => ({ ...prev, [projectId]: true }));
    if (projectId === activeProjectIdRef.current) {
      setSelectedDocId(docId);
      return;
    }
    pendingSelectRef.current = docId;
    setActiveProjectId(projectId);
  };

  const openProjectFromHome = (proj: GroundHomeProject) => {
    if (proj.latestDocId) {
      openDocFromHome(proj.latestDocId, proj.id);
      return;
    }
    noAutoSelectRef.current = false;
    setActiveProjectId(proj.id);
    setExpandedProjects((prev) => ({ ...prev, [proj.id]: true }));
    void createDocAndFocusTitle(() => api.createDoc(proj.id));
  };

  const createDocAndFocusTitle = (createFn: () => Promise<Document>) => {
    noAutoSelectRef.current = false;
    // Synchronous focus inside the user gesture opens the virtual keyboard on iOS/Android
    // before the async POST resolves, then focus transfers to titleInputRef.
    titleFocusProxyRef.current?.focus({ preventScroll: true });
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      setSidebarOpen(false);
    }
    refreshAfter(async () => {
      try {
        const doc = await createFn();
        pendingTitleFocusDocIdRef.current = doc.id;
        openDoc(doc.id);
      } catch (e) {
        titleFocusProxyRef.current?.blur();
        throw e;
      }
    });
  };

  const fetchProjectDocs = useCallback(async (projectId: string) => {
    setLoadingProjects((prev) => ({ ...prev, [projectId]: true }));
    try {
      const withDocs = await api.getProject(projectId);
      const list = withDocs.docs.map((d) => ({ ...d, projectId }));
      docsCacheRef.current.set(projectId, list);
      if (activeProjectIdRef.current === projectId) {
        setDocs(list);
      }
      setCacheTick((v) => v + 1);
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingProjects((prev) => {
        if (!prev[projectId]) return prev;
        const next = { ...prev };
        delete next[projectId];
        return next;
      });
    }
  }, []);

  const switchProject = (projectId: string) => {
    if (projectId === activeProjectIdRef.current) return;
    if (activeProjectIdRef.current) {
      docsCacheRef.current.set(activeProjectIdRef.current, docs);
    }
    const cached = docsCacheRef.current.get(projectId);
    setActiveProjectId(projectId);
    setDocs(cached ?? []);
    setLoadingProjectId(cached ? null : projectId);
  };

  const toggleProjectExpand = (projectId: string) => {
    const nextOpen = !expandedProjectsRef.current[projectId];
    setExpandedProjects((prev) => ({ ...prev, [projectId]: nextOpen }));
    if (nextOpen && !docsCacheRef.current.has(projectId) && projectId !== activeProjectIdRef.current) {
      void fetchProjectDocs(projectId);
    }
  };

  const clickProjectName = (projectId: string) => {
    if (projectId === activeProjectIdRef.current) {
      toggleProjectExpand(projectId);
      return;
    }
    if (!expandedProjectsRef.current[projectId]) {
      setExpandedProjects((prev) => ({ ...prev, [projectId]: true }));
      if (!docsCacheRef.current.has(projectId)) {
        void fetchProjectDocs(projectId);
      }
    }
    switchProject(projectId);
  };

  const nodes = buildDocTree(docs.filter((d) => d.projectId === activeProjectId));
  const directSubdocs = selectedDoc
    ? selectedDocProjectDocs
        .filter((d) => d.parentId === selectedDoc.id)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((d) => ({ id: d.id, title: d.title }))
    : [];
  const showDerivedSubdocs =
    !!selectedDoc &&
    selectedDoc.showSubdocs !== false &&
    directSubdocs.length > 0 &&
    !hasSubdocsBlock(selectedDoc.contentMdx);

  const toggleShowSubdocs = async (docId: string) => {
    const target = findDocAnywhere(docId);
    if (!target) return;
    const next = target.showSubdocs === false;
    setDocs((prev) => {
      const updated = prev.map((d) => (d.id === docId ? { ...d, showSubdocs: next } : d));
      if (activeProjectIdRef.current) {
        docsCacheRef.current.set(activeProjectIdRef.current, updated);
      }
      return updated;
    });
    if (target.projectId !== activeProjectIdRef.current) {
      const cached = docsCacheRef.current.get(target.projectId);
      if (cached) {
        docsCacheRef.current.set(
          target.projectId,
          cached.map((d) => (d.id === docId ? { ...d, showSubdocs: next } : d))
        );
        setCacheTick((v) => v + 1);
      }
    }
    try {
      await api.updateDoc(docId, { showSubdocs: next });
    } catch (e) {
      console.error(e);
    }
  };

  const insertSubdocsBlock = (docId: string) => {
    if (docId !== selectedIdRef.current) return;
    setInsertRequest((current) => ({
      markdown: "<Subdocs />\n",
      nonce: (current?.nonce ?? 0) + 1,
    }));
  };

  const statusLabel: Record<EditorSaveState["status"], string> = {
    idle: "",
    dirty: t("common.dirty"),
    saving: t("common.saving"),
    saved: t("common.saved"),
    error: t("common.error"),
  };

  const clearDrawerInlineStyles = () => {
    if (asideRef.current) {
      asideRef.current.style.transition = "";
      asideRef.current.style.transform = "";
      asideRef.current.style.willChange = "";
    }
    if (backdropRef.current) {
      backdropRef.current.style.transition = "";
      backdropRef.current.style.opacity = "";
      backdropRef.current.style.willChange = "";
    }
  };

  const applyDrawerProgress = (p: number) => {
    if (asideRef.current) {
      asideRef.current.style.transition = "none";
      asideRef.current.style.willChange = "transform";
      asideRef.current.style.transform = `translate3d(${(p - 1) * 100}%, 0, 0)`;
    }
    if (backdropRef.current) {
      backdropRef.current.style.transition = "none";
      backdropRef.current.style.willChange = "opacity";
      backdropRef.current.style.opacity = String(p);
    }
  };

  const finishDrawerSwipe = (e: React.TouchEvent) => {
    const g = drawerSwipeRef.current;
    drawerSwipeRef.current = null;
    clearDrawerInlineStyles();
    setIsDraggingDrawer(false);
    if (!g || g.lockedOut) return;
    if (e.changedTouches.length > 0) {
      const dx = e.changedTouches[0].clientX - g.startX;
      const dy = e.changedTouches[0].clientY - g.startY;
      const horizontal = Math.abs(dx) > Math.abs(dy) * 1.2;
      if (g.mode === "open") {
        if (horizontal && (dx >= EDGE_SWIPE_COMMIT_X || dx / g.width >= DRAWER_COMMIT_RATIO)) {
          setSidebarOpen(true);
        }
      } else {
        if (horizontal && (dx <= -EDGE_SWIPE_COMMIT_X || -dx / g.width >= DRAWER_COMMIT_RATIO)) {
          setSidebarOpen(false);
        }
      }
    }
  };

  return (
    <main
      ref={mainRef}
      data-app="ground"
      onTouchStart={(e) => {
        if (window.innerWidth >= 768 || e.touches.length !== 1) {
          drawerSwipeRef.current = null;
          return;
        }
        const t0 = e.touches[0];
        const width = asideRef.current?.offsetWidth || 256;
        if (!isMobileDrawerOpen) {
          if (t0.clientX <= EDGE_SWIPE_START_X) {
            drawerSwipeRef.current = {
              mode: "open",
              startX: t0.clientX,
              startY: t0.clientY,
              dragging: false,
              lockedOut: false,
              width,
            };
          } else {
            drawerSwipeRef.current = null;
          }
        } else {
          drawerSwipeRef.current = {
            mode: "close",
            startX: t0.clientX,
            startY: t0.clientY,
            dragging: false,
            lockedOut: false,
            width,
          };
        }
      }}
      onTouchMove={(e) => {
        const g = drawerSwipeRef.current;
        if (!g || g.lockedOut || e.touches.length !== 1) return;
        const t0 = e.touches[0];
        const dx = t0.clientX - g.startX;
        const dy = t0.clientY - g.startY;
        if (!g.dragging) {
          if (Math.hypot(dx, dy) < DRAWER_DEADZONE_PX) return;
          const isValidDir =
            g.mode === "open"
              ? dx > 0 && dx > Math.abs(dy) * 1.2
              : dx < 0 && Math.abs(dx) > Math.abs(dy) * 1.2;
          if (!isValidDir) {
            g.lockedOut = true;
            clearDrawerInlineStyles();
            setIsDraggingDrawer(false);
            return;
          }
          g.dragging = true;
          setIsDraggingDrawer(true);
        }
        const p =
          g.mode === "open"
            ? Math.max(0, Math.min(1, dx / g.width))
            : Math.max(0, Math.min(1, 1 + dx / g.width));
        applyDrawerProgress(p);
      }}
      onTouchEnd={finishDrawerSwipe}
      onTouchCancel={finishDrawerSwipe}
      className="relative flex h-dvh overflow-hidden bg-canvas"
    >
      <input
        ref={titleFocusProxyRef}
        type="text"
        aria-hidden="true"
        tabIndex={-1}
        data-testid="ground-title-focus-proxy"
        className="pointer-events-none fixed left-0 top-0 h-px w-px text-base opacity-0"
      />
      {(isMobileDrawerOpen || isDraggingDrawer) && (
        <div
          ref={backdropRef}
          data-testid="ground-sidebar-backdrop"
          aria-hidden="true"
          onClick={() => setSidebarOpen(false)}
          className={`fixed inset-0 z-30 bg-black/40 md:hidden ${
            drawerTransitionsReady
              ? "transition-opacity duration-[var(--motion-duration-normal)] ease-[var(--motion-ease-out)]"
              : ""
          }`}
        />
      )}
      <aside
        ref={asideRef}
        className={`shrink-0 border-r border-subtle bg-surface md:transition-all max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-40 max-md:w-64 max-md:overflow-hidden max-md:rounded-r-2xl max-md:shadow-2xl ${
          drawerTransitionsReady
            ? "max-md:transition-transform max-md:duration-[var(--motion-duration-normal)] max-md:ease-[var(--motion-ease-out)]"
            : "max-md:transition-none"
        } ${
          isDesktopSidebarOpen ? "w-64" : "w-0 overflow-hidden border-r-0"
        } ${
          isMobileDrawerOpen
            ? "max-md:translate-x-0"
            : "max-md:border-r max-md:-translate-x-full max-md:pointer-events-none"
        }`}
      >
        <div className="flex h-full flex-col">
          <div className="topbar-safe flex items-center justify-between border-b border-subtle bg-topbar px-4">
            <AppSwitcher current={{ label: "Ground", path: "/ground" }} />
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="xs" onClick={doCreateProject}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t("ground.projectBtn")}</span>
              </Button>
            </div>
          </div>

          <nav className="flex-1 overflow-y-auto py-2">
            <div className="mb-2 px-2">
              <button
                type="button"
                data-testid="ground-sidebar-home"
                onClick={() => {
                  goHome();
                  if (window.innerWidth < 768) setSidebarOpen(false);
                }}
                className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors ${FOCUS_RING} ${
                  !selectedDocId
                    ? "bg-accent-soft text-accent-ink"
                    : "text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
                }`}
              >
                <Home className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{t("ground.homeTitle")}</span>
              </button>
            </div>
            <div className="space-y-1 px-2">
              {projects.map((p) => {
                const isActive = p.id === activeProjectId;
                const isExpanded = !!expandedProjects[p.id];
                const isLoadingThis = loadingProjectId === p.id || !!loadingProjects[p.id];
                const isEditingProj = editingProjectId === p.id;
                const projectDocsList = isActive
                  ? docs
                  : docsCacheRef.current.get(p.id) ?? [];
                const projectNodes = isActive
                  ? nodes
                  : buildDocTree(projectDocsList);
                return (
                  <div key={p.id}>
                    <div
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setProjectMenu({
                          projectId: p.id,
                          projectName: p.name,
                          x: e.clientX,
                          y: e.clientY,
                        });
                      }}
                      className={`group flex items-center gap-1 rounded-md py-1.5 pl-1.5 pr-2 transition-colors duration-150 ${
                        isActive
                          ? "bg-accent-soft text-accent-ink"
                          : "text-ink-primary hover:bg-surface-hover"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleProjectExpand(p.id);
                        }}
                        aria-label={isExpanded ? t("ground.collapse") : t("ground.expand")}
                        aria-expanded={isExpanded}
                        data-testid={`project-toggle-${p.id}`}
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded text-ink-muted hover:text-ink-primary ${FOCUS_RING}`}
                      >
                        <ChevronRight
                          className={`h-3.5 w-3.5 transition-transform duration-[var(--motion-duration-fast)] ease-[var(--motion-ease-out)] ${
                            isExpanded ? "rotate-90" : ""
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                      {isEditingProj ? (
                        <input
                          autoFocus
                          defaultValue={p.name}
                          onFocus={(e) => e.target.select()}
                          onBlur={(e) => doRenameProject(p.id, p.name, e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                            if (e.key === "Escape") setEditingProjectId(null);
                          }}
                          className={`min-w-0 flex-1 rounded border border-default bg-surface px-1.5 py-0.5 text-sm font-medium text-ink-primary ${FOCUS_RING}`}
                        />
                      ) : (
                        <button
                          onClick={() => clickProjectName(p.id)}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            setEditingProjectId(p.id);
                          }}
                          aria-current={isActive ? "true" : undefined}
                          className={`flex-1 truncate rounded text-left text-sm font-medium ${FOCUS_RING}`}
                        >
                          {p.name}
                        </button>
                      )}
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            switchProject(p.id);
                            setExpandedProjects((prev) => ({ ...prev, [p.id]: true }));
                            createDocAndFocusTitle(() => api.createDoc(p.id));
                          }}
                          className={`rounded p-0.5 text-ink-muted opacity-0 hover:text-ink-primary group-hover:opacity-100 focus-visible:opacity-100 max-md:opacity-100 ${FOCUS_RING}`}
                          aria-label={t("ground.newDocInProject").replace("{name}", p.name)}
                          data-testid={`project-new-doc-${p.id}`}
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const rect = e.currentTarget.getBoundingClientRect();
                            setProjectMenu({
                              projectId: p.id,
                              projectName: p.name,
                              x: rect.left,
                              y: rect.bottom,
                            });
                          }}
                          className={"md:hidden rounded p-0.5 text-ink-muted hover:text-ink-primary " + FOCUS_RING}
                          aria-label={t("ground.actions")}
                          data-testid={`project-actions-${p.id}`}
                        >
                          <MoreVertical className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          onClick={() => doDeleteProject(p.id, p.name)}
                          className={`rounded p-0.5 text-ink-muted opacity-0 hover:text-danger group-hover:opacity-100 focus-visible:opacity-100 max-md:opacity-100 ${FOCUS_RING}`}
                          aria-label={t("ground.deleteProject").replace("{name}", p.name)}
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                    <AccordionTree open={isExpanded}>
                      <div className="ml-3 mt-1 border-l border-subtle pl-1.5">
                        {isLoadingThis && projectNodes.length === 0 ? (
                          <div
                            aria-hidden="true"
                            className="space-y-1.5 py-1.5 pl-2 pr-2"
                          >
                            <div className="h-5 w-3/4 animate-pulse rounded bg-surface-hover/80" />
                            <div className="h-5 w-1/2 animate-pulse rounded bg-surface-hover/60" />
                            <div className="h-5 w-2/3 animate-pulse rounded bg-surface-hover/50" />
                          </div>
                        ) : (
                          <div key={p.id} className="ground-tree-enter">
                            <DocTree
                          nodes={projectNodes}
                          selectedId={selectedDocId}
                          onSelect={(docId) => {
                            switchProject(p.id);
                            openDoc(docId);
                          }}
                          onCreateChild={(parentId) => {
                            switchProject(p.id);
                            createDocAndFocusTitle(() => api.createChildDoc(parentId));
                          }}
                          onDelete={(docId, descendants) => {
                            const d = projectDocsList.find((x) => x.id === docId);
                            doDeleteDoc(docId, d?.title || t("ground.untitled"), descendants);
                          }}
                          onRename={(docId, title) =>
                            refreshAfter(async () => {
                              await api.updateDoc(docId, { title });
                            })
                          }
                          onDuplicate={doDuplicateDoc}
                          onCopyLink={copyDocLink}
                          onToggleSubdocs={toggleShowSubdocs}
                          onInsertSubdocs={insertSubdocsBlock}
                          onReorder={(docId, targetParentId, newSortOrder) => {
                            const applyOptimistic = (list: Document[]): Document[] => {
                              const moved = list.find((d) => d.id === docId);
                              if (!moved) return list;
                              const siblings = list
                                .filter((d) => d.parentId === targetParentId && d.id !== docId)
                                .sort((a, b) => a.sortOrder - b.sortOrder);
                              const clamped = Math.max(0, Math.min(newSortOrder, siblings.length));
                              siblings.splice(clamped, 0, { ...moved, parentId: targetParentId });
                              const orderById = new Map(siblings.map((d, idx) => [d.id, idx]));
                              return list.map((d) =>
                                orderById.has(d.id)
                                  ? { ...d, parentId: targetParentId, sortOrder: orderById.get(d.id)! }
                                  : d
                              );
                            };
                            if (p.id === activeProjectIdRef.current) {
                              setDocs((prev) => {
                                const next = applyOptimistic(prev);
                                docsCacheRef.current.set(p.id, next);
                                return next;
                              });
                            } else {
                              const cached = docsCacheRef.current.get(p.id);
                              if (cached) {
                                docsCacheRef.current.set(p.id, applyOptimistic(cached));
                                setCacheTick((v) => v + 1);
                              }
                            }
                            return refreshAfter(async () => {
                              await api.moveDoc(docId, { newParentId: targetParentId, newSortOrder });
                            });
                          }}
                          onMoveToProject={(docId, projectId) =>
                            refreshAfter(async () => {
                              await api.moveDocToProject(docId, projectId);
                            })
                          }
                          otherProjects={projects.filter((other) => other.id !== p.id)}
                        />
                          </div>
                        )}
                        <button
                          onClick={() => {
                            switchProject(p.id);
                            createDocAndFocusTitle(() => api.createDoc(p.id));
                          }}
                          data-testid={`project-new-doc-root-${p.id}`}
                          className={`mt-0.5 flex w-full items-center gap-1 rounded-md px-2.5 py-1 text-left text-xs text-ink-muted hover:bg-surface-hover hover:text-ink-primary ${FOCUS_RING}`}
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{t("ground.newDoc")}</span>
                        </button>
                      </div>
                    </AccordionTree>
                  </div>
                );
              })}
            </div>
          </nav>
        </div>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header
          {...topbarSwipe}
          className="topbar-safe max-md:fixed max-md:inset-x-0 max-md:top-0 max-md:z-20 flex items-center justify-between gap-2 border-b border-subtle bg-topbar px-3 md:px-4"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2 md:gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSidebarOpen((v) => !(v ?? (window.innerWidth >= 768)))}
              aria-label={sidebarToggleOpen ? t("ground.hideSidebar") : t("ground.showSidebar")}
              aria-pressed={sidebarToggleOpen}
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </Button>
            {!isMobileDrawerOpen && (
              <div className="shrink-0 md:hidden">
                <AppSwitcher current={{ label: "Ground", path: "/ground" }} />
              </div>
            )}
            {selectedDoc && (
              <>
                <button
                  type="button"
                  data-testid="ground-header-home"
                  onClick={goHome}
                  className={`hidden md:inline shrink-0 rounded px-1.5 py-0.5 text-xs font-medium text-ink-muted hover:bg-surface-hover hover:text-ink-primary ${FOCUS_RING}`}
                >
                  Ground
                </button>
                <span className="hidden md:inline shrink-0 text-xs text-ink-muted">/</span>
              </>
            )}
            {selectedDoc && (
              <nav
                aria-label="breadcrumb"
                data-testid="ground-breadcrumb"
                className="flex min-w-0 items-center gap-1 truncate text-sm"
              >
                {(() => {
                  const docProject = projects.find((p) => p.id === selectedDoc.projectId);
                  const path = docPathItems(selectedDocProjectDocs, selectedDocId, t("ground.untitled"));
                  const parent = path.length > 1 ? path[path.length - 2] : null;
                  return (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          if (parent) openDoc(parent.id);
                          else setSidebarOpen(true);
                        }}
                        aria-label={parent ? parent.title : t("ground.backToTree")}
                        data-testid="ground-mobile-breadcrumb-back"
                        className={`inline-flex md:hidden shrink-0 items-center gap-0.5 rounded px-1 py-0.5 text-ink-secondary hover:bg-surface-hover hover:text-ink-primary ${FOCUS_RING}`}
                      >
                        <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <span className="hidden md:inline truncate font-medium text-ink-primary">
                        {docProject?.name ?? t("ground.noProject")}
                      </span>
                      {path.map((item, i) => {
                        const isLast = i === path.length - 1;
                        return (
                          <span
                            key={item.id}
                            className={`${
                              isLast ? "flex" : "hidden md:flex"
                            } min-w-0 items-center gap-1`}
                          >
                            <span className="hidden md:inline shrink-0 text-ink-muted">/</span>
                            {!isLast ? (
                              <button
                                type="button"
                                onClick={() => openDoc(item.id)}
                                className={`truncate rounded px-1 text-ink-secondary hover:bg-surface-hover hover:text-ink-primary ${FOCUS_RING}`}
                              >
                                {item.title}
                              </button>
                            ) : (
                              <span className="truncate font-medium md:font-normal text-ink-primary md:text-ink-secondary">
                                {item.title}
                              </span>
                            )}
                          </span>
                        );
                      })}
                    </>
                  );
                })()}
              </nav>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5 md:gap-4">
            <CommandPaletteButton />
            {selectedDoc && (
              <>
                <span
                  className={`text-xs ${
                    saveState.status === "error"
                      ? "text-danger"
                      : saveState.status === "saving"
                        ? "text-warning"
                        : "text-ink-muted"
                  }`}
                >
                  {statusLabel[saveState.status]}
                </span>
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => copyDocLink(selectedDoc.id)}
                  aria-label={t("ground.copyLink")}
                  title={copiedDocId === selectedDoc.id ? t("ground.copiedLink") : t("ground.copyLink")}
                >
                  {copiedDocId === selectedDoc.id ? (
                    <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                  ) : (
                    <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </Button>
              </>
            )}
            <button
              className={`hidden md:flex items-center gap-1 rounded-md border border-default bg-surface px-1.5 py-1 text-xs text-ink-secondary hover:bg-surface-hover ${FOCUS_RING}`}
              onClick={() =>
                setEditorWidth((w) => (w === "centered" ? "full" : "centered"))
              }
              aria-label={t("ground.editorWidth")}
              data-testid="ground-editor-width-toggle"
            >
              <span
                className={`rounded px-1.5 py-0.5 ${
                  editorWidth === "centered"
                    ? "bg-surface-inverse text-text-inverse"
                    : "text-ink-muted"
                }`}
              >
                {t("ground.widthCentered")}
              </span>
              <span
                className={`rounded px-1.5 py-0.5 ${
                  editorWidth === "full"
                    ? "bg-surface-inverse text-text-inverse"
                    : "text-ink-muted"
                }`}
              >
                {t("ground.widthFull")}
              </span>
            </button>
            <div
              role="group"
              aria-label={t("ground.editorMode")}
              className={`${
                isEscapedReviewOpen ? "hidden" : "hidden md:flex"
              } items-center gap-1 rounded-md border border-default bg-surface p-1 text-xs text-ink-secondary`}
            >
              {(
                [
                  { id: "wysiwyg", label: t("ground.editorModeRendered") },
                  { id: "raw", label: t("ground.editorModeRaw") },
                  { id: "split", label: t("ground.editorModeSplit") },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  disabled={isEscapedReviewOpen}
                  aria-pressed={editorMode === m.id}
                  onClick={() => setEditorMode(m.id)}
                  className={`rounded px-1.5 py-0.5 transition-colors ${FOCUS_RING} ${
                    editorMode === m.id
                      ? "bg-surface-inverse text-text-inverse"
                      : "text-ink-muted hover:bg-surface-hover hover:text-ink-primary"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </header>
        <div className="topbar-safe shrink-0 md:hidden" aria-hidden="true" />

        <div className="flex flex-1 flex-col overflow-hidden">
          {selectedDoc ? (
            <div className="flex-1 overflow-hidden p-0 md:p-4">
              <div className="flex h-full flex-col overflow-hidden rounded-none border-0 bg-surface md:rounded-xl md:border md:border-subtle md:shadow-sm">
                <div className="flex-1 overflow-y-auto px-3 md:px-6">
                  <div
                    key={selectedDoc.id}
                    data-testid="ground-doc-column"
                    onPaste={handleDocPaste}
                    className={`ground-doc-enter flex w-full flex-col py-3 md:py-4 ${
                      isEscapedReviewOpen ? "min-h-full" : "h-full"
                    } ${
                      editorMode === "wysiwyg" && editorWidth === "centered"
                        ? "mx-auto max-w-4xl"
                        : ""
                    }`}
                  >
                    <div className="mb-2 flex items-center gap-2">
                      <input
                        ref={titleInputRef}
                        key={selectedDoc.id}
                        defaultValue={selectedDoc.title}
                        placeholder={t("ground.titlePlaceholder")}
                        className={`min-w-0 flex-1 rounded bg-transparent px-2 py-1 text-2xl font-semibold text-ink-primary placeholder:text-ink-muted ${FOCUS_RING}`}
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
                          if (e.key === "Enter" || e.key === "Escape")
                            (e.target as HTMLInputElement).blur();
                        }}
                      />
                      {!isEscapedReviewOpen && (
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={!contentNonEmpty}
                          onClick={() => {
                            const live = liveContentRef.current;
                            void copyDocContent(
                              live?.docId === selectedDoc.id ? live.content : selectedDoc.contentMdx,
                            );
                          }}
                          aria-label={
                            copiedContent
                              ? t("ground.copiedContent")
                              : t("ground.copyContent")
                          }
                          title={
                            copiedContent
                              ? t("ground.copiedContent")
                              : t("ground.copyContent")
                          }
                          data-testid="ground-copy-content"
                        >
                          {copiedContent ? (
                            <Check className="h-4 w-4 text-success" aria-hidden="true" />
                          ) : (
                            <Copy className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                          )}
                        </Button>
                      )}
                      <div ref={docSettingsRef} className="relative shrink-0">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setDocSettingsOpen((v) => !v)}
                          aria-label={t("ground.docSettings")}
                          title={t("ground.docSettings")}
                          aria-expanded={docSettingsOpen}
                          aria-haspopup="menu"
                        >
                          <Settings className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                        </Button>
                        {docSettingsOpen && (
                          <Popover
                            role="menu"
                            aria-label={t("ground.docSettings")}
                            className="absolute right-0 top-full z-30 mt-1 min-w-52 p-1 text-sm"
                          >
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setDocSettingsOpen(false);
                                void toggleShowSubdocs(selectedDoc.id);
                              }}
                              className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-ink-primary hover:bg-surface-hover ${FOCUS_RING}`}
                            >
                              {selectedDoc.showSubdocs !== false ? (
                                <EyeOff className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                              ) : (
                                <Eye className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                              )}
                              <span>
                                {selectedDoc.showSubdocs !== false
                                  ? t("ground.hideSubdocs")
                                  : t("ground.showSubdocs")}
                              </span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setDocSettingsOpen(false);
                                insertSubdocsBlock(selectedDoc.id);
                              }}
                              className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-ink-primary hover:bg-surface-hover ${FOCUS_RING}`}
                            >
                              <FileText className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                              <span>{t("ground.insertSubdocs")}</span>
                            </button>
                          </Popover>
                        )}
                      </div>
                    </div>
                    {showDerivedSubdocs && (
                      <section
                        aria-label={t("ground.subdocs")}
                        data-testid="doc-subdocs-section"
                        className="mb-3"
                      >
                        <SubdocsList subdocs={directSubdocs} onSelect={openDoc} />
                      </section>
                    )}
                    <div className="min-h-0 flex-1">
                      <SubdocsContext.Provider value={{ subdocs: directSubdocs, onSelect: openDoc }}>
                        <MarkdownEditor
                          key={selectedDoc.id}
                          docId={selectedDoc.id}
                          contentMdx={selectedDoc.contentMdx}
                          mode={editorMode}
                          onSaveStateChange={onEditorSaveStateChange}
                          insertRequest={insertRequest}
                          onEscapedReviewChange={setIsEscapedReviewOpen}
                          onContentChange={(content) => {
                            liveContentRef.current = { docId: selectedDoc.id, content };
                            setContentNonEmpty(content.trim().length > 0);
                          }}
                          onUploadImage={async (file) => {
                            const att = await api.uploadAttachment("document", selectedDoc.id, file);
                            setAttachmentsNonce((n) => n + 1);
                            return att.url;
                          }}
                          onCreateTask={(selectedText) =>
                            void createTask(selectedDoc.id, selectedText)
                          }
                          onInsertTask={(selectedText) =>
                            void insertTask(selectedDoc.id, selectedText)
                          }
                          onSave={(contentMdx) =>
                            saveDocContent(selectedDoc.id, selectedDoc.contentMdx, contentMdx)
                          }
                        />
                      </SubdocsContext.Provider>
                    </div>
                  </div>
                </div>
                {!isEscapedReviewOpen && (
                  <>
                    <div
                      className={`w-full px-3 pb-2 md:px-6 ${
                        editorMode === "wysiwyg" && editorWidth === "centered"
                          ? "mx-auto max-w-4xl"
                          : ""
                      }`}
                    >
                      <AttachmentTray
                        entityType="document"
                        entityId={selectedDoc.id}
                        refreshKey={attachmentsNonce}
                      />
                    </div>
                    <div
                      className={`w-full max-md:px-2 max-md:pb-[max(0.75rem,env(safe-area-inset-bottom))] ${
                        editorMode === "wysiwyg" && editorWidth === "centered"
                          ? "mx-auto max-w-4xl md:px-6"
                          : ""
                      }`}
                    >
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
                  </>
                )}
              </div>
            </div>
          ) : (
            <div className="ground-doc-enter flex flex-1 flex-col overflow-hidden">
              <GroundHome
                refreshKey={homeRefreshNonce}
                onOpenDoc={openDocFromHome}
                onOpenProject={openProjectFromHome}
                onCreateProject={doCreateProject}
                onCreateDocInProject={(projectId) => {
                  noAutoSelectRef.current = false;
                  setActiveProjectId(projectId);
                  void createDocAndFocusTitle(() => api.createDoc(projectId));
                }}
              />
            </div>
          )}
        </div>
      </section>

      {createProjectOpen && (
        <Dialog
          onClose={() => setCreateProjectOpen(false)}
          ariaLabel={t("ground.newProject")}
        >
          <h2 className="mb-3 text-base font-semibold text-ink-primary">
            {t("ground.newProject")}
          </h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitCreateProject();
            }}
          >
            <Input
              autoFocus
              value={newProjectName}
              onChange={(e) => setNewProjectName(e.target.value)}
              placeholder={t("ground.projectName")}
              aria-label={t("ground.projectName")}
              className="mb-4 w-full"
            />
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                size="md"
                onClick={() => setCreateProjectOpen(false)}
              >
                {t("common.cancel")}
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="md"
                disabled={!newProjectName.trim()}
              >
                {t("common.create")}
              </Button>
            </div>
          </form>
        </Dialog>
      )}

      {removedTasks.length > 0 && (
        <ConfirmDialog
          title={t("ground.removedTaskTitle")}
          confirmLabel={t("ground.removedTaskConfirm")}
          body={t("ground.removedTaskBody")}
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
          onConfirm={() => {
            const onConfirm = confirm.onConfirm;
            setConfirm(null);
            onConfirm();
          }}
          onCancel={() => setConfirm(null)}
        />
      )}

      {projectMenu && (
        <ContextMenu
          x={projectMenu.x}
          y={projectMenu.y}
          onClose={() => setProjectMenu(null)}
          items={[
            {
              label: t("ground.newDoc"),
              icon: <Plus className="h-3.5 w-3.5" aria-hidden="true" />,
              onSelect: () => {
                setExpandedProjects((prev) => ({ ...prev, [projectMenu.projectId]: true }));
                setActiveProjectId(projectMenu.projectId);
                createDocAndFocusTitle(() => api.createDoc(projectMenu.projectId));
              },
            },
            {
              label: t("ground.rename"),
              icon: <Pencil className="h-3.5 w-3.5" aria-hidden="true" />,
              onSelect: () => setEditingProjectId(projectMenu.projectId),
            },
            {
              label: t("ground.delete"),
              icon: <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />,
              danger: true,
              onSelect: () =>
                doDeleteProject(projectMenu.projectId, projectMenu.projectName),
            },
          ]}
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
