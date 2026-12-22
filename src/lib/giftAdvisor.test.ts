import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GIFT_RATE_LIMIT_MAX_PER_HOUR,
  GIFT_RATE_LIMIT_WINDOW_MS,
  GIFT_STYLE_CATEGORIES,
  buildPrivacySafePayload,
  clearGiftAdviceCache,
  fetchGiftIdeas,
  formatBudgetRangeEstimate,
  generateBuiltInGiftIdeas,
  parseBudgetAmount,
  resetGiftRateLimitForTests,
} from './giftAdvisor';
import { sessionDataCache } from './sessionCache';

test('buildPrivacySafePayload strictly strips participant names and unknown keys while preserving safe style filters', () => {
  const dirtyInput = {
    budget: '  500 TL  ',
    receiverClue: '  Filtre kahve ve bilim kurgu kitabı  ',
    styleCategory: 'coffee-gourmet',
    customHint: '  Minimalist seramik  ',
    variationIndex: 2,
    excludeTitles: ['Eski Öneri'],
    drawId: 'draw_secret_1',
    requesterUid: 'uid_secret_1',
    receiverName: 'Ayşe Yılmaz',
    giverName: 'Kerem Demir',
    eventTitle: 'Ofis Çekilişi',
  } as unknown as Parameters<typeof buildPrivacySafePayload>[0];

  const safe = buildPrivacySafePayload(dirtyInput);
  assert.deepEqual(Object.keys(safe).sort(), [
    'budget',
    'customHint',
    'excludeTitles',
    'receiverClue',
    'styleCategory',
    'variationIndex',
  ]);
  assert.equal(safe.budget, '500 TL');
  assert.equal(safe.receiverClue, 'Filtre kahve ve bilim kurgu kitabı');
  assert.equal(safe.styleCategory, 'coffee-gourmet');
  assert.equal(safe.customHint, 'Minimalist seramik');
  assert.equal(JSON.stringify(safe).includes('Ayşe'), false);
  assert.equal(JSON.stringify(safe).includes('Kerem'), false);
  assert.equal(JSON.stringify(safe).includes('draw_secret_1'), false);
  assert.equal(JSON.stringify(safe).includes('uid_secret_1'), false);
});

test('parseBudgetAmount and formatBudgetRangeEstimate handle TL formats, dot separators, and ranges', () => {
  assert.equal(parseBudgetAmount('500 TL'), 500);
  assert.equal(parseBudgetAmount('1.500₺'), 1500);
  assert.equal(parseBudgetAmount('400 - 650 TL'), 650);
  assert.equal(parseBudgetAmount('Sürpriz'), null);
  assert.ok(formatBudgetRangeEstimate('500 TL').includes('TL'));
  assert.equal(formatBudgetRangeEstimate('Sürpriz'), 'Sürpriz');
});

test('generateBuiltInGiftIdeas returns 4 rich Turkish gift ideas with category, priceEstimate, wrappingTip, and supports style filtering & rotation', () => {
  assert.ok(GIFT_STYLE_CATEGORIES.length >= 7);

  const coffeeBookIdeas = generateBuiltInGiftIdeas('500 TL', 'Filtre kahve, bilim kurgu kitabı');
  assert.equal(coffeeBookIdeas.length, 4);
  for (const idea of coffeeBookIdeas) {
    assert.ok(idea.title.length > 4);
    assert.ok(idea.reason.length > 15);
    assert.ok((idea.category ?? '').length > 2);
    assert.ok((idea.priceEstimate ?? '').length > 2);
    assert.ok((idea.wrappingTip ?? '').length > 10);
  }
  assert.ok(
    coffeeBookIdeas.some((i) => /kahve|kupa|demleyici/i.test(i.title)),
    'should match coffee clue',
  );

  const outdoorIdeas = generateBuiltInGiftIdeas('750 TL', '', {
    styleCategory: 'outdoor-travel',
  });
  assert.equal(outdoorIdeas.length, 4);
  assert.equal(outdoorIdeas[0].category, 'Doğa & Seyahat');

  const rotatedIdeas = generateBuiltInGiftIdeas('750 TL', '', {
    variationIndex: 1,
    excludeTitles: outdoorIdeas.map((i) => i.title),
  });
  assert.equal(rotatedIdeas.length, 4);
  assert.notEqual(rotatedIdeas[0].title, outdoorIdeas[0].title);
});

