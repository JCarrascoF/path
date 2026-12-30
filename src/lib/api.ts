import type { AttachmentEntityType, AttachmentItem } from "./attachment-types";

export type { AttachmentEntityType, AttachmentItem };

export type Project = {
  id: string;
  name: string;
  createdAt: Date;
  updatedAt: Date;
};

export type Document = {
  id: string;
  title: string;
  contentMdx: string;
  parentId: string | null;
  projectId: string;
  sortOrder: number;
  showSubdocs: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type ProjectWithDocs = Project & { docs: Document[] };

export type GroundHomeRecentDoc = {
  id: string;
  title: string;
  projectId: string;
  projectName: string;
  updatedAt: string;
  excerpt: string;
};

export type GroundHomeProject = {
  id: string;
  name: string;
  docCount: number;
  lastActivityAt: string;
  latestDocId: string | null;
};

export type GroundHomeData = {
  recentDocs: GroundHomeRecentDoc[];
  projects: GroundHomeProject[];
};

import type { LinkPreview } from "@/lib/hazeLinkPreview";

export type HazeTag = {
  id: string;
  name: string;
  color?: string | null;
  source?: "manual" | "auto";
};

export type AutoTagConfig = {
  jevConfigured: boolean;
  llmConfigured: boolean;
  jevEnabled: boolean;
  jevUrl: string;
  jevModel: string;
  hasJevApiKey?: boolean;
  jevProtocol: "systemone" | "chat";
  llmEnabled: boolean;
  llmUrl: string;
  llmModel: string;
  hasLlmApiKey?: boolean;
  thresholdAuto: number;
  thresholdSuggest: number;
  maxAutoTags: number;
  timeoutMs: number;
  reviewIntervalMin?: number;
  inspectorEnabled?: boolean;
  debugLogsEnabled?: boolean;
  hfBaseUrl?: string;
  hasHfToken?: boolean;
  maxAttachmentMb?: number;
  envLocked?: {
    debugLogsEnabled?: boolean;
    reviewIntervalMin?: boolean;
    hfBaseUrl?: boolean;
    hfToken?: boolean;
    maxAttachmentMb?: boolean;
  };
  hasDbOverrides?: boolean;
};

export type AutoTagConfigUpdate = {
  jevEnabled?: boolean;
  jevUrl?: string;
  jevModel?: string;
  jevApiKey?: string;
  jevProtocol?: "systemone" | "chat";
  llmEnabled?: boolean;
  llmUrl?: string;
  llmModel?: string;
  llmApiKey?: string;
  thresholdAuto?: number;
  thresholdSuggest?: number;
  maxAutoTags?: number;
  timeoutMs?: number;
  reviewIntervalMin?: number;
  inspectorEnabled?: boolean;
  debugLogsEnabled?: boolean;
  hfBaseUrl?: string;
  hfToken?: string;
  maxAttachmentMb?: number;
};

export type AutoTagRunRecord = {
  id: string;
  kind?: "auto-tag" | "suggest-color" | "catalog-audit";
  hazeId: string;
  excerpt: string;
  startedAt: string;
  durationMs: number;
  status: "running" | "completed" | "skipped" | "error";
  reason?: string;
  jev?: {
    model: string;
    protocol: string;
    thresholdAuto: number;
    thresholdSuggest: number;
    durationMs?: number;
    request?: unknown;
    rawOutput?: string;
    scores: { tagName: string; probability: number; selected: boolean }[];
    error?: string;
  };
  llm?: {
    model: string;
    durationMs?: number;
    request?: unknown;
    generatedTags: string[];
    appliedTags: string[];
    rawOutput?: string;
    error?: string;
  };
};

export type ModelDownloadStatus = "queued" | "downloading" | "completed" | "cancelled" | "error";

export type ModelDownloadRecord = {
  id: string;
  repo: string;
  filename: string;
  basename: string;
  downloadedBytes: number;
  totalBytes: number | null;
  percent: number | null;
  status: ModelDownloadStatus;
  error?: string;
  updatedAt: string;
};

export type HfInspectedFile = {
  filename: string;
  basename: string;
  sizeBytes: number | null;
  alreadyDownloaded: boolean;
};

export type LocalModelFile = {
  filename: string;
  sizeBytes: number;
  updatedAt: string;
};

export type AutoTagStatus = {
  configured: boolean;
  llmConfigured: boolean;
  running: boolean;
  reviewRunning: boolean;
  queueLength: number;
  currentHazeId: string | null;
  activeStage: "link-preview" | "jev" | "llm" | "review" | null;
  recentRuns: AutoTagRunRecord[];
  modelDownloads?: ModelDownloadRecord[];
};

export type HazeDeskPreviewItem = {
  id: string;
  color: string | null;
  contentWeight: number;
  tagIds?: string[];
  posX?: number | null;
  posY?: number | null;
  posZ?: number;
};

export type HazeDesk = {
  id: string;
  name: string | null;
  order: number;
  hazeCount: number;
  hazes?: HazeDeskPreviewItem[];
};

export type Haze = {
  id: string;
  contentMdx: string;
  linkPreview?: LinkPreview | null;
  deskId: string;
  posX?: number | null;
  posY?: number | null;
  posZ?: number;
  createdAt: string;
  updatedAt: string;
  tags: HazeTag[];
  attachmentsCount?: number;
  previewImageUrl?: string | null;
};

export type Tag = {
  id: string;
  name: string;
  color?: string | null;
};

export type SummitPriority = "low" | "medium" | "high";

export type SummitTag = { id: string; name: string; color: string | null };

export type SummitCard = {
  id: string;
  title: string;
  /** Solo lo expone el tablero: el filtro de texto busca aquí (filtering.md R1). */
  descriptionMdx?: string;
  priority: SummitPriority | null;
  dueDate: string | null;
  completedAt: string | null;
  sortOrder: number;
  columnId: string;
  sourceDocumentId: string | null;
  tags: SummitTag[];
  commentsCount?: number;
  attachmentsCount?: number;
};

/** Card con su columna: es lo que pinta el bloque `<Task>` de un documento. */
export type SummitCardWithColumn = SummitCard & {
  column: { id: string; name: string; isDone: boolean };
};

export type SummitColumn = {
  id: string;
  name: string;
  sortOrder: number;
  isDone: boolean;
  cards: SummitCard[];
};

export type SummitBoard = { columns: SummitColumn[]; archived?: SummitCard[] };

/** Orden explícito de las cards en el tablero (filtering.md §3). */
export type SummitOrder = "manual" | "dueDate" | "priority";

/** Criterios de una vista guardada (technical.md §6). */
export type SavedViewCriteria = {
  tagIds: string[];
  text: string;
  order: SummitOrder;
  includeArchived: boolean;
};

export type SavedView = { id: string; name: string; criteria: SavedViewCriteria };

export type CardComment = { id: string; body: string; createdAt: string };

/** Tarea derivada de un documento: card de Summit con ese origen (doc-tasks.md R1). */
export type DocTask = {
  id: string;
  title: string;
  priority: SummitPriority | null;
  dueDate: string | null;
  archived: boolean;
  column: { id: string; name: string; isDone: boolean };
};

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      if (body?.error) message = body.error;
    } catch {
      // ignore parse errors
    }
    throw new Error(message);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

