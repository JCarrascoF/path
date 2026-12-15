export type DeskLayoutInput = {
  id: string;
  contentWeight: number;
  measuredHeight?: number;
  tagIds?: string[];
  posX?: number | null;
  posY?: number | null;
  posZ?: number;
};

export type DeskCardPosition = {
  left: number;
  top: number;
  width: number;
  zIndex: number;
};

export type DeskLayoutResult = {
  positions: Record<string, DeskCardPosition>;
  totalHeight: number;
};

type PlacedRect = {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
  tagIds: string[];
};

const PADDING_X = 12;
const PADDING_Y = 12;

export function hashHazeId(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export function getEstimatedCardDims(
  item: DeskLayoutInput,
  usableWidth: number,
  seed: number
): { width: number; estHeight: number } {
  const baseW = 195 + Math.min(185, Math.round(item.contentWeight * 0.6));
  const jitterW = ((seed % 9) - 4) * 10;
  const width = Math.min(usableWidth, Math.max(185, Math.min(420, baseW + jitterW)));
  const estHeight =
    item.measuredHeight && item.measuredHeight > 0
      ? item.measuredHeight
      : 92 + Math.min(160, Math.round(item.contentWeight * 0.32));
  return { width, estHeight };
}

/**
 * Converts pixel coordinates `(left, top)` into normalized `[0..1]` desk coordinates.
 */
export function toNormalizedDeskPos(
  left: number,
  top: number,
  width: number,
  estHeight: number,
  containerWidth: number,
  availableHeight: number
): { posX: number; posY: number } {
  const maxX = Math.max(PADDING_X, containerWidth - PADDING_X - width);
  const spanX = Math.max(1, maxX - PADDING_X);
  const effectiveH = Math.max(260, availableHeight);
  const maxY = Math.max(PADDING_Y, effectiveH - estHeight - PADDING_Y);
  const spanY = Math.max(1, maxY - PADDING_Y);
  return {
    posX: clamp01((left - PADDING_X) / spanX),
    posY: clamp01((top - PADDING_Y) / spanY),
  };
}

/**
 * Computes a collision-free 2D organic rectangular layout for desktop viewports
 * (>= 640px). Cards with persisted `posX`/`posY` stay locked in place; cards
 * without coordinates settle into available rectangular slots without moving
 * existing papers.
 */
export function computeDeskLayout(
  items: DeskLayoutInput[],
  containerWidth: number,
  shuffleNonce = 0,
  availableHeight = 640
): DeskLayoutResult {
  if (items.length === 0 || containerWidth < 640) {
    return { positions: {}, totalHeight: 0 };
  }

  const usableWidth = Math.max(320, containerWidth - PADDING_X * 2);
  const effectiveHeight = Math.max(260, availableHeight);
  const deskCenterX = containerWidth / 2;
  const deskCenterY = effectiveHeight / 2;

  const positions: Record<string, DeskCardPosition> = {};
  const placedRects: PlacedRect[] = [];
  const salt = Math.imul(shuffleNonce, 0x9e3779b9) >>> 0;

  const overlapsAny = (x: number, y: number, width: number, height: number): boolean => {
    const gapX = 14;
    const gapY = 14;
    const insetX = 4;
    const l = x + insetX;
    const r = x + width - insetX;
    const t = y;
    const b = y + height;
    for (const rect of placedRects) {
      if (
        r + gapX > rect.left &&
        l - gapX < rect.right &&
        b + gapY > rect.top &&
        t - gapY < rect.bottom
      ) {
        return true;
      }
    }
    return false;
  };

  // Pass 1: Place cards with persisted normalized coordinates (never disturbed).
  for (const item of items) {
    if (item.posX == null || item.posY == null) continue;
    const seed = (hashHazeId(item.id) ^ salt) >>> 0;
    const { width, estHeight } = getEstimatedCardDims(item, usableWidth, seed);
    const maxX = Math.max(PADDING_X, containerWidth - PADDING_X - width);
    const maxY = Math.max(PADDING_Y, effectiveHeight - estHeight - PADDING_Y);
    const left = Math.round(PADDING_X + clamp01(item.posX) * Math.max(0, maxX - PADDING_X));
    const top = Math.round(PADDING_Y + clamp01(item.posY) * Math.max(0, maxY - PADDING_Y));
    positions[item.id] = { left, top, width, zIndex: 1 + (item.posZ ?? 0) };
    placedRects.push({
      left,
      right: left + width,
      top,
      bottom: top + estHeight,
      width,
      height: estHeight,
      centerX: left + width / 2,
      centerY: top + estHeight / 2,
      tagIds: item.tagIds ?? [],
    });
  }

  // Pass 2: Place remaining cards into an expanded rectangular distribution,
  // pre-grouped by primary tag so related cards settle near each other.
  const autoItems = items.filter((it) => !positions[it.id]);
  const autoCount = autoItems.length;
  // Adaptive rectangular spread: slightly inset when few cards, full desk when dense
  const spreadFactor = autoCount <= 4 ? 0.68 : autoCount <= 9 ? 0.84 : 1.0;

  const tagCountsInDesk = new Map<string, number>();
  for (const it of items) {
    for (const tid of it.tagIds ?? []) {
      tagCountsInDesk.set(tid, (tagCountsInDesk.get(tid) ?? 0) + 1);
    }
  }
  const getGroupKey = (it: DeskLayoutInput): string => {
    const tags = it.tagIds ?? [];
    if (tags.length === 0) return "\uffff";
    return [...tags].sort((a, b) => {
      const diff = (tagCountsInDesk.get(b) ?? 0) - (tagCountsInDesk.get(a) ?? 0);
      return diff !== 0 ? diff : a.localeCompare(b);
    })[0];
  };
  const sortedAutoItems = [...autoItems].sort((a, b) =>
    getGroupKey(a).localeCompare(getGroupKey(b))
  );

  for (const item of sortedAutoItems) {
    if (positions[item.id]) continue;
    const seed = (hashHazeId(item.id) ^ salt) >>> 0;
    const { width, estHeight } = getEstimatedCardDims(item, usableWidth, seed);
    const maxX = Math.max(PADDING_X, containerWidth - PADDING_X - width);
    const maxYInViewport = Math.max(PADDING_Y, effectiveHeight - estHeight - PADDING_Y);

    // Tag-affinity target inside the rectangular region
    let targetCX = deskCenterX;
    let targetCY = deskCenterY;
    let hasTagAffinity = false;
    const tags = item.tagIds ?? [];
    if (tags.length > 0 && placedRects.length > 0) {
      let sumX = 0;
      let sumY = 0;
      let totalWeight = 0;
      for (const rect of placedRects) {
        let shared = 0;
        for (const tid of tags) {
          if (rect.tagIds.includes(tid)) shared++;
        }
        if (shared > 0) {
          sumX += rect.centerX * shared;
          sumY += rect.centerY * shared;
          totalWeight += shared;
        }
      }
      if (totalWeight > 0) {
        hasTagAffinity = true;
        targetCX = deskCenterX * 0.15 + (sumX / totalWeight) * 0.85;
        targetCY = deskCenterY * 0.15 + (sumY / totalWeight) * 0.85;
      }
    }

    // Rectangular sampling grid with deterministic per-card offset
    const spanX = Math.max(0, maxX - PADDING_X);
    const spanY = Math.max(0, maxYInViewport - PADDING_Y);
    const regionMinX = PADDING_X + ((1 - spreadFactor) * spanX) / 2;
    const regionMaxX = maxX - ((1 - spreadFactor) * spanX) / 2;
    const regionMinY = PADDING_Y + ((1 - spreadFactor) * spanY) / 2;
    const regionMaxY = maxYInViewport - ((1 - spreadFactor) * spanY) / 2;

    const candidates: { x: number; y: number }[] = [];
    const cols = Math.max(3, Math.round(usableWidth / 160));
    const rows = Math.max(3, Math.round(effectiveHeight / 120));
    const stepX = Math.max(24, (regionMaxX - regionMinX) / cols);
    const stepY = Math.max(24, (regionMaxY - regionMinY) / rows);

    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c <= cols; c++) {
        const cellSeed = (seed ^ Math.imul(r * 31 + c, 0x85ebca6b)) >>> 0;
        const jx = (((cellSeed % 11) - 5) / 10) * stepX * 0.65;
        const jy = ((((cellSeed >> 4) % 11) - 5) / 10) * stepY * 0.65;
        const cx = Math.round(
          Math.max(PADDING_X, Math.min(maxX, regionMinX + c * stepX + jx))
        );
        const cy = Math.round(
          Math.max(PADDING_Y, Math.min(maxYInViewport, regionMinY + r * stepY + jy))
        );
        if (!overlapsAny(cx, cy, width, estHeight)) {
          candidates.push({ x: cx, y: cy });
        }
      }
    }

    // Also probe full desk edges + tangent positions if the inset region is getting full
    if (candidates.length < 6) {
      const gap = 16;
      for (const rect of placedRects) {
        const probes = [
          { x: rect.right + gap, y: rect.top },
          { x: rect.left - width - gap, y: rect.top },
          { x: rect.left, y: rect.bottom + gap },
          { x: rect.left, y: rect.top - estHeight - gap },
        ];
        for (const p of probes) {
          const px = Math.round(Math.max(PADDING_X, Math.min(maxX, p.x)));
          const py = Math.round(p.y);
          if (py >= PADDING_Y && py <= maxYInViewport && !overlapsAny(px, py, width, estHeight)) {
            candidates.push({ x: px, y: py });
          }
        }
      }
    }

    let chosen: { x: number; y: number } | null = null;
    if (candidates.length > 0) {
      let bestScore = Infinity;
      const recentSlice = placedRects.slice(-8);
      for (const c of candidates) {
        const cx = c.x + width / 2;
        const cy = c.y + estHeight / 2;
        // Chebyshev (L∞) normalized distance produces natural rectangular expansion instead of a diamond
        const dx = Math.abs(cx - deskCenterX) / Math.max(1, containerWidth * 0.5);
        const dy = Math.abs(cy - deskCenterY) / Math.max(1, effectiveHeight * 0.5);
        const rectDist = Math.max(dx, dy) * 0.75 + (dx + dy) * 0.15;

        const tdx = Math.abs(cx - targetCX) / Math.max(1, containerWidth * 0.5);
        const tdy = Math.abs(cy - targetCY) / Math.max(1, effectiveHeight * 0.5);
        const tagDist = Math.max(tdx, tdy);

        let alignPenalty = 0;
        for (const p of recentSlice) {
          if (Math.abs(c.x - p.left) < 22 || Math.abs(cx - p.centerX) < 28) alignPenalty += 0.25;
          if (Math.abs(c.y - p.top) < 18) alignPenalty += 0.2;
        }

        const score = hasTagAffinity
          ? tagDist * 0.7 + rectDist * 0.2 + alignPenalty
          : rectDist * 0.85 + alignPenalty;
        if (score < bestScore) {
          bestScore = score;
          chosen = c;
        }
      }
    }

    // Fallback below viewport when desk is full so overflow/pagination detects it
    if (!chosen) {
      let lowestBottom = PADDING_Y;
      for (const rect of placedRects) {
        if (rect.bottom + 16 > lowestBottom) lowestBottom = rect.bottom + 16;
      }
      const fallbackX = Math.round(
        PADDING_X + ((seed % 100) / 100) * Math.max(0, maxX - PADDING_X)
      );
      chosen = { x: fallbackX, y: Math.round(lowestBottom) };
    }

    const left = Math.round(Math.max(PADDING_X, Math.min(maxX, chosen.x)));
    const top = Math.max(PADDING_Y, Math.round(chosen.y));

    positions[item.id] = { left, top, width, zIndex: 1 + (item.posZ ?? 0) };
    placedRects.push({
      left,
      right: left + width,
      top,
      bottom: top + estHeight,
      width,
      height: estHeight,
      centerX: left + width / 2,
      centerY: top + estHeight / 2,
      tagIds: tags,
    });
  }

  let totalHeight = 0;
  for (const rect of placedRects) {
    if (rect.bottom > totalHeight) totalHeight = rect.bottom;
  }

  return { positions, totalHeight: Math.ceil(totalHeight + 24) };
}