test('fetchGiftIdeas rejects unauthenticated users with zero network calls', async () => {
  clearGiftAdviceCache();
  sessionDataCache.clearAll();
  let networkCalls = 0;

  const result = await fetchGiftIdeas(
    { budget: '500 TL', receiverClue: 'Kahve' },
    {
      getSignedInUid: () => null,
      fetchImpl: (async () => {
        networkCalls += 1;
        return new Response(null, { status: 404 });
      }) as typeof fetch,
    },
  );

  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.code, 'NOT_SIGNED_IN');
  }
  assert.equal(networkCalls, 0);
});

test('fetchGiftIdeas caches per session, deduplicates concurrent in-flight requests, and enforces 10/hour per-user rate limit', async () => {
  const uid = 'uid_gift_test';
  clearGiftAdviceCache();
  resetGiftRateLimitForTests(uid);
  sessionDataCache.syncActiveUid(uid);

  let networkCalls = 0;
  let currentNow = 1_700_000_000_000;

  const mockFetch = (async () => {
    networkCalls += 1;
    await new Promise((resolve) => setTimeout(resolve, 10));
    return new Response(
      JSON.stringify({
        configured: true,
        source: 'gemini',
        ideas: [
          { title: `Hediye ${networkCalls}`, reason: 'Kış temalı özel bir seçenek.' },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  // 1. Two concurrent identical calls share ONE in-flight network request
  const [r1, r2] = await Promise.all([
    fetchGiftIdeas(
      { drawId: 'draw_1', budget: '500 TL', receiverClue: 'Kahve', variationIndex: 0 },
      { getSignedInUid: () => uid, now: () => currentNow, fetchImpl: mockFetch },
    ),
    fetchGiftIdeas(
      { drawId: 'draw_1', budget: '500 TL', receiverClue: 'Kahve', variationIndex: 0 },
      { getSignedInUid: () => uid, now: () => currentNow, fetchImpl: mockFetch },
    ),
  ]);
  assert.equal(r1.ok, true);
  assert.equal(r2.ok, true);
  assert.equal(networkCalls, 1);

  // 2. Subsequent call with same parameters hits in-memory session cache (0 extra network calls)
  const rCached = await fetchGiftIdeas(
    { drawId: 'draw_1', budget: '500 TL', receiverClue: 'Kahve', variationIndex: 0 },
    { getSignedInUid: () => uid, now: () => currentNow, fetchImpl: mockFetch },
  );
  assert.equal(rCached.ok, true);
  if (rCached.ok) {
    assert.equal(rCached.cached, true);
  }
  assert.equal(networkCalls, 1);

  // 3. Exhaust the remaining hourly quota (total 10 unique network calls)
  for (let i = 1; i < GIFT_RATE_LIMIT_MAX_PER_HOUR; i++) {
    const res = await fetchGiftIdeas(
      { drawId: 'draw_1', budget: '500 TL', receiverClue: 'Kahve', variationIndex: i },
      { getSignedInUid: () => uid, now: () => currentNow, fetchImpl: mockFetch },
    );
    assert.equal(res.ok, true);
  }
  assert.equal(networkCalls, GIFT_RATE_LIMIT_MAX_PER_HOUR);

  // 4. 11th unique request within the same hour is blocked with GIFT_RATE_LIMIT (0 extra network calls)
  const blocked = await fetchGiftIdeas(
    { drawId: 'draw_1', budget: '500 TL', receiverClue: 'Kahve', variationIndex: 99 },
    { getSignedInUid: () => uid, now: () => currentNow, fetchImpl: mockFetch },
  );
  assert.equal(blocked.ok, false);
  if (!blocked.ok) {
    assert.equal(blocked.code, 'GIFT_RATE_LIMIT');
  }
  assert.equal(networkCalls, GIFT_RATE_LIMIT_MAX_PER_HOUR);

  // 5. After 1 hour passes, rate-limit window slides open again
  currentNow += GIFT_RATE_LIMIT_WINDOW_MS + 1000;
  const afterWindow = await fetchGiftIdeas(
    { drawId: 'draw_1', budget: '500 TL', receiverClue: 'Kahve', variationIndex: 99 },
    { getSignedInUid: () => uid, now: () => currentNow, fetchImpl: mockFetch },
  );
  assert.equal(afterWindow.ok, true);
  assert.equal(networkCalls, GIFT_RATE_LIMIT_MAX_PER_HOUR + 1);

  // 6. Sign-out (sessionDataCache.clearAll) clears cached gift advice
  sessionDataCache.clearAll();
  resetGiftRateLimitForTests(uid);
});
