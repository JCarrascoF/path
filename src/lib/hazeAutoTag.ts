import type { AutoTagRunRecord, ModelDownloadRecord } from "@/lib/api";
import { getModelDownloads, subscribeModelDownloads } from "@/lib/aiModels";
import { prisma } from "@/lib/prisma";
import { extractFirstExternalUrl, type LinkPreview } from "@/lib/hazeLinkPreview";
import { isHexTagColor, normalizeTagColor, pickAutoTagColor } from "@/lib/tagColors";
import {
  auditTagCatalogWithLlm,
  type DecisionModelTrace,
  ensureAutoTagConfigLoaded,
  evaluateTagsWithDecisionModel,
  evaluateTagsWithLlm,
  getAutoTagRuntimeConfig,
  isAutoTagConfigLoaded,
  isJevActive,
  isLlmActive,
  logAiDebug,
  type RawCatalogProposal,
  type TagDecisionScore,
} from "@/lib/decisionModel";

const LINK_PREVIEW_WAIT_STEP_MS = 350;
const LINK_PREVIEW_MAX_WAIT_MS = 4_200;
const RECENT_RUNS_LIMIT = 40;

function isJevSaturated(scores: TagDecisionScore[], thresholdAuto: number): boolean {
  const above = scores.filter((s) => s.probability >= thresholdAuto).length;
  return above >= 5 || (scores.length >= 6 && above > scores.length * 0.5);
}

export type AutoTagStage = "link-preview" | "jev" | "llm" | "review";

type AutoTagQueueState = {
  queue: string[];
  queuedSet: Set<string>;
  rerunSet: Set<string>;
  running: boolean;
  currentHazeId: string | null;
  activeStage: AutoTagStage | null;
  reviewRunning: boolean;
  recentRuns: AutoTagRunRecord[];
  schedulerStarted: boolean;
  schedulerTimer?: ReturnType<typeof setInterval> | null;
  schedulerIntervalMin?: number;
};

const globalForQueue = globalThis as unknown as {
  __pathAutoTagQueue?: AutoTagQueueState;
  __pathAutoTagListeners?: Set<() => void>;
  __pathModelDownloadsSubscribed?: boolean;
};

function getListeners(): Set<() => void> {
  if (!globalForQueue.__pathAutoTagListeners) {
    globalForQueue.__pathAutoTagListeners = new Set();
  }
  return globalForQueue.__pathAutoTagListeners;
}

function notifyAutoTagListeners(): void {
  for (const listener of getListeners()) {
    try {
      listener();
    } catch {
      // Never break queue on listener errors.
    }
  }
}

