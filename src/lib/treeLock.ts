import { useEffect, useState } from 'react';

/**
 * Single source of truth for the Personal Christmas Tree letter unlock instant:
 * 31 December 2026 20:00 (TSİ / UTC+3) -> 2026-12-31T17:00:00.000Z (1798736400000 ms)
 */
export const TREE_UNLOCK_EPOCH_MS = Date.UTC(2026, 11, 31, 17, 0, 0);
export const TREE_UNLOCK_DATE = new Date(TREE_UNLOCK_EPOCH_MS);
export const TREE_UNLOCK_ISO = '2026-12-31T17:00:00.000Z';

/**
 * Single source of truth for the sender letter edit/delete deadline:
 * Exactly 1 hour before TREE_UNLOCK_EPOCH_MS:
 * 31 December 2026 19:00 (TSİ / UTC+3) -> 2026-12-31T16:00:00.000Z (1798732800000 ms)
 */
export const LETTER_EDIT_DEADLINE_MS = TREE_UNLOCK_EPOCH_MS - 60 * 60 * 1000;
export const LETTER_EDIT_DEADLINE_DATE = new Date(LETTER_EDIT_DEADLINE_MS);
export const LETTER_EDIT_DEADLINE_ISO = '2026-12-31T16:00:00.000Z';

/**
 * Returns true if the sender edit/delete window is still open (before LETTER_EDIT_DEADLINE_MS).
 */
export function isLetterEditableNow(nowMs: number = Date.now()): boolean {
  return nowMs < LETTER_EDIT_DEADLINE_MS;
}

export interface LetterEditWindowState {
  isEditable: boolean;
  remainingMs: number;
}

export function computeLetterEditWindow(
  nowMs: number = Date.now(),
  deadlineEpochMs: number = LETTER_EDIT_DEADLINE_MS,
): LetterEditWindowState {
  const diff = deadlineEpochMs - nowMs;
  if (diff <= 0) {
    return {
      isEditable: false,
      remainingMs: 0,
    };
  }
  return {
    isEditable: true,
    remainingMs: diff,
  };
}

const MAX_SETTIMEOUT_MS = 2_147_483_647;

/**
 * React hook that tracks whether the sender edit/delete window is currently open
 * and automatically transitions to `isEditable: false` the exact instant
 * `Date.now() >= LETTER_EDIT_DEADLINE_MS` without ticking every second.
 */
export function useLetterEditWindow(overrideNowMs?: number): LetterEditWindowState {
  const [state, setState] = useState<LetterEditWindowState>(() =>
    computeLetterEditWindow(overrideNowMs ?? Date.now()),
  );

  useEffect(() => {
    if (typeof overrideNowMs === 'number') {
      setState(computeLetterEditWindow(overrideNowMs));
      return;
    }

    let timeoutId: number | null = null;

    const scheduleCheck = () => {
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
        timeoutId = null;
      }
      const next = computeLetterEditWindow(Date.now());
      setState((prev) =>
        prev.isEditable === next.isEditable && (!next.isEditable || prev.remainingMs > 0)
          ? prev
          : next,
      );
      if (next.isEditable && next.remainingMs > 0) {
        const delay = Math.min(next.remainingMs + 50, MAX_SETTIMEOUT_MS);
        timeoutId = window.setTimeout(scheduleCheck, delay);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        scheduleCheck();
      }
    };

    scheduleCheck();
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [overrideNowMs]);

  return state;
}

/**
 * Zero-interval hook that tracks only whether TREE_UNLOCK_EPOCH_MS has passed.
 * Triggers a re-render at most once (at the exact unlock instant), keeping heavy
 * parent components like TreeView completely free of 1-second timer re-renders.
 */
