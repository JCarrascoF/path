/**
 * Raw fetch helpers against the app API. Used for setup/cleanup and for
 * assertions where UI interaction would be brittle (e.g. verifying DB-level
 * state after cascading deletes).
 */

export type Project = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
};

export type Doc = {
  id: string;
  title: string;
  contentMdx: string;
  parentId: string | null;
  projectId: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type ProjectWithDocs = Project & { docs: Doc[] };

export type ApiResponse = {
  base: string;
  fetch: typeof fetch;
};

/** Returns the active worker base URL (falls back to localhost:3000 outside Playwright). */
export function getBaseUrl(): string {
  return process.env.BASE_URL ?? "http://localhost:3000";
}

/** Build an API client bound to a base URL (default: the worker baseURL). */
export function createApiClient(base = getBaseUrl()): ApiResponse {
  return { base, fetch };
}

export async function createProject(
  base: string,
  name: string
): Promise<Project> {
  const res = await fetch(`${base}/api/projects`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) throw new Error(`createProject: ${res.status} ${await res.text()}`);
  return res.json() as Promise<Project>;
}

export async function createDoc(
  base: string,
  projectId: string,
  title?: string
): Promise<Doc> {
  const res = await fetch(`${base}/api/projects/${projectId}/docs`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(title ? { title } : {}),
  });
  if (!res.ok) throw new Error(`createDoc: ${res.status} ${await res.text()}`);
  return res.json() as Promise<Doc>;
}

export async function createChildDoc(
  base: string,
  parentId: string,
  title?: string
): Promise<Doc> {
  const res = await fetch(`${base}/api/docs/${parentId}/children`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(title ? { title } : {}),
  });
  if (!res.ok)
    throw new Error(`createChildDoc: ${res.status} ${await res.text()}`);
  return res.json() as Promise<Doc>;
}

export async function getProject(
  base: string,
  projectId: string
): Promise<ProjectWithDocs> {
  const res = await fetch(`${base}/api/projects/${projectId}`);
  if (!res.ok)
    throw new Error(`getProject: ${res.status} ${await res.text()}`);
  return res.json() as Promise<ProjectWithDocs>;
}

export async function getProjects(base: string): Promise<Project[]> {
  const res = await fetch(`${base}/api/projects`);
  if (!res.ok) throw new Error(`getProjects: ${res.status} ${await res.text()}`);
  return res.json() as Promise<Project[]>;
}

export async function deleteProject(base: string, projectId: string): Promise<void> {
  const res = await fetch(`${base}/api/projects/${projectId}`, { method: "DELETE" });
  if (!res.ok)
    throw new Error(`deleteProject: ${res.status} ${await res.text()}`);
}

/** Recursively collects a doc and all its descendants. */
export function withDescendants(docs: Doc[], id: string): Doc[] {
  const byParent = new Map<string, Doc[]>();
  for (const d of docs) {
    const k = d.parentId ?? "";
    byParent.set(k, [...(byParent.get(k) ?? []), d]);
  }
  const out: Doc[] = [];
  const walk = (parentId: string) => {
    for (const d of byParent.get(parentId) ?? []) {
      out.push(d);
      walk(d.id);
    }
  };
  walk(id);
  return out;
}

/** Creates a doc with `n` direct children; returns the root and its children. */
export async function createDocWithChildren(
  base: string,
  projectId: string,
  title: string,
  n: number
): Promise<{ root: Doc; children: Doc[] }> {
  const root = await createDoc(base, projectId, title);
  const children: Doc[] = [];
  for (let i = 0; i < n; i++) {
    children.push(await createChildDoc(base, root.id, `Hijo ${i + 1}`));
  }
  return { root, children };
}