/**
 * Computes 1-level reversible displacements for cards directly overlapped by a dragged card,
 * sliding each overlapped card into the nearest free space without cascading into a domino effect.
 */
export function computeDisplacedNeighbors(params: {
  dragRect: { left: number; top: number; width: number; height: number };
  otherCards: { id: string; left: number; top: number; width: number; height: number }[];
  containerWidth: number;
  availableHeight: number;
}): Record<string, { left: number; top: number; posX: number; posY: number }> {
  const { dragRect, otherCards, containerWidth, availableHeight } = params;
  const effectiveH = Math.max(260, availableHeight);
  const gap = 12;

  const overlaps = (
    a: { left: number; top: number; width: number; height: number },
    b: { left: number; top: number; width: number; height: number },
    margin = gap
  ) =>
    a.left + a.width + margin > b.left &&
    a.left - margin < b.left + b.width &&
    a.top + a.height + margin > b.top &&
    a.top - margin < b.top + b.height;

  const touched = otherCards.filter((c) => overlaps(dragRect, c, gap));
  if (touched.length === 0) return {};

  const displaced: Record<string, { left: number; top: number; posX: number; posY: number }> = {};
  const occupied: { id: string; left: number; top: number; width: number; height: number }[] = [
    { id: "__drag__", ...dragRect },
    ...otherCards.filter((c) => !touched.some((t) => t.id === c.id)),
  ];

  const dragCX = dragRect.left + dragRect.width / 2;
  const dragCY = dragRect.top + dragRect.height / 2;

  for (const card of touched) {
    const maxX = Math.max(PADDING_X, containerWidth - PADDING_X - card.width);
    const maxY = Math.max(PADDING_Y, effectiveH - card.height - PADDING_Y);
    const cardCX = card.left + card.width / 2;
    const cardCY = card.top + card.height / 2;

    // Candidate escape directions: push along least-penetration axis first, then radial away from drag center
    const pushLeft = dragRect.left - card.width - gap - card.left;
    const pushRight = dragRect.left + dragRect.width + gap - card.left;
    const pushUp = dragRect.top - card.height - gap - card.top;
    const pushDown = dragRect.top + dragRect.height + gap - card.top;

    const axisMoves = [
      { x: card.left, y: card.top + pushUp },
      { x: card.left, y: card.top + pushDown },
      { x: card.left + pushLeft, y: card.top },
      { x: card.left + pushRight, y: card.top },
    ].sort((a, b) => {
      const da = Math.hypot(a.x - card.left, a.y - card.top);
      const db = Math.hypot(b.x - card.left, b.y - card.top);
      return da - db;
    });

    const baseAngle = Math.atan2(cardCY - dragCY, cardCX - dragCX);
    const candidates: { x: number; y: number }[] = [];

    for (const m of axisMoves) {
      candidates.push({
        x: Math.round(Math.max(PADDING_X, Math.min(maxX, m.x))),
        y: Math.round(Math.max(PADDING_Y, Math.min(maxY, m.y))),
      });
    }

    for (let r = 24; r <= 200; r += 20) {
      for (let a = 0; a < 12; a++) {
        const angle = baseAngle + (a / 12) * Math.PI * 2;
        candidates.push({
          x: Math.round(Math.max(PADDING_X, Math.min(maxX, card.left + Math.cos(angle) * r))),
          y: Math.round(Math.max(PADDING_Y, Math.min(maxY, card.top + Math.sin(angle) * r))),
        });
      }
    }

    let best: { x: number; y: number; dist: number } | null = null;
    for (const c of candidates) {
      const box = { left: c.x, top: c.y, width: card.width, height: card.height };
      const hits = occupied.some((o) => overlaps(box, o, gap));
      if (!hits) {
        const dist = Math.hypot(c.x - card.left, c.y - card.top);
        if (!best || dist < best.dist) {
          best = { x: c.x, y: c.y, dist };
        }
      }
    }

    if (best && best.dist <= 220) {
      const norm = toNormalizedDeskPos(
        best.x,
        best.y,
        card.width,
        card.height,
        containerWidth,
        effectiveH
      );
      displaced[card.id] = { left: best.x, top: best.y, posX: norm.posX, posY: norm.posY };
      occupied.push({ id: card.id, left: best.x, top: best.y, width: card.width, height: card.height });
    } else {
      occupied.push(card);
    }
  }

  return displaced;
}