export function useTreeUnlockStatus(overrideNowMs?: number): boolean {
  const [isUnlocked, setIsUnlocked] = useState<boolean>(
    () => (overrideNowMs ?? Date.now()) >= TREE_UNLOCK_EPOCH_MS,
  );

  useEffect(() => {
    if (typeof overrideNowMs === 'number') {
      setIsUnlocked(overrideNowMs >= TREE_UNLOCK_EPOCH_MS);
      return;
    }

    let timeoutId: number | null = null;

    const scheduleCheck = () => {
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
        timeoutId = null;
      }
      const remainingMs = TREE_UNLOCK_EPOCH_MS - Date.now();
      if (remainingMs <= 0) {
        setIsUnlocked(true);
        return;
      }
      setIsUnlocked(false);
      const delay = Math.min(remainingMs + 50, MAX_SETTIMEOUT_MS);
      timeoutId = window.setTimeout(scheduleCheck, delay);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        scheduleCheck();
      }
    };

    scheduleCheck();
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [overrideNowMs]);

  return isUnlocked;
}

export const ORNAMENT_STYLES = [
  'wax-envelope',
  'frost-scroll',
  'star-postcard',
  'snowflake-locket',
  'pine-tag',
  'candle-letter',
] as const;

export type LetterOrnamentStyle = (typeof ORNAMENT_STYLES)[number];

export function isValidLetterOrnamentStyle(val: unknown): val is LetterOrnamentStyle {
  return typeof val === 'string' && (ORNAMENT_STYLES as readonly string[]).includes(val);
}

export interface NewYearCountdownState {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  remainingMs: number;
  isUnlocked: boolean;
}

/**
 * Pure countdown computation against TREE_UNLOCK_EPOCH_MS (2026-12-31T17:00:00.000Z).
 */
export function computeNewYearCountdown(
  nowMs: number = Date.now(),
  unlockEpochMs: number = TREE_UNLOCK_EPOCH_MS,
): NewYearCountdownState {
  const diff = unlockEpochMs - nowMs;
  if (diff <= 0) {
    return {
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      remainingMs: 0,
      isUnlocked: true,
    };
  }

  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return {
    days,
    hours,
    minutes,
    seconds,
    remainingMs: diff,
    isUnlocked: false,
  };
}

/**
 * React hook returning live Days, Hours, Minutes, Seconds, and isUnlocked status
 * counting down to 31 December 2026 20:00 (TSİ / UTC+3).
 * Automatically pauses ticks while the tab is hidden and resyncs when visible.
 */
