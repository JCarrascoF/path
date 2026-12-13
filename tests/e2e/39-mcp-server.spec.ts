import { expect, test, startExtraWorkerServer } from "../helpers/db-fixture";
import { getBaseUrl } from "../helpers/api";
import { seedHazeTagSource } from "../helpers/db";

const MCP_TOKEN = "test-mcp-secret-token";

type McpJsonRpcResponse = {
  jsonrpc: "2.0";
  id: number | string | null;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
};

type McpToolCallResult = {
  isError?: boolean;
  content: Array<{ type: string; text: string }>;
};

async function mcpPost(
  baseUrl: string,
  payload: Record<string, unknown>,
  token?: string
): Promise<{ status: number; body: McpJsonRpcResponse | { error: string } }> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
  };
  if (token !== undefined) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${baseUrl}/api/mcp`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
  const body = (await res.json()) as McpJsonRpcResponse | { error: string };
  return { status: res.status, body };
}

async function mcpCallTool<T = unknown>(
  baseUrl: string,
  name: string,
  args: Record<string, unknown> = {}
): Promise<{ isError: boolean; data: T; rawText: string }> {
  const { status, body } = await mcpPost(
    baseUrl,
    {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name, arguments: args },
    },
    MCP_TOKEN
  );
  expect(status).toBe(200);
  const rpc = body as McpJsonRpcResponse;
  expect(rpc.error).toBeUndefined();
  const result = rpc.result as McpToolCallResult;
  const rawText = result.content[0]?.text ?? "";
  const isError = Boolean(result.isError);
  return {
    isError,
    data: (isError ? rawText : JSON.parse(rawText)) as T,
    rawText,
  };
}

test.describe("MCP server (mcp-server)", () => {
  let mcpBaseUrl = "";
  let stopMcpServer: (() => Promise<void>) | null = null;

  test.beforeAll(async ({}, testInfo) => {
    const server = await startExtraWorkerServer(3250 + testInfo.workerIndex, { PATH_MCP_TOKEN: MCP_TOKEN });
    mcpBaseUrl = server.baseURL;
    stopMcpServer = server.stop;
  });

  test.afterAll(async () => {
    if (stopMcpServer) {
      await stopMcpServer();
    }
  });

  test("T1 (mcp-auth-and-disabled): 503 when disabled, 401 on bad/missing auth, 200 on initialize + tools/list", async () => {
    // `PATH_MCP_TOKEN` is unset for the default worker server, so its real
    // `/api/mcp` exercises the disabled branch end-to-end (R2).
    const disabledRes = await mcpPost(getBaseUrl(), {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "pw-test", version: "1.0.0" },
      },
    });
    expect(disabledRes.status).toBe(503);

    const noAuthRes = await mcpPost(mcpBaseUrl, {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/list",
    });
    expect(noAuthRes.status).toBe(401);

    const badAuthRes = await mcpPost(
      mcpBaseUrl,
      { jsonrpc: "2.0", id: 1, method: "tools/list" },
      "wrong-token"
    );
    expect(badAuthRes.status).toBe(401);

    const initRes = await mcpPost(
      mcpBaseUrl,
      {
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-03-26",
          capabilities: {},
          clientInfo: { name: "pw-test", version: "1.0.0" },
        },
      },
      MCP_TOKEN
    );
    expect(initRes.status).toBe(200);
    const initRpc = initRes.body as McpJsonRpcResponse;
    expect((initRpc.result as { serverInfo: { name: string } }).serverInfo.name).toBe("path");

    const listRes = await mcpPost(
      mcpBaseUrl,
      { jsonrpc: "2.0", id: 2, method: "tools/list" },
      MCP_TOKEN
    );
    expect(listRes.status).toBe(200);
    const tools = ((listRes.body as McpJsonRpcResponse).result as { tools: Array<{ name: string }> })
      .tools;
    const toolNames = tools.map((t) => t.name);

    expect(toolNames).toEqual(
      expect.arrayContaining([
        "list_projects",
        "get_project_tree",
        "read_doc",
        "create_project",
        "create_doc",
        "update_doc",
        "get_board",
        "list_cards",
        "get_card",
        "create_card",
        "update_card",
        "add_card_comment",
        "list_hazes",
        "get_haze",
        "set_haze_tags",
      ])
    );
    expect(toolNames.some((n) => n.startsWith("delete_"))).toBe(false);
    expect(toolNames).not.toContain("create_haze");
    expect(toolNames).not.toContain("update_haze");
  });

  test("T2 (mcp-ground-read-write-and-task-guard): Ground CRUD and <Task> replacement protection", async () => {
    const proj = await mcpCallTool<{ id: string; name: string }>(mcpBaseUrl, "create_project", {
      name: "MCP Project",
    });
    expect(proj.isError).toBe(false);
    expect(proj.data.name).toBe("MCP Project");

    const projects = await mcpCallTool<{ projects: Array<{ id: string; name: string }> }>(
      mcpBaseUrl,
      "list_projects"
    );
    expect(projects.data.projects.some((p) => p.id === proj.data.id)).toBe(true);

    const createdDoc = await mcpCallTool<{ id: string; title: string; contentMdx: string }>(
      mcpBaseUrl,
      "create_doc",
      {
        projectId: proj.data.id,
        title: "Spec Doc",
        contentMdx: '# Intro\n\n<Task cardId="card_keep_1" />',
        tags: ["mcp", "architecture"],
      }
    );
    expect(createdDoc.isError).toBe(false);

    const tree = await mcpCallTool<{
      docs: Array<{ id: string; title: string; contentMdx?: string; tags: Array<{ name: string }> }>;
    }>(mcpBaseUrl, "get_project_tree", { projectId: proj.data.id });
    expect(tree.data.docs).toHaveLength(1);
    expect(tree.data.docs[0].contentMdx).toBeUndefined();
    expect(tree.data.docs[0].tags.map((t) => t.name)).toEqual(
      expect.arrayContaining(["mcp", "architecture"])
    );

    const appended = await mcpCallTool<{ contentMdx: string }>(mcpBaseUrl, "update_doc", {
      docId: createdDoc.data.id,
      contentMdx: "## Appended Section",
      mode: "append",
    });
    expect(appended.isError).toBe(false);
    expect(appended.data.contentMdx).toContain('<Task cardId="card_keep_1" />');
    expect(appended.data.contentMdx).toContain("## Appended Section");

    const blockedReplace = await mcpCallTool(mcpBaseUrl, "update_doc", {
      docId: createdDoc.data.id,
      contentMdx: "# Overwritten without task",
      mode: "replace",
    });
    expect(blockedReplace.isError).toBe(true);
    expect(blockedReplace.rawText).toContain("card_keep_1");

    const stillIntact = await mcpCallTool<{ contentMdx: string }>(mcpBaseUrl, "read_doc", {
      docId: createdDoc.data.id,
    });
    expect(stillIntact.data.contentMdx).toContain("card_keep_1");

    const forcedReplace = await mcpCallTool<{ contentMdx: string }>(mcpBaseUrl, "update_doc", {
      docId: createdDoc.data.id,
      contentMdx: "# Overwritten intentionally",
      mode: "replace",
      force: true,
    });
    expect(forcedReplace.isError).toBe(false);
    expect(forcedReplace.data.contentMdx).toBe("# Overwritten intentionally");

    // Child doc with case-insensitive tag reuse ("MCP" -> existing "mcp" tag id)
    const childDoc = await mcpCallTool<{
      id: string;
      parentId: string | null;
      tags: Array<{ id: string; name: string }>;
    }>(mcpBaseUrl, "create_doc", {
      projectId: proj.data.id,
      parentId: createdDoc.data.id,
      title: "Child Doc",
      tags: ["MCP"],
    });
    expect(childDoc.isError).toBe(false);
    expect(childDoc.data.parentId).toBe(createdDoc.data.id);
    const originalMcpTag = tree.data.docs[0].tags.find((t) => t.name === "mcp");
    expect(originalMcpTag).toBeDefined();
    expect(childDoc.data.tags[0].name).toBe("mcp");

    // Cross-project parentId must be rejected
    const otherProj = await mcpCallTool<{ id: string }>(mcpBaseUrl, "create_project", {
      name: "Other Project",
    });
    const crossParent = await mcpCallTool(mcpBaseUrl, "create_doc", {
      projectId: otherProj.data.id,
      parentId: createdDoc.data.id,
      title: "Invalid Cross-Project Child",
    });
    expect(crossParent.isError).toBe(true);

    const missingDoc = await mcpCallTool(mcpBaseUrl, "read_doc", { docId: "non-existent-doc" });
    expect(missingDoc.isError).toBe(true);
  });

  test("T3 (mcp-summit-board-cards-comments): Summit board, card lifecycle, completedAt, and comments", async () => {
    const boardInitRes = await fetch(`${getBaseUrl()}/api/summit/board`);
    expect(boardInitRes.ok).toBe(true);

    const board = await mcpCallTool<{
      columns: Array<{ id: string; name: string; isDone: boolean }>;
      cards: Array<{ id: string }>;
    }>(mcpBaseUrl, "get_board");
    expect(board.isError).toBe(false);
    const todoCol = board.data.columns.find((c) => !c.isDone);
    const doneCol = board.data.columns.find((c) => c.isDone);
    expect(todoCol).toBeDefined();
    expect(doneCol).toBeDefined();

    const srcProj = await mcpCallTool<{ id: string }>(mcpBaseUrl, "create_project", {
      name: "Source Project",
    });
    const srcDoc = await mcpCallTool<{ id: string }>(mcpBaseUrl, "create_doc", {
      projectId: srcProj.data.id,
      title: "Source Doc",
    });

    const createdCard = await mcpCallTool<{
      id: string;
      title: string;
      completedAt: string | null;
      tags: Array<{ name: string }>;
    }>(mcpBaseUrl, "create_card", {
      title: "MCP Task",
      columnId: todoCol!.id,
      descriptionMdx: "Created via MCP",
      priority: "high",
      sourceDocumentId: srcDoc.data.id,
      tags: ["agent"],
    });
    expect(createdCard.isError).toBe(false);
    expect(createdCard.data.completedAt).toBeNull();

    const updatedCard = await mcpCallTool<{
      id: string;
      columnId: string;
      completedAt: string | null;
    }>(mcpBaseUrl, "update_card", {
      cardId: createdCard.data.id,
      columnId: doneCol!.id,
    });
    expect(updatedCard.isError).toBe(false);
    expect(updatedCard.data.columnId).toBe(doneCol!.id);
    expect(updatedCard.data.completedAt).not.toBeNull();

    // Moving back out of isDone clears completedAt
    const reopenedCard = await mcpCallTool<{
      id: string;
      columnId: string;
      completedAt: string | null;
    }>(mcpBaseUrl, "update_card", {
      cardId: createdCard.data.id,
      columnId: todoCol!.id,
    });
    expect(reopenedCard.isError).toBe(false);
    expect(reopenedCard.data.columnId).toBe(todoCol!.id);
    expect(reopenedCard.data.completedAt).toBeNull();

    const comment = await mcpCallTool<{ id: string; body: string }>(
      mcpBaseUrl,
      "add_card_comment",
      {
        cardId: createdCard.data.id,
        body: "Progress note from model",
      }
    );
    expect(comment.isError).toBe(false);
    expect(comment.data.body).toBe("Progress note from model");

    const filtered = await mcpCallTool<{ cards: Array<{ id: string }> }>(
      mcpBaseUrl,
      "list_cards",
      { tag: "agent", search: "MCP Task" }
    );
    expect(filtered.data.cards.map((c) => c.id)).toContain(createdCard.data.id);

    const detail = await mcpCallTool<{
      id: string;
      sourceDocument: { id: string; title: string } | null;
      comments: Array<{ body: string }>;
      tags: Array<{ name: string }>;
    }>(mcpBaseUrl, "get_card", { cardId: createdCard.data.id });
    expect(detail.data.sourceDocument?.id).toBe(srcDoc.data.id);
    expect(detail.data.comments.map((c) => c.body)).toContain("Progress note from model");
    expect(detail.data.tags.map((t) => t.name)).toContain("agent");

    // Archived cards are hidden by default and returned with includeArchived=true
    const archiveRes = await fetch(`${getBaseUrl()}/api/cards/${createdCard.data.id}/archive`, {
      method: "POST",
    });
    expect(archiveRes.ok).toBe(true);

    const boardAfterArchive = await mcpCallTool<{ cards: Array<{ id: string }> }>(
      mcpBaseUrl,
      "get_board"
    );
    expect(boardAfterArchive.data.cards.map((c) => c.id)).not.toContain(createdCard.data.id);

    const listDefault = await mcpCallTool<{ cards: Array<{ id: string }> }>(
      mcpBaseUrl,
      "list_cards"
    );
    expect(listDefault.data.cards.map((c) => c.id)).not.toContain(createdCard.data.id);

    const listWithArchived = await mcpCallTool<{ cards: Array<{ id: string }> }>(
      mcpBaseUrl,
      "list_cards",
      { includeArchived: true }
    );
    expect(listWithArchived.data.cards.map((c) => c.id)).toContain(createdCard.data.id);

    const missingCard = await mcpCallTool(mcpBaseUrl, "get_card", { cardId: "non-existent-card" });
    expect(missingCard.isError).toBe(true);
    const missingUpdate = await mcpCallTool(mcpBaseUrl, "update_card", {
      cardId: "non-existent-card",
      title: "Nope",
    });
    expect(missingUpdate.isError).toBe(true);
  });

  test("T4 (mcp-haze-read-tools): list_hazes and get_haze return Haze captures with tags and source", async () => {
    const tagRes = await fetch(`${getBaseUrl()}/api/tags`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "triage" }),
    });
    expect(tagRes.ok).toBe(true);
    const tag = (await tagRes.json()) as { id: string };

    const hazeRes = await fetch(`${getBaseUrl()}/api/hazes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contentMdx: "Raw human idea", tagIds: [tag.id] }),
    });
    expect(hazeRes.status).toBe(201);
    const createdHaze = (await hazeRes.json()) as { id: string };

    const listed = await mcpCallTool<{
      hazes: Array<{ id: string; contentMdx: string; tags: Array<{ name: string; source: string }> }>;
    }>(mcpBaseUrl, "list_hazes", { limit: 10 });
    expect(listed.isError).toBe(false);
    const listedHaze = listed.data.hazes.find((h) => h.id === createdHaze.id);
    expect(listedHaze).toBeDefined();
    expect(listedHaze?.tags.find((t) => t.name === "triage")?.source).toBe("manual");

    const single = await mcpCallTool<{
      id: string;
      contentMdx: string;
      tags: Array<{ name: string; source: string }>;
    }>(mcpBaseUrl, "get_haze", { hazeId: createdHaze.id });
    expect(single.isError).toBe(false);
    expect(single.data.contentMdx).toBe("Raw human idea");
    expect(single.data.tags.map((t) => t.name)).toContain("triage");
    expect(single.data.tags.find((t) => t.name === "triage")?.source).toBe("manual");

    const missingHaze = await mcpCallTool(mcpBaseUrl, "get_haze", { hazeId: "non-existent-haze" });
    expect(missingHaze.isError).toBe(true);

    // No Haze mutations beyond set_haze_tags (mcp-server spec R10/X2).
    const listToolsRes = await mcpPost(
      mcpBaseUrl,
      { jsonrpc: "2.0", id: 3, method: "tools/list" },
      MCP_TOKEN
    );
    expect(listToolsRes.status).toBe(200);
    const hazeToolNames = ((listToolsRes.body as McpJsonRpcResponse).result as {
      tools: Array<{ name: string }>;
    })
      .tools.map((t) => t.name);
    expect(hazeToolNames).toContain("set_haze_tags");
    for (const forbidden of ["create_haze", "update_haze", "delete_haze", "ground_haze", "merge_hazes"]) {
      expect(hazeToolNames).not.toContain(forbidden);
    }
  });

  test("T5 (mcp-haze-set-tags): set_haze_tags replaces the tag set, resolves case-insensitively, clears, and errors without side effects", async () => {
    const hazeRes = await fetch(`${getBaseUrl()}/api/hazes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contentMdx: "Idea de plomeria" }),
    });
    expect(hazeRes.status).toBe(201);
    const haze = (await hazeRes.json()) as { id: string };

    type SetTagsResult = { id: string; tags: Array<{ name: string; source: string }> };

    const first = await mcpCallTool<SetTagsResult>(mcpBaseUrl, "set_haze_tags", {
      hazeId: haze.id,
      tags: ["plomeria", "bricolaje"],
    });
    expect(first.isError).toBe(false);
    expect(first.data.tags.map((t) => t.name).sort()).toEqual(["bricolaje", "plomeria"]);
    expect(first.data.tags.every((t) => t.source === "manual")).toBe(true);

    // Case-insensitive replace: "PLOMERIA" matches the existing tag (no duplicate) and bricolaje is removed.
    const second = await mcpCallTool<SetTagsResult>(mcpBaseUrl, "set_haze_tags", {
      hazeId: haze.id,
      tags: ["PLOMERIA"],
    });
    expect(second.isError).toBe(false);
    expect(second.data.tags).toEqual([expect.objectContaining({ name: "plomeria", source: "manual" })]);

    const catalog = (await (await fetch(`${getBaseUrl()}/api/tags`)).json()) as Array<{ name: string }>;
    expect(catalog.filter((t) => t.name.toLowerCase() === "plomeria")).toHaveLength(1);

    const single = await mcpCallTool<{ tags: Array<{ name: string }> }>(mcpBaseUrl, "get_haze", {
      hazeId: haze.id,
    });
    expect(single.data.tags.map((t) => t.name)).toEqual(["plomeria"]);

    // R10: a link already on the haze keeps its original source — seed an
    // `auto` link directly (the auto-tag pipeline is its only other writer)
    // and re-include it in the replaced set.
    const autoTagRes = await fetch(`${getBaseUrl()}/api/tags`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "jardineria" }),
    });
    expect(autoTagRes.ok).toBe(true);
    const autoTag = (await autoTagRes.json()) as { id: string };
    await seedHazeTagSource(haze.id, autoTag.id, "auto");

    const withAuto = await mcpCallTool<SetTagsResult>(mcpBaseUrl, "set_haze_tags", {
      hazeId: haze.id,
      tags: ["plomeria", "jardineria"],
    });
    expect(withAuto.isError).toBe(false);
    expect(withAuto.data.tags.find((t) => t.name === "jardineria")?.source).toBe("auto");
    expect(withAuto.data.tags.find((t) => t.name === "plomeria")?.source).toBe("manual");

    const cleared = await mcpCallTool<SetTagsResult>(mcpBaseUrl, "set_haze_tags", {
      hazeId: haze.id,
      tags: [],
    });
    expect(cleared.isError).toBe(false);
    expect(cleared.data.tags).toEqual([]);

    const invalid = await mcpCallTool(mcpBaseUrl, "set_haze_tags", {
      hazeId: haze.id,
      tags: ["bad#name"],
    });
    expect(invalid.isError).toBe(true);

    const missing = await mcpCallTool(mcpBaseUrl, "set_haze_tags", {
      hazeId: "non-existent-haze",
      tags: ["no-debe-existir"],
    });
    expect(missing.isError).toBe(true);
    const catalogAfter = (await (await fetch(`${getBaseUrl()}/api/tags`)).json()) as Array<{
      name: string;
    }>;
    expect(catalogAfter.some((t) => t.name === "no-debe-existir")).toBe(false);

    const stillEmpty = await mcpCallTool<{ tags: Array<{ name: string }> }>(mcpBaseUrl, "get_haze", {
      hazeId: haze.id,
    });
    expect(stillEmpty.data.tags).toEqual([]);
  });
});
