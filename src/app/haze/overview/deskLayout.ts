export type DeskLayoutInput = {
  id: string;
  contentWeight: number;
  measuredHeight?: number;
  tagIds?: string[];
};

export type DeskPinnedPosition = {
  xRatio: number;
  top: number;
};

export type DeskCardPosition = {
  left: number;
  top: number;
  width: number;
};

export type DeskLayoutResult = {
  positions: Record<string, DeskCardPosition>;
  totalHeight: number;
};

const BUCKET_PX = 8;

export function hashHazeId(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

/**
 * Computes a collision-free 2D organic scatter layout for desktop viewports
 * (>= 640px) using a continuous skyline profile so cards do not snap into
 * rigid vertical columns or horizontal rows.
 */
export function computeDeskLayout(
  items: DeskLayoutInput[],
  containerWidth: number,
  shuffleNonce = 0,
  pinnedPositions?: Record<string, DeskPinnedPosition>
): DeskLayoutResult {
  if (items.length === 0 || containerWidth < 640) {
    return { positions: {}, totalHeight: 0 };
  }

  const paddingX = 4;
  const usableWidth = Math.max(320, containerWidth - paddingX * 2);
  const bucketCount = Math.max(1, Math.ceil(containerWidth / BUCKET_PX));
  const skyline = new Float64Array(bucketCount).fill(4);

  const positions: Record<string, DeskCardPosition> = {};
  const recentPlaced: { left: number; centerX: number; bottom: number }[] = [];
  const placedForAffinity: { centerX: number; tagIds: string[] }[] = [];
  const pinnedRects: { left: number; right: number; top: number; bottom: number }[] = [];
  const salt = Math.imul(shuffleNonce, 0x9e3779b9) >>> 0;

  const getDims = (item: DeskLayoutInput, seed: number) => {
    // Organic card width between 185px and 420px based on content + jitter.
    const baseW = 195 + Math.min(185, Math.round(item.contentWeight * 0.6));
    const jitterW = ((seed % 9) - 4) * 10; // -40..+40px
    const width = Math.min(
      usableWidth,
      Math.max(185, Math.min(420, baseW + jitterW))
    );
    const estHeight =
      item.measuredHeight && item.measuredHeight > 0
        ? item.measuredHeight
        : 92 + Math.min(160, Math.round(item.contentWeight * 0.32));
    return { width, estHeight };
  };

  // Pass 1: Place manually pinned cards first so auto cards flow around them.
  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    const pin = pinnedPositions?.[item.id];
    if (!pin) continue;
    const seed = (hashHazeId(item.id) ^ salt) >>> 0;
    const { width, estHeight } = getDims(item, seed);
    const maxX = Math.max(paddingX, containerWidth - paddingX - width);
    const left = Math.round(paddingX + Math.max(0, Math.min(1, pin.xRatio)) * (maxX - paddingX));
    const top = Math.max(4, Math.round(pin.top));
    positions[item.id] = { left, top, width };
    pinnedRects.push({
      left,
      right: left + width,
      top,
      bottom: top + estHeight,
    });
    if (item.tagIds && item.tagIds.length > 0) {
      placedForAffinity.push({ centerX: left + width / 2, tagIds: item.tagIds });
    }
  }

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    if (positions[item.id]) continue;
    const seed = (hashHazeId(item.id) ^ salt) >>> 0;
    const { width, estHeight } = getDims(item, seed);

    const maxX = Math.max(paddingX, containerWidth - paddingX - width);
    const step = 8;

    const candidates: { x: number; y: number }[] = [];
    let minY = Infinity;

    // Check collision against the card's inner text area (8px inset on sides,
    // inside the 16px horizontal padding) so borders/corners can tuck
    // naturally by up to ~8px without ever covering text.
    const insetX = 8;
    for (let x = paddingX; x <= maxX; x += step) {
      const startB = Math.max(0, Math.floor((x + insetX) / BUCKET_PX));
      const endB = Math.min(
        bucketCount - 1,
        Math.ceil((x + width - insetX) / BUCKET_PX) - 1
      );
      let y = 0;
      for (let b = startB; b <= endB; b++) {
        if (skyline[b] > y) y = skyline[b];
      }
      // Push below any manually pinned card that overlaps this (x, y) box.
      let shifted = true;
      while (shifted) {
        shifted = false;
        for (const rect of pinnedRects) {
          const overlapsX = x + width - 4 > rect.left && x + 4 < rect.right;
          const overlapsY = y + estHeight + 8 > rect.top && y < rect.bottom + 8;
          if (overlapsX && overlapsY) {
            y = rect.bottom + 10;
            shifted = true;
          }
        }
      }
      if (y < minY) minY = y;
      candidates.push({ x, y });
    }

    const band = candidates.filter((c) => c.y <= minY + 32);
    const pool = band.length > 0 ? band : candidates;

    // Anti-column guard: reject candidates whose left edge or center aligns
    // closely with any recent card directly above them (or the previous card).
    const recentSlice = recentPlaced.slice(-10);
    const nonAligned = pool.filter((c) => {
      const cx = c.x + width / 2;
      if (
        recentSlice.length > 0 &&
        Math.abs(cx - recentSlice[recentSlice.length - 1].centerX) <= 56
      ) {
        return false;
      }
      return !recentSlice.some(
        (p) =>
          Math.abs(p.bottom - c.y) < 140 &&
          (Math.abs(c.x - p.left) < 28 || Math.abs(cx - p.centerX) < 36)
      );
    });
    const finalPool = nonAligned.length > 0 ? nonAligned : pool;

    // Soft tag-affinity gravity: attract cards with shared tags toward the
    // centroid of already-placed cards with those tags (or a tag-derived anchor).
    let chosen = finalPool[seed % finalPool.length];
    const tags = item.tagIds ?? [];
    if (tags.length > 0 && finalPool.length > 1) {
      let weightedSumX = 0;
      let totalWeight = 0;
      for (const placed of placedForAffinity) {
        let shared = 0;
        for (const tid of tags) {
          if (placed.tagIds.includes(tid)) shared++;
        }
        if (shared > 0) {
          weightedSumX += placed.centerX * shared;
          totalWeight += shared;
        }
      }
      const tagSeed = (hashHazeId(tags[0]) ^ salt) >>> 0;
      const anchorX =
        totalWeight > 0
          ? weightedSumX / totalWeight
          : paddingX + width / 2 + ((tagSeed % 100) / 100) * Math.max(0, maxX - paddingX);
      const jitterOffset = ((seed % 5) - 2) * 28;
      const targetCenterX = anchorX + jitterOffset;

      let bestDist = Infinity;
      for (const c of finalPool) {
        const dist = Math.abs(c.x + width / 2 - targetCenterX);
        if (dist < bestDist) {
          bestDist = dist;
          chosen = c;
        }
      }
    }

    const organicGapY = 10 + ((seed >> 4) % 12); // 10..21px vertical breathing room
    const organicJitterX = ((seed >> 8) % 9) - 4; // -4..+4px subtle X jitter (stays inside padding)
    const left = Math.round(
      Math.max(paddingX, Math.min(maxX, chosen.x + organicJitterX))
    );
    const top = Math.max(
      4,
      Math.round(chosen.y + (idx < 4 ? (seed >> 6) % 16 : organicGapY))
    );

    positions[item.id] = { left, top, width };
    recentPlaced.push({
      left,
      centerX: left + width / 2,
      bottom: top + estHeight,
    });
    if (tags.length > 0) {
      placedForAffinity.push({ centerX: left + width / 2, tagIds: tags });
    }

    const occupyBottom = top + estHeight + 8;
    const startB = Math.max(0, Math.floor((left + insetX) / BUCKET_PX));
    const endB = Math.min(
      bucketCount - 1,
      Math.ceil((left + width - insetX) / BUCKET_PX) - 1
    );
    for (let b = startB; b <= endB; b++) {
      if (occupyBottom > skyline[b]) skyline[b] = occupyBottom;
    }
  }

  let totalHeight = 0;
  for (let b = 0; b < bucketCount; b++) {
    if (skyline[b] > totalHeight) totalHeight = skyline[b];
  }
  for (const rect of pinnedRects) {
    if (rect.bottom + 8 > totalHeight) totalHeight = rect.bottom + 8;
  }

  return { positions, totalHeight: Math.ceil(totalHeight + 48) };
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
    const { totalHeight } = computeDeskLayout(candidate, containerWidth, shuffleNonce);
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
