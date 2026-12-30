import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  assignHazeToDeskWithDecisionModel,
  auditTagCatalogWithLlm,
  evaluateTagsWithDecisionModel,
  evaluateTagsWithLlm,
  generateNewTagsWithLlm,
  getAutoTagRuntimeConfig,
  getEnvLockedAutoTagFields,
  isJevActive,
  probeSidecarModels,
  suggestTagColorWithLlm,
  validateAutoTagConfigPatch,
} from "@/lib/decisionModel";

describe("decisionModel", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    delete process.env.COMPOSE_PROFILES;
    delete process.env.PATH_JEV_URL;
    delete process.env.PATH_LLM_URL;
    delete process.env.PATH_JEV_MODEL;
    delete process.env.PATH_LLM_MODEL;
    delete process.env.PATH_JEV_API_KEY;
    delete process.env.PATH_LLM_API_KEY;
    delete process.env.PATH_JEV_PROTOCOL;
    delete process.env.PATH_AI_TIMEOUT_MS;
    delete process.env.PATH_AI_DEBUG;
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
        criteria: {
          true: expect.any(String),
          false: expect.any(String),
        },
      });
      expect(sent.questions?.t2).toEqual({
        type: "noul",
        instructions: 'Is "fontaneria" clearly a relevant topic tag for this note?',
        criteria: {
          true: expect.any(String),
          false: expect.any(String),
        },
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

  it("keeps the shared Jev URL but deactivates Jev when no Jev model is configured", () => {
    process.env.PATH_JEV_URL = "http://ai:8080";
    process.env.PATH_LLM_URL = "http://ai:8080";
    process.env.PATH_LLM_MODEL = "Qwen/Qwen3-4B-GGUF:Q4_K_M";

    const cfg = getAutoTagRuntimeConfig();
    expect(cfg.jevUrl).toBe("http://ai:8080");
    expect(cfg.llmUrl).toBe("http://ai:8080");
    expect(isJevActive(cfg)).toBe(false);
  });

  it("keeps the shared localhost Jev URL but deactivates Jev when no Jev model is configured", () => {
    process.env.PATH_JEV_URL = "http://localhost:18080";
    process.env.PATH_LLM_URL = "http://localhost:18080";
    process.env.PATH_LLM_MODEL = "Qwen/Qwen3-4B-GGUF:Q4_K_M";

    const cfg = getAutoTagRuntimeConfig();
    expect(cfg.jevUrl).toBe("http://localhost:18080");
    expect(cfg.llmUrl).toBe("http://localhost:18080");
    expect(isJevActive(cfg)).toBe(false);
  });

  it("activates Jev without a model when its URL differs from the LLM URL", () => {
    process.env.PATH_JEV_URL = "http://ai:8080";
    process.env.PATH_LLM_URL = "http://external-llm:8080";
    process.env.PATH_LLM_MODEL = "Qwen/Qwen3-4B-GGUF:Q4_K_M";

    const cfg = getAutoTagRuntimeConfig();
    expect(cfg.jevUrl).toBe("http://ai:8080");
    expect(isJevActive(cfg)).toBe(true);
  });

  it("activates Jev with a model when its URL is shared with the LLM", () => {
    process.env.PATH_JEV_URL = "http://ai:8080";
    process.env.PATH_LLM_URL = "http://ai:8080";
    process.env.PATH_JEV_MODEL = "qwen3.5-0.8b-jev";
    process.env.PATH_LLM_MODEL = "Qwen/Qwen3-4B-GGUF:Q4_K_M";

    const cfg = getAutoTagRuntimeConfig();
    expect(cfg.jevUrl).toBe("http://ai:8080");
    expect(isJevActive(cfg)).toBe(true);
  });

  it("clamps PATH_AI_TIMEOUT_MS to the minimum and reports the timeout error", async () => {
    process.env.PATH_JEV_URL = "http://mock-jev:8080";
    process.env.PATH_JEV_MODEL = "qwen3.5-0.8b-jev";
    process.env.PATH_AI_TIMEOUT_MS = "100"; // below the 5s floor -> clamped to 5000

    globalThis.fetch = vi.fn((_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(new Error("This operation was aborted"))
        );
      })
    ) as typeof fetch;

    const errors: string[] = [];
    vi.useFakeTimers();
    try {
      const pending = evaluateTagsWithDecisionModel(
        "Sifon pierde agua",
        [{ id: "t1", name: "fontaneria" }],
        (msg) => errors.push(msg)
      );
      await vi.advanceTimersByTimeAsync(5_000);
      await expect(pending).resolves.toEqual([]);
      expect(errors).toEqual([
        "Request timed out after 5000ms calling http://mock-jev:8080/v1/systemone",
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("uses the default 180s timeout when PATH_AI_TIMEOUT_MS is unset", async () => {
    process.env.PATH_JEV_URL = "http://mock-jev:8080";
    process.env.PATH_JEV_MODEL = "qwen3.5-0.8b-jev";

    globalThis.fetch = vi.fn((_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(new Error("This operation was aborted"))
        );
      })
    ) as typeof fetch;

    const errors: string[] = [];
    vi.useFakeTimers();
    try {
      const pending = evaluateTagsWithDecisionModel(
        "Sifon pierde agua",
        [{ id: "t1", name: "fontaneria" }],
        (msg) => errors.push(msg)
      );
      await vi.advanceTimersByTimeAsync(180_000);
      await expect(pending).resolves.toEqual([]);
      expect(errors).toEqual([
        "Request timed out after 180000ms calling http://mock-jev:8080/v1/systemone",
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("reports the outgoing Jev request via onRequest", async () => {
    process.env.PATH_JEV_URL = "http://mock-jev:8080";
    process.env.PATH_JEV_MODEL = "qwen3.5-0.8b-jev";

    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          answers: [{ id: "t1", value: true, probability: 0.9 }],
        }),
        { status: 200 }
      )
    ) as typeof fetch;

    const requests: { model: string; request: unknown }[] = [];
    const res = await evaluateTagsWithDecisionModel(
      "Sifon pierde agua",
      [{ id: "t1", name: "fontaneria" }],
      undefined,
      undefined,
      (info) => requests.push(info)
    );

    expect(res).toEqual([{ tagId: "t1", tagName: "fontaneria", probability: 0.9 }]);
    expect(requests).toHaveLength(1);
    expect(requests[0].model).toBe("qwen3.5-0.8b-jev");
    expect(requests[0].request).toMatchObject({ model: "qwen3.5-0.8b-jev" });
  });

  it("sends Authorization Bearer header when apiKey is configured for probeSidecarModels and LLM", async () => {
    process.env.PATH_LLM_URL = "http://omlx.local:8000";
    process.env.PATH_LLM_MODEL = "mlx-qwen";
    process.env.PATH_LLM_API_KEY = "sk-omlx-secret";

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/v1/models")) {
        return new Response(JSON.stringify({ data: [{ id: "mlx-qwen" }] }), { status: 200 });
      }
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: '{"existingTags":["ux"],"newTags":[]}' } }],
        }),
        { status: 200 }
      );
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const probeRes = await probeSidecarModels("http://omlx.local:8000", "sk-omlx-secret");
    expect(probeRes).toEqual({ ok: true, models: ["mlx-qwen"] });
    const probeInit = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect((probeInit.headers as Record<string, string>).Authorization).toBe(
      "Bearer sk-omlx-secret"
    );

    const llmRes = await evaluateTagsWithLlm("UX notes", ["ux"], [], 3, 1);
    expect(llmRes.existingTagNames).toEqual(["ux"]);
    const llmInit = (fetchMock.mock.calls[1] as unknown as [string, RequestInit])[1];
    expect((llmInit.headers as Record<string, string>).Authorization).toBe(
      "Bearer sk-omlx-secret"
    );
  });

  it("validates and trims sidecar api keys in config patches", () => {
    const ok = validateAutoTagConfigPatch({ jevApiKey: "  sk-jev  ", llmApiKey: "sk-llm" });
    expect(ok).toEqual({ ok: true, patch: { jevApiKey: "sk-jev", llmApiKey: "sk-llm" } });
    expect(validateAutoTagConfigPatch({ jevApiKey: "" })).toEqual({
      ok: true,
      patch: { jevApiKey: "" },
    });
    expect(validateAutoTagConfigPatch({ jevApiKey: 42 })).toEqual({
      ok: false,
      error: "jevApiKey must be a string",
    });
    expect(validateAutoTagConfigPatch({ llmApiKey: null })).toEqual({
      ok: false,
      error: "llmApiKey must be a string",
    });
  });

  it("validates inspectorEnabled in config patches", () => {
    expect(validateAutoTagConfigPatch({ inspectorEnabled: true })).toEqual({
      ok: true,
      patch: { inspectorEnabled: true },
    });
    expect(validateAutoTagConfigPatch({ inspectorEnabled: false })).toEqual({
      ok: true,
      patch: { inspectorEnabled: false },
    });
    expect(validateAutoTagConfigPatch({ inspectorEnabled: "true" })).toEqual({
      ok: false,
      error: "inspectorEnabled must be a boolean",
    });
  });

  it("assignHazeToDeskWithDecisionModel picks the best desk via chat scores", async () => {
    process.env.PATH_JEV_URL = "http://mock-jev:8080";
    process.env.PATH_JEV_MODEL = "qwen3.5-0.8b-jev";
    process.env.PATH_JEV_PROTOCOL = "chat";

    globalThis.fetch = vi.fn(async (input) => {
      expect(String(input)).toBe("http://mock-jev:8080/v1/chat/completions");
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  scores: [
                    { id: "desk-0", p: 0.2 },
                    { id: "desk-1", p: 0.9 },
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

    const res = await assignHazeToDeskWithDecisionModel("chiste sobre software", [
      { id: "desk-0", name: "api · dev", tagNames: ["api", "dev"] },
      { id: "desk-1", name: "humor", tagNames: ["humor"] },
    ]);
    expect(res).toEqual({ best: { deskId: "desk-1", probability: 0.9 }, failed: false });
  });

  it("assignHazeToDeskWithDecisionModel parses systemone array answers", async () => {
    process.env.PATH_JEV_URL = "http://mock-jev:8080";
    process.env.PATH_JEV_MODEL = "qwen3.5-0.8b-jev";

    globalThis.fetch = vi.fn(async (input, init) => {
      expect(String(input)).toBe("http://mock-jev:8080/v1/systemone");
      const sent = JSON.parse(String(init?.body ?? "{}")) as {
        questions?: Record<string, { type?: string; instructions?: string; criteria?: unknown }>;
      };
      expect(sent.questions?.["desk-1"]?.criteria).toEqual({
        true: expect.any(String),
        false: expect.any(String),
      });
      return new Response(
        JSON.stringify({
          answers: [
            { id: "desk-0", value: false, probability: 0.9 },
            { id: "desk-1", value: true, probability: 0.85 },
          ],
        }),
        { status: 200 }
      );
    }) as typeof fetch;

    const res = await assignHazeToDeskWithDecisionModel("nota de viajes", [
      { id: "desk-0", name: "api · dev" },
      { id: "desk-1", name: "viajes" },
    ]);
    expect(res).toEqual({ best: { deskId: "desk-1", probability: 0.85 }, failed: false });
  });

  it("assignHazeToDeskWithDecisionModel reports failure instead of throwing", async () => {
    process.env.PATH_JEV_URL = "http://mock-jev:8080";
    process.env.PATH_JEV_MODEL = "qwen3.5-0.8b-jev";

    globalThis.fetch = vi.fn(async () => {
      throw new Error("boom");
    }) as typeof fetch;

    const res = await assignHazeToDeskWithDecisionModel("nota", [
      { id: "desk-0", name: "api · dev" },
    ]);
    expect(res).toEqual({ best: null, failed: true });
  });

  it("sends Authorization Bearer header when apiKey is configured for Jev systemone", async () => {
    process.env.PATH_JEV_URL = "http://mock-jev:8080";
    process.env.PATH_JEV_MODEL = "qwen3.5-0.8b-jev";
    process.env.PATH_JEV_API_KEY = "sk-jev-secret";

    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          answers: [{ id: "t1", value: true, probability: 0.9 }],
        }),
        { status: 200 }
      )
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const res = await evaluateTagsWithDecisionModel(
      "Sifon pierde agua",
      [{ id: "t1", name: "fontaneria" }]
    );

    expect(res).toEqual([{ tagId: "t1", tagName: "fontaneria", probability: 0.9 }]);
    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer sk-jev-secret"
    );
  });

  it("includes rawContent in systemone trace callback", async () => {
    process.env.PATH_JEV_URL = "http://mock-jev:8080";
    process.env.PATH_JEV_MODEL = "Julia-1-Q8_0";

    const responseBody = {
      model: "Julia-1-Q8_0",
      answers: { t1: { type: "noul", noul: 0.77 } },
    };
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify(responseBody), { status: 200 })) as typeof fetch;

    let capturedRaw: string | undefined;
    await evaluateTagsWithDecisionModel(
      "Color mixing",
      [{ id: "t1", name: "visual" }],
      undefined,
      (trace) => {
        capturedRaw = trace.rawContent;
      }
    );

    expect(capturedRaw).toBe(JSON.stringify(responseBody));
  });

  it("includes fetch cause code and URL on network errors", async () => {
    process.env.PATH_LLM_URL = "http://offline-host:8081";

    const err = new TypeError("fetch failed");
    Object.assign(err, { cause: { code: "ECONNREFUSED", message: "connect ECONNREFUSED" } });
    globalThis.fetch = vi.fn(async () => {
      throw err;
    }) as typeof fetch;

    let capturedError: string | undefined;
    await evaluateTagsWithLlm(
      "Color mixing",
      ["visual"],
      ["visual"],
      3,
      2,
      (msg) => {
        capturedError = msg;
      }
    );

    expect(capturedError).toContain("fetch failed");
    expect(capturedError).toContain("ECONNREFUSED");
    expect(capturedError).toContain("http://offline-host:8081/v1/chat/completions");
  });

  it("logs raw request/response to stdout only when PATH_AI_DEBUG=1", async () => {
    process.env.PATH_JEV_URL = "http://mock-jev:8080";
    process.env.PATH_JEV_MODEL = "Julia-1-Q8_0";
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const responseBody = {
      model: "Julia-1-Q8_0",
      answers: { t1: { type: "noul", noul: 0.42 } },
    };
    globalThis.fetch = vi.fn(
      async () => new Response(JSON.stringify(responseBody), { status: 200 })
    ) as typeof fetch;

    delete process.env.PATH_AI_DEBUG;
    await evaluateTagsWithDecisionModel("test note", [{ id: "t1", name: "visual" }]);
    expect(logSpy).not.toHaveBeenCalled();

    process.env.PATH_AI_DEBUG = "1";
    await evaluateTagsWithDecisionModel("test note", [{ id: "t1", name: "visual" }]);
    expect(logSpy).toHaveBeenCalledTimes(2);
    expect(logSpy.mock.calls[0][0]).toBe("[path_ia]");
    expect(String(logSpy.mock.calls[0][1])).toContain('"event":"jev.request"');
    expect(String(logSpy.mock.calls[1][1])).toContain('"event":"jev.response"');
    expect(String(logSpy.mock.calls[1][1])).toContain('"noul":0.42');
    delete process.env.PATH_AI_DEBUG;
  });

  it("logs deskAssign request/response to stdout when PATH_AI_DEBUG=1", async () => {
    process.env.PATH_JEV_URL = "http://mock-jev:8080";
    process.env.PATH_JEV_MODEL = "mock-jev";
    process.env.PATH_JEV_PROTOCOL = "chat";
    process.env.PATH_AI_DEBUG = "1";
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  scores: [
                    { id: "desk-0", p: 0.2 },
                    { id: "desk-1", p: 0.9 },
                  ],
                }),
              },
            },
          ],
        }),
        { status: 200 }
      )
    ) as typeof fetch;

    const res = await assignHazeToDeskWithDecisionModel("chiste sobre software", [
      { id: "desk-0", name: "api · dev", tagNames: ["api", "dev"] },
      { id: "desk-1", name: "humor", tagNames: ["humor"] },
    ]);
    expect(res).toEqual({ best: { deskId: "desk-1", probability: 0.9 }, failed: false });
    expect(logSpy).toHaveBeenCalledTimes(2);
    expect(String(logSpy.mock.calls[0][1])).toContain('"event":"deskAssign.request"');
    expect(String(logSpy.mock.calls[1][1])).toContain('"event":"deskAssign.response"');
    delete process.env.PATH_AI_DEBUG;
  });

  it("logs llm request/response to stdout when PATH_AI_DEBUG=1", async () => {
    process.env.PATH_LLM_URL = "http://mock-llm:8081";
    process.env.PATH_LLM_MODEL = "mock-llm";
    process.env.PATH_AI_DEBUG = "1";
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  existingTags: ["ux"],
                  newTags: [],
                }),
              },
            },
          ],
        }),
        { status: 200 }
      )
    ) as typeof fetch;

    const res = await evaluateTagsWithLlm(
      "Nota sobre diseño de interfaces",
      ["ux", "backend"],
      ["ux", "backend"],
      3,
      2
    );
    expect(res.existingTagNames).toEqual(["ux"]);
    expect(logSpy).toHaveBeenCalledTimes(2);
    expect(String(logSpy.mock.calls[0][1])).toContain('"event":"llm.request"');
    expect(String(logSpy.mock.calls[1][1])).toContain('"event":"llm.response"');
    delete process.env.PATH_AI_DEBUG;
  });

  it("logs catalogAudit request/response to stdout when PATH_AI_DEBUG=1", async () => {
    process.env.PATH_LLM_URL = "http://mock-llm:8081";
    process.env.PATH_LLM_MODEL = "mock-llm";
    process.env.PATH_AI_DEBUG = "1";
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  proposals: [
                    {
                      kind: "delete",
                      sourceTagId: "t1",
                      targetTagId: null,
                      suggestedName: null,
                      reason: "unused tag",
                    },
                  ],
                }),
              },
            },
          ],
        }),
        { status: 200 }
      )
    ) as typeof fetch;

    const proposals = await auditTagCatalogWithLlm([
      { id: "t1", name: "unused-tag", isAutoGenerated: false, hazeCount: 0, docCount: 0, cardCount: 0 },
      { id: "t2", name: "ux", isAutoGenerated: false, hazeCount: 3, docCount: 0, cardCount: 0 },
    ]);
    expect(proposals).toEqual([
      { kind: "delete", sourceTagId: "t1", reason: "unused tag" },
    ]);
    expect(logSpy).toHaveBeenCalledTimes(2);
    expect(String(logSpy.mock.calls[0][1])).toContain('"event":"catalogAudit.request"');
    expect(String(logSpy.mock.calls[1][1])).toContain('"event":"catalogAudit.response"');
    delete process.env.PATH_AI_DEBUG;
  });

  it("logs suggestColor request/response to stdout when PATH_AI_DEBUG=1", async () => {
    process.env.PATH_LLM_URL = "http://mock-llm:8081";
    process.env.PATH_LLM_MODEL = "mock-llm";
    process.env.PATH_AI_DEBUG = "1";
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify({ color: "#123456" }) } }],
        }),
        { status: 200 }
      )
    ) as typeof fetch;

    const color = await suggestTagColorWithLlm("ocean", []);
    expect(color).toBe("#123456");
    expect(logSpy).toHaveBeenCalledTimes(2);
    expect(String(logSpy.mock.calls[0][1])).toContain('"event":"suggestColor.request"');
    expect(String(logSpy.mock.calls[1][1])).toContain('"event":"suggestColor.response"');
    delete process.env.PATH_AI_DEBUG;
  });

  it("validates debugLogsEnabled, reviewIntervalMin, hfBaseUrl, hfToken and maxAttachmentMb", () => {
    const ok = validateAutoTagConfigPatch({
      debugLogsEnabled: true,
      reviewIntervalMin: 120.4,
      hfBaseUrl: "https://hf-mirror.example.com/",
      hfToken: "  hf_abc123  ",
      maxAttachmentMb: 50.2,
    });
    expect(ok).toEqual({
      ok: true,
      patch: {
        debugLogsEnabled: true,
        reviewIntervalMin: 120,
        hfBaseUrl: "https://hf-mirror.example.com",
        hfToken: "hf_abc123",
        maxAttachmentMb: 50,
      },
    });

    expect(validateAutoTagConfigPatch({ hfBaseUrl: "ftp://invalid" }).ok).toBe(false);
    expect(validateAutoTagConfigPatch({ debugLogsEnabled: "yes" }).ok).toBe(false);
    expect(validateAutoTagConfigPatch({ reviewIntervalMin: -10 })).toEqual({
      ok: true,
      patch: { reviewIntervalMin: 0 },
    });
    expect(validateAutoTagConfigPatch({ maxAttachmentMb: 9999 })).toEqual({
      ok: true,
      patch: { maxAttachmentMb: 500 },
    });
  });

  it("reports env-locked fields and enforces env precedence over DB overrides", () => {
    const prevDebug = process.env.PATH_AI_DEBUG;
    const prevInterval = process.env.PATH_AUTOTAG_REVIEW_INTERVAL_MIN;
    const prevHfUrl = process.env.PATH_HF_BASE_URL;
    const prevHfToken = process.env.PATH_HF_TOKEN;
    const prevMaxMb = process.env.MAX_ATTACHMENT_SIZE_MB;

    process.env.PATH_AI_DEBUG = "1";
    process.env.PATH_AUTOTAG_REVIEW_INTERVAL_MIN = "60";
    delete process.env.PATH_HF_BASE_URL;
    delete process.env.PATH_HF_TOKEN;
    process.env.MAX_ATTACHMENT_SIZE_MB = "40";

    const g = globalThis as unknown as { __pathAutoTagOverrides?: Record<string, unknown> };
    const prevOverrides = g.__pathAutoTagOverrides;
    g.__pathAutoTagOverrides = {
      debugLogsEnabled: false,
      reviewIntervalMin: 5,
      maxAttachmentMb: 10,
      hfBaseUrl: "https://custom.hf.local",
    };

    try {
      expect(getEnvLockedAutoTagFields()).toEqual({
        debugLogsEnabled: true,
        reviewIntervalMin: true,
        hfBaseUrl: false,
        hfToken: false,
        maxAttachmentMb: true,
      });
      const cfg = getAutoTagRuntimeConfig();
      expect(cfg.debugLogsEnabled).toBe(true);
      expect(cfg.reviewIntervalMin).toBe(60);
      expect(cfg.maxAttachmentMb).toBe(40);
      expect(cfg.hfBaseUrl).toBe("https://custom.hf.local");
    } finally {
      g.__pathAutoTagOverrides = prevOverrides;
      if (prevDebug === undefined) delete process.env.PATH_AI_DEBUG;
      else process.env.PATH_AI_DEBUG = prevDebug;
      if (prevInterval === undefined) delete process.env.PATH_AUTOTAG_REVIEW_INTERVAL_MIN;
      else process.env.PATH_AUTOTAG_REVIEW_INTERVAL_MIN = prevInterval;
      if (prevHfUrl === undefined) delete process.env.PATH_HF_BASE_URL;
      else process.env.PATH_HF_BASE_URL = prevHfUrl;
      if (prevHfToken === undefined) delete process.env.PATH_HF_TOKEN;
      else process.env.PATH_HF_TOKEN = prevHfToken;
      if (prevMaxMb === undefined) delete process.env.MAX_ATTACHMENT_SIZE_MB;
      else process.env.MAX_ATTACHMENT_SIZE_MB = prevMaxMb;
    }
  });
});