export function useNewYearCountdown(overrideNowMs?: number): NewYearCountdownState {
  const [state, setState] = useState<NewYearCountdownState>(() =>
    computeNewYearCountdown(overrideNowMs ?? Date.now()),
  );

  useEffect(() => {
    if (typeof overrideNowMs === 'number') {
      setState(computeNewYearCountdown(overrideNowMs));
      return;
    }

    let intervalId: number | null = null;

    const update = () => {
      const next = computeNewYearCountdown(Date.now());
      setState(next);
      if (next.isUnlocked && intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    };

    const startTicking = () => {
      update();
      if (Date.now() < TREE_UNLOCK_EPOCH_MS && intervalId === null) {
        intervalId = window.setInterval(update, 1000);
      }
    };

    const stopTicking = () => {
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        stopTicking();
      } else {
        startTicking();
      }
    };

    if (document.visibilityState !== 'hidden') {
      startTicking();
    }
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      stopTicking();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [overrideNowMs]);

  return state;
}

export interface TreeBranchSlot {
  index: number;
  tier: 1 | 2 | 3 | 4 | 5;
  xPercent: number;
  yPercent: number;
  swayDelaySec: number;
  swayDurationSec: number;
}

export const TREE_SVG_WIDTH = 440;
export const TREE_SVG_HEIGHT = 500;
export const TREE_ASPECT_RATIO = TREE_SVG_WIDTH / TREE_SVG_HEIGHT;
export const TREE_FOLIAGE_MIN_Y_PERCENT = 18;
export const TREE_FOLIAGE_MAX_Y_PERCENT = 80;
export const DEFAULT_ORNAMENT_VISUAL_SIZE_PERCENT = 7.4;

/**
 * Conservative inner foliage silhouette matching the 5 layered pine tiers
 * in TreeView's SVG (viewBox="0 0 440 500"), excluding the top star (y < 18%)
 * and the trunk/snow base (y > 80%).
 */
const PINE_FOLIAGE_TIERS = [
  { topY: 48, bottomY: 132, maxHalfWidth: 66 },
  { topY: 96, bottomY: 196, maxHalfWidth: 94 },
  { topY: 148, bottomY: 268, maxHalfWidth: 120 },
  { topY: 210, bottomY: 342, maxHalfWidth: 144 },
  { topY: 276, bottomY: 414, maxHalfWidth: 166 },
] as const;

/**
 * Returns the pine tree's horizontal half-width (in percent of SVG width 440)
 * at a given vertical percentage (0..100). Returns 0 outside the green foliage.
 */
export function getTreeFoliageHalfWidthPercent(yPercent: number): number {
  if (!Number.isFinite(yPercent)) return 0;
  const y = (yPercent / 100) * TREE_SVG_HEIGHT;
  if (y < 48 || y > 414) return 0;

  let maxHalfPx = 0;
  for (const tier of PINE_FOLIAGE_TIERS) {
    if (y >= tier.topY && y <= tier.bottomY) {
      const ratio = (y - tier.topY) / (tier.bottomY - tier.topY);
      const halfPx = tier.maxHalfWidth * ratio;
      if (halfPx > maxHalfPx) {
        maxHalfPx = halfPx;
      }
    }
  }
  return (maxHalfPx / TREE_SVG_WIDTH) * 100;
}

/**
 * Computes the safe horizontal half-span (from center x=50%) for an ornament center
 * at yPercent so that ALL four corners of an ornament of width visualWidthPercent
 * stay strictly inside the pine foliage with an inner safety margin.
 */
export function getSafeOrnamentHalfSpanPercent(
  yPercent: number,
  visualWidthPercent: number = DEFAULT_ORNAMENT_VISUAL_SIZE_PERCENT,
  edgeMarginPercent: number = 0.4,
): number {
  const halfW = visualWidthPercent / 2;
  const halfH = halfW * TREE_ASPECT_RATIO;
  const yTop = yPercent - halfH;
  const yBottom = yPercent + halfH;

  if (yTop < TREE_FOLIAGE_MIN_Y_PERCENT || yBottom > TREE_FOLIAGE_MAX_Y_PERCENT) {
    return 0;
  }

  // Sample top, upper-mid, center, lower-mid, and bottom edges of the ornament box
  const samples = [yTop, yPercent - halfH * 0.5, yPercent, yPercent + halfH * 0.5, yBottom];
  let minHalfWidth = Infinity;
  for (const sy of samples) {
    const hw = getTreeFoliageHalfWidthPercent(sy);
    if (hw < minHalfWidth) {
      minHalfWidth = hw;
    }
  }
  return Math.max(0, minHalfWidth - halfW - edgeMarginPercent);
}

/**
 * Returns true if the entire bounding box of an ornament centered at (xPercent, yPercent)
 * lies strictly within the pine foliage silhouette (excluding top star and trunk).
 */
export function isOrnamentInsideTreeFoliage(
  xPercent: number,
  yPercent: number,
  visualWidthPercent: number = DEFAULT_ORNAMENT_VISUAL_SIZE_PERCENT,
  edgeMarginPercent: number = 0.3,
): boolean {
  const safeHalfSpan = getSafeOrnamentHalfSpanPercent(
    yPercent,
    visualWidthPercent,
    edgeMarginPercent,
  );
  if (safeHalfSpan <= 0) return false;
  return Math.abs(xPercent - 50) <= safeHalfSpan;
}

/**
 * Deterministic 32-bit FNV-1a hash from any letterId string.
 * Guarantees identical placement across reloads, devices, and screen sizes without Math.random().
 */
export function hashLetterId(letterId: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < letterId.length; i++) {
    hash ^= letterId.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * 24 balanced, non-overlapping branch slots tailored strictly inside the triangular pine silhouette
 * (verified with ornament bounding-box margin at every tier, excluding star and trunk):
 * - Tier 1 (Upper Crown): 2 slots
 * - Tier 2 (Upper-Mid Boughs): 4 slots
 * - Tier 3 (Heart Boughs): 5 slots
 * - Tier 4 (Lower-Mid Boughs): 6 slots
 * - Tier 5 (Wide Base Boughs): 7 slots
 * Total: 2 + 4 + 5 + 6 + 7 = 24 slots per page.
 */
export const TREE_ORNAMENT_SLOTS: readonly TreeBranchSlot[] = [
  // Tier 1: Upper Crown (2 slots)
  { index: 0, tier: 1, xPercent: 45.9, yPercent: 22.8, swayDelaySec: 0.0, swayDurationSec: 4.2 },
  { index: 1, tier: 1, xPercent: 54.1, yPercent: 22.8, swayDelaySec: 0.7, swayDurationSec: 4.6 },

  // Tier 2: Upper-Mid Boughs (4 slots)
  { index: 2, tier: 2, xPercent: 50.0, yPercent: 30.8, swayDelaySec: 0.3, swayDurationSec: 4.4 },
  { index: 3, tier: 2, xPercent: 41.2, yPercent: 35.0, swayDelaySec: 1.1, swayDurationSec: 4.8 },
  { index: 4, tier: 2, xPercent: 58.8, yPercent: 35.0, swayDelaySec: 0.5, swayDurationSec: 4.3 },
  { index: 5, tier: 2, xPercent: 50.0, yPercent: 39.0, swayDelaySec: 1.4, swayDurationSec: 4.7 },

  // Tier 3: Middle Boughs (5 slots)
  { index: 6, tier: 3, xPercent: 41.8, yPercent: 44.6, swayDelaySec: 0.2, swayDurationSec: 4.5 },
  { index: 7, tier: 3, xPercent: 58.2, yPercent: 44.6, swayDelaySec: 0.9, swayDurationSec: 4.1 },
  { index: 8, tier: 3, xPercent: 35.4, yPercent: 50.0, swayDelaySec: 1.6, swayDurationSec: 4.9 },
  { index: 9, tier: 3, xPercent: 50.0, yPercent: 50.0, swayDelaySec: 0.4, swayDurationSec: 4.4 },
  { index: 10, tier: 3, xPercent: 64.6, yPercent: 50.0, swayDelaySec: 1.2, swayDurationSec: 4.6 },

  // Tier 4: Lower-Mid Boughs (6 slots)
  { index: 11, tier: 4, xPercent: 41.4, yPercent: 55.8, swayDelaySec: 0.6, swayDurationSec: 4.7 },
  { index: 12, tier: 4, xPercent: 58.6, yPercent: 55.8, swayDelaySec: 1.3, swayDurationSec: 4.3 },
  { index: 13, tier: 4, xPercent: 31.6, yPercent: 64.0, swayDelaySec: 0.1, swayDurationSec: 4.8 },
  { index: 14, tier: 4, xPercent: 43.8, yPercent: 64.0, swayDelaySec: 0.8, swayDurationSec: 4.2 },
  { index: 15, tier: 4, xPercent: 56.2, yPercent: 64.0, swayDelaySec: 1.5, swayDurationSec: 4.5 },
  { index: 16, tier: 4, xPercent: 68.4, yPercent: 64.0, swayDelaySec: 0.3, swayDurationSec: 4.9 },

  // Tier 5: Wide Lower Boughs (7 slots)
  { index: 17, tier: 5, xPercent: 36.4, yPercent: 70.4, swayDelaySec: 0.5, swayDurationSec: 4.4 },
  { index: 18, tier: 5, xPercent: 50.0, yPercent: 70.4, swayDelaySec: 1.0, swayDurationSec: 4.7 },
  { index: 19, tier: 5, xPercent: 63.6, yPercent: 70.4, swayDelaySec: 1.7, swayDurationSec: 4.2 },
  { index: 20, tier: 5, xPercent: 30.6, yPercent: 76.2, swayDelaySec: 0.2, swayDurationSec: 4.6 },
  { index: 21, tier: 5, xPercent: 43.5, yPercent: 76.2, swayDelaySec: 0.9, swayDurationSec: 4.3 },
  { index: 22, tier: 5, xPercent: 56.5, yPercent: 76.2, swayDelaySec: 1.4, swayDurationSec: 4.8 },
  { index: 23, tier: 5, xPercent: 69.4, yPercent: 76.2, swayDelaySec: 0.7, swayDurationSec: 4.5 },
] as const;

export const TREE_SLOTS_PER_PAGE = 24;

/**
 * Generates an adaptive, strictly in-tree multi-row triangular slot grid when
 * rendering more than 24 ornaments simultaneously, shrinking visual ornament size
 * smoothly so ornaments never overlap and never overflow outside the pine silhouette.
 */
export function generateAdaptiveTreeSlots(count: number): {
  slots: TreeBranchSlot[];
  visualSizePercent: number;
} {
  if (count <= TREE_ORNAMENT_SLOTS.length) {
    return {
      slots: [...TREE_ORNAMENT_SLOTS],
      visualSizePercent: DEFAULT_ORNAMENT_VISUAL_SIZE_PERCENT,
    };
  }

  // Progressively shrink visual ornament size and pack into horizontal rows strictly inside foliage
  const candidateSizes = [6.6, 5.8, 5.2, 4.6, 4.0, 3.5, 3.0];

  for (const visualSize of candidateSizes) {
    const rowStepY = Math.max(4.4, visualSize * TREE_ASPECT_RATIO * 1.12);
    const colStepX = Math.max(4.6, visualSize * 1.08);
    const minY = TREE_FOLIAGE_MIN_Y_PERCENT + (visualSize * TREE_ASPECT_RATIO) / 2 + 0.6;
    const maxY = TREE_FOLIAGE_MAX_Y_PERCENT - (visualSize * TREE_ASPECT_RATIO) / 2 - 0.6;

    const generated: TreeBranchSlot[] = [];
    let rowIdx = 0;

    for (let y = minY; y <= maxY + 0.01; y += rowStepY) {
      const safeHalfSpan = getSafeOrnamentHalfSpanPercent(y, visualSize, 0.45);
      if (safeHalfSpan < 0.2) {
        rowIdx++;
        continue;
      }

      const fullSpan = safeHalfSpan * 2;
      const cols = Math.max(1, Math.floor(fullSpan / colStepX) + 1);
      const tier = (Math.min(5, Math.max(1, Math.ceil(((y - 18) / 62) * 5))) as 1 | 2 | 3 | 4 | 5);

      for (let c = 0; c < cols; c++) {
        const x =
          cols === 1
            ? 50
            : 50 - safeHalfSpan + (c / (cols - 1)) * fullSpan;
        const slotIndex = generated.length;
        generated.push({
          index: slotIndex,
          tier,
          xPercent: Math.round(x * 100) / 100,
          yPercent: Math.round(y * 100) / 100,
          swayDelaySec: Math.round(((slotIndex * 0.37) % 1.8) * 10) / 10,
          swayDurationSec: Math.round((4.1 + ((slotIndex * 0.23) % 0.9)) * 10) / 10,
        });
      }
      rowIdx++;
    }

    if (generated.length >= count) {
      return {
        slots: generated,
        visualSizePercent: visualSize,
      };
    }
  }

  // Fallback for very high counts (>120) — tightly packed inside pine foliage
  const fallbackSize = 2.6;
  const slots: TreeBranchSlot[] = [];
  const stepY = 3.2;
  for (let y = 21; y <= 78 && slots.length < count; y += stepY) {
    const safeHalfSpan = getSafeOrnamentHalfSpanPercent(y, fallbackSize, 0.4);
    if (safeHalfSpan <= 0) continue;
    const cols = Math.max(1, Math.floor((safeHalfSpan * 2) / 3.0) + 1);
    const tier = (Math.min(5, Math.max(1, Math.ceil(((y - 18) / 62) * 5))) as 1 | 2 | 3 | 4 | 5);
    for (let c = 0; c < cols && slots.length < count; c++) {
      const x = cols === 1 ? 50 : 50 - safeHalfSpan + (c / (cols - 1)) * (safeHalfSpan * 2);
      const idx = slots.length;
      slots.push({
        index: idx,
        tier,
        xPercent: Math.round(x * 100) / 100,
        yPercent: Math.round(y * 100) / 100,
        swayDelaySec: Math.round(((idx * 0.37) % 1.8) * 10) / 10,
        swayDurationSec: Math.round((4.1 + ((idx * 0.23) % 0.9)) * 10) / 10,
      });
    }
  }

  return {
    slots,
    visualSizePercent: fallbackSize,
  };
}

export interface PlacedTreeOrnament<T extends { id: string }> {
  item: T;
  slot: TreeBranchSlot;
  visualSizePercent: number;
}

/**
 * Deterministically assigns each ornament to a unique, non-overlapping in-tree slot
 * derived solely from its letterId hash (zero Math.random, order-independent).
 */
export function computeDeterministicOrnamentLayout<T extends { id: string }>(
  items: readonly T[],
): {
  placed: PlacedTreeOrnament<T>[];
  visualSizePercent: number;
} {
  if (items.length === 0) {
    return {
      placed: [],
      visualSizePercent: DEFAULT_ORNAMENT_VISUAL_SIZE_PERCENT,
    };
  }

  const { slots, visualSizePercent } = generateAdaptiveTreeSlots(items.length);
  const slotCount = slots.length;

  // Sort by deterministic (hash, id) so slot assignment is independent of input array order
  const ordered = items
    .map((item) => ({ item, hash: hashLetterId(item.id) }))
    .sort((a, b) => (a.hash !== b.hash ? a.hash - b.hash : a.item.id.localeCompare(b.item.id)));

  const usedSlotIndices = new Set<number>();
  const placed: PlacedTreeOrnament<T>[] = [];

  for (const entry of ordered) {
    const startIdx = entry.hash % slotCount;
    // Choose a deterministic coprime step (1 always works and guarantees visiting every slot)
    let chosenIdx = startIdx;
    for (let probe = 0; probe < slotCount; probe++) {
      const candidate = (startIdx + probe) % slotCount;
      if (!usedSlotIndices.has(candidate)) {
        chosenIdx = candidate;
        break;
      }
    }
    usedSlotIndices.add(chosenIdx);
    placed.push({
      item: entry.item,
      slot: slots[chosenIdx],
      visualSizePercent,
    });
  }

  return {
    placed,
    visualSizePercent,
  };
}

export function paginateTreeOrnaments<T>(
  items: readonly T[],
  pageIndex: number,
  pageSize: number = TREE_SLOTS_PER_PAGE,
): {
  pageItems: T[];
  currentPage: number;
  totalPages: number;
  overflowItems: T[];
} {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const currentPage = Math.min(Math.max(0, pageIndex), totalPages - 1);
  const start = currentPage * pageSize;
  const pageItems = items.slice(start, start + pageSize);
  const overflowItems = items.slice(pageSize);

  return {
    pageItems,
    currentPage,
    totalPages,
    overflowItems,
  };
}

export {
  appendTurkishGenitive,
  formatTurkishPossessiveTreeTitle,
  formatTurkishTreeActionLabel,
  getTurkishGenitiveSuffix,
  getTurkishSuffix,
  type TurkishGenitiveApostropheSuffix,
  type TurkishGenitiveBareSuffix as TurkishGenitiveSuffix,
} from './utils';


