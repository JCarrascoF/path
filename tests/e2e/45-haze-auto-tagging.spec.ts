/**
 * Haze — Auto-etiquetado local (LLM unificado / Jev multilingüe opcional).
 * Spec: docs/haze/spec/auto-tagging.md — T1–T17, 1:1.
 */
import http from "node:http";
import { test, expect, startExtraWorkerServer } from "../helpers/db-fixture";
import { createHazeApi, createTagApi, getHazesApi, getTagsApi } from "../helpers/haze";

type MockState = {
  jevModels: string[];
  llmModels: string[];
  lastJevModel: string | null;
  lastLlmModel: string | null;
  jevMode: "high" | "low" | "down" | "saturated";
  jevDelayMs?: number;
  jevRequireApiKey?: string;
  lastJevModelsAuth?: string | null;
  llmExistingTags?: string[];
  llmTags: (string | { name: string; color?: string })[];
  auditProposals: {
    kind: "merge" | "rename" | "delete";
    sourceTagId: string;
    targetTagId?: string | null;
    suggestedName?: string | null;
    reason: string;
  }[];
};

function startMockSidecars(state: MockState): Promise<{
  jevUrl: string;
  llmUrl: string;
  close: () => Promise<void>;
}> {
  const jevServer = http.createServer((req, res) => {
    if (req.url === "/v1/models" && req.method === "GET") {
      state.lastJevModelsAuth = req.headers.authorization ?? null;
      if (
        state.jevRequireApiKey &&
        req.headers.authorization !== `Bearer ${state.jevRequireApiKey}`
      ) {
        res.writeHead(401);
        res.end("unauthorized");
        return;
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ data: state.jevModels.map((id) => ({ id })) }));
      return;
    }
    if (req.url === "/v1/systemone" && req.method === "POST") {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        if (state.jevMode === "down") {
          res.writeHead(503);
          res.end("down");
          return;
        }
        const parsed = JSON.parse(body) as {
          model?: string;
          state?: string;
          questions?: Record<string, { instructions?: string; question?: string }>;
        };
        state.lastJevModel = parsed.model ?? null;
        const note = (parsed.state ?? "").toLowerCase();
        const answers: Record<string, { type: string; noul: number }> = {};
        for (const [id, q] of Object.entries(parsed.questions ?? {})) {
          if (state.jevMode === "low") {
            answers[id] = { type: "noul", noul: 0.1 };
            continue;
          }
          if (state.jevMode === "saturated") {
            answers[id] = { type: "noul", noul: 0.88 };
            continue;
          }
          const qLower = (q.instructions ?? q.question ?? "").toLowerCase();
          const match =
            (note.includes("grifo") && qLower.includes("fontaneria")) ||
            (note.includes("presupuesto") && qLower.includes("obra")) ||
            (note.includes("factura") && qLower.includes("finanzas"));
          answers[id] = { type: "noul", noul: match ? 0.91 : 0.15 };
        }
        res.writeHead(200, { "Content-Type": "application/json" });
        const send = () => res.end(JSON.stringify({ answers }));
        if (state.jevDelayMs && state.jevDelayMs > 0) {
          setTimeout(send, state.jevDelayMs);
        } else {
          send();
        }
      });
      return;
    }
    res.writeHead(404);
    res.end();
  });

  const llmServer = http.createServer((req, res) => {
    if (req.url === "/v1/models" && req.method === "GET") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ data: state.llmModels.map((id) => ({ id })) }));
      return;
    }
    if (req.url === "/v1/chat/completions" && req.method === "POST") {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        const parsed = JSON.parse(body) as {
          model?: string;
          messages?: { content?: string }[];
        };
        state.lastLlmModel = parsed.model ?? null;
        const sys = parsed.messages?.[0]?.content ?? "";
        const content = sys.includes("Audit this tag catalog")
          ? JSON.stringify({ proposals: state.auditProposals })
          : state.llmExistingTags !== undefined
            ? JSON.stringify({
                existingTags: state.llmExistingTags,
                newTags: state.llmTags,
              })
            : JSON.stringify({ tags: state.llmTags });
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ choices: [{ message: { content } }] }));
      });
      return;
    }
    res.writeHead(404);
    res.end();
  });

  return new Promise((resolve) => {
    jevServer.listen(0, "127.0.0.1", () => {
      const jevAddr = jevServer.address() as { port: number };
      llmServer.listen(0, "127.0.0.1", () => {
        const llmAddr = llmServer.address() as { port: number };
        resolve({
          jevUrl: `http://127.0.0.1:${jevAddr.port}`,
          llmUrl: `http://127.0.0.1:${llmAddr.port}`,
          close: async () => {
            await new Promise<void>((r) => jevServer.close(() => r()));
            await new Promise<void>((r) => llmServer.close(() => r()));
          },
        });
      });
    });
  });
}