const json = (data: unknown): RequestInit => ({
  method: "PUT",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(data),
});

const post = (data: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(data),
});

const patch = (data: unknown): RequestInit => ({
  method: "PATCH",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(data),
});

export const api = {
  // Projects
  getProjects: () => request<Project[]>("/api/projects"),
  getGroundHome: () => request<GroundHomeData>("/api/ground/home"),
  getProject: (id: string) => request<ProjectWithDocs>(`/api/projects/${id}`),
  createProject: (name: string) =>
    request<Project>("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    }),
  updateProject: (id: string, name: string) =>
    request<Project>(`/api/projects/${id}`, json({ name })),
  deleteProject: (id: string) =>
    request<void>(`/api/projects/${id}`, { method: "DELETE" }),

  // Hazes
  getHaze: (id: string) => request<Haze>(`/api/hazes/${id}`),
  getHazes: (params?: {
    q?: string;
    tagsSelected?: string[];
    tagsExcluded?: string[];
    untagged?: boolean;
    dateFrom?: string;
    dateTo?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.q) qs.set("q", params.q);
    if (params?.tagsSelected?.length) qs.set("tagsSelected", params.tagsSelected.join(","));
    if (params?.tagsExcluded?.length) qs.set("tagsExcluded", params.tagsExcluded.join(","));
    if (params?.untagged) qs.set("untagged", "true");
    if (params?.dateFrom) qs.set("dateFrom", params.dateFrom);
    if (params?.dateTo) qs.set("dateTo", params.dateTo);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<Haze[]>(`/api/hazes${suffix}`);
  },
  createHaze: (data: { contentMdx: string; tagIds?: string[]; deskId?: string }) =>
    request<Haze>("/api/hazes", post(data)),
  updateHaze: (
    id: string,
    data: {
      contentMdx?: string;
      tagIds?: string[];
      deskId?: string;
      posX?: number | null;
      posY?: number | null;
      posZ?: number;
    }
  ) =>
    request<Haze>(`/api/hazes/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  deleteHaze: (id: string) =>
    request<{ ok: boolean }>(`/api/hazes/${id}`, { method: "DELETE" }),
  mergeHazes: (hazeIds: string[]) =>
    request<Haze>("/api/hazes/merge", post({ hazeIds })),
  groundHaze: (id: string, target: { projectId?: string; projectName?: string }) =>
    request<{ docId: string }>(`/api/hazes/${id}/ground`, post(target)),
  groundHazes: (hazeIds: string[], target: { projectId?: string; projectName?: string }) =>
    request<{ docIds: string[] }>("/api/hazes/ground-batch", post({ hazeIds, ...target })),

  // Haze Desks
  getHazeDesks: () => request<HazeDesk[]>("/api/haze-desks"),
  createHazeDesk: (name?: string) =>
    request<HazeDesk>("/api/haze-desks", post(name !== undefined ? { name } : {})),
  renameHazeDesk: (id: string, name: string | null) =>
    request<HazeDesk>(`/api/haze-desks/${id}`, patch({ name })),
  resetHazeDeskLayout: (id: string) =>
    request<HazeDesk>(`/api/haze-desks/${id}`, patch({ resetLayout: true })),
  deleteHazeDesk: (id: string) =>
    request<{ ok: boolean }>(`/api/haze-desks/${id}`, { method: "DELETE" }),
  moveHazesToDesk: (hazeIds: string[], targetDeskId: string) =>
    request<{ ok: boolean }>("/api/haze-desks/move-hazes", post({ hazeIds, targetDeskId })),
  mergeHazeDesks: (sourceDeskIds: string[], targetDeskId: string) =>
    request<{ ok: boolean; targetDeskId: string }>(
      "/api/haze-desks/merge",
      post({ sourceDeskIds, targetDeskId })
    ),
  groupHazeDesksByTags: () =>
    request<{ ok: boolean }>("/api/haze-desks/group-by-tags", post({})),
  splitHazeDeskOverflow: (
    sourceDeskId: string,
    chunks: { name: string | null; hazeIds: string[] }[]
  ) =>
    request<{ ok: boolean }>(
      "/api/haze-desks/split-overflow",
      post({ sourceDeskId, chunks })
    ),

  // Tags
  getTags: () => request<Tag[]>("/api/tags"),
  createTag: (name: string, color?: string | null) =>
    request<Tag>("/api/tags", post(color !== undefined ? { name, color } : { name })),
  updateTagColor: (id: string, color: string | null) =>
    request<Tag>(`/api/tags/${id}`, patch({ color })),
  unlinkHazeTag: (hazeId: string, tagId: string) =>
    request<{ ok: boolean; tags: HazeTag[] }>(`/api/hazes/${hazeId}/tags/${tagId}`, {
      method: "DELETE",
    }),

  // Auto-tagging config, status & review
  getAutoTagConfig: () => request<AutoTagConfig>("/api/auto-tag/config"),
  getAutoTagStatus: () => request<AutoTagStatus>("/api/auto-tag/status"),
  updateAutoTagConfig: (data: AutoTagConfigUpdate) =>
    request<AutoTagConfig>("/api/auto-tag/config", patch(data)),
  resetAutoTagConfig: () =>
    request<AutoTagConfig>("/api/auto-tag/config", { method: "DELETE" }),
  probeAutoTagModels: (url: string, opts?: { target?: "jev" | "llm"; apiKey?: string }) =>
    request<{ ok: boolean; models: string[]; error?: string }>(
      "/api/auto-tag/models",
      post({ url, ...(opts?.target ? { target: opts.target } : {}), ...(opts?.apiKey ? { apiKey: opts.apiKey } : {}) })
    ),
  triggerAutoTagReview: (options?: {
    includeUntagged?: boolean;
    asyncHazeQueue?: boolean;
  }) =>
    request<{ evaluatedHazes: number; prunedAutoTags: number; createdProposals: number }>(
      "/api/auto-tag/review",
      post(options ?? {})
    ),
  retagHaze: (id: string) =>
    request<{ queued: boolean; configured: boolean }>(
      `/api/hazes/${id}/auto-tag`,
      post({})
    ),
  clearAutoTagRuns: () =>
    request<AutoTagStatus>("/api/auto-tag/status", { method: "DELETE" }),
  inspectHfRepo: (repo: string) =>
    request<{
      repo: string;
      files: HfInspectedFile[];
      warning: string | null;
    }>("/api/auto-tag/hf/inspect", post({ repo })),
  startHfDownload: (repo: string, filename: string) =>
    request<{
      download: ModelDownloadRecord;
      alreadyExists: boolean;
      alreadyActive: boolean;
    }>("/api/auto-tag/hf/download", post({ repo, filename })),
  cancelHfDownload: (filename: string) =>
    request<{ cancelled: boolean; download: ModelDownloadRecord }>(
      `/api/auto-tag/hf/download?filename=${encodeURIComponent(filename)}`,
      { method: "DELETE" }
    ),
  getLocalModels: () =>
    request<{
      modelsDir: string;
      models: LocalModelFile[];
      downloads: ModelDownloadRecord[];
    }>("/api/auto-tag/local-models"),
  deleteLocalModel: (filename: string) =>
    request<{ deleted: string }>(
      `/api/auto-tag/local-models?filename=${encodeURIComponent(filename)}`,
      { method: "DELETE" }
    ),

  // Summit — tablero (docs/summit/spec/board.md)
  getBoard: (params?: { includeArchived?: boolean; order?: SummitOrder }) => {
    const query = new URLSearchParams();
    if (params?.includeArchived) query.set("includeArchived", "1");
    if (params?.order && params.order !== "manual") query.set("order", params.order);
    const suffix = query.toString();
    return request<SummitBoard>(`/api/summit/board${suffix ? `?${suffix}` : ""}`);
  },
  createColumn: (name: string) => request<SummitColumn>("/api/columns", post({ name })),
  updateColumn: (id: string, data: { name?: string; isDone?: boolean }) =>
    request<SummitColumn>(`/api/columns/${id}`, patch(data)),
  moveColumn: (id: string, position: number) =>
    request<SummitColumn>(`/api/columns/${id}/move`, patch({ position })),
  deleteColumn: (id: string, moveToColumnId?: string) =>    request<{ ok: boolean }>(`/api/columns/${id}`, {
      method: "DELETE",
      ...(moveToColumnId
        ? {
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ moveToColumnId }),
          }
        : {}),
    }),
  moveCard: (id: string, data: { columnId: string; position: number }) =>
    request<SummitCard>(`/api/cards/${id}/move`, patch(data)),
  /** Card con su columna, para el bloque `<Task>` (doc-tasks.md R9). */
  getCard: (id: string) => request<SummitCardWithColumn>(`/api/cards/${id}`),
  createCard: (data: { columnId: string; title?: string; sourceDocumentId?: string }) =>
    request<SummitCard>("/api/cards", post(data)),
  updateCard: (
    id: string,
    data: {
      title?: string;
      descriptionMdx?: string;
      priority?: SummitPriority | null;
      dueDate?: string | null;
      tagIds?: string[];
      sourceDocumentId?: string | null;
    }
  ) => request<SummitCard>(`/api/cards/${id}`, patch(data)),
  archiveCards: (ids: string[]) =>
    request<{ ok: boolean; count: number }>("/api/cards/batch", post({ ids, action: "archive" })),
  unarchiveCards: (ids: string[]) =>
    request<{ ok: boolean; count: number }>("/api/cards/batch", post({ ids, action: "unarchive" })),
  batchUpdateCards: (data: {
    ids: string[];
    priority?: SummitPriority | null;
    dueDate?: string | null;
    addTagIds?: string[];
    removeTagIds?: string[];
  }) => request<SummitCard[]>("/api/cards/batch", patch(data)),
  batchMoveCards: (data: { ids: string[]; columnId: string; position?: number }) =>
    request<{ ok: boolean; count: number }>("/api/cards/batch/move", patch(data)),
  deleteCard: (id: string) =>
    request<{ ok: boolean }>(`/api/cards/${id}`, { method: "DELETE" }),
  deleteCards: (ids: string[]) =>
    request<{ ok: boolean; count: number }>("/api/cards/batch", post({ ids, action: "delete" })),
  unarchiveCard: (id: string) =>
    request<SummitCard>(`/api/cards/${id}/unarchive`, { method: "POST" }),

  // Summit — vistas guardadas (filtering.md §2)
  getSavedViews: () => request<SavedView[]>("/api/saved-views"),
  createSavedView: (name: string, criteria: SavedViewCriteria) =>
    request<SavedView>("/api/saved-views", post({ name, criteria })),
  deleteSavedView: (id: string) =>
    request<{ ok: boolean }>(`/api/saved-views/${id}`, { method: "DELETE" }),

  // Summit — comentarios (card-detail.md §3)
  getComments: (cardId: string) =>
    request<CardComment[]>(`/api/cards/${cardId}/comments`),
  createComment: (cardId: string, body: string) =>
    request<CardComment>(`/api/cards/${cardId}/comments`, post({ body })),
  updateComment: (id: string, body: string) =>
    request<CardComment>(`/api/comments/${id}`, patch({ body })),
  deleteComment: (id: string) =>
    request<{ ok: boolean }>(`/api/comments/${id}`, { method: "DELETE" }),

  // Documents
  getDoc: (id: string) => request<Document>(`/api/docs/${id}`),
  /** Tareas derivadas del documento (docs/ground/spec/doc-tasks.md R1). */
  getDocTasks: (id: string) => request<DocTask[]>(`/api/docs/${id}/tasks`),
  createDoc: (projectId: string, title?: string) =>
    request<Document>(`/api/projects/${projectId}/docs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(title ? { title } : {}),
    }),
  createChildDoc: (parentId: string, title?: string) =>
    request<Document>(`/api/docs/${parentId}/children`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(title ? { title } : {}),
    }),
  updateDoc: (
    id: string,
    data: { title?: string; contentMdx?: string; showSubdocs?: boolean }
  ) => request<Document>(`/api/docs/${id}`, json(data)),
  moveDoc: (
    id: string,
    data: { newParentId?: string | null; newSortOrder?: number }
  ) =>
    request<{ ok: boolean }>(`/api/docs/${id}/move`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  /** Mueve un doc a otro proyecto: se inserta al final de la raíz (doc-tree.md §9, R27). */
  moveDocToProject: (id: string, projectId: string) =>
    request<{ ok: boolean; doc: Document }>(`/api/docs/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId }),
    }),
  deleteDoc: (id: string) =>
    request<void>(`/api/docs/${id}`, { method: "DELETE" }),
  listAttachments: (entityType: AttachmentEntityType, entityId: string) =>
    request<{ attachments: AttachmentItem[] }>(
      `/api/attachments?entityType=${encodeURIComponent(entityType)}&entityId=${encodeURIComponent(entityId)}`
    ).then((r) => r.attachments),
  uploadAttachment: async (
    entityType: AttachmentEntityType,
    entityId: string,
    file: File
  ): Promise<AttachmentItem> => {
    const form = new FormData();
    form.append("file", file);
    form.append("entityType", entityType);
    form.append("entityId", entityId);
    const res = await fetch("/api/attachments", { method: "POST", body: form });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      let msg = res.statusText || `HTTP ${res.status}`;
      try {
        const parsed = JSON.parse(text) as { error?: string };
        if (parsed?.error) msg = parsed.error;
      } catch {
        if (text) msg = text;
      }
      throw new Error(msg);
    }
    return (await res.json()) as AttachmentItem;
  },
  deleteAttachment: (id: string) =>
    request<{ ok: boolean }>(`/api/attachments/${id}`, { method: "DELETE" }),
};

/** Construye un árbol a partir de una lista plana de docs ordenados por sortOrder. */
export function buildDocTree(docs: Document[]): DocTreeNode[] {
  const byId = new Map<string, DocTreeNode>();
  for (const doc of docs) byId.set(doc.id, { doc, children: [] });

  const roots: DocTreeNode[] = [];
  for (const node of Array.from(byId.values())) {
    if (node.doc.parentId && byId.has(node.doc.parentId)) {
      byId.get(node.doc.parentId)!.children.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

export type DocTreeNode = { doc: Document; children: DocTreeNode[] };

/** ID de la raíz del subtree (para el contador de descendientes en delete). */
export function countDescendants(docs: Document[], docId: string): number {
  const children = docs.filter((d) => d.parentId === docId);
  return children.reduce(
    (sum, c) => sum + 1 + countDescendants(docs, c.id),
    0
  );
}

