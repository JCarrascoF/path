import { prisma } from "@/lib/prisma";
import { cleanupEmptyDesks, ensureDefaultDesk } from "@/lib/hazeDesks";
import {
  assignHazeToDeskWithDecisionModel,
  ensureAutoTagConfigLoaded,
  getAutoTagRuntimeConfig,
  isJevActive,
} from "@/lib/decisionModel";

type HazeWithTags = {
  id: string;
  contentMdx: string;
  hazeTags: { tag: { id: string; name: string } }[];
};

type DeskGroup = {
  name: string;
  hazeIds: string[];
};

const JACCARD_MERGE_THRESHOLD = 0.2;
const MIN_DESK_SIZE = 3;

function buildClusterSummary(list: HazeWithTags[], tagNames: Map<string, string>) {
  const localFreq = new Map<string, number>();
  for (const h of list) {
    for (const ht of h.hazeTags) {
      localFreq.set(ht.tag.id, (localFreq.get(ht.tag.id) ?? 0) + 1);
    }
  }
  const sortedTags = [...localFreq.entries()].sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return (tagNames.get(a[0]) ?? "").localeCompare(tagNames.get(b[0]) ?? "");
  });
  return {
    name: sortedTags
      .slice(0, 2)
      .map(([tid]) => tagNames.get(tid) ?? "")
      .join(" · "),
    topTagNames: sortedTags.slice(0, 5).map(([tid]) => tagNames.get(tid) ?? ""),
    tagIds: new Set(localFreq.keys()),
  };
}

function buildHazeStateText(h: HazeWithTags): string {
  const tags = h.hazeTags.map((ht) => ht.tag.name).join(", ");
  const content = h.contentMdx.trim().slice(0, 600);
  if (tags && content) return `Tags: ${tags}\n\n${content}`;
  return tags ? `Tags: ${tags}` : content;
}

/**
 * Clusters hazes by tag co-occurrence (Jaccard >= 0.2) into thematic desk groups
 * with at least MIN_DESK_SIZE (3) hazes. Smaller clusters first try to absorb into
 * the largest main desk sharing a tag, then optionally via the local decision model
 * (if active), and any remaining tagged hazes are consolidated into a single "Varios"
 * desk. Untagged hazes are isolated into a dedicated "Sin tag" desk.
 */
