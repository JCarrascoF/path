import { describe, it, expect } from "vitest";
import {
  computeDeskLayout,
  type DeskLayoutInput,
} from "@/app/haze/overview/deskLayout";

function taggedHazes(prefix: string, tagId: string, count: number): DeskLayoutInput[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `${prefix}${i + 1}`,
    contentWeight: 40,
    tagIds: [tagId],
  }));
}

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

describe("computeDeskLayout — tag proximity", () => {
  it("settles cards sharing a tag in a tighter cluster than unrelated cards", () => {
    const items = [
      ...taggedHazes("a", "t-alpha", 4),
      ...taggedHazes("b", "t-beta", 4),
    ];

    const alphaPairs = [
      ["a1", "a2"],
      ["a1", "a3"],
      ["a1", "a4"],
      ["a2", "a3"],
      ["a2", "a4"],
      ["a3", "a4"],
    ];

    // Deterministic layout per shuffle nonce: the same-tag cluster must stay
    // tighter (mean pairwise distance) than the alpha↔beta cross distances.
    for (let nonce = 0; nonce < 30; nonce++) {
      const { positions } = computeDeskLayout(items, 1600, nonce, 1000);

      const meanWithin =
        alphaPairs.reduce((sum, [x, y]) => sum + dist(positions, x, y), 0) /
        alphaPairs.length;

      let crossSum = 0;
      let crossCount = 0;
      for (const a of ["a1", "a2", "a3", "a4"]) {
        for (const b of ["b1", "b2", "b3", "b4"]) {
          crossSum += dist(positions, a, b);
          crossCount += 1;
        }
      }

      expect(meanWithin).toBeLessThan(crossSum / crossCount);
    }
  });
});