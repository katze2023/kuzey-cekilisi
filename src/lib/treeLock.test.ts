import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ORNAMENT_VISUAL_SIZE_PERCENT,
  LETTER_EDIT_DEADLINE_DATE,
  LETTER_EDIT_DEADLINE_MS,
  ORNAMENT_STYLES,
  TREE_ASPECT_RATIO,
  TREE_FOLIAGE_MAX_Y_PERCENT,
  TREE_FOLIAGE_MIN_Y_PERCENT,
  TREE_ORNAMENT_SLOTS,
  TREE_SLOTS_PER_PAGE,
  TREE_UNLOCK_DATE,
  TREE_UNLOCK_EPOCH_MS,
  appendTurkishGenitive,
  computeDeterministicOrnamentLayout,
  computeLetterEditWindow,
  computeNewYearCountdown,
  formatTurkishPossessiveTreeTitle,
  formatTurkishTreeActionLabel,
  getSafeOrnamentHalfSpanPercent,
  getTreeFoliageHalfWidthPercent,
  getTurkishGenitiveSuffix,
  hashLetterId,
  isLetterEditableNow,
  isOrnamentInsideTreeFoliage,
  isValidLetterOrnamentStyle,
  paginateTreeOrnaments,
} from './treeLock';

test('TREE_UNLOCK_EPOCH_MS equals Date.UTC(2026, 11, 31, 17, 0, 0) and new Date(TREE_UNLOCK_EPOCH_MS).toISOString() === 2026-12-31T17:00:00.000Z', () => {
  assert.equal(new Date(TREE_UNLOCK_EPOCH_MS).toISOString(), '2026-12-31T17:00:00.000Z');
  assert.equal(TREE_UNLOCK_DATE.toISOString(), '2026-12-31T17:00:00.000Z');
  assert.equal(TREE_UNLOCK_EPOCH_MS, Date.UTC(2026, 11, 31, 17, 0, 0));
  assert.equal(TREE_UNLOCK_EPOCH_MS, 1798736400000);
});

test('LETTER_EDIT_DEADLINE_MS equals TREE_UNLOCK_EPOCH_MS - 60*60*1000 and new Date(LETTER_EDIT_DEADLINE_MS).toISOString() === 2026-12-31T16:00:00.000Z', () => {
  assert.equal(new Date(LETTER_EDIT_DEADLINE_MS).toISOString(), '2026-12-31T16:00:00.000Z');
  assert.equal(LETTER_EDIT_DEADLINE_DATE.toISOString(), '2026-12-31T16:00:00.000Z');
  assert.equal(LETTER_EDIT_DEADLINE_MS, TREE_UNLOCK_EPOCH_MS - 60 * 60 * 1000);
  assert.equal(LETTER_EDIT_DEADLINE_MS, Date.UTC(2026, 11, 31, 16, 0, 0));
  assert.equal(LETTER_EDIT_DEADLINE_MS, 1798732800000);

  // Verify edit window helper before, at, and after deadline
  assert.equal(isLetterEditableNow(LETTER_EDIT_DEADLINE_MS - 1), true);
  assert.equal(isLetterEditableNow(LETTER_EDIT_DEADLINE_MS), false);
  assert.equal(isLetterEditableNow(LETTER_EDIT_DEADLINE_MS + 1000), false);

  const openWindow = computeLetterEditWindow(LETTER_EDIT_DEADLINE_MS - 5000);
  assert.equal(openWindow.isEditable, true);
  assert.equal(openWindow.remainingMs, 5000);

  const closedWindow = computeLetterEditWindow(LETTER_EDIT_DEADLINE_MS);
  assert.equal(closedWindow.isEditable, false);
  assert.equal(closedWindow.remainingMs, 0);
});

