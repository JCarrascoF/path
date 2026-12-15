import { prisma } from "@/lib/prisma";
import { cleanupEmptyDesks, ensureDefaultDesk } from "@/lib/hazeDesks";

type HazeWithTags = {
  id: string;
  hazeTags: { tag: { id: string; name: string } }[];
};

type DeskGroup = {
  name: string;
  hazeIds: string[];
};

const JACCARD_MERGE_THRESHOLD = 0.2;

/**
 * Clusters hazes by tag co-occurrence (Jaccard >= 0.2) into thematic desk groups
 * named after their 1-2 dominant tags, plus a dedicated "Sin tag" group for untagged hazes.
 */
function buildTagProximityGroups(hazes: HazeWithTags[]): DeskGroup[] {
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

    // 4. Name each cluster using its top 1-2 tags by frequency within the cluster
    const themedGroups: DeskGroup[] = [];
    for (const list of clusterHazes.values()) {
      const localFreq = new Map<string, number>();
      for (const h of list) {
        for (const ht of h.hazeTags) {
          localFreq.set(ht.tag.id, (localFreq.get(ht.tag.id) ?? 0) + 1);
        }
      }
      const topTags = [...localFreq.entries()]
        .sort((a, b) => {
          if (b[1] !== a[1]) return b[1] - a[1];
          return (tagNames.get(a[0]) ?? "").localeCompare(tagNames.get(b[0]) ?? "");
        })
        .slice(0, 2)
        .map(([tid]) => tagNames.get(tid) ?? "");

      themedGroups.push({
        name: topTags.join(" · "),
        hazeIds: list.map((h) => h.id),
      });
    }

    themedGroups.sort((a, b) => {
      if (b.hazeIds.length !== a.hazeIds.length) return b.hazeIds.length - a.hazeIds.length;
      return a.name.localeCompare(b.name);
    });

    groups.push(...themedGroups);
  }

  if (untaggedIds.length > 0) {
    groups.push({ name: "Sin tag", hazeIds: untaggedIds });
  }

  return groups;
}

/**
 * Redistributes all hazes into desks grouped by tag proximity/co-occurrence,
 * naming each desk after its 1-2 dominant tags and isolating untagged hazes
 * into a dedicated "Sin tag" desk. Resets all manual coordinates.
 */
export async function POST() {
  await prisma.$transaction(async (tx) => {
    await ensureDefaultDesk(tx);
    const hazes = await tx.haze.findMany({
      include: {
        hazeTags: {
          include: { tag: { select: { id: true, name: true } } },
        },
      },
    });

    const targetGroups = buildTagProximityGroups(hazes);
    if (targetGroups.length === 0) return;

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
