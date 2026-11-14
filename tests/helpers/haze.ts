/**
 * Haze helpers for E2E tests.
 */
import type { Page, Locator } from "@playwright/test";

export type Haze = {
  id: string;
  contentMdx: string;
  createdAt: string;
  updatedAt: string;
  tags: { id: string; name: string }[];
};

export type HazeTag = { id: string; name: string };

export async function gotoHazeCapture(page: Page, baseURL = "http://localhost:3000") {
  await page.goto(`${baseURL}/haze`);
}

export async function gotoHazeOverview(page: Page, baseURL = "http://localhost:3000") {
  await page.goto(`${baseURL}/haze/overview`);
}

/** Type text into the Haze editor (WYSIWYG contenteditable). */
export async function typeInHazeEditor(page: Page, text: string) {
  const editor = page.getByRole("textbox", { name: "editable markdown" }).first();
  await editor.waitFor({ state: "visible", timeout: 10000 });
  await editor.click();
  // Wait for focus
  await page.waitForTimeout(100);
  await editor.pressSequentially(text, { delay: 10 });
}

/** Create a haze via API. */
export async function createHazeApi(
  base: string,
  contentMdx: string,
  tagIds?: string[]
): Promise<Haze> {
  const res = await fetch(`${base}/api/hazes`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ contentMdx, tagIds: tagIds ?? [] }),
  });
  if (!res.ok) throw new Error(`createHazeApi: ${res.status} ${await res.text()}`);
  return res.json() as Promise<Haze>;
}

/** Create a tag via API. */
export async function createTagApi(base: string, name: string): Promise<HazeTag> {
  const res = await fetch(`${base}/api/tags`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) throw new Error(`createTagApi: ${res.status} ${await res.text()}`);
  return res.json() as Promise<HazeTag>;
}

/** Get all hazes via API. */
export async function getHazesApi(base: string): Promise<Haze[]> {
  const res = await fetch(`${base}/api/hazes`);
  if (!res.ok) throw new Error(`getHazesApi: ${res.status} ${await res.text()}`);
  return res.json() as Promise<Haze[]>;
}

/** Merge hazes via API. */
export async function mergeHazesApi(base: string, hazeIds: string[]): Promise<Haze> {
  const res = await fetch(`${base}/api/hazes/merge`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ hazeIds }),
  });
  if (!res.ok) throw new Error(`mergeHazesApi: ${res.status} ${await res.text()}`);
  return res.json() as Promise<Haze>;
}

/** Ground a haze via API. */
export async function groundHazeApi(
  base: string,
  hazeId: string,
  projectName: string
): Promise<{ docId: string }> {
  const res = await fetch(`${base}/api/hazes/${hazeId}/ground`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ projectName }),
  });
  if (!res.ok) throw new Error(`groundHazeApi: ${res.status} ${await res.text()}`);
  return res.json() as Promise<{ docId: string }>;
}

/** Select hazes in overview by clicking their checkboxes. */
export async function selectHazesInOverview(page: Page, contentSnippets: string[]) {
  for (const snippet of contentSnippets) {
    const card = page.locator(`div[data-haze-id]`, { has: page.locator(`text=${snippet}`) }).first();
    await card.locator('input[type="checkbox"]').check();
  }
}

/** Open the tag picker dropdown in Capture and type a query. */
export async function openTagPicker(page: Page, query = "") {
  await tagsButton(page).click();
  const input = page.locator('input[placeholder="Buscar o crear tag…"]');
  await input.waitFor({ state: "visible", timeout: 5000 });
  if (query) await input.fill(query);
  return input;
}

/** Get all tags via API. */
export async function getTagsApi(base: string): Promise<HazeTag[]> {
  const res = await fetch(`${base}/api/tags`);
  if (!res.ok) throw new Error(`getTagsApi: ${res.status} ${await res.text()}`);
  return res.json() as Promise<HazeTag[]>;
}

/** Create a project via API. */
export async function createProjectApi(base: string, name: string): Promise<{ id: string; name: string }> {
  const res = await fetch(`${base}/api/projects`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) throw new Error(`createProjectApi: ${res.status} ${await res.text()}`);
  return res.json() as Promise<{ id: string; name: string }>;
}

/** Get all projects via API. */
export async function getProjectsApi(base: string): Promise<{ id: string; name: string }[]> {
  const res = await fetch(`${base}/api/projects`);
  if (!res.ok) throw new Error(`getProjectsApi: ${res.status} ${await res.text()}`);
  return res.json() as Promise<{ id: string; name: string }[]>;
}

/** Get all documents of a project via API (GET /api/projects/:id includes docs). */
export async function getDocsByProjectId(
  base: string,
  projectId: string
): Promise<{ id: string; title: string; contentMdx: string; parentId: string | null }[]> {
  const res = await fetch(`${base}/api/projects/${projectId}`);
  if (!res.ok) throw new Error(`getDocsByProjectId: ${res.status} ${await res.text()}`);
  const project = (await res.json()) as { docs: { id: string; title: string; contentMdx: string; parentId: string | null }[] };
  return project.docs;
}

/** Ground hazes in batch via API. */
export async function groundBatchHazesApi(
  base: string,
  hazeIds: string[],
  projectName: string
): Promise<{ docIds: string[] }> {
  const res = await fetch(`${base}/api/hazes/ground-batch`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ hazeIds, projectName }),
  });
  if (!res.ok) throw new Error(`groundBatchHazesApi: ${res.status} ${await res.text()}`);
  return res.json() as Promise<{ docIds: string[] }>;
}

/** Toggle the tag in the Overview filters bar tri-state picker. */
export async function toggleOverviewTag(page: Page, tagName: string) {
  const tagButton = page.locator('button[aria-label="Filtro de tags"]');
  const input = page.locator('input[aria-label="Buscar tag"]');
  try {
    // Open the dropdown if it is not already open.
    let isOpen = await input.isVisible().catch(() => false);
    if (!isOpen) {
      await tagButton.click();
      await input.waitFor({ state: "visible", timeout: 5000 });
    }
    // Clear the input and type the tag name character by character.
    await input.click({ clickCount: 3 });
    await page.waitForTimeout(100);
    await input.fill(tagName);
    await page.waitForTimeout(300);
    const btn = page.locator('ul button', { hasText: tagName }).first();
    await btn.scrollIntoViewIfNeeded();
    await btn.click({ force: true, timeout: 5000 });
    await page.waitForTimeout(300);
  } finally {
    // Close the picker explicitly.
    if (await input.isVisible().catch(() => false)) {
      await page.locator('button[aria-label="Filtro de tags"]').click();
      await input.waitFor({ state: "hidden", timeout: 2000 }).catch(() => {});
    }
  }
}

/** Open the tags dropdown in the Capture view. */
export function tagsButton(page: Page): Locator {
  return page.locator("footer button", { hasText: "tags" }).first();
}

/** Open the ProjectPicker in the Capture view. */
export function groundProjectButton(page: Page): Locator {
  return page.locator("footer button", { hasText: "Add to Ground project" }).first();
}