async function buildTagProximityGroups(hazes: HazeWithTags[]): Promise<DeskGroup[]> {
  const untaggedIds: string[] = [];
  const taggedHazes: HazeWithTags[] = [];

  for (const h of hazes) {
    if (h.hazeTags.length === 0) {
      untaggedIds.push(h.id);
    } else {
      taggedHazes.push(h);
    }
  }

  const groups: DeskGroup[] = [];

  if (taggedHazes.length > 0) {
    // 1. Collect tag frequencies and pairwise co-occurrences
    const tagFreq = new Map<string, number>();
    const tagNames = new Map<string, string>();
    const coOccur = new Map<string, number>();

    for (const h of taggedHazes) {
      const uniqueIds = [...new Set(h.hazeTags.map((ht) => ht.tag.id))];
      for (const ht of h.hazeTags) {
        tagNames.set(ht.tag.id, ht.tag.name);
      }
      for (let i = 0; i < uniqueIds.length; i++) {
        const a = uniqueIds[i];
        tagFreq.set(a, (tagFreq.get(a) ?? 0) + 1);
        for (let j = i + 1; j < uniqueIds.length; j++) {
          const b = uniqueIds[j];
          const key = a < b ? `${a}\0${b}` : `${b}\0${a}`;
          coOccur.set(key, (coOccur.get(key) ?? 0) + 1);
        }
      }
    }

    // 2. Union-Find over tags whose co-occurrence Jaccard meets the threshold
    const parent = new Map<string, string>();
    for (const tid of tagFreq.keys()) parent.set(tid, tid);

    const find = (x: string): string => {
      let cur = x;
      while (parent.get(cur) !== cur) {
        cur = parent.get(cur)!;
      }
      let p = x;
      while (p !== cur) {
        const next = parent.get(p)!;
        parent.set(p, cur);
        p = next;
      }
      return cur;
    };

    const union = (a: string, b: string) => {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent.set(rb, ra);
    };

    for (const [key, co] of coOccur.entries()) {
      const [a, b] = key.split("\0");
      const fa = tagFreq.get(a) ?? 0;
      const fb = tagFreq.get(b) ?? 0;
      const jaccard = co / (fa + fb - co);
      if (jaccard >= JACCARD_MERGE_THRESHOLD) {
        union(a, b);
      }
    }

    // 3. Assign each tagged haze to the cluster with the most matching tags
    const clusterHazes = new Map<string, HazeWithTags[]>();
    for (const h of taggedHazes) {
      const counts = new Map<string, { matches: number; freqSum: number }>();
      for (const ht of h.hazeTags) {
        const root = find(ht.tag.id);
        const cur = counts.get(root) ?? { matches: 0, freqSum: 0 };
        cur.matches += 1;
        cur.freqSum += tagFreq.get(ht.tag.id) ?? 0;
        counts.set(root, cur);
      }
      let bestRoot = "";
      let bestMatches = -1;
      let bestFreq = -1;
      for (const [root, stats] of counts.entries()) {
        if (
          stats.matches > bestMatches ||
          (stats.matches === bestMatches && stats.freqSum > bestFreq)
        ) {
          bestRoot = root;
          bestMatches = stats.matches;
          bestFreq = stats.freqSum;
        }
      }
      const list = clusterHazes.get(bestRoot) ?? [];
      list.push(h);
      clusterHazes.set(bestRoot, list);
    }

    // 4. Separate main clusters (>= MIN_DESK_SIZE) from small clusters (< MIN_DESK_SIZE)
    const mainClusters: {
      id: string;
      name: string;
      topTagNames: string[];
      tagIds: Set<string>;
      hazeIds: string[];
    }[] = [];
    const smallHazes: HazeWithTags[] = [];

    for (const list of clusterHazes.values()) {
      if (list.length >= MIN_DESK_SIZE) {
        const summary = buildClusterSummary(list, tagNames);
        mainClusters.push({
          id: "",
          name: summary.name,
          topTagNames: summary.topTagNames,
          tagIds: summary.tagIds,
          hazeIds: list.map((h) => h.id),
        });
      } else {
        smallHazes.push(...list);
      }
    }

    mainClusters.sort((a, b) => {
      if (b.hazeIds.length !== a.hazeIds.length) return b.hazeIds.length - a.hazeIds.length;
      return a.name.localeCompare(b.name);
    });
    mainClusters.forEach((c, i) => {
      c.id = `desk-${i}`;
    });

    // 5. Absorb small-cluster hazes into the main desk sharing the most tags (ties: largest)
    const pendingHazes: HazeWithTags[] = [];
    for (const h of smallHazes) {
      let bestCluster: (typeof mainClusters)[number] | null = null;
      let bestMatches = 0;

      for (const cluster of mainClusters) {
        let matches = 0;
        for (const ht of h.hazeTags) {
          if (cluster.tagIds.has(ht.tag.id)) matches += 1;
        }
        if (matches === 0) continue;
        if (
          !bestCluster ||
          matches > bestMatches ||
          (matches === bestMatches && cluster.hazeIds.length > bestCluster.hazeIds.length)
        ) {
          bestCluster = cluster;
          bestMatches = matches;
        }
      }

      if (bestCluster) {
        bestCluster.hazeIds.push(h.id);
      } else {
        pendingHazes.push(h);
      }
    }

    // 6. Optional pass: ask the local decision model to route remaining hazes to a main desk
    const miscIds: string[] = [];
    if (pendingHazes.length > 0 && mainClusters.length > 0) {
      await ensureAutoTagConfigLoaded();
      const cfg = getAutoTagRuntimeConfig();
      let modelFailed = !isJevActive(cfg);
      const candidates = mainClusters.map((c) => ({
        id: c.id,
        name: c.name,
        tagNames: c.topTagNames,
      }));
      const clusterById = new Map(mainClusters.map((c) => [c.id, c]));

      for (const h of pendingHazes) {
        if (modelFailed) {
          miscIds.push(h.id);
          continue;
        }
        const res = await assignHazeToDeskWithDecisionModel(buildHazeStateText(h), candidates);
        if (res.failed) {
          modelFailed = true;
          miscIds.push(h.id);
          continue;
        }
        if (res.best && res.best.probability >= cfg.thresholdAuto) {
          const target = clusterById.get(res.best.deskId);
          if (target) {
            target.hazeIds.push(h.id);
            continue;
          }
        }
        miscIds.push(h.id);
      }
    } else {
      for (const h of pendingHazes) miscIds.push(h.id);
    }

    // 7. Re-sort main desks by final size descending
    mainClusters.sort((a, b) => {
      if (b.hazeIds.length !== a.hazeIds.length) return b.hazeIds.length - a.hazeIds.length;
      return a.name.localeCompare(b.name);
    });

    for (const c of mainClusters) {
      groups.push({ name: c.name, hazeIds: c.hazeIds });
    }

    if (miscIds.length > 0) {
      groups.push({ name: "Varios", hazeIds: miscIds });
    }
  }

  if (untaggedIds.length > 0) {
    groups.push({ name: "Sin tag", hazeIds: untaggedIds });
  }

  return groups;
}

/**
 * Redistributes all hazes into desks grouped by tag proximity/co-occurrence,
 * absorbing small clusters into main desks (shared tag or optional local decision
 * model) and consolidating leftovers into "Varios", while isolating untagged hazes
 * into a dedicated "Sin tag" desk. Resets all manual coordinates.
 */
export async function POST() {
  const hazes = await prisma.haze.findMany({
    include: {
      hazeTags: {
        include: { tag: { select: { id: true, name: true } } },
      },
    },
  });

  const targetGroups = await buildTagProximityGroups(hazes);
  if (targetGroups.length === 0) {
    await ensureDefaultDesk();
    return Response.json({ ok: true });
  }

  await prisma.$transaction(async (tx) => {
    await ensureDefaultDesk(tx);
    const existingDesks = await tx.hazeDesk.findMany({ orderBy: { order: "asc" } });

    for (let i = 0; i < targetGroups.length; i++) {
      const group = targetGroups[i];
      let deskId: string;

      if (i < existingDesks.length) {
        const reused = existingDesks[i];
        await tx.hazeDesk.update({
          where: { id: reused.id },
          data: { name: group.name, order: i },
        });
        deskId = reused.id;
      } else {
        const created = await tx.hazeDesk.create({
          data: { name: group.name, order: i },
        });
        deskId = created.id;
      }

      await tx.haze.updateMany({
        where: { id: { in: group.hazeIds } },
        data: { deskId, posX: null, posY: null, posZ: 0 },
      });
    }

    await cleanupEmptyDesks(tx);
  });

  return Response.json({ ok: true });
}
