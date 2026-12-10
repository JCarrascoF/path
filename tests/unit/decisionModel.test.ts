import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  evaluateTagsWithDecisionModel,
  generateNewTagsWithLlm,
  getAutoTagRuntimeConfig,
  listAvailableModels,
  updateAutoTagRuntimeConfig,
} from "@/lib/decisionModel";

describe("decisionModel", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    delete process.env.PATH_JEV_URL;
    delete process.env.PATH_LLM_URL;
    delete process.env.PATH_JEV_PROTOCOL;
    // Reset singleton config
    (globalThis as unknown as { __pathAutoTagConfig?: unknown }).__pathAutoTagConfig = undefined;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("returns empty scores when PATH_JEV_URL is unset", async () => {
    const res = await evaluateTagsWithDecisionModel("Arreglar grifo cocina", [
      { id: "t1", name: "fontaneria" },
    ]);
    expect(res).toEqual([]);
  });

  it("parses /v1/systemone noul answers and sorts by probability", async () => {
    process.env.PATH_JEV_URL = "http://mock-jev:8080";
    process.env.PATH_JEV_MODEL = "qwen3.5-0.8b-jev";

    globalThis.fetch = vi.fn(async (input) => {
      expect(String(input)).toBe("http://mock-jev:8080/v1/systemone");
      return new Response(
        JSON.stringify({
          answers: [
            { id: "t1", value: false, probability: 0.9 }, // -> 0.1 for "yes"
            { id: "t2", value: true, probability: 0.88 }, // -> 0.88
          ],
        }),
        { status: 200 }
      );
    }) as typeof fetch;

    const res = await evaluateTagsWithDecisionModel("Sifon pierde agua", [
      { id: "t1", name: "trabajo" },
      { id: "t2", name: "fontaneria" },
    ]);

    expect(res).toHaveLength(2);
    expect(res[0]).toEqual({ tagId: "t2", tagName: "fontaneria", probability: 0.88 });
    expect(res[1].tagId).toBe("t1");
    expect(res[1].probability).toBeCloseTo(0.1, 5);
  });

  it("validates and deduplicates generative tag proposals", async () => {
    process.env.PATH_LLM_URL = "http://mock-llm:8081";

    globalThis.fetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  tags: ["#Fontaneria", "fontaneria", "Trabajo", "bad/tag!", "bricolaje"],
                }),
              },
            },
          ],
        }),
        { status: 200 }
      );
    }) as typeof fetch;

    const tags = await generateNewTagsWithLlm("Cambiar grifo", ["Trabajo"], 2);
    expect(tags).toEqual(["Fontaneria", "bricolaje"]);
  });

  it("lists available models from /v1/models and supports runtime config swap", async () => {
    globalThis.fetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({ data: [{ id: "model-a" }, { id: "model-b" }] }),
        { status: 200 }
      );
    }) as typeof fetch;

    const models = await listAvailableModels("http://mock-jev:8080");
    expect(models).toEqual(["model-a", "model-b"]);

    const updated = updateAutoTagRuntimeConfig({ jevModel: "model-b", thresholdAuto: 0.82 });
    expect(updated.jevModel).toBe("model-b");
    expect(getAutoTagRuntimeConfig().thresholdAuto).toBe(0.82);
  });

  it("parses /v1/chat/completions scores and sorts by probability", async () => {
    process.env.PATH_JEV_URL = "http://mock-jev:8080";
    process.env.PATH_JEV_PROTOCOL = "chat";

    globalThis.fetch = vi.fn(async (input, init) => {
      expect(String(input)).toBe("http://mock-jev:8080/v1/chat/completions");
      const body = JSON.parse(String((init as RequestInit).body)) as { messages?: unknown[] };
      expect(body.messages).toHaveLength(2);
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  scores: [
                    { id: "t1", p: 0.2 },
                    { id: "t2", p: 0.9 },
                    { id: "unknown", p: 0.99 },
                  ],
                }),
              },
            },
          ],
        }),
        { status: 200 }
      );
    }) as typeof fetch;

    const res = await evaluateTagsWithDecisionModel("Arreglar grifo cocina", [
      { id: "t1", name: "fontaneria" },
      { id: "t2", name: "trabajo" },
    ]);

    expect(res).toHaveLength(2);
    expect(res[0]).toEqual({ tagId: "t2", tagName: "trabajo", probability: 0.9 });
    expect(res[1]).toEqual({ tagId: "t1", tagName: "fontaneria", probability: 0.2 });
  });
});