/**
 * Resolves the landing position of a manually dragged card (`desks.md` R11):
 * 1. If a nearby 0%-overlap slot exists (~10px breathing room), snaps to the nearest free slot.
 * 2. Otherwise, settles on the nearest position with <= 25% area overlap and >= 36px header offset.
 */
export function resolveSmartSettlePosition(params: {
  rawLeft: number;
  rawTop: number;
  width: number;
  estHeight: number;
  otherRects: { left: number; top: number; width: number; height: number }[];
  containerWidth: number;
  availableHeight: number;
}): { posX: number; posY: number; left: number; top: number } {
  const { rawLeft, rawTop, width, estHeight, otherRects, containerWidth, availableHeight } = params;
  const maxX = Math.max(PADDING_X, containerWidth - PADDING_X - width);
  const effectiveH = Math.max(260, availableHeight);
  const maxY = Math.max(PADDING_Y, effectiveH - estHeight - PADDING_Y);

  const targetX = Math.round(Math.max(PADDING_X, Math.min(maxX, rawLeft)));
  const targetY = Math.round(Math.max(PADDING_Y, Math.min(maxY, rawTop)));

  const hasFreeSpace = (x: number, y: number, gap = 10): boolean => {
    for (const r of otherRects) {
      if (
        x + width + gap > r.left &&
        x - gap < r.left + r.width &&
        y + estHeight + gap > r.top &&
        y - gap < r.top + r.height
      ) {
        return false;
      }
    }
    return true;
  };

  // Level 1: exact drop point or nearest 0%-overlap slot
  if (hasFreeSpace(targetX, targetY, 10)) {
    const norm = toNormalizedDeskPos(targetX, targetY, width, estHeight, containerWidth, effectiveH);
    return { ...norm, left: targetX, top: targetY };
  }

  let bestZero: { x: number; y: number; dist: number } | null = null;
  for (let radius = 16; radius <= 220; radius += 16) {
    const steps = Math.max(12, Math.round((2 * Math.PI * radius) / 20));
    for (let s = 0; s < steps; s++) {
      const angle = (s / steps) * Math.PI * 2;
      const cx = Math.round(Math.max(PADDING_X, Math.min(maxX, targetX + Math.cos(angle) * radius)));
      const cy = Math.round(Math.max(PADDING_Y, Math.min(maxY, targetY + Math.sin(angle) * radius)));
      if (hasFreeSpace(cx, cy, 10)) {
        const dist = Math.hypot(cx - targetX, cy - targetY);
        if (!bestZero || dist < bestZero.dist) {
          bestZero = { x: cx, y: cy, dist };
        }
      }
    }
    if (bestZero) break;
  }

  if (bestZero) {
    const norm = toNormalizedDeskPos(
      bestZero.x,
      bestZero.y,
      width,
      estHeight,
      containerWidth,
      effectiveH
    );
    return { ...norm, left: bestZero.x, top: bestZero.y };
  }

  // Level 2: allow <= 25% overlap of the smaller card and keep >= 36px header clearance
  const evaluateOverlap = (x: number, y: number) => {
    const areaSelf = Math.max(1, width * estHeight);
    let maxRatio = 0;
    let headerBlocked = false;
    for (const r of otherRects) {
      const ox = Math.max(0, Math.min(x + width, r.left + r.width) - Math.max(x, r.left));
      const oy = Math.max(0, Math.min(y + estHeight, r.top + r.height) - Math.max(y, r.top));
      if (ox > 0 && oy > 0) {
        const ratio = (ox * oy) / Math.min(areaSelf, Math.max(1, r.width * r.height));
        if (ratio > maxRatio) maxRatio = ratio;
        if (Math.abs(y - r.top) < 36 && Math.abs(x - r.left) < 120) {
          headerBlocked = true;
        }
      }
    }
    return { maxRatio, headerBlocked };
  };

  let bestLimited: { x: number; y: number; dist: number; ratio: number } | null = null;
  for (let radius = 0; radius <= 180; radius += 16) {
    const steps = radius === 0 ? 1 : 16;
    for (let s = 0; s < steps; s++) {
      const angle = (s / steps) * Math.PI * 2;
      const cx = Math.round(Math.max(PADDING_X, Math.min(maxX, targetX + Math.cos(angle) * radius)));
      const cy = Math.round(Math.max(PADDING_Y, Math.min(maxY, targetY + Math.sin(angle) * radius)));
      const { maxRatio, headerBlocked } = evaluateOverlap(cx, cy);
      if (maxRatio <= 0.25 && !headerBlocked) {
        const dist = Math.hypot(cx - targetX, cy - targetY);
        if (!bestLimited || dist < bestLimited.dist) {
          bestLimited = { x: cx, y: cy, dist, ratio: maxRatio };
        }
      }
    }
    if (bestLimited) break;
  }

  const finalX = bestLimited ? bestLimited.x : targetX;
  const finalY = bestLimited ? bestLimited.y : targetY;
  const norm = toNormalizedDeskPos(finalX, finalY, width, estHeight, containerWidth, effectiveH);
  return { ...norm, left: finalX, top: finalY };
}