export function subscribeAutoTagStatus(listener: () => void): () => void {
  if (!globalForQueue.__pathModelDownloadsSubscribed) {
    globalForQueue.__pathModelDownloadsSubscribed = true;
    subscribeModelDownloads(notifyAutoTagListeners);
  }
  const listeners = getListeners();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getQueueState(): AutoTagQueueState {
  if (!globalForQueue.__pathAutoTagQueue) {
    globalForQueue.__pathAutoTagQueue = {
      queue: [],
      queuedSet: new Set(),
      rerunSet: new Set(),
      running: false,
      currentHazeId: null,
      activeStage: null,
      reviewRunning: false,
      recentRuns: [],
      schedulerStarted: false,
    };
  }
  return globalForQueue.__pathAutoTagQueue;
}

function upsertRecentRun(record: AutoTagRunRecord): void {
  const state = getQueueState();
  const idx = state.recentRuns.findIndex((r) => r.id === record.id);
  if (idx >= 0) {
    state.recentRuns[idx] = record;
    return;
  }
  state.recentRuns.unshift(record);
  if (state.recentRuns.length > RECENT_RUNS_LIMIT) {
    state.recentRuns.length = RECENT_RUNS_LIMIT;
  }
}

/**
 * Records or updates any `path_ia` interaction (auto-tag, color suggestion, catalog audit)
 * in the in-memory activity ring buffer and notifies live subscribers.
 */
export function recordPathAiRun(record: AutoTagRunRecord): void {
  upsertRecentRun(record);
  notifyAutoTagListeners();
}

/**
 * Clears all recorded `path_ia` runs from the in-memory ring buffer.
 */
export function clearRecentAutoTagRuns(): void {
  const state = getQueueState();
  state.recentRuns = [];
  notifyAutoTagListeners();
}

function makeExcerpt(contentMdx: string): string {
  const clean = contentMdx.replace(/\s+/g, " ").trim();
  return clean.length > 80 ? `${clean.slice(0, 79)}…` : clean;
}

/**
 * Returns live status of the local auto-tagging queue, catalog review job, and recent run traces.
 */
export function getAutoTagStatus(): {
  configured: boolean;
  llmConfigured: boolean;
  running: boolean;
  reviewRunning: boolean;
  queueLength: number;
  currentHazeId: string | null;
  activeStage: AutoTagStage | null;
  recentRuns: AutoTagRunRecord[];
  modelDownloads: ModelDownloadRecord[];
} {
  const cfg = getAutoTagRuntimeConfig();
  const state = getQueueState();
  return {
    configured: isJevActive(cfg) || isLlmActive(cfg),
    llmConfigured: isLlmActive(cfg),
    running: state.running,
    reviewRunning: state.reviewRunning,
    queueLength: state.queue.length,
    currentHazeId: state.currentHazeId,
    activeStage: state.activeStage,
    recentRuns: [...state.recentRuns],
    modelDownloads: getModelDownloads(),
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildStateText(contentMdx: string, linkPreview: LinkPreview | null): string {
  const parts = [contentMdx.trim()];
  if (linkPreview) {
    const meta = [
      linkPreview.domain ? `Domain: ${linkPreview.domain}` : "",
      linkPreview.title ? `Link title: ${linkPreview.title}` : "",
      linkPreview.description ? `Link description: ${linkPreview.description}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    if (meta) parts.push(meta);
  }
  return parts.filter(Boolean).join("\n\n");
}

function normalizeForDuplicateCheck(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[\s_-]+/g, "");
}

/**
 * Runs the two-stage auto-tagging pipeline (`Jev-first` + generative escalation)
 * for a single haze, preserving all `manual` tags.
 */
export async function processHazeAutoTag(hazeId: string): Promise<void> {
  await ensureAutoTagConfigLoaded();
  const cfg = getAutoTagRuntimeConfig();
  if (!isJevActive(cfg) && !isLlmActive(cfg)) return;

  const state = getQueueState();
  const startedAtMs = Date.now();
  const startedAt = new Date(startedAtMs).toISOString();
  const runId = `${hazeId}-${startedAtMs}`;
  let excerpt = "";
  let jevTrace: AutoTagRunRecord["jev"];
  let llmTrace: AutoTagRunRecord["llm"];

  const publishRunning = (extra?: Partial<AutoTagRunRecord>) => {
    upsertRecentRun({
      id: runId,
      hazeId,
      excerpt,
      startedAt,
      durationMs: Date.now() - startedAtMs,
      status: "running",
      ...(jevTrace ? { jev: jevTrace } : {}),
      ...(llmTrace ? { llm: llmTrace } : {}),
      ...extra,
    });
    notifyAutoTagListeners();
  };

  try {
    const haze = await prisma.haze.findUnique({
      where: { id: hazeId },
      include: {
        hazeTags: { select: { tagId: true, source: true } },
      },
    });
    if (!haze) return;
    excerpt = makeExcerpt(haze.contentMdx);
    if (haze.contentMdx.trim().length < 3) {
      upsertRecentRun({
        id: runId,
        hazeId,
        excerpt,
        startedAt,
        durationMs: Date.now() - startedAtMs,
        status: "skipped",
        reason: "Content too short (< 3 chars)",
      });
      return;
    }

    publishRunning();

    // Wait boundedly for async linkPreview when the note contains an external URL.
    const firstUrl = extractFirstExternalUrl(haze.contentMdx);
    if (firstUrl && haze.linkPreview == null) {
      state.activeStage = "link-preview";
      notifyAutoTagListeners();
      const deadline = Date.now() + LINK_PREVIEW_MAX_WAIT_MS;
      while (Date.now() < deadline) {
        await sleep(LINK_PREVIEW_WAIT_STEP_MS);
        const refreshed = await prisma.haze.findUnique({
          where: { id: hazeId },
          select: { linkPreview: true, contentMdx: true },
        });
        if (!refreshed) {
          upsertRecentRun({
            id: runId,
            hazeId,
            excerpt,
            startedAt,
            durationMs: Date.now() - startedAtMs,
            status: "skipped",
            reason: "Haze deleted",
          });
          return;
        }
        haze.contentMdx = refreshed.contentMdx;
        excerpt = makeExcerpt(haze.contentMdx);
        if (refreshed.linkPreview != null) {
          haze.linkPreview = refreshed.linkPreview;
          break;
        }
      }
      publishRunning();
    }

    const stateText = buildStateText(
      haze.contentMdx,
      (haze.linkPreview as LinkPreview | null) ?? null
    );
    if (!stateText) {
      upsertRecentRun({
        id: runId,
        hazeId,
        excerpt,
        startedAt,
        durationMs: Date.now() - startedAtMs,
        status: "skipped",
        reason: "Empty content",
      });
      return;
    }

    const allTags = await prisma.tag.findMany({
      select: { id: true, name: true, color: true },
      orderBy: { name: "asc" },
    });

    const manualTagIds = new Set(
      haze.hazeTags.filter((ht) => ht.source === "manual").map((ht) => ht.tagId)
    );

    const candidateTags = allTags.filter((t) => !manualTagIds.has(t.id));

    let desiredAutoTagIds: string[] = [];

    if (isJevActive(cfg) && candidateTags.length > 0) {
      state.activeStage = "jev";
      notifyAutoTagListeners();
      let jevError: string | undefined;
      let jevModelTrace: DecisionModelTrace | undefined;
      const scores = await evaluateTagsWithDecisionModel(
        stateText,
        candidateTags,
        (msg) => {
          jevError = msg;
        },
        (trace) => {
          jevModelTrace = trace;
        },
        (req) => {
          jevTrace = {
            model: req.model,
            protocol: cfg.jevProtocol,
            thresholdAuto: cfg.thresholdAuto,
            thresholdSuggest: cfg.thresholdSuggest,
            request: req.request,
            scores: [],
          };
          publishRunning();
        }
      );
      const saturated = scores.length > 0 && isJevSaturated(scores, cfg.thresholdAuto);
      if (scores.length > 0 && !saturated) {
        desiredAutoTagIds = scores
          .filter((s) => s.probability >= cfg.thresholdAuto)
          .slice(0, cfg.maxAutoTags)
          .map((s) => s.tagId);
      }
      logAiDebug("autoTag.jevSummary", {
        hazeId,
        candidateCount: candidateTags.length,
        scoredCount: scores.length,
        aboveThresholdCount: scores.filter((s) => s.probability >= cfg.thresholdAuto).length,
        thresholdAuto: cfg.thresholdAuto,
        saturated,
        selectedTagIds: desiredAutoTagIds,
      });
      const selectedSet = new Set(desiredAutoTagIds);
      jevTrace = {
        model: jevModelTrace?.model || cfg.jevModel || "(unset)",
        protocol: cfg.jevProtocol,
        thresholdAuto: cfg.thresholdAuto,
        thresholdSuggest: cfg.thresholdSuggest,
        ...(jevModelTrace ? { durationMs: jevModelTrace.durationMs } : {}),
        ...(jevModelTrace?.request !== undefined ? { request: jevModelTrace.request } : {}),
        ...(jevModelTrace?.rawContent ? { rawOutput: jevModelTrace.rawContent } : {}),
        scores: scores.slice(0, 12).map((s) => ({
          tagName: s.tagName,
          probability: Number(s.probability.toFixed(3)),
          selected: selectedSet.has(s.tagId),
        })),
        ...(jevError ? { error: jevError } : {}),
      };
      publishRunning();
    }

    // Step 2: Unified LLM evaluation (direct when Jev is off, or fallback when Jev finds nothing / saturates).
    if (isLlmActive(cfg) && desiredAutoTagIds.length === 0) {
      logAiDebug("autoTag.llmStart", {
        hazeId,
        reason: isJevActive(cfg) ? "jev_empty_or_saturated" : "jev_disabled",
        candidateCount: candidateTags.length,
      });
      state.activeStage = "llm";
      notifyAutoTagListeners();
      let llmError: string | undefined;
      let llmModelTrace: DecisionModelTrace | undefined;
      const llmEval = await evaluateTagsWithLlm(
        stateText,
        candidateTags.map((t) => t.name),
        allTags.map((t) => t.name),
        cfg.maxAutoTags,
        Math.min(2, cfg.maxAutoTags),
        (msg) => {
          llmError = msg;
        },
        (trace) => {
          llmModelTrace = trace;
        },
        (req) => {
          llmTrace = {
            model: req.model,
            request: req.request,
            generatedTags: [],
            appliedTags: [],
          };
          publishRunning();
        }
      );
      const appliedTags: string[] = [];
      for (const existingName of llmEval.existingTagNames) {
        const lower = existingName.toLowerCase();
        const match = candidateTags.find((t) => t.name.toLowerCase() === lower);
        if (match && desiredAutoTagIds.length < cfg.maxAutoTags && !desiredAutoTagIds.includes(match.id)) {
          desiredAutoTagIds.push(match.id);
          appliedTags.push(match.name);
        }
      }
      for (const proposed of llmEval.newTags) {
        if (desiredAutoTagIds.length >= cfg.maxAutoTags) break;
        const lower = proposed.name.toLowerCase();
        const existing = allTags.find((t) => t.name.toLowerCase() === lower);
        if (existing) {
          if (!manualTagIds.has(existing.id)) {
            desiredAutoTagIds.push(existing.id);
            appliedTags.push(existing.name);
          }
          continue;
        }
        try {
          const autoColor =
            proposed.color && isHexTagColor(proposed.color)
              ? normalizeTagColor(proposed.color)
              : pickAutoTagColor(
                  allTags.map((t) => t.color),
                  proposed.name
                );
          const created = await prisma.tag.create({
            data: { name: proposed.name, color: autoColor, isAutoGenerated: true },
            select: { id: true, name: true, color: true },
          });
          allTags.push(created);
          desiredAutoTagIds.push(created.id);
          appliedTags.push(created.name);
        } catch {
          // Race-safe fallback if created concurrently.
          const fallback = await prisma.tag.findFirst({
            where: { name: { equals: proposed.name, mode: "insensitive" } },
            select: { id: true, name: true },
          });
          if (fallback && !manualTagIds.has(fallback.id)) {
            desiredAutoTagIds.push(fallback.id);
            appliedTags.push(fallback.name);
          }
        }
      }
      llmTrace = {
        model: llmModelTrace?.model || cfg.llmModel || "(unset)",
        ...(llmModelTrace ? { durationMs: llmModelTrace.durationMs } : {}),
        ...(llmModelTrace?.request !== undefined ? { request: llmModelTrace.request } : {}),
        ...(llmModelTrace?.rawContent ? { rawOutput: llmModelTrace.rawContent } : {}),
        generatedTags: llmEval.newTags.map((t) => t.name),
        appliedTags,
        ...(llmError ? { error: llmError } : {}),
      };
    }

    const desiredSet = new Set(desiredAutoTagIds.slice(0, cfg.maxAutoTags));

    await prisma.$transaction(async (tx) => {
      const latest = await tx.haze.findUnique({
        where: { id: hazeId },
        include: {
          hazeTags: { select: { tagId: true, source: true } },
        },
      });
      if (!latest) return;

      const latestManual = new Set(
        latest.hazeTags.filter((ht) => ht.source === "manual").map((ht) => ht.tagId)
      );
      const latestAuto = latest.hazeTags
        .filter((ht) => ht.source === "auto")
        .map((ht) => ht.tagId);

      const finalDesired = [...desiredSet].filter((id) => !latestManual.has(id));
      const finalDesiredSet = new Set(finalDesired);

      const toRemove = latestAuto.filter((id) => !finalDesiredSet.has(id));
      if (toRemove.length > 0) {
        await tx.hazeTag.deleteMany({
          where: { hazeId, source: "auto", tagId: { in: toRemove } },
        });
      }

      const existingAll = new Set(latest.hazeTags.map((ht) => ht.tagId));
      const toAdd = finalDesired.filter((id) => !existingAll.has(id));
      if (toAdd.length > 0) {
        await tx.hazeTag.createMany({
          data: toAdd.map((tagId) => ({ hazeId, tagId, source: "auto" as const })),
          skipDuplicates: true,
        });
      }

      await tx.haze.update({
        where: { id: hazeId },
        data: { autoTagUpdatedAt: new Date() },
      });
    });

    const hasStageError = Boolean(jevTrace?.error || llmTrace?.error);
    logAiDebug("autoTag.complete", {
      hazeId,
      status: hasStageError ? "error" : "completed",
      durationMs: Date.now() - startedAtMs,
      finalAutoTagIds: [...desiredSet],
    });
    upsertRecentRun({
      id: runId,
      hazeId,
      excerpt,
      startedAt,
      durationMs: Date.now() - startedAtMs,
      status: hasStageError ? "error" : "completed",
      jev: jevTrace,
      llm: llmTrace,
    });
  } catch (err) {
    upsertRecentRun({
      id: runId,
      hazeId,
      excerpt,
      startedAt,
      durationMs: Date.now() - startedAtMs,
      status: "error",
      reason: err instanceof Error ? err.message : String(err),
      jev: jevTrace,
      llm: llmTrace,
    });
  } finally {
    state.activeStage = null;
    notifyAutoTagListeners();
  }
}

async function drainAutoTagQueue(): Promise<void> {
  const state = getQueueState();
  if (state.running) return;
  state.running = true;

  try {
    while (state.queue.length > 0) {
      const nextId = state.queue.shift()!;
      state.queuedSet.delete(nextId);
      state.rerunSet.delete(nextId);
      state.currentHazeId = nextId;
      notifyAutoTagListeners();

      try {
        await processHazeAutoTag(nextId);
      } catch {
        // Never fail background queue.
      } finally {
        state.currentHazeId = null;
      }

      if (state.rerunSet.has(nextId) && !state.queuedSet.has(nextId)) {
        state.rerunSet.delete(nextId);
        state.queue.push(nextId);
        state.queuedSet.add(nextId);
      }
    }
  } finally {
    state.running = false;
    notifyAutoTagListeners();
  }
}

/**
 * Enqueues a haze for background auto-tagging (`concurrency = 1`).
 */
export function scheduleHazeAutoTag(hazeId: string): void {
  if (!isAutoTagConfigLoaded()) {
    void ensureAutoTagConfigLoaded().then(() => {
      if (isAutoTagConfigLoaded()) {
        scheduleHazeAutoTag(hazeId);
      }
    });
    return;
  }
  const cfg = getAutoTagRuntimeConfig();
  if (!isJevActive(cfg) && !isLlmActive(cfg)) return;

  const state = getQueueState();
  if (state.queuedSet.has(hazeId)) {
    state.rerunSet.add(hazeId);
    return;
  }
  state.queue.push(hazeId);
  state.queuedSet.add(hazeId);
  notifyAutoTagListeners();
  void drainAutoTagQueue();
}

/**
 * Periodic / on-demand maintenance job (`auto-tagging.md` R9):
 * 1) Re-evaluates pending hazes without `autoTagUpdatedAt`.
 * 2) Prunes orphan `isAutoGenerated = true` tags with 0 usages across Haze/Ground/Summit.
 * 3) Audits the full catalog (including manual tags) and creates non-destructive `TagReviewProposal` entries.
 */
export async function runDeferredAutoTagReview(options?: {
  includeUntagged?: boolean;
  asyncHazeQueue?: boolean;
}): Promise<{
  evaluatedHazes: number;
  prunedAutoTags: number;
  createdProposals: number;
}> {
  const state = getQueueState();
  state.reviewRunning = true;
  state.activeStage = "review";
  notifyAutoTagListeners();

  try {
    await ensureAutoTagConfigLoaded();
    let evaluatedHazes = 0;
    const cfg = getAutoTagRuntimeConfig();

    if (isJevActive(cfg) || isLlmActive(cfg)) {
      const pending = await prisma.haze.findMany({
        where: options?.includeUntagged
          ? {
              OR: [{ autoTagUpdatedAt: null }, { hazeTags: { none: {} } }],
            }
          : { autoTagUpdatedAt: null },
        select: { id: true },
        ...(options?.includeUntagged ? {} : { take: 25 }),
        orderBy: { createdAt: "desc" },
      });
      if (options?.asyncHazeQueue) {
        for (const h of pending) {
          scheduleHazeAutoTag(h.id);
          evaluatedHazes++;
        }
      } else {
        for (const h of pending) {
          await processHazeAutoTag(h.id);
          evaluatedHazes++;
        }
      }
    }

  // 2) Prune orphan isAutoGenerated tags (0 usages across Haze, Ground, Summit).
  const autoTags = await prisma.tag.findMany({
    where: { isAutoGenerated: true },
    include: {
      _count: { select: { hazeTags: true, docs: true, cardTags: true } },
    },
  });
  const orphanIds = autoTags
    .filter((t) => t._count.hazeTags === 0 && t._count.docs === 0 && t._count.cardTags === 0)
    .map((t) => t.id);

  let prunedAutoTags = 0;
  if (orphanIds.length > 0) {
    const deleted = await prisma.tag.deleteMany({ where: { id: { in: orphanIds } } });
    prunedAutoTags = deleted.count;
  }

  // 3) Audit full catalog (including manual tags) for non-destructive proposals.
  const allTags = await prisma.tag.findMany({
    include: {
      _count: { select: { hazeTags: true, docs: true, cardTags: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  // Backfill any tags still missing a color so all catalog tags have a visual color.
  const colorPool = allTags.map((t) => t.color);
  for (const tag of allTags) {
    if (tag.color) continue;
    const assigned = pickAutoTagColor(colorPool, tag.name);
    colorPool.push(assigned);
    tag.color = assigned;
    await prisma.tag.update({ where: { id: tag.id }, data: { color: assigned } });
  }

  const proposals: RawCatalogProposal[] = [];

  // Deterministic checks: near-duplicates (accents/punctuation) and unused manual tags.
  const byNormalized = new Map<string, typeof allTags>();
  for (const tag of allTags) {
    const key = normalizeForDuplicateCheck(tag.name);
    if (!key) continue;
    const list = byNormalized.get(key) ?? [];
    list.push(tag);
    byNormalized.set(key, list);

    const totalUses = tag._count.hazeTags + tag._count.docs + tag._count.cardTags;
    if (!tag.isAutoGenerated && totalUses === 0) {
      proposals.push({
        kind: "delete",
        sourceTagId: tag.id,
        reason: "Unused tag (0 hazes, docs or cards)",
      });
    }
  }

  for (const group of byNormalized.values()) {
    if (group.length < 2) continue;
    // Keep the one with most uses (tie-break: oldest) as target.
    const sorted = [...group].sort((a, b) => {
      const aUses = a._count.hazeTags + a._count.docs + a._count.cardTags;
      const bUses = b._count.hazeTags + b._count.docs + b._count.cardTags;
      return bUses - aUses;
    });
    const target = sorted[0];
    for (const dup of sorted.slice(1)) {
      proposals.push({
        kind: "merge",
        sourceTagId: dup.id,
        targetTagId: target.id,
        reason: `Near-duplicate of "${target.name}"`,
      });
    }
  }

  if (isLlmActive(cfg) && allTags.length >= 2) {
    const auditStartedAt = Date.now();
    let auditError: string | undefined;
    let auditTrace: DecisionModelTrace | undefined;
    const auditRunId = `${auditStartedAt}-catalog-audit`;
    const auditExcerpt = `Catalog audit (${allTags.length} tags)`;
    const llmProposals = await auditTagCatalogWithLlm(
      allTags.map((t) => ({
        id: t.id,
        name: t.name,
        isAutoGenerated: t.isAutoGenerated,
        hazeCount: t._count.hazeTags,
        docCount: t._count.docs,
        cardCount: t._count.cardTags,
      })),
      (msg) => {
        auditError = msg;
      },
      (trace) => {
        auditTrace = trace;
      },
      (req) => {
        recordPathAiRun({
          id: auditRunId,
          kind: "catalog-audit",
          hazeId: "catalog-audit",
          excerpt: auditExcerpt,
          startedAt: new Date(auditStartedAt).toISOString(),
          durationMs: Date.now() - auditStartedAt,
          status: "running",
          llm: {
            model: req.model,
            request: req.request,
            generatedTags: [],
            appliedTags: [],
          },
        });
      }
    );
    proposals.push(...llmProposals);
    recordPathAiRun({
      id: auditRunId,
      kind: "catalog-audit",
      hazeId: "catalog-audit",
      excerpt: auditExcerpt,
      startedAt: new Date(auditStartedAt).toISOString(),
      durationMs: Date.now() - auditStartedAt,
      status: auditError ? "error" : "completed",
      reason: auditError ? undefined : `${llmProposals.length} proposal(s)`,
      llm: {
        model: auditTrace?.model || cfg.llmModel || "(unset)",
        ...(auditTrace ? { durationMs: auditTrace.durationMs } : {}),
        ...(auditTrace?.request !== undefined ? { request: auditTrace.request } : {}),
        ...(auditTrace?.rawContent ? { rawOutput: auditTrace.rawContent } : {}),
        generatedTags: llmProposals.map((p) =>
          p.suggestedName ? `${p.kind}: ${p.suggestedName}` : p.kind
        ),
        appliedTags: [],
        ...(auditError ? { error: auditError } : {}),
      },
    });
  }

  let createdProposals = 0;
  if (proposals.length > 0) {
    const existing = await prisma.tagReviewProposal.findMany({
      select: { kind: true, sourceTagId: true, targetTagId: true, suggestedName: true },
    });
    const existingKeys = new Set(
      existing.map(
        (e) => `${e.kind}:${e.sourceTagId}:${e.targetTagId ?? ""}:${e.suggestedName ?? ""}`
      )
    );

    for (const p of proposals) {
      const key = `${p.kind}:${p.sourceTagId}:${p.targetTagId ?? ""}:${p.suggestedName ?? ""}`;
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);
      await prisma.tagReviewProposal.create({
        data: {
          kind: p.kind,
          sourceTagId: p.sourceTagId,
          targetTagId: p.targetTagId ?? null,
          suggestedName: p.suggestedName ?? null,
          reason: p.reason,
        },
      });
      createdProposals++;
    }
  }

    return { evaluatedHazes, prunedAutoTags, createdProposals };
  } finally {
    state.reviewRunning = false;
    if (!state.running) state.activeStage = null;
    notifyAutoTagListeners();
  }
}

/**
 * Starts or updates the optional periodic catalog review timer when `reviewIntervalMin > 0`.
 */
export function ensureAutoTagReviewScheduler(): void {
  const cfg = getAutoTagRuntimeConfig();
  const state = getQueueState();
  if (cfg.reviewIntervalMin <= 0) {
    if (state.schedulerTimer) {
      clearInterval(state.schedulerTimer);
      state.schedulerTimer = null;
    }
    state.schedulerStarted = false;
    state.schedulerIntervalMin = 0;
    return;
  }
  if (state.schedulerStarted && state.schedulerIntervalMin === cfg.reviewIntervalMin) return;
  if (state.schedulerTimer) {
    clearInterval(state.schedulerTimer);
    state.schedulerTimer = null;
  }
  state.schedulerStarted = true;
  state.schedulerIntervalMin = cfg.reviewIntervalMin;

  const intervalMs = cfg.reviewIntervalMin * 60_000;
  const timer = setInterval(() => {
    void runDeferredAutoTagReview().catch(() => {});
  }, intervalMs);
  if (typeof timer.unref === "function") timer.unref();
  state.schedulerTimer = timer;
}

/**
 * Reconfigures the periodic catalog review timer after runtime config changes.
 */
export function restartAutoTagReviewScheduler(): void {
  const state = getQueueState();
  if (state.schedulerTimer) {
    clearInterval(state.schedulerTimer);
    state.schedulerTimer = null;
  }
  state.schedulerStarted = false;
  state.schedulerIntervalMin = 0;
  ensureAutoTagReviewScheduler();
}