async function pollHaze(
  baseURL: string,
  hazeId: string,
  predicate: (haze: { tags: { id: string; name: string; source?: string }[] }) => boolean,
  timeoutMs = 8000
): Promise<{ id: string; tags: { id: string; name: string; source?: string }[] }> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const list = (await getHazesApi(baseURL)) as unknown as {
      id: string;
      tags: { id: string; name: string; source?: string }[];
    }[];
    const found = list.find((h) => h.id === hazeId);
    if (found && predicate(found)) return found;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for haze ${hazeId} auto-tag state`);
}

test.describe("Haze — Auto-tagging", () => {
  test("T1: auto-tag-on-create-jev — assigns existing high-confidence tag and renders seamless pill", async ({
    page,
  }, testInfo) => {
    const mockState: MockState = {
      jevModels: ["qwen3.5-0.8b-jev"],
      llmModels: ["smollm3-3b"],
      lastJevModel: null,
      lastLlmModel: null,
      jevMode: "high",
      llmTags: [],
      auditProposals: [],
    };
    const sidecars = await startMockSidecars(mockState);
    const extra = await startExtraWorkerServer(3300 + testInfo.workerIndex, {
      PATH_JEV_URL: sidecars.jevUrl,
      PATH_JEV_MODEL: "qwen3.5-0.8b-jev",
      PATH_LLM_URL: sidecars.llmUrl,
      PATH_LLM_MODEL: "smollm3-3b",
    });

    try {
      await createTagApi(extra.baseURL, "fontaneria", "blue");
      const created = await createHazeApi(extra.baseURL, "El grifo de la cocina pierde agua");
      const updated = await pollHaze(
        extra.baseURL,
        created.id,
        (h) => h.tags.some((t) => t.name === "fontaneria" && t.source === "auto")
      );
      expect(updated.tags[0].source).toBe("auto");

      await page.goto(`${extra.baseURL}/haze`);
      const pill = page.locator('[data-testid="haze-card-tags"] [data-tag-source="auto"]', {
        hasText: "fontaneria",
      });
      await expect(pill).toHaveCount(1);
      await expect(pill).not.toHaveClass(/auto-tag-shimmer/);
      await expect(pill).not.toHaveClass(/auto-tag-pill/);
    } finally {
      await extra.stop();
      await sidecars.close();
    }
  });

  test("T2: auto-tag-alongside-manual — keeps manual tag and adds complementary auto tag on manual re-tag", async ({}, testInfo) => {
    const mockState: MockState = {
      jevModels: ["qwen3.5-0.8b-jev"],
      llmModels: [],
      lastJevModel: null,
      lastLlmModel: null,
      jevMode: "high",
      llmTags: [],
      auditProposals: [],
    };
    const sidecars = await startMockSidecars(mockState);
    const extra = await startExtraWorkerServer(3310 + testInfo.workerIndex, {
      PATH_JEV_URL: sidecars.jevUrl,
    });

    try {
      const manualTag = await createTagApi(extra.baseURL, "urgente", "rose");
      await createTagApi(extra.baseURL, "fontaneria", "blue");

      const created = await createHazeApi(extra.baseURL, "Reparar grifo hoy", [manualTag.id]);
      await fetch(`${extra.baseURL}/api/hazes/${created.id}/auto-tag`, { method: "POST" });
      const updated = await pollHaze(
        extra.baseURL,
        created.id,
        (h) =>
          h.tags.some((t) => t.name === "urgente" && t.source === "manual") &&
          h.tags.some((t) => t.name === "fontaneria" && t.source === "auto")
      );
      expect(updated.tags).toHaveLength(2);
    } finally {
      await extra.stop();
      await sidecars.close();
    }
  });

  test("T3: unlink-auto-tag-stays-removed-on-edit — unlinked auto tag stays removed on subsequent edit when another tag remains", async ({
    page,
  }, testInfo) => {
    const mockState: MockState = {
      jevModels: ["qwen3.5-0.8b-jev"],
      llmModels: [],
      lastJevModel: null,
      lastLlmModel: null,
      jevMode: "high",
      llmTags: [],
      auditProposals: [],
    };
    const sidecars = await startMockSidecars(mockState);
    const extra = await startExtraWorkerServer(3320 + testInfo.workerIndex, {
      PATH_JEV_URL: sidecars.jevUrl,
    });

    try {
      const manualTag = await createTagApi(extra.baseURL, "casa", "slate");
      const tag = await createTagApi(extra.baseURL, "fontaneria", "blue");
      const created = await createHazeApi(extra.baseURL, "Cambiar grifo", [manualTag.id]);
      await fetch(`${extra.baseURL}/api/hazes/${created.id}/auto-tag`, { method: "POST" });
      await pollHaze(
        extra.baseURL,
        created.id,
        (h) => h.tags.some((t) => t.id === tag.id && t.source === "auto")
      );

      await page.goto(`${extra.baseURL}/haze`);
      const card = page.locator(`[data-haze-id="${created.id}"]`);
      await card.hover();
      await card.locator('[data-testid="haze-card-tags"] [data-tag-source="auto"]').hover();
      await card.locator(`[data-testid="unlink-auto-tag-${tag.id}"]`).click();

      await expect(
        card.locator('[data-testid="haze-card-tags"] [data-tag-source="auto"]')
      ).toHaveCount(0);

      // Edit content: since the haze still has a tag, autosave does not re-add the unlinked tag.
      await fetch(`${extra.baseURL}/api/hazes/${created.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contentMdx: "Cambiar grifo y tubería" }),
      });
      await new Promise((r) => setTimeout(r, 600));
      const hazesAfter = await getHazesApi(extra.baseURL);
      const after = hazesAfter.find((h) => h.id === created.id)!;
      expect(after.tags.some((t) => t.id === tag.id)).toBe(false);
    } finally {
      await extra.stop();
      await sidecars.close();
    }
  });

  test("T4: recalculate-auto-tags-on-manual-retag — preserves manual tags and updates auto tags on manual re-tag", async ({}, testInfo) => {
    const mockState: MockState = {
      jevModels: ["qwen3.5-0.8b-jev"],
      llmModels: [],
      lastJevModel: null,
      lastLlmModel: null,
      jevMode: "high",
      llmTags: [],
      auditProposals: [],
    };
    const sidecars = await startMockSidecars(mockState);
    const extra = await startExtraWorkerServer(3330 + testInfo.workerIndex, {
      PATH_JEV_URL: sidecars.jevUrl,
    });

    try {
      const manualTag = await createTagApi(extra.baseURL, "casa");
      await createTagApi(extra.baseURL, "fontaneria");
      await createTagApi(extra.baseURL, "finanzas");

      const created = await createHazeApi(extra.baseURL, "Revisar grifo", [manualTag.id]);
      await fetch(`${extra.baseURL}/api/hazes/${created.id}/auto-tag`, { method: "POST" });
      await pollHaze(
        extra.baseURL,
        created.id,
        (h) => h.tags.some((t) => t.name === "fontaneria" && t.source === "auto")
      );

      await fetch(`${extra.baseURL}/api/hazes/${created.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contentMdx: "Revisar factura de la luz" }),
      });
      await fetch(`${extra.baseURL}/api/hazes/${created.id}/auto-tag`, { method: "POST" });

      const recalculated = await pollHaze(
        extra.baseURL,
        created.id,
        (h) =>
          h.tags.some((t) => t.name === "casa" && t.source === "manual") &&
          h.tags.some((t) => t.name === "finanzas" && t.source === "auto") &&
          !h.tags.some((t) => t.name === "fontaneria")
      );
      expect(recalculated.tags).toHaveLength(2);
    } finally {
      await extra.stop();
      await sidecars.close();
    }
  });

  test("T5: generative-escalation-new-tag — escalates to LLM when Jev scores low", async ({}, testInfo) => {
    const mockState: MockState = {
      jevModels: ["qwen3.5-0.8b-jev"],
      llmModels: ["smollm3-3b"],
      lastJevModel: null,
      lastLlmModel: null,
      jevMode: "low",
      llmTags: [{ name: "jardineria", color: "#2e8b57" }],
      auditProposals: [],
    };
    const sidecars = await startMockSidecars(mockState);
    const extra = await startExtraWorkerServer(3340 + testInfo.workerIndex, {
      PATH_JEV_URL: sidecars.jevUrl,
      PATH_LLM_URL: sidecars.llmUrl,
    });

    try {
      await createTagApi(extra.baseURL, "trabajo");
      const created = await createHazeApi(extra.baseURL, "Podar los rosales del patio");
      const updated = await pollHaze(
        extra.baseURL,
        created.id,
        (h) => h.tags.some((t) => t.name === "jardineria" && t.source === "auto")
      );
      expect(updated.tags[0].source).toBe("auto");
      const allTags = await getTagsApi(extra.baseURL);
      expect(allTags.find((t) => t.name === "jardineria")?.color).toBe("#2e8b57");
    } finally {
      await extra.stop();
      await sidecars.close();
    }
  });

  test("T6: auto-tag-seamless-pill-and-no-glow-setting — renders auto pills seamlessly without glow toggle in Settings", async ({
    page,
  }, testInfo) => {
    const mockState: MockState = {
      jevModels: ["qwen3.5-0.8b-jev"],
      llmModels: [],
      lastJevModel: null,
      lastLlmModel: null,
      jevMode: "high",
      llmTags: [],
      auditProposals: [],
    };
    const sidecars = await startMockSidecars(mockState);
    const extra = await startExtraWorkerServer(3350 + testInfo.workerIndex, {
      PATH_JEV_URL: sidecars.jevUrl,
    });

    try {
      await createTagApi(extra.baseURL, "fontaneria");
      const created = await createHazeApi(extra.baseURL, "Grifo roto");
      await pollHaze(
        extra.baseURL,
        created.id,
        (h) => h.tags.some((t) => t.name === "fontaneria" && t.source === "auto")
      );

      await page.goto(`${extra.baseURL}/haze`);
      const pill = page.locator('[data-testid="haze-card-tags"] [data-tag-source="auto"]');
      await expect(pill).toHaveCount(1);
      await expect(pill).not.toHaveClass(/auto-tag-pill/);
      await expect(pill).not.toHaveClass(/auto-tag-shimmer/);

      await page.getByTestId("topbar-settings-btn").click();

      const toggle = page.getByRole("switch", {
        name: /Brillo en tags auto-asignados|Glow on auto-assigned tags/,
      });
      await expect(toggle).toHaveCount(0);
    } finally {
      await extra.stop();
      await sidecars.close();
    }
  });

  test("T7: graceful-degradation-when-sidecar-down — creates and edits hazes normally without errors", async ({}, testInfo) => {
    const mockState: MockState = {
      jevModels: [],
      llmModels: [],
      lastJevModel: null,
      lastLlmModel: null,
      jevMode: "down",
      llmTags: [],
      auditProposals: [],
    };
    const sidecars = await startMockSidecars(mockState);
    const extra = await startExtraWorkerServer(3360 + testInfo.workerIndex, {
      PATH_JEV_URL: sidecars.jevUrl,
    });

    try {
      const created = await createHazeApi(extra.baseURL, "Nota con sidecar caido");
      expect(created.id).toBeTruthy();
      const hazes = await getHazesApi(extra.baseURL);
      expect(hazes.some((h) => h.id === created.id)).toBe(true);
    } finally {
      await extra.stop();
      await sidecars.close();
    }
  });

  test("T8: deferred-review-prunes-orphan-auto-and-proposes-manual — cleans orphan auto tag and creates proposal", async ({}, testInfo) => {
    const mockState: MockState = {
      jevModels: [],
      llmModels: ["smollm3-3b"],
      lastJevModel: null,
      lastLlmModel: null,
      jevMode: "low",
      llmTags: ["efimero"],
      auditProposals: [],
    };
    const sidecars = await startMockSidecars(mockState);
    const extra = await startExtraWorkerServer(3370 + testInfo.workerIndex, {
      PATH_LLM_URL: sidecars.llmUrl,
    });

    try {
      await createTagApi(extra.baseURL, "manual_vacio");
      const created = await createHazeApi(extra.baseURL, "Nota temporal efimera");
      const tagged = await pollHaze(
        extra.baseURL,
        created.id,
        (h) => h.tags.some((t) => t.name === "efimero" && t.source === "auto")
      );
      const autoTagId = tagged.tags.find((t) => t.name === "efimero")!.id;

      // Unlink auto tag so it becomes an orphan isAutoGenerated tag.
      await fetch(`${extra.baseURL}/api/hazes/${created.id}/tags/${autoTagId}`, {
        method: "DELETE",
      });

      const reviewRes = await fetch(`${extra.baseURL}/api/auto-tag/review`, { method: "POST" });
      expect(reviewRes.ok).toBe(true);
      const summary = (await reviewRes.json()) as {
        prunedAutoTags: number;
        createdProposals: number;
      };
      expect(summary.prunedAutoTags).toBe(1);
      expect(summary.createdProposals).toBeGreaterThanOrEqual(1);

      const remainingTags = await getTagsApi(extra.baseURL);
      expect(remainingTags.some((t) => t.name === "efimero")).toBe(false);
      // Manual unused tag is NOT deleted automatically (only proposed).
      expect(remainingTags.some((t) => t.name === "manual_vacio")).toBe(true);
    } finally {
      await extra.stop();
      await sidecars.close();
    }
  });

  test("T9: swappable-model-config — routes evaluations to env-configured model and shows model fields in Settings", async ({
    page,
  }, testInfo) => {
    const mockState: MockState = {
      jevModels: ["qwen3.5-0.8b-jev", "strands-2b-decider"],
      llmModels: ["smollm3-3b", "qwen3-4b"],
      lastJevModel: null,
      lastLlmModel: null,
      jevMode: "high",
      llmTags: [],
      auditProposals: [],
    };
    const sidecars = await startMockSidecars(mockState);
    const extra = await startExtraWorkerServer(3380 + testInfo.workerIndex, {
      PATH_JEV_URL: sidecars.jevUrl,
      PATH_JEV_MODEL: "strands-2b-decider",
      PATH_LLM_URL: sidecars.llmUrl,
      PATH_LLM_MODEL: "qwen3-4b",
    });

    try {
      await createTagApi(extra.baseURL, "fontaneria");
      await page.goto(`${extra.baseURL}/haze`);
      await page.getByTestId("topbar-settings-btn").click();
      await page.getByTestId("settings-tab-ai").click();

      await expect(page.getByTestId("path-ia-jev-model")).toHaveValue("strands-2b-decider");
      await expect(page.getByTestId("path-ia-llm-model")).toHaveValue("qwen3-4b");
      await page.keyboard.press("Escape");

      const created = await createHazeApi(extra.baseURL, "Grifo nuevo");
      await pollHaze(
        extra.baseURL,
        created.id,
        (h) => h.tags.some((t) => t.name === "fontaneria" && t.source === "auto")
      );
      expect(mockState.lastJevModel).toBe("strands-2b-decider");
    } finally {
      await extra.stop();
      await sidecars.close();
    }
  });

  test("T10: manual-retag-single-haze — re-tags a single haze from Overview without touching manual tags", async ({
    page,
  }, testInfo) => {
    const mockState: MockState = {
      jevModels: ["qwen3.5-0.8b-jev"],
      llmModels: [],
      lastJevModel: null,
      lastLlmModel: null,
      jevMode: "high",
      llmTags: [],
      auditProposals: [],
    };
    const sidecars = await startMockSidecars(mockState);
    const extra = await startExtraWorkerServer(3390 + testInfo.workerIndex, {
      PATH_JEV_URL: sidecars.jevUrl,
    });

    try {
      const manual = await createTagApi(extra.baseURL, "casa");
      const created = await createHazeApi(extra.baseURL, "Revisar grifo", [manual.id]);
      await pollHaze(extra.baseURL, created.id, (h) => h.tags.length === 1);

      // Add matching tag to catalog after haze was already evaluated.
      await createTagApi(extra.baseURL, "fontaneria");

      await page.goto(`${extra.baseURL}/haze`);
      const card = page.locator(`[data-haze-id="${created.id}"]`);
      await card.hover();
      await card.getByTestId("card-retag-btn").click();

      const updated = await pollHaze(
        extra.baseURL,
        created.id,
        (h) =>
          h.tags.some((t) => t.name === "casa" && t.source === "manual") &&
          h.tags.some((t) => t.name === "fontaneria" && t.source === "auto")
      );
      expect(updated.tags).toHaveLength(2);
    } finally {
      await extra.stop();
      await sidecars.close();
    }
  });

  test("T11: batch-retag-untagged-from-tag-manager — re-evaluates untagged hazes after tag deletion", async ({
    page,
  }, testInfo) => {
    const mockState: MockState = {
      jevModels: ["qwen3.5-0.8b-jev"],
      llmModels: [],
      lastJevModel: null,
      lastLlmModel: null,
      jevMode: "high",
      llmTags: [],
      auditProposals: [],
    };
    const sidecars = await startMockSidecars(mockState);
    const extra = await startExtraWorkerServer(3400 + testInfo.workerIndex, {
      PATH_JEV_URL: sidecars.jevUrl,
    });

    try {
      const tempTag = await createTagApi(extra.baseURL, "temporal");
      const created = await createHazeApi(extra.baseURL, "Revisar grifo", [tempTag.id]);
      await pollHaze(extra.baseURL, created.id, (h) => h.tags.length === 1);

      // Delete the only tag globally -> haze now has 0 tags.
      await fetch(`${extra.baseURL}/api/tags/${tempTag.id}`, { method: "DELETE" });
      await createTagApi(extra.baseURL, "fontaneria");

      await page.goto(`${extra.baseURL}/haze`);
      await page.getByTestId("topbar-settings-btn").click();
      await page.getByTestId("settings-tab-tags").click();
      const dialog = page.getByRole("dialog", { name: /Ajustes de Path|Path Settings/ });
      await dialog.getByTestId("tag-manager-retag-btn").click();

      const updated = await pollHaze(
        extra.baseURL,
        created.id,
        (h) => h.tags.some((t) => t.name === "fontaneria" && t.source === "auto")
      );
      expect(updated.tags).toHaveLength(1);
    } finally {
      await extra.stop();
      await sidecars.close();
    }
  });

  test("T12: auto-tag-live-status-in-tag-manager — shows live processing indicator while queue runs", async ({
    page,
  }, testInfo) => {
    const mockState: MockState = {
      jevModels: ["qwen3.5-0.8b-jev"],
      llmModels: [],
      lastJevModel: null,
      lastLlmModel: null,
      jevMode: "high",
      jevDelayMs: 900,
      llmTags: [],
      auditProposals: [],
    };
    const sidecars = await startMockSidecars(mockState);
    const extra = await startExtraWorkerServer(3410 + testInfo.workerIndex, {
      PATH_JEV_URL: sidecars.jevUrl,
    });

    try {
      const tempTag = await createTagApi(extra.baseURL, "temporal");
      const created = await createHazeApi(extra.baseURL, "Revisar grifo", [tempTag.id]);
      await pollHaze(extra.baseURL, created.id, (h) => h.tags.length === 1);

      await fetch(`${extra.baseURL}/api/tags/${tempTag.id}`, { method: "DELETE" });
      await createTagApi(extra.baseURL, "fontaneria");

      await page.goto(`${extra.baseURL}/haze`);
      await page.getByTestId("topbar-settings-btn").click();
      await page.getByTestId("settings-tab-tags").click();
      const dialog = page.getByRole("dialog", { name: /Ajustes de Path|Path Settings/ });
      await dialog.getByTestId("tag-manager-retag-btn").click();

      // While the queue processes the haze, its run shows up as a `running` trace entry.
      let sawRunningRun = false;
      for (let i = 0; i < 50 && !sawRunningRun; i++) {
        const status = (await (
          await fetch(`${extra.baseURL}/api/auto-tag/status`)
        ).json()) as { recentRuns?: { hazeId: string; status: string }[] };
        sawRunningRun = Boolean(
          status.recentRuns?.some((r) => r.hazeId === created.id && r.status === "running")
        );
        if (!sawRunningRun) await new Promise((r) => setTimeout(r, 100));
      }
      expect(sawRunningRun).toBe(true);

      await expect(dialog.getByTestId("tag-manager-ai-status")).toBeVisible();
      await expect(dialog.getByTestId("tag-manager-ai-status")).toHaveCount(0, {
        timeout: 10000,
      });

      const hazes = await getHazesApi(extra.baseURL);
      const hazeAfter = hazes.find((h) => h.id === created.id);
      expect(hazeAfter?.tags.some((t) => t.name === "fontaneria")).toBe(true);
    } finally {
      await extra.stop();
      await sidecars.close();
    }
  });

  test("T13: overview-ai-activity-indicator-and-inspector — gates toggle button on Settings → IA, starts panel closed, pins while open, and refreshes cards", async ({
    page,
  }, testInfo) => {
    // 1. Without path_ia configured / inspectorEnabled, neither toggle button nor floating panel is rendered.
    await page.goto("/haze");
    await expect(page.getByTestId("overview-ai-activity-btn")).toHaveCount(0);
    await expect(page.getByTestId("overview-ai-activity-popover")).toHaveCount(0);

    // 2. With path_ia configured and default inspectorEnabled (false), still hidden until enabled in Settings → IA.
    const mockState: MockState = {
      jevModels: ["qwen3.5-0.8b-jev"],
      llmModels: [],
      lastJevModel: null,
      lastLlmModel: null,
      jevMode: "high",
      jevDelayMs: 700,
      llmTags: [],
      auditProposals: [],
    };
    const sidecars = await startMockSidecars(mockState);
    const extra = await startExtraWorkerServer(3430 + testInfo.workerIndex, {
      PATH_JEV_URL: sidecars.jevUrl,
      PATH_JEV_MODEL: "qwen3.5-0.8b-jev",
    });

    try {
      const created = await createHazeApi(extra.baseURL, "Revisar grifo urgente");
      await createTagApi(extra.baseURL, "fontaneria");

      await page.goto(`${extra.baseURL}/haze`);
      await expect(page.getByTestId("overview-ai-activity-btn")).toHaveCount(0);
      await expect(page.getByTestId("overview-ai-activity-popover")).toHaveCount(0);

      // Enable the AI logs toggle button from Settings → IA.
      await page.getByTestId("topbar-settings-btn").click();
      await page.getByTestId("settings-tab-ai").click();
      const inspectorCheckbox = page.getByTestId("path-ia-inspector-enabled");
      await expect(inspectorCheckbox).not.toBeChecked();
      await inspectorCheckbox.check();
      await page.getByTestId("path-ia-save").click();
      await expect(page.getByTestId("path-ia-status")).toBeVisible();
      await page.keyboard.press("Escape");

      // Button appears in FiltersBar next to Reordenar; panel remains closed by default.
      const toggleBtn = page.getByTestId("overview-ai-activity-btn");
      await expect(toggleBtn).toBeVisible();
      const popover = page.getByTestId("overview-ai-activity-popover");
      await expect(popover).toHaveCount(0);

      // Click toggle to open panel below Reordenar.
      await toggleBtn.click();
      await expect(popover).toBeVisible();

      const reorderBtn = page.getByTestId("haze-reorder-btn");
      await expect(reorderBtn).toBeVisible();
      const [reorderBox, popoverBox] = await Promise.all([
        reorderBtn.boundingBox(),
        popover.boundingBox(),
      ]);
      expect(reorderBox).not.toBeNull();
      expect(popoverBox).not.toBeNull();
      expect(popoverBox!.y).toBeGreaterThanOrEqual(reorderBox!.y + reorderBox!.height);

      // Interacting with a card keeps the pinned panel open, shows outline glow, and auto-refreshes.
      const card = page.locator(`[data-haze-id="${created.id}"]`);
      await card.hover();
      await card.getByTestId("card-retag-btn").click();
      await expect(card).toHaveAttribute("data-ai-processing", "true", { timeout: 5000 });
      await expect(popover).toBeVisible();

      const runItem = popover.getByTestId(`ai-run-${created.id}`).first();
      await expect(runItem).toBeVisible({ timeout: 10000 });
      await expect(runItem).toContainText("qwen3.5-0.8b-jev");
      await expect(runItem).toContainText("fontaneria (0.91)");

      // Overview should have auto-refreshed without page reload and show the new auto tag.
      await expect(card).not.toHaveAttribute("data-ai-processing", "true", { timeout: 10000 });
      await expect(card.locator('[data-testid="haze-card-tags"]')).toContainText("fontaneria", {
        timeout: 10000,
      });

      // Closing via Esc and via toggle button both work.
      await page.keyboard.press("Escape");
      await expect(popover).toHaveCount(0);
      await toggleBtn.click();
      await expect(popover).toBeVisible();
      await toggleBtn.click();
      await expect(popover).toHaveCount(0);

      // Reloading keeps the toggle button visible while starting with the panel closed by default.
      await toggleBtn.click();
      await expect(popover).toBeVisible();
      await page.reload();
      await expect(page.getByTestId("overview-ai-activity-btn")).toBeVisible();
      await expect(page.getByTestId("overview-ai-activity-popover")).toHaveCount(0);
    } finally {
      await extra.stop();
      await sidecars.close();
    }
  });

  test("T14: llm-unified-existing-and-new — without Jev, single LLM call reuses existing tags and creates new ones when needed", async ({}, testInfo) => {
    const mockState: MockState = {
      jevModels: [],
      llmModels: ["Qwen3-4B-Q4_K_M"],
      lastJevModel: null,
      lastLlmModel: null,
      jevMode: "down",
      llmExistingTags: ["fontaneria"],
      llmTags: [{ name: "bricolaje", color: "#f97316" }],
      auditProposals: [],
    };
    const sidecars = await startMockSidecars(mockState);
    const extra = await startExtraWorkerServer(3440 + testInfo.workerIndex, {
      PATH_LLM_URL: sidecars.llmUrl,
    });

    try {
      await createTagApi(extra.baseURL, "fontaneria");
      await createTagApi(extra.baseURL, "ux");

      const created = await createHazeApi(
        extra.baseURL,
        "Reductor de presión 3/4 y adaptador grifo Obramat"
      );
      const tagged = await pollHaze(
        extra.baseURL,
        created.id,
        (h) =>
          h.tags.some((t) => t.name === "fontaneria" && t.source === "auto") &&
          h.tags.some((t) => t.name === "bricolaje" && t.source === "auto")
      );
      expect(tagged.tags.some((t) => t.name === "ux")).toBe(false);
    } finally {
      await extra.stop();
      await sidecars.close();
    }
  });

  test("T15: jev-saturation-fallback-to-llm — discards saturated Jev false positives and escalates to LLM", async ({}, testInfo) => {
    const mockState: MockState = {
      jevModels: ["Julia-1-Q8_0"],
      llmModels: ["Qwen3-4B-Q4_K_M"],
      lastJevModel: null,
      lastLlmModel: null,
      jevMode: "saturated",
      llmExistingTags: [],
      llmTags: [{ name: "fontaneria", color: "#0ea5e9" }],
      auditProposals: [],
    };
    const sidecars = await startMockSidecars(mockState);
    const extra = await startExtraWorkerServer(3450 + testInfo.workerIndex, {
      PATH_JEV_URL: sidecars.jevUrl,
      PATH_LLM_URL: sidecars.llmUrl,
    });

    try {
      for (const name of ["ux", "backend", "design", "atajos", "arquitectura", "remotion"]) {
        await createTagApi(extra.baseURL, name);
      }

      const created = await createHazeApi(
        extra.baseURL,
        "Obrasmenos REDUCTOR DE PRESIÓN 3/4 2 BAR | Obramat"
      );
      const tagged = await pollHaze(
        extra.baseURL,
        created.id,
        (h) => h.tags.some((t) => t.name === "fontaneria" && t.source === "auto")
      );
      for (const noisy of ["ux", "backend", "design", "atajos", "arquitectura", "remotion"]) {
        expect(tagged.tags.some((t) => t.name === noisy)).toBe(false);
      }
    } finally {
      await extra.stop();
      await sidecars.close();
    }
  });

  test("T16: settings-path-ia-persist-and-reset — probes /v1/models, persists config across reload, and resets to .env", async ({
    page,
  }, testInfo) => {
    const mockState: MockState = {
      jevModels: ["qwen3.5-0.8b-jev", "strands-2b-decider"],
      llmModels: ["qwen3-4b"],
      lastJevModel: null,
      lastLlmModel: null,
      jevMode: "high",
      jevRequireApiKey: "sk-e2e-jev",
      llmTags: [],
      auditProposals: [],
    };
    const sidecars = await startMockSidecars(mockState);
    const extra = await startExtraWorkerServer(3460 + testInfo.workerIndex, {
      PATH_JEV_URL: "",
      PATH_LLM_URL: "",
      PATH_JEV_API_KEY: "",
      PATH_LLM_API_KEY: "",
    });

    try {
      await createTagApi(extra.baseURL, "fontaneria");
      await page.goto(`${extra.baseURL}/haze`);
      await page.getByTestId("topbar-settings-btn").click();
      await page.getByTestId("settings-tab-ai").click();

      await expect(page.getByTestId("settings-path-ia-section")).toBeVisible();
      await page.getByTestId("path-ia-jev-url").fill(sidecars.jevUrl);
      await page.getByTestId("path-ia-jev-api-key").fill("sk-e2e-jev");
      await page.getByTestId("path-ia-jev-probe").click();

      const modelOption = page
        .getByTestId("path-ia-jev-model-option")
        .filter({ hasText: "strands-2b-decider" });
      await expect(modelOption).toBeVisible();
      await modelOption.click();
      await expect(page.getByTestId("path-ia-jev-model")).toHaveValue("strands-2b-decider");
      expect(mockState.lastJevModelsAuth).toBe("Bearer sk-e2e-jev");

      await page.getByTestId("path-ia-save").click();
      await expect(page.getByTestId("path-ia-status")).toContainText(/guardada|saved/i);
      const cfgWithKey = (await (
        await fetch(`${extra.baseURL}/api/auto-tag/config`)
      ).json()) as { hasJevApiKey?: boolean; jevApiKey?: string };
      expect(cfgWithKey.hasJevApiKey).toBe(true);
      expect(cfgWithKey.jevApiKey).toBeUndefined();

      await page.reload();
      await page.getByTestId("topbar-settings-btn").click();
      await page.getByTestId("settings-tab-ai").click();
      await expect(page.getByTestId("path-ia-jev-url")).toHaveValue(sidecars.jevUrl);
      await expect(page.getByTestId("path-ia-jev-model")).toHaveValue("strands-2b-decider");

      const jevKeyInput = page.getByTestId("path-ia-jev-api-key");
      await expect(jevKeyInput).toHaveValue("");
      await expect(jevKeyInput).toHaveAttribute("placeholder", /guardada|saved/i);
      await expect(page.getByTestId("path-ia-jev-api-key-clear")).toBeVisible();

      // probe without a typed key reuses the stored one via the target fallback
      await page.getByTestId("path-ia-jev-probe").click();
      await expect(page.getByTestId("path-ia-jev-model-option").first()).toBeVisible();
      expect(mockState.lastJevModelsAuth).toBe("Bearer sk-e2e-jev");

      await page.getByTestId("path-ia-jev-api-key-clear").click();
      await page.getByTestId("path-ia-save").click();
      await expect(page.getByTestId("path-ia-status")).toContainText(/guardada|saved/i);
      const cfgCleared = (await (
        await fetch(`${extra.baseURL}/api/auto-tag/config`)
      ).json()) as { hasJevApiKey?: boolean };
      expect(cfgCleared.hasJevApiKey).toBe(false);

      const created = await createHazeApi(extra.baseURL, "Grifo nuevo");
      await pollHaze(
        extra.baseURL,
        created.id,
        (h) => h.tags.some((t) => t.name === "fontaneria" && t.source === "auto")
      );
      expect(mockState.lastJevModel).toBe("strands-2b-decider");

      await page.getByTestId("path-ia-reset").click();
      await expect(page.getByTestId("path-ia-status")).toContainText(/restablecida|reset/i);
      await expect(page.getByTestId("path-ia-jev-url")).toHaveValue("");

      const cfgRes = await fetch(`${extra.baseURL}/api/auto-tag/config`);
      const cfg = (await cfgRes.json()) as {
        jevConfigured: boolean;
        llmConfigured: boolean;
        jevUrl: string;
      };
      expect(cfg.jevConfigured).toBe(false);
      expect(cfg.llmConfigured).toBe(false);
      expect(cfg.jevUrl).toBe("");
    } finally {
      await extra.stop();
      await sidecars.close();
    }
  });

  test("T17: settings-path-ia-disable-and-validation — rejects invalid URLs and disables sidecar with empty string", async ({
    page,
  }, testInfo) => {
    const mockState: MockState = {
      jevModels: ["qwen3.5-0.8b-jev"],
      llmModels: ["qwen3-4b"],
      lastJevModel: null,
      lastLlmModel: null,
      jevMode: "high",
      llmTags: [],
      auditProposals: [],
    };
    const sidecars = await startMockSidecars(mockState);
    const extra = await startExtraWorkerServer(3470 + testInfo.workerIndex, {
      PATH_JEV_URL: sidecars.jevUrl,
      PATH_LLM_URL: sidecars.llmUrl,
    });

    try {
      const badRes = await fetch(`${extra.baseURL}/api/auto-tag/config`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jevUrl: "not-a-url" }),
      });
      expect(badRes.status).toBe(400);

      await page.goto(`${extra.baseURL}/haze`);
      await page.getByTestId("topbar-settings-btn").click();
      await page.getByTestId("settings-tab-ai").click();

      await page.getByTestId("path-ia-jev-url").fill("ftp://invalid-scheme");
      await page.getByTestId("path-ia-save").click();
      await expect(page.getByTestId("path-ia-status")).toBeVisible();

      const stillEnabledRes = await fetch(`${extra.baseURL}/api/auto-tag/config`);
      const stillEnabled = (await stillEnabledRes.json()) as {
        jevConfigured: boolean;
        jevUrl: string;
      };
      expect(stillEnabled.jevConfigured).toBe(true);
      expect(stillEnabled.jevUrl).toBe(sidecars.jevUrl);

      // Restore valid URL in input, then disable via toggle (URL stays preserved)
      await page.getByTestId("path-ia-jev-url").fill(sidecars.jevUrl);
      await page.getByTestId("path-ia-jev-enabled").uncheck();
      await page.getByTestId("path-ia-save").click();
      await expect(page.getByTestId("path-ia-status")).toContainText(/guardada|saved/i);

      const toggledOffRes = await fetch(`${extra.baseURL}/api/auto-tag/config`);
      const toggledOff = (await toggledOffRes.json()) as {
        jevConfigured: boolean;
        jevEnabled: boolean;
        llmConfigured: boolean;
        jevUrl: string;
      };
      expect(toggledOff.jevConfigured).toBe(false);
      expect(toggledOff.jevEnabled).toBe(false);
      expect(toggledOff.jevUrl).toBe(sidecars.jevUrl);
      expect(toggledOff.llmConfigured).toBe(true);

      // Re-enable via toggle without retyping URL
      await page.getByTestId("path-ia-jev-enabled").check();
      await page.getByTestId("path-ia-save").click();
      await expect(page.getByTestId("path-ia-status")).toContainText(/guardada|saved/i);

      const toggledOnRes = await fetch(`${extra.baseURL}/api/auto-tag/config`);
      const toggledOn = (await toggledOnRes.json()) as {
        jevConfigured: boolean;
        jevEnabled: boolean;
        jevUrl: string;
      };
      expect(toggledOn.jevConfigured).toBe(true);
      expect(toggledOn.jevEnabled).toBe(true);
      expect(toggledOn.jevUrl).toBe(sidecars.jevUrl);

      // Both providers active → flow status reflects the combined mode
      await expect(page.getByTestId("path-ia-flow-status")).toContainText(/Jev \+ LLM/);

      // LLM toggle round-trips llmEnabled (disables the LLM sidecar, URL preserved)
      await page.getByTestId("path-ia-llm-enabled").uncheck();
      await expect(page.getByTestId("path-ia-flow-status")).toContainText(/Solo Jev|Jev only/);
      await page.getByTestId("path-ia-save").click();
      await expect(page.getByTestId("path-ia-status")).toContainText(/guardada|saved/i);

      const llmOffRes = await fetch(`${extra.baseURL}/api/auto-tag/config`);
      const llmOff = (await llmOffRes.json()) as {
        llmEnabled: boolean;
        llmConfigured: boolean;
        llmUrl: string;
      };
      expect(llmOff.llmEnabled).toBe(false);
      expect(llmOff.llmConfigured).toBe(false);
      expect(llmOff.llmUrl).toBe(sidecars.llmUrl);

      // Re-enable LLM via toggle → combined mode again
      await page.getByTestId("path-ia-llm-enabled").check();
      await page.getByTestId("path-ia-save").click();
      await expect(page.getByTestId("path-ia-status")).toContainText(/guardada|saved/i);
      await expect(page.getByTestId("path-ia-flow-status")).toContainText(/Jev \+ LLM/);

      const llmOnRes = await fetch(`${extra.baseURL}/api/auto-tag/config`);
      const llmOn = (await llmOnRes.json()) as {
        llmEnabled: boolean;
        llmConfigured: boolean;
      };
      expect(llmOn.llmEnabled).toBe(true);
      expect(llmOn.llmConfigured).toBe(true);

      // Empty URL also explicitly disables sidecar even when .env has a URL
      await page.getByTestId("path-ia-jev-url").fill("");
      await page.getByTestId("path-ia-save").click();
      await expect(page.getByTestId("path-ia-status")).toContainText(/guardada|saved/i);

      const disabledRes = await fetch(`${extra.baseURL}/api/auto-tag/config`);
      const disabled = (await disabledRes.json()) as {
        jevConfigured: boolean;
        llmConfigured: boolean;
        jevUrl: string;
      };
      expect(disabled.jevConfigured).toBe(false);
      expect(disabled.jevUrl).toBe("");
      expect(disabled.llmConfigured).toBe(true);
    } finally {
      await extra.stop();
      await sidecars.close();
    }
  });

  test("T19: settings-path-ia-env-overrides — review interval, debug and HF settings persist from UI and reset to defaults", async ({
    page,
  }, testInfo) => {
    const extra = await startExtraWorkerServer(3480 + testInfo.workerIndex, {
      PATH_JEV_URL: "",
      PATH_LLM_URL: "",
      PATH_AI_DEBUG: "",
      PATH_AUTOTAG_REVIEW_INTERVAL_MIN: "",
      PATH_HF_BASE_URL: "",
      PATH_HF_TOKEN: "",
      MAX_ATTACHMENT_SIZE_MB: "",
    });

    try {
      await page.goto(`${extra.baseURL}/haze`);
      await page.getByTestId("topbar-settings-btn").click();
      await page.getByTestId("settings-tab-ai").click();
      await expect(page.getByTestId("settings-path-ia-section")).toBeVisible();

      await page.getByTestId("path-ia-review-enabled").check();
      await page.getByTestId("path-ia-review-interval-min").fill("30");
      await page.getByTestId("path-ia-debug-logs-enabled").check();
      await page.getByTestId("path-ia-hf-base-url").fill("https://hf.example.test");
      await page.getByTestId("path-ia-hf-token").fill("hf_ui_token");
      await page.getByTestId("path-ia-save").click();
      await expect(page.getByTestId("path-ia-status")).toContainText(/guardada|saved/i);

      const saved = (await (
        await fetch(`${extra.baseURL}/api/auto-tag/config`)
      ).json()) as {
        reviewIntervalMin: number;
        debugLogsEnabled: boolean;
        hfBaseUrl: string;
        hasHfToken: boolean;
        hfToken?: string;
      };
      expect(saved.reviewIntervalMin).toBe(30);
      expect(saved.debugLogsEnabled).toBe(true);
      expect(saved.hfBaseUrl).toBe("https://hf.example.test");
      expect(saved.hasHfToken).toBe(true);
      expect(saved.hfToken).toBeUndefined();

      // Values persist across reload
      await page.reload();
      await page.getByTestId("topbar-settings-btn").click();
      await page.getByTestId("settings-tab-ai").click();
      await expect(page.getByTestId("path-ia-review-enabled")).toBeChecked();
      await expect(page.getByTestId("path-ia-review-interval-min")).toHaveValue("30");
      await expect(page.getByTestId("path-ia-debug-logs-enabled")).toBeChecked();
      await expect(page.getByTestId("path-ia-hf-base-url")).toHaveValue("https://hf.example.test");

      // Reset restores defaults
      await page.getByTestId("path-ia-reset").click();
      await expect(page.getByTestId("path-ia-status")).toContainText(/restablecida|reset/i);
      const reset = (await (
        await fetch(`${extra.baseURL}/api/auto-tag/config`)
      ).json()) as {
        reviewIntervalMin: number;
        debugLogsEnabled: boolean;
        hfBaseUrl: string;
        hasHfToken: boolean;
      };
      expect(reset.reviewIntervalMin).toBe(0);
      expect(reset.debugLogsEnabled).toBe(false);
      expect(reset.hfBaseUrl).toBe("https://huggingface.co");
      expect(reset.hasHfToken).toBe(false);
    } finally {
      await extra.stop();
    }
  });

  test("T20: settings-path-ia-env-locked — env-defined fields render disabled and PATCH ignores them", async ({
    page,
  }, testInfo) => {
    const extra = await startExtraWorkerServer(3490 + testInfo.workerIndex, {
      PATH_JEV_URL: "",
      PATH_LLM_URL: "",
      PATH_AI_DEBUG: "1",
      PATH_AUTOTAG_REVIEW_INTERVAL_MIN: "60",
      PATH_HF_BASE_URL: "https://hf-env.example",
      PATH_HF_TOKEN: "hf_env_token",
      MAX_ATTACHMENT_SIZE_MB: "40",
    });

    try {
      await page.goto(`${extra.baseURL}/haze`);
      await page.getByTestId("topbar-settings-btn").click();
      await page.getByTestId("settings-tab-ai").click();
      await expect(page.getByTestId("settings-path-ia-section")).toBeVisible();

      await expect(page.getByTestId("path-ia-review-enabled")).toBeDisabled();
      await expect(page.getByTestId("path-ia-review-interval-min")).toBeDisabled();
      await expect(page.getByTestId("path-ia-review-interval-min")).toHaveValue("60");
      await expect(page.getByTestId("path-ia-debug-logs-enabled")).toBeDisabled();
      await expect(page.getByTestId("path-ia-debug-logs-enabled")).toBeChecked();
      await expect(page.getByTestId("path-ia-hf-base-url")).toBeDisabled();
      await expect(page.getByTestId("path-ia-hf-base-url")).toHaveValue("https://hf-env.example");
      await expect(page.getByTestId("path-ia-hf-token")).toBeDisabled();
      await expect(page.getByText("Definido en .env")).toHaveCount(4);

      // PATCH attempts to change locked fields are ignored; env values prevail
      const patchRes = await fetch(`${extra.baseURL}/api/auto-tag/config`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          debugLogsEnabled: false,
          reviewIntervalMin: 5,
          hfBaseUrl: "https://hf-other.example",
          hfToken: "hf_other",
          maxAttachmentMb: 10,
        }),
      });
      expect(patchRes.status).toBe(200);
      const cfg = (await patchRes.json()) as {
        debugLogsEnabled: boolean;
        reviewIntervalMin: number;
        hfBaseUrl: string;
        maxAttachmentMb: number;
        envLocked: Record<string, boolean>;
      };
      expect(cfg.debugLogsEnabled).toBe(true);
      expect(cfg.reviewIntervalMin).toBe(60);
      expect(cfg.hfBaseUrl).toBe("https://hf-env.example");
      expect(cfg.maxAttachmentMb).toBe(40);
      expect(cfg.envLocked.debugLogsEnabled).toBe(true);
      expect(cfg.envLocked.reviewIntervalMin).toBe(true);
      expect(cfg.envLocked.hfBaseUrl).toBe(true);
      expect(cfg.envLocked.hfToken).toBe(true);
      expect(cfg.envLocked.maxAttachmentMb).toBe(true);
    } finally {
      await extra.stop();
    }
  });

  test("T21: settings-path-ia-recent-logs-copy-json — collapsible last-3 panel and per-run detail copy JSON to clipboard", async ({
    page,
  }, testInfo) => {
    const mockState: MockState = {
      jevModels: ["qwen3.5-0.8b-jev"],
      llmModels: [],
      lastJevModel: null,
      lastLlmModel: null,
      jevMode: "high",
      llmTags: [],
      auditProposals: [],
    };
    const sidecars = await startMockSidecars(mockState);
    const extra = await startExtraWorkerServer(3510 + testInfo.workerIndex, {
      PATH_JEV_URL: sidecars.jevUrl,
      PATH_JEV_MODEL: "qwen3.5-0.8b-jev",
    });

    try {
      await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
      await createTagApi(extra.baseURL, "fontaneria");
      const created = await createHazeApi(extra.baseURL, "El grifo de la cocina pierde agua");
      await pollHaze(
        extra.baseURL,
        created.id,
        (h) => h.tags.some((t) => t.name === "fontaneria" && t.source === "auto")
      );

      // Settings → IA: enable the inspector, then open the collapsible recent-logs panel.
      await page.goto(`${extra.baseURL}/haze`);
      await page.getByTestId("topbar-settings-btn").click();
      await page.getByTestId("settings-tab-ai").click();
      await expect(page.getByTestId("settings-path-ia-section")).toBeVisible();
      const inspectorCheckbox = page.getByTestId("path-ia-inspector-enabled");
      await expect(inspectorCheckbox).not.toBeChecked();
      await inspectorCheckbox.check();
      await page.getByTestId("path-ia-save").click();
      await expect(page.getByTestId("path-ia-status")).toBeVisible();

      await page.getByTestId("path-ia-recent-logs-toggle").click();
      const panel = page.getByTestId("path-ia-recent-logs-panel");
      await expect(panel).toBeVisible();
      await expect(panel.getByTestId(`ai-run-${created.id}`)).toBeVisible({ timeout: 10000 });

      // Copy button copies the JSON array of the last 3 runs with "Copied" feedback.
      await page.getByTestId("path-ia-recent-logs-copy").click();
      await expect(page.getByTestId("path-ia-recent-logs-copy")).toContainText(/Copiado|Copied/);
      const copiedArray = JSON.parse(
        await page.evaluate(() => navigator.clipboard.readText())
      ) as { hazeId: string }[];
      expect(Array.isArray(copiedArray)).toBe(true);
      expect(copiedArray.length).toBeGreaterThan(0);
      expect(copiedArray.length).toBeLessThanOrEqual(3);
      expect(copiedArray.some((r) => r.hazeId === created.id)).toBe(true);
      await page.keyboard.press("Escape");

      // Overview inspector: the run detail copies the individual run JSON.
      await page.getByTestId("overview-ai-activity-btn").click();
      const popover = page.getByTestId("overview-ai-activity-popover");
      await expect(popover).toBeVisible();
      await popover.getByTestId(`ai-run-${created.id}`).first().click();
      await page.getByTestId("ai-run-copy-json").click();
      await expect(page.getByTestId("ai-run-copy-json")).toContainText(/Copiado|Copied/);
      const copiedRun = JSON.parse(
        await page.evaluate(() => navigator.clipboard.readText())
      ) as { hazeId: string };
      expect(copiedRun.hazeId).toBe(created.id);
    } finally {
      await extra.stop();
      await sidecars.close();
    }
  });
});