/**
 * Splits `items` into virtual desk pages so each page fits within `maxHeight`
 * without vertical scroll on desktop (`>= 640px`). Always places at least 1
 * item per page.
 */
export function paginateItemsIntoDesks(
  items: DeskLayoutInput[],
  containerWidth: number,
  maxHeight: number,
  shuffleNonce = 0
): string[][] {
  if (items.length === 0) return [[]];
  if (containerWidth < 640 || maxHeight <= 120) {
    return [items.map((it) => it.id)];
  }

  const pages: string[][] = [];
  let current: DeskLayoutInput[] = [];

  for (const item of items) {
    if (current.length === 0) {
      current.push(item);
      continue;
    }
    const candidate = [...current, item];
    const { totalHeight } = computeDeskLayout(
      candidate,
      containerWidth,
      shuffleNonce,
      maxHeight
    );
    if (totalHeight > maxHeight) {
      pages.push(current.map((c) => c.id));
      current = [item];
    } else {
      current = candidate;
    }
  }

  if (current.length > 0) {
    pages.push(current.map((c) => c.id));
  }

  return pages;
}

/**
 * Partitions overflowing unpositioned hazes (`posX == null || posY == null`) on a
 * desk into consecutive desk chunks that fit within `maxHeight` on desktop
 * (`>= 640px`). Positioned hazes stay on the source desk and never trigger a split
 * on their own. Returns an empty array if nothing overflows.
 */
