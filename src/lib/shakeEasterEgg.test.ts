import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EASTER_EGG_SHAKE_TARGET,
  EASTER_EGG_STREAK_WINDOW_MS,
  EASTER_EGG_WISH_FORTUNES,
  advanceShakeStreak,
  createInitialShakeStreakState,
  getEasterEggWish,
} from './shakeEasterEgg';

test('advanceShakeStreak triggers only on the 10th consecutive press within the streak window', () => {
  let state = createInitialShakeStreakState();
  let t = 1000;

  for (let i = 1; i < EASTER_EGG_SHAKE_TARGET; i++) {
    const res = advanceShakeStreak(state, t);
    assert.equal(res.triggered, false, `Press #${i} must not trigger yet`);
    assert.equal(res.streakCount, i);
    state = res.nextState;
    t += 350;
  }

  const tenth = advanceShakeStreak(state, t);
  assert.equal(tenth.triggered, true);
  assert.equal(tenth.streakCount, EASTER_EGG_SHAKE_TARGET);
  assert.equal(tenth.nextState.count, 0);
  assert.equal(tenth.nextState.lastShakeAt, null);
  assert.equal(tenth.nextState.activationCount, 1);

  // Subsequent press starts a fresh streak toward a second trigger
  const eleventh = advanceShakeStreak(tenth.nextState, t + 200);
  assert.equal(eleventh.triggered, false);
  assert.equal(eleventh.streakCount, 1);
  assert.equal(eleventh.nextState.activationCount, 1);
});

test('advanceShakeStreak resets the streak when the pause exceeds the allowed window', () => {
  let state = createInitialShakeStreakState();
  let t = 5000;

  for (let i = 1; i <= 7; i++) {
    state = advanceShakeStreak(state, t).nextState;
    t += 400;
  }
  assert.equal(state.count, 7);

  // Wait longer than EASTER_EGG_STREAK_WINDOW_MS
  const afterPause = advanceShakeStreak(state, t + EASTER_EGG_STREAK_WINDOW_MS + 100);
  assert.equal(afterPause.triggered, false);
  assert.equal(afterPause.streakCount, 1);
  assert.equal(afterPause.nextState.count, 1);
});

test('getEasterEggWish cycles cleanly across all curated fortunes', () => {
  const seen = new Set<string>();
  for (let i = 1; i <= EASTER_EGG_WISH_FORTUNES.length; i++) {
    const wish = getEasterEggWish(i);
    assert.ok(wish.length > 20);
    seen.add(wish);
  }
  assert.equal(seen.size, EASTER_EGG_WISH_FORTUNES.length);
  assert.equal(getEasterEggWish(EASTER_EGG_WISH_FORTUNES.length + 1), getEasterEggWish(1));
});