test('computeNewYearCountdown returns exact days, hours, minutes, seconds before unlock and isUnlocked=true at/after unlock', () => {
  // Exactly 1 day, 2 hours, 3 minutes, 4 seconds before unlock
  const deltaMs = ((1 * 86400) + (2 * 3600) + (3 * 60) + 4) * 1000;
  const before = computeNewYearCountdown(TREE_UNLOCK_EPOCH_MS - deltaMs);
  assert.equal(before.isUnlocked, false);
  assert.equal(before.days, 1);
  assert.equal(before.hours, 2);
  assert.equal(before.minutes, 3);
  assert.equal(before.seconds, 4);

  // At exact unlock moment
  const exact = computeNewYearCountdown(TREE_UNLOCK_EPOCH_MS);
  assert.equal(exact.isUnlocked, true);
  assert.equal(exact.days, 0);
  assert.equal(exact.hours, 0);
  assert.equal(exact.minutes, 0);
  assert.equal(exact.seconds, 0);

  // After unlock
  const after = computeNewYearCountdown(TREE_UNLOCK_EPOCH_MS + 60_000);
  assert.equal(after.isUnlocked, true);
  assert.equal(after.remainingMs, 0);
});

test('ORNAMENT_STYLES defines all 6 required hand-drawn letter ornament figures', () => {
  assert.deepEqual(ORNAMENT_STYLES, [
    'wax-envelope',
    'frost-scroll',
    'star-postcard',
    'snowflake-locket',
    'pine-tag',
    'candle-letter',
  ]);
  for (const s of ORNAMENT_STYLES) {
    assert.equal(isValidLetterOrnamentStyle(s), true);
  }
  assert.equal(isValidLetterOrnamentStyle('unknown-ornament'), false);
});

test('TREE_ORNAMENT_SLOTS defines 24 non-overlapping branch slots following triangular pine geometry (2+4+5+6+7)', () => {
  assert.equal(TREE_ORNAMENT_SLOTS.length, 24);
  assert.equal(TREE_SLOTS_PER_PAGE, 24);

  const tierCounts = [1, 2, 3, 4, 5].map(
    (t) => TREE_ORNAMENT_SLOTS.filter((s) => s.tier === t).length,
  );
  assert.deepEqual(tierCounts, [2, 4, 5, 6, 7]);

  // Verify no two slots overlap (minimum Euclidean distance >= 8 percentage points)
  for (let i = 0; i < TREE_ORNAMENT_SLOTS.length; i++) {
    const a = TREE_ORNAMENT_SLOTS[i];
    assert.ok(a.xPercent >= 15 && a.xPercent <= 85);
    assert.ok(a.yPercent >= 18 && a.yPercent <= 84);
    for (let j = i + 1; j < TREE_ORNAMENT_SLOTS.length; j++) {
      const b = TREE_ORNAMENT_SLOTS[j];
      const dist = Math.hypot(a.xPercent - b.xPercent, a.yPercent - b.yPercent);
      assert.ok(
        dist >= 8,
        `Slots ${i} and ${j} are too close (${dist.toFixed(2)}% < 8%)`,
      );
    }
  }
});

test('paginateTreeOrnaments paginates >24 letters into 24-slot branch pages', () => {
  const letters = Array.from({ length: 30 }, (_, i) => `letter_${i + 1}`);
  const page0 = paginateTreeOrnaments(letters, 0);
  assert.equal(page0.totalPages, 2);
  assert.equal(page0.currentPage, 0);
  assert.equal(page0.pageItems.length, 24);
  assert.equal(page0.overflowItems.length, 6);

  const page1 = paginateTreeOrnaments(letters, 1);
  assert.equal(page1.currentPage, 1);
  assert.equal(page1.pageItems.length, 6);
  assert.equal(page1.pageItems[0], 'letter_25');
});

