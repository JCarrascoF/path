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

/** Open the tags dropdown in the Capture view. */
export function tagsButton(page: Page): Locator {
  return page.locator("footer button", { hasText: "tags" }).first();
}

/** Open the ProjectPicker in the Capture view. */
export function groundProjectButton(page: Page): Locator {
  return page.locator("footer button", { hasText: "Add to Ground project" }).first();
}
