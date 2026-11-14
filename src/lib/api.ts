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
  createdAt: Date;
  updatedAt: Date;
};

export type ProjectWithDocs = Project & { docs: Document[] };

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

export const api = {
  // Projects
  getProjects: () => request<Project[]>("/api/projects"),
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

  // Documents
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
    data: { title?: string; contentMdx?: string }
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

