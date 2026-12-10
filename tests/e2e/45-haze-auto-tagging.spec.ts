/**
 * Haze — Auto-etiquetado local (Jev-first + escalado generativo).
 * Spec: docs/haze/spec/auto-tagging.md — T1–T9, 1:1.
 */
import http from "node:http";
import { test, expect, startExtraWorkerServer } from "../helpers/db-fixture";
import { createHazeApi, createTagApi, getHazesApi, getTagsApi } from "../helpers/haze";

type MockState = {
  jevModels: string[];
  llmModels: string[];
  lastJevModel: string | null;
  lastLlmModel: string | null;
  jevMode: "high" | "low" | "down";
  llmTags: string[];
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
          questions?: { id: string; question: string }[];
        };
        state.lastJevModel = parsed.model ?? null;
        const note = (parsed.state ?? "").toLowerCase();
        const answers = (parsed.questions ?? []).map((q) => {
          if (state.jevMode === "low") {
            return { id: q.id, value: false, probability: 0.9 }; // yes prob = 0.1
          }
          const qLower = q.question.toLowerCase();
          const match =
            (note.includes("grifo") && qLower.includes("fontaneria")) ||
            (note.includes("presupuesto") && qLower.includes("obra")) ||
            (note.includes("factura") && qLower.includes("finanzas"));
          return { id: q.id, value: match, probability: match ? 0.91 : 0.85 };
        });
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ answers }));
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
  test("T1: auto-tag-on-create-jev — assigns existing high-confidence tag and renders shimmer pill", async ({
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
      await expect(pill).toHaveClass(/auto-tag-shimmer/);
    } finally {
      await extra.stop();
      await sidecars.close();
    }
  });

  test("T2: auto-tag-alongside-manual — keeps manual tag and adds complementary auto tag", async ({}, testInfo) => {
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

  test("T3: unlink-auto-tag-persists-dismissal — unlinked auto tag stays dismissed on subsequent edit", async ({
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
      const tag = await createTagApi(extra.baseURL, "fontaneria", "blue");
      const created = await createHazeApi(extra.baseURL, "Cambiar grifo");
      await pollHaze(
        extra.baseURL,
        created.id,
        (h) => h.tags.some((t) => t.id === tag.id && t.source === "auto")
      );

      await page.goto(`${extra.baseURL}/haze`);
      const card = page.locator(`[data-haze-id="${created.id}"]`);
      await card.hover();
      await card.locator(`[data-testid="unlink-auto-tag-${tag.id}"]`).click();

      await expect(
        card.locator('[data-testid="haze-card-tags"] [data-tag-source="auto"]')
      ).toHaveCount(0);

      // Edit content: dismissed tag must NOT be re-assigned.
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

  test("T4: recalculate-auto-tags-on-edit — preserves manual tags and updates auto tags", async ({}, testInfo) => {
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
      llmTags: ["jardineria"],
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
    } finally {
      await extra.stop();
      await sidecars.close();
    }
  });

  test("T6: settings-auto-tag-glow-toggle — disables shimmer animation while keeping static auto badge", async ({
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
      await page.getByRole("button", { name: "Cambiar de sub-app" }).click();
      await page.getByRole("menuitem", { name: /Ajustes|Settings/ }).click();

      const toggle = page.getByRole("switch", {
        name: /Brillo en tags auto-asignados|Glow on auto-assigned tags/,
      });
      await expect(toggle).toBeChecked();
      await toggle.uncheck();
      await expect(toggle).not.toBeChecked();
      await page.keyboard.press("Escape");

      const pill = page.locator('[data-testid="haze-card-tags"] [data-tag-source="auto"]');
      await expect(pill).toHaveClass(/auto-tag-pill/);
      await expect(pill).not.toHaveClass(/auto-tag-shimmer/);

      const stored = await page.evaluate(() => localStorage.getItem("path.autoTagGlow"));
      expect(stored).toBe("false");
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

  test("T9: swappable-model-config — updates active model at runtime via /api/auto-tag/config", async ({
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
      PATH_JEV_MODEL: "qwen3.5-0.8b-jev",
      PATH_LLM_URL: sidecars.llmUrl,
      PATH_LLM_MODEL: "smollm3-3b",
    });

    try {
      await createTagApi(extra.baseURL, "fontaneria");
      await page.goto(`${extra.baseURL}/haze`);
      await page.getByRole("button", { name: "Cambiar de sub-app" }).click();
      await page.getByRole("menuitem", { name: /Ajustes|Settings/ }).click();

      const jevSelect = page.getByLabel(/Modelo decisor \(Jev\)|Decision model \(Jev\)/);
      await expect(jevSelect).toHaveValue("qwen3.5-0.8b-jev");
      await jevSelect.selectOption("strands-2b-decider");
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
});
