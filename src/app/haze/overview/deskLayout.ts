export type DeskLayoutInput = {
  id: string;
  contentWeight: number;
  measuredHeight?: number;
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
  shuffleNonce = 0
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
  const salt = Math.imul(shuffleNonce, 0x9e3779b9) >>> 0;

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    const seed = (hashHazeId(item.id) ^ salt) >>> 0;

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
      let maxSky = 0;
      for (let b = startB; b <= endB; b++) {
        if (skyline[b] > maxSky) maxSky = skyline[b];
      }
      if (maxSky < minY) minY = maxSky;
      candidates.push({ x, y: maxSky });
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

    const chosen = finalPool[seed % finalPool.length];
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

  return { positions, totalHeight: Math.ceil(totalHeight + 48) };
}