export function partitionDeskOverflow(
  items: DeskLayoutInput[],
  containerWidth: number,
  maxHeight: number,
  shuffleNonce = 0
): string[][] {
  if (items.length <= 1 || containerWidth < 640 || maxHeight <= 120) {
    return [];
  }

  const positioned = items.filter((it) => it.posX != null && it.posY != null);
  const unpositioned = items.filter((it) => it.posX == null || it.posY == null);
  if (unpositioned.length === 0) {
    return [];
  }

  // Fast path: check if everything already fits on the source desk.
  const full = computeDeskLayout(items, containerWidth, shuffleNonce, maxHeight);
  if (full.totalHeight <= maxHeight) {
    return [];
  }

  const kept: DeskLayoutInput[] = [...positioned];
  let splitIdx = 0;

  for (let i = 0; i < unpositioned.length; i++) {
    const candidateItem = unpositioned[i];
    if (kept.length === 0) {
      // Always keep at least 1 card on the source desk.
      kept.push(candidateItem);
      splitIdx = i + 1;
      continue;
    }
    const candidate = [...kept, candidateItem];
    const { totalHeight } = computeDeskLayout(
      candidate,
      containerWidth,
      shuffleNonce,
      maxHeight
    );
    if (totalHeight > maxHeight) {
      break;
    }
    kept.push(candidateItem);
    splitIdx = i + 1;
  }

  const overflowing = unpositioned.slice(splitIdx);
  if (overflowing.length === 0) {
    return [];
  }

  return paginateItemsIntoDesks(overflowing, containerWidth, maxHeight, shuffleNonce);
}