test('all 24 TREE_ORNAMENT_SLOTS stay strictly inside the pine foliage silhouette with ornament corner margins (excluding star & trunk)', () => {
  for (const slot of TREE_ORNAMENT_SLOTS) {
    const inside = isOrnamentInsideTreeFoliage(
      slot.xPercent,
      slot.yPercent,
      DEFAULT_ORNAMENT_VISUAL_SIZE_PERCENT,
      0.25,
    );
    assert.equal(
      inside,
      true,
      `Slot ${slot.index} (${slot.xPercent}%, ${slot.yPercent}%) extends outside pine foliage (safeHalfSpan=${getSafeOrnamentHalfSpanPercent(slot.yPercent, DEFAULT_ORNAMENT_VISUAL_SIZE_PERCENT, 0.25).toFixed(2)}%)`,
    );

    // Check top star exclusion and trunk exclusion explicitly
    const halfH = (DEFAULT_ORNAMENT_VISUAL_SIZE_PERCENT / 2) * TREE_ASPECT_RATIO;
    assert.ok(slot.yPercent - halfH >= TREE_FOLIAGE_MIN_Y_PERCENT);
    assert.ok(slot.yPercent + halfH <= TREE_FOLIAGE_MAX_Y_PERCENT);

    // Check all 4 corners against getTreeFoliageHalfWidthPercent
    const halfW = DEFAULT_ORNAMENT_VISUAL_SIZE_PERCENT / 2;
    for (const cy of [slot.yPercent - halfH, slot.yPercent, slot.yPercent + halfH]) {
      const foliageHalfW = getTreeFoliageHalfWidthPercent(cy);
      assert.ok(
        Math.abs(slot.xPercent - 50) + halfW < foliageHalfW,
        `Slot ${slot.index} corner at y=${cy.toFixed(2)}% exceeds foliage half-width ${foliageHalfW.toFixed(2)}%`,
      );
    }
  }
});

test('computeDeterministicOrnamentLayout handles 0, 1, 5, 20, 24, and 50 ornaments deterministically, strictly inside foliage, with zero overlaps', () => {
  const counts = [0, 1, 5, 20, 24, 50];

  for (const count of counts) {
    const letters = Array.from({ length: count }, (_, i) => ({
      id: `user_letter_${i + 1}_uid`,
    }));

    const layoutA = computeDeterministicOrnamentLayout(letters);
    // Reverse input order to verify placement is completely order-independent & deterministic
    const layoutB = computeDeterministicOrnamentLayout([...letters].reverse());

    assert.equal(layoutA.placed.length, count);
    assert.equal(layoutB.placed.length, count);

    const posByIdA = new Map(layoutA.placed.map((p) => [p.item.id, p.slot]));
    const posByIdB = new Map(layoutB.placed.map((p) => [p.item.id, p.slot]));
    for (const item of letters) {
      assert.deepEqual(posByIdA.get(item.id), posByIdB.get(item.id));
    }

    // Verify 50 ornaments automatically shrink visual size compared to <=24
    if (count > 24) {
      assert.ok(layoutA.visualSizePercent < DEFAULT_ORNAMENT_VISUAL_SIZE_PERCENT);
    }

    // Verify every single ornament stays strictly inside pine foliage & has zero overlap
    const minAllowedDist = layoutA.visualSizePercent * 0.88;
    for (let i = 0; i < layoutA.placed.length; i++) {
      const a = layoutA.placed[i];
      assert.equal(
        isOrnamentInsideTreeFoliage(a.slot.xPercent, a.slot.yPercent, a.visualSizePercent, 0.2),
        true,
        `Count=${count}: ornament ${a.item.id} at (${a.slot.xPercent}%, ${a.slot.yPercent}%) outside foliage`,
      );
      for (let j = i + 1; j < layoutA.placed.length; j++) {
        const b = layoutA.placed[j];
        const dist = Math.hypot(
          a.slot.xPercent - b.slot.xPercent,
          a.slot.yPercent - b.slot.yPercent,
        );
        assert.ok(
          dist >= minAllowedDist,
          `Count=${count}: ornaments ${i} and ${j} overlap (dist=${dist.toFixed(2)}% < ${minAllowedDist.toFixed(2)}%)`,
        );
      }
    }
  }

  // Hash function must be deterministic and well-distributed
  assert.equal(hashLetterId('abc123'), hashLetterId('abc123'));
  assert.notEqual(hashLetterId('abc123'), hashLetterId('abc124'));
});

