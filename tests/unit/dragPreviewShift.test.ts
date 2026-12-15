import { describe, it, expect } from "vitest";
import { dragPreviewShift } from "@/app/summit/dragPreview";

const STEP = 76;

const shift = (args: Partial<Parameters<typeof dragPreviewShift>[0]>): number =>
  dragPreviewShift({
    cardIndex: 0,
    isMovedCard: false,
    sourceIndex: -1,
    sameColumnAsTarget: true,
    targetPosition: 0,
    step: STEP,
    ...args,
  });

describe("dragPreviewShift", () => {
  it("does not shift the moved card itself", () => {
    expect(shift({ cardIndex: 2, isMovedCard: true, sourceIndex: 0, targetPosition: 3 })).toBe(0);
  });

  it("shifts cards down when the move targets a higher position in the same column", () => {
    expect(shift({ cardIndex: 1, sourceIndex: 3, targetPosition: 1 })).toBe(STEP);
    expect(shift({ cardIndex: 2, sourceIndex: 3, targetPosition: 1 })).toBe(STEP);
    expect(shift({ cardIndex: 3, sourceIndex: 3, targetPosition: 1 })).toBe(0);
    expect(shift({ cardIndex: 0, sourceIndex: 3, targetPosition: 1 })).toBe(0);
  });

  it("shifts cards up when the move targets a lower position in the same column", () => {
    expect(shift({ cardIndex: 1, sourceIndex: 0, targetPosition: 2 })).toBe(-STEP);
    expect(shift({ cardIndex: 2, sourceIndex: 0, targetPosition: 2 })).toBe(-STEP);
    expect(shift({ cardIndex: 0, sourceIndex: 0, targetPosition: 2 })).toBe(0);
    expect(shift({ cardIndex: 3, sourceIndex: 0, targetPosition: 2 })).toBe(0);
  });

  it("shifts target-column cards down when dragging a card in from another column", () => {
    expect(shift({ cardIndex: 2, sourceIndex: -1, targetPosition: 1 })).toBe(STEP);
    expect(shift({ cardIndex: 0, sourceIndex: -1, targetPosition: 1 })).toBe(0);
  });

  it("shifts cards up after the source when dropping into a different column", () => {
    expect(shift({ cardIndex: 2, sourceIndex: 1, sameColumnAsTarget: false })).toBe(-STEP);
    expect(shift({ cardIndex: 1, sourceIndex: 1, sameColumnAsTarget: false })).toBe(0);
    expect(shift({ cardIndex: 0, sourceIndex: 1, sameColumnAsTarget: false })).toBe(0);
  });

  it("does not shift when the moved card is not in the target column", () => {
    expect(shift({ cardIndex: 2, sourceIndex: -1, sameColumnAsTarget: false })).toBe(0);
  });
});
