import { describe, it, expect } from "vitest";
import {
  computeDeskLayout,
  type DeskLayoutInput,
} from "@/app/haze/overview/deskLayout";

const DESK_WIDTH = 1600;
const DESK_HEIGHT = 1000;
const NONCES = 30;

// Desk with a locked off-center alpha card (L1 → pass 1), a multi-tag card m1
// (alpha count 5 > beta count 4 → dominant tag t-alpha) and auto cards of both
// tags in interleaved input order.
const deskWithLockedAlpha = (m1Tags: string[]): DeskLayoutInput[] => [
  { id: "b1", contentWeight: 40, tagIds: ["t-beta"] },
  { id: "a2", contentWeight: 40, tagIds: ["t-alpha"] },
  { id: "m1", contentWeight: 40, tagIds: m1Tags },
  { id: "b2", contentWeight: 40, tagIds: ["t-beta"] },
  { id: "a3", contentWeight: 40, tagIds: ["t-alpha"] },
  { id: "L1", contentWeight: 40, tagIds: ["t-alpha"], posX: 0.12, posY: 0.15 },
  { id: "b3", contentWeight: 40, tagIds: ["t-beta"] },
  { id: "a4", contentWeight: 40, tagIds: ["t-alpha"] },
];

// Same items with the beta cards interleaved across the alpha sequence.
const deskInterleaved: DeskLayoutInput[] = [
  { id: "b1", contentWeight: 40, tagIds: ["t-beta"] },
  { id: "a2", contentWeight: 40, tagIds: ["t-alpha"] },
  { id: "b2", contentWeight: 40, tagIds: ["t-beta"] },
  { id: "m1", contentWeight: 40, tagIds: ["t-beta", "t-alpha"] },
  { id: "b3", contentWeight: 40, tagIds: ["t-beta"] },
  { id: "a3", contentWeight: 40, tagIds: ["t-alpha"] },
  { id: "L1", contentWeight: 40, tagIds: ["t-alpha"], posX: 0.12, posY: 0.15 },
  { id: "a4", contentWeight: 40, tagIds: ["t-alpha"] },
];

// Desk with equal in-desk tag counts (alpha 3 = beta 3, m1 counted in both)
// so the group key falls back to the alphabetical tie-break.
const deskTieBreak = (m1Tags: string[]): DeskLayoutInput[] => [
  { id: "a1", contentWeight: 40, tagIds: ["t-alpha"] },
  { id: "m1", contentWeight: 40, tagIds: m1Tags },
  { id: "b1", contentWeight: 40, tagIds: ["t-beta"] },
  { id: "a2", contentWeight: 40, tagIds: ["t-alpha"] },
  { id: "b2", contentWeight: 40, tagIds: ["t-beta"] },
];

function dist(
  positions: Record<string, { left: number; top: number }>,
  a: string,
  b: string
): number {
  return Math.hypot(
    positions[a].left - positions[b].left,
    positions[a].top - positions[b].top
  );
}

function distToDeskCenter(
  positions: Record<string, { left: number; top: number }>,
  id: string
): number {
  return Math.hypot(
    positions[id].left - DESK_WIDTH / 2,
    positions[id].top - DESK_HEIGHT / 2
  );
}

describe("computeDeskLayout — tag proximity", () => {
  it("pulls a same-tag card toward the locked card instead of the desk center", () => {
    // a2 is the first auto card placed. The locked alpha card L1 sits
    // off-center, so tag affinity must pull a2 toward L1's centroid instead of
    // the rect-distance (center) target; without affinity a2 lands near center.
    for (let nonce = 0; nonce < NONCES; nonce++) {
      const { positions } = computeDeskLayout(
        deskWithLockedAlpha(["t-beta", "t-alpha"]),
        DESK_WIDTH,
        nonce,
        DESK_HEIGHT
      );
      expect(dist(positions, "a2", "L1")).toBeLessThan(
        distToDeskCenter(positions, "a2")
      );
    }
  });

  it("keeps same-tag cards clustered around the locked card", () => {
    for (let nonce = 0; nonce < NONCES; nonce++) {
      const { positions } = computeDeskLayout(
        deskWithLockedAlpha(["t-beta", "t-alpha"]),
        DESK_WIDTH,
        nonce,
        DESK_HEIGHT
      );
      const meanTo = (ids: string[], ref: string) =>
        ids.reduce((sum, id) => sum + dist(positions, id, ref), 0) / ids.length;
      // Alpha cards (incl. multi-tag m1, dominant tag alpha) must cluster
      // around L1 tighter than the beta cards do.
      expect(meanTo(["a2", "a3", "m1", "a4"], "L1")).toBeLessThan(
        meanTo(["b1", "b2", "b3"], "L1")
      );
    }
  });

  it("groups a multi-tag card by its most frequent tag, not tag order", () => {
    // m1's tag list is [t-beta, t-alpha] in one run and [t-alpha, t-beta] in
    // the other. The group key is the tag with the highest in-desk count
    // (alpha 5 > beta 4), so tag order must not change the layout.
    for (let nonce = 0; nonce < NONCES; nonce++) {
      const first = computeDeskLayout(
        deskWithLockedAlpha(["t-beta", "t-alpha"]),
        DESK_WIDTH,
        nonce,
        DESK_HEIGHT
      ).positions;
      const second = computeDeskLayout(
        deskWithLockedAlpha(["t-alpha", "t-beta"]),
        DESK_WIDTH,
        nonce,
        DESK_HEIGHT
      ).positions;
      expect(first).toEqual(second);
    }
  });

  it("settles cards in tag-group order regardless of input interleaving", () => {
    // The group-key sort normalizes placement order: interleaving the beta
    // cards across the alpha sequence must produce the same layout. Without
    // the sort, raw input order would decide and layouts would diverge.
    for (let nonce = 0; nonce < NONCES; nonce++) {
      const grouped = computeDeskLayout(
        deskWithLockedAlpha(["t-beta", "t-alpha"]),
        DESK_WIDTH,
        nonce,
        DESK_HEIGHT
      ).positions;
      const interleaved = computeDeskLayout(
        deskInterleaved,
        DESK_WIDTH,
        nonce,
        DESK_HEIGHT
      ).positions;
      expect(grouped).toEqual(interleaved);
    }
  });

  it("breaks tag-count ties independently of tag order", () => {
    // With equal in-desk counts (alpha 3 = beta 3) the group key falls back
    // to localeCompare, so the layout must not depend on m1's tag order.
    for (let nonce = 0; nonce < NONCES; nonce++) {
      const first = computeDeskLayout(
        deskTieBreak(["t-beta", "t-alpha"]),
        DESK_WIDTH,
        nonce,
        DESK_HEIGHT
      ).positions;
      const second = computeDeskLayout(
        deskTieBreak(["t-alpha", "t-beta"]),
        DESK_WIDTH,
        nonce,
        DESK_HEIGHT
      ).positions;
      expect(first).toEqual(second);
    }
  });
});