test('getTurkishGenitiveSuffix, appendTurkishGenitive, formatTurkishPossessiveTreeTitle and formatTurkishTreeActionLabel compute proper Turkish vowel harmony and buffer consonant suffixes', () => {
  assert.equal(getTurkishGenitiveSuffix('Fatih Kaya'), 'nın');
  assert.equal(appendTurkishGenitive('Fatih Kaya'), "Fatih Kaya'nın");
  assert.equal(formatTurkishPossessiveTreeTitle('Fatih Kaya'), "Fatih Kaya'nın Yılbaşı Ağacı");
  assert.equal(formatTurkishTreeActionLabel('Fatih Kaya'), "🎄 Fatih Kaya'nın Ağacına Mektup Bırak");

  assert.equal(getTurkishGenitiveSuffix('Fatih'), 'in');
  assert.equal(appendTurkishGenitive('Fatih'), "Fatih'in");
  assert.equal(formatTurkishPossessiveTreeTitle('Fatih'), "Fatih'in Yılbaşı Ağacı");

  assert.equal(getTurkishGenitiveSuffix('Burak'), 'ın');
  assert.equal(appendTurkishGenitive('Burak'), "Burak'ın");
  assert.equal(formatTurkishPossessiveTreeTitle('Burak'), "Burak'ın Yılbaşı Ağacı");

  assert.equal(getTurkishGenitiveSuffix('Ayşe'), 'nin');
  assert.equal(appendTurkishGenitive('Ayşe'), "Ayşe'nin");
  assert.equal(formatTurkishPossessiveTreeTitle('Ayşe'), "Ayşe'nin Yılbaşı Ağacı");

  assert.equal(getTurkishGenitiveSuffix('Uğur'), 'un');
  assert.equal(appendTurkishGenitive('Uğur'), "Uğur'un");
  assert.equal(formatTurkishPossessiveTreeTitle('Uğur'), "Uğur'un Yılbaşı Ağacı");

  assert.equal(getTurkishGenitiveSuffix('Arzu'), 'nun');
  assert.equal(appendTurkishGenitive('Arzu'), "Arzu'nun");
  assert.equal(formatTurkishPossessiveTreeTitle('Arzu'), "Arzu'nun Yılbaşı Ağacı");

  assert.equal(getTurkishGenitiveSuffix('Özgür'), 'ün');
  assert.equal(appendTurkishGenitive('Özgür'), "Özgür'ün");
  assert.equal(formatTurkishPossessiveTreeTitle('Özgür'), "Özgür'ün Yılbaşı Ağacı");

  assert.equal(getTurkishGenitiveSuffix('Öykü'), 'nün');
  assert.equal(appendTurkishGenitive('Öykü'), "Öykü'nün");
  assert.equal(formatTurkishPossessiveTreeTitle('Öykü'), "Öykü'nün Yılbaşı Ağacı");

  assert.equal(getTurkishGenitiveSuffix('Aslı'), 'nın');
  assert.equal(getTurkishGenitiveSuffix('Ali'), 'nin');
});

test('getTurkishSuffix from src/lib/utils.ts returns apostrophe-prefixed Turkish genitive suffix for direct name + suffix concatenation', async () => {
  const { getTurkishSuffix } = await import('./utils');
  assert.equal(getTurkishSuffix('Fatih'), "'in");
  assert.equal(`Fatih${getTurkishSuffix('Fatih')} Yılbaşı Ağacı`, "Fatih'in Yılbaşı Ağacı");

  assert.equal(getTurkishSuffix('Fatih Kaya'), "'nın");
  assert.equal(`Fatih Kaya${getTurkishSuffix('Fatih Kaya')} Yılbaşı Ağacı`, "Fatih Kaya'nın Yılbaşı Ağacı");

  assert.equal(getTurkishSuffix('Ayşe'), "'nin");
  assert.equal(getTurkishSuffix('Burak'), "'ın");
  assert.equal(getTurkishSuffix('Uğur'), "'un");
  assert.equal(getTurkishSuffix('Arzu'), "'nun");
  assert.equal(getTurkishSuffix('Özgür'), "'ün");
  assert.equal(getTurkishSuffix('Öykü'), "'nün");
});
