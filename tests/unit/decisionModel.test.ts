import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  evaluateTagsWithDecisionModel,
  evaluateTagsWithLlm,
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
    delete process.env.PATH_JEV_MODEL;
    delete process.env.PATH_LLM_MODEL;
    delete process.env.JEV_HF_REPO;
    delete process.env.LLM_HF_REPO;
    delete process.env.PATH_JEV_PROTOCOL;
    // Reset singleton config overrides
    (globalThis as unknown as { __pathAutoTagOverrides?: unknown }).__pathAutoTagOverrides = undefined;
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

  it("sends object questions and parses native llama.cpp /v1/systemone noul map", async () => {
    process.env.PATH_JEV_URL = "http://mock-jev:8080";
    process.env.PATH_JEV_MODEL = "Laya-Q8_0";

    globalThis.fetch = vi.fn(async (input, init) => {
      expect(String(input)).toBe("http://mock-jev:8080/v1/systemone");
      const sent = JSON.parse(String(init?.body ?? "{}")) as {
        questions?: Record<string, { type?: string; instructions?: string }>;
      };
      expect(sent.questions?.t1).toEqual({
        type: "noul",
        instructions: 'Is "trabajo" clearly a relevant topic tag for this note?',
        criteria: expect.any(String),
      });
      expect(sent.questions?.t2).toEqual({
        type: "noul",
        instructions: 'Is "fontaneria" clearly a relevant topic tag for this note?',
        criteria: expect.any(String),
      });
      return new Response(
        JSON.stringify({
          model: "Laya-Q8_0",
          answers: {
            t1: { type: "noul", noul: 0.11 },
            t2: { type: "noul", noul: 0.84 },
          },
        }),
        { status: 200 }
      );
    }) as typeof fetch;

    const res = await evaluateTagsWithDecisionModel("Sifon pierde agua", [
      { id: "t1", name: "trabajo" },
      { id: "t2", name: "fontaneria" },
    ]);

    expect(res).toEqual([
      { tagId: "t2", tagName: "fontaneria", probability: 0.84 },
      { tagId: "t1", tagName: "trabajo", probability: 0.11 },
    ]);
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
    expect(tags).toEqual([{ name: "Fontaneria" }, { name: "bricolaje" }]);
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

  it("falls back to single /v1/models entry when model env is unset, and errors clearly when multiple exist", async () => {
    process.env.PATH_JEV_URL = "http://mock-jev:8080";

    // Single model in /v1/models -> auto-selects it instead of sending empty model
    let sentModel: unknown;
    globalThis.fetch = vi.fn(async (input, init) => {
      if (String(input).endsWith("/v1/models")) {
        return new Response(JSON.stringify({ data: [{ id: "only-model.gguf" }] }), { status: 200 });
      }
      const body = JSON.parse(String((init as RequestInit).body)) as { model?: unknown };
      sentModel = body.model;
      return new Response(
        JSON.stringify({ answers: [{ id: "t1", value: true, probability: 0.9 }] }),
        { status: 200 }
      );
    }) as typeof fetch;

    const okScores = await evaluateTagsWithDecisionModel("Nota", [{ id: "t1", name: "tag1" }]);
    expect(sentModel).toBe("only-model.gguf");
    expect(okScores).toHaveLength(1);

    // Multiple models in /v1/models with unset env -> reports config error without calling /v1/systemone
    let reportedError = "";
    globalThis.fetch = vi.fn(async (input) => {
      if (String(input).endsWith("/v1/models")) {
        return new Response(
          JSON.stringify({ data: [{ id: "m1.gguf" }, { id: "m2.gguf" }] }),
          { status: 200 }
        );
      }
      throw new Error("Should not call /v1/systemone without model");
    }) as typeof fetch;

    const emptyScores = await evaluateTagsWithDecisionModel(
      "Nota",
      [{ id: "t1", name: "tag1" }],
      (err) => {
        reportedError = err;
      }
    );
    expect(emptyScores).toEqual([]);
    expect(reportedError).toContain("Model name is not configured");
  });

  it("evaluates existingTags and newTags in one unified LLM call", async () => {
    process.env.PATH_LLM_URL = "http://mock-llm:8081";

    globalThis.fetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  existingTags: ["ux", "nonexistent-tag", "UX"],
                  newTags: [{ name: "ux", color: "#111111" }, { name: "bricolaje", color: "#f97316" }],
                }),
              },
            },
          ],
        }),
        { status: 200 }
      );
    }) as typeof fetch;

    const res = await evaluateTagsWithLlm(
      "Cambiar grifo y rediseñar mueble",
      ["ux", "backend"],
      ["ux", "backend", "manual-only"],
      3,
      2
    );

    expect(res.existingTagNames).toEqual(["ux"]);
    expect(res.newTags).toEqual([{ name: "bricolaje", color: "#f97316" }]);
  });

  it("strips <think> reasoning block before parsing unified LLM JSON", async () => {
    process.env.PATH_LLM_URL = "http://mock-llm:8081";

    globalThis.fetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: `<think>La nota habla de fontanería y piezas de riego, no de software.</think>\n{"topic":"fontanería y bricolaje","existingTags":[],"newTags":[{"name":"fontaneria","color":"#0ea5e9"}]}`,
              },
            },
          ],
        }),
        { status: 200 }
      );
    }) as typeof fetch;

    const res = await evaluateTagsWithLlm(
      "Obrasmenos\nREDUCTOR DE PRESIÓN 3/4",
      ["ux", "backend"],
      ["ux", "backend"],
      3,
      2
    );

    expect(res.existingTagNames).toEqual([]);
    expect(res.newTags).toEqual([{ name: "fontaneria", color: "#0ea5e9" }]);
  });

  it("disables internal compose Jev URL when no Jev model is configured", () => {
    process.env.PATH_JEV_URL = "http://ai:8080";
    process.env.PATH_LLM_URL = "http://ai:8080";
    process.env.LLM_HF_REPO = "Qwen/Qwen3-4B-GGUF:Q4_K_M";

    const cfg = getAutoTagRuntimeConfig();
    expect(cfg.jevUrl).toBe("");
    expect(cfg.llmUrl).toBe("http://ai:8080");
  });

  it("disables shared localhost Jev URL when no Jev model is configured", () => {
    process.env.PATH_JEV_URL = "http://localhost:18080";
    process.env.PATH_LLM_URL = "http://localhost:18080";
    process.env.LLM_HF_REPO = "Qwen/Qwen3-4B-GGUF:Q4_K_M";

    const cfg = getAutoTagRuntimeConfig();
    expect(cfg.jevUrl).toBe("");
    expect(cfg.llmUrl).toBe("http://localhost:18080");
  });
});
