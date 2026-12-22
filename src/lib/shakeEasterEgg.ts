/**
 * Pure state machine for the "Küreyi Salla" 10-consecutive-press Easter Egg.
 */

export const EASTER_EGG_SHAKE_TARGET = 10;
export const EASTER_EGG_STREAK_WINDOW_MS = 2800;
export const EASTER_EGG_DURATION_MS = 12000;

export const AURORA_GLITTER_COLORS: readonly string[] = [
  '#FEF08A',
  '#34D399',
  '#38BDF8',
  '#C084FC',
  '#FFFFFF',
];

export const EASTER_EGG_WISH_FORTUNES: readonly string[] = [
  'Kuzey ışıkları senin için yandı: Yeni yılda beklediğin en güzel sürpriz kapını çalsın.',
  'On kez sallanan kar küresinin sırrı açıldı: 2027 sana bol kahkaha, huzur ve unutulmaz anılar getirsin.',
  'Kutup yıldızı dileğini duydu: Kalbinden geçen en zarif hayal bu kış gerçeğe dönüşsün.',
  'Altın kızak gökyüzünden geçti: Yeni yılda sevdiklerinle aynı sofrada sıcacık akşamların eksik olmasın.',
  'Buz kristallerinin kehaneti: Yeni yıl, yarım kalan tüm güzel hikâyelerini mutlulukla tamamlasın.',
  'Kuzey rüzgârı müjde getirdi: Şans, neşe ve sıcacık tesadüfler bütün yıl boyunca peşini bırakmasın.',
];

export interface ShakeStreakState {
  count: number;
  lastShakeAt: number | null;
  activationCount: number;
}

export interface ShakeStreakResult {
  nextState: ShakeStreakState;
  triggered: boolean;
  streakCount: number;
}

export function createInitialShakeStreakState(): ShakeStreakState {
  return {
    count: 0,
    lastShakeAt: null,
    activationCount: 0,
  };
}

/**
 * Advances the consecutive shake streak counter.
 * Resets to 1 if more than `windowMs` elapsed since the previous press.
 * Triggers the Easter egg on reaching `target` consecutive presses and resets count to 0.
 */
export function advanceShakeStreak(
  state: ShakeStreakState,
  nowMs: number,
  options?: {
    target?: number;
    windowMs?: number;
  },
): ShakeStreakResult {
  const target = options?.target ?? EASTER_EGG_SHAKE_TARGET;
  const windowMs = options?.windowMs ?? EASTER_EGG_STREAK_WINDOW_MS;

  const isWithinWindow =
    state.lastShakeAt !== null &&
    nowMs >= state.lastShakeAt &&
    nowMs - state.lastShakeAt <= windowMs;

  const nextCount = isWithinWindow ? state.count + 1 : 1;

  if (nextCount >= target) {
    return {
      nextState: {
        count: 0,
        lastShakeAt: null,
        activationCount: state.activationCount + 1,
      },
      triggered: true,
      streakCount: target,
    };
  }

  return {
    nextState: {
      count: nextCount,
      lastShakeAt: nowMs,
      activationCount: state.activationCount,
    },
    triggered: false,
    streakCount: nextCount,
  };
}

export function getEasterEggWish(activationCount: number): string {
  const index = Math.max(0, activationCount - 1) % EASTER_EGG_WISH_FORTUNES.length;
  return EASTER_EGG_WISH_FORTUNES[index] ?? EASTER_EGG_WISH_FORTUNES[0];
}
