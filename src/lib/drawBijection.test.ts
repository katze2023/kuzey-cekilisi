import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildValidatedBlindDrawAssignments,
  encodeExclusion,
  validateAssignmentOwnership,
  type DrawParticipantRecord,
} from './drawService';
import {
  assertValidDrawBijection,
  buildSealPairs,
  solveSecretSantaById,
  validateDrawResult,
  verifyAssignmentById,
} from './solver';

function makeSixParticipants(overrides?: Partial<DrawParticipantRecord>[]): DrawParticipantRecord[] {
  const base: DrawParticipantRecord[] = [
    { drawId: 'draw-6', uid: 'uid_Alpha1', username: 'ayse', displayName: 'Ayşe', clue: 'Kitap', joinedAtMs: 1 },
    { drawId: 'draw-6', uid: 'uid_alpha1', username: 'mehmet', displayName: 'Mehmet', clue: 'Kahve', joinedAtMs: 2 },
    { drawId: 'draw-6', uid: 'uid_Beta2', username: 'zeynep', displayName: 'Zeynep', clue: 'Mum', joinedAtMs: 3 },
    { drawId: 'draw-6', uid: 'uid_Gamma3', username: 'can', displayName: 'Can', clue: 'Plak', joinedAtMs: 4 },
    { drawId: 'draw-6', uid: 'uid_Delta4', username: 'elif', displayName: 'Elif', clue: 'Çay', joinedAtMs: 5 },
    { drawId: 'draw-6', uid: 'uid_Epsilon5', username: 'burak', displayName: 'Burak', clue: 'Atkı', joinedAtMs: 6 },
  ];
  if (!overrides) return base;
  return base.map((p, idx) => ({ ...p, ...(overrides[idx] ?? {}) }));
}

test('solveSecretSantaById guarantees strict 1-to-1 bijection across 5,000 six-person draws (mutual forbidden & allowed)', () => {
  const uids = ['u1', 'u2', 'u3', 'u4', 'u5', 'u6'];

  for (const preventMutualPairs of [true, false]) {
    const config = {
      participantIds: uids,
      preventMutualPairs,
      exclusions: [
        { fromId: 'u1', toId: 'u2', bidirectional: true },
        { fromId: 'u3', toId: 'u4', bidirectional: false },
      ],
    };

    for (let run = 0; run < 2500; run++) {
      const pairs = solveSecretSantaById(config);
      assert.equal(pairs.length, 6);

      const givers = new Set(pairs.map((p) => p.giverId));
      const receivers = new Set(pairs.map((p) => p.receiverId));
      assert.equal(givers.size, 6, `duplicate giver on run ${run}`);
      assert.equal(receivers.size, 6, `duplicate receiver on run ${run}`);

      for (const p of pairs) {
        assert.notEqual(p.giverId, p.receiverId);
      }

      const map = new Map(pairs.map((p) => [p.giverId, p.receiverId]));
      assert.notEqual(map.get('u1'), 'u2');
      assert.notEqual(map.get('u2'), 'u1');
      assert.notEqual(map.get('u3'), 'u4');

      if (preventMutualPairs) {
        for (const [g, r] of map.entries()) {
          assert.notEqual(map.get(r), g, `mutual pair ${g} <-> ${r} on run ${run}`);
        }
      }
    }
  }
});

test('assertValidDrawBijection rejects 3-of-6 duplicate receiver corruption and other bijection breaks', () => {
  const uids = ['u1', 'u2', 'u3', 'u4', 'u5', 'u6'];
  const config = { participantIds: uids, preventMutualPairs: true };

  // Simulate the exact bug reported: 3 out of 6 participants receive the SAME receiver (u6)
  const brokenDuplicateReceivers = [
    { giverId: 'u1', receiverId: 'u6' },
    { giverId: 'u2', receiverId: 'u6' },
    { giverId: 'u3', receiverId: 'u6' },
    { giverId: 'u4', receiverId: 'u5' },
    { giverId: 'u5', receiverId: 'u1' },
    { giverId: 'u6', receiverId: 'u2' },
  ];

  const check = verifyAssignmentById(config, brokenDuplicateReceivers);
  assert.equal(check.valid, false);
  assert.ok(check.errors.some((e) => e.includes('bijection') || e.includes('alan olmalıdır')));
  assert.throws(() => assertValidDrawBijection(config, brokenDuplicateReceivers), /doğrulama hatası/i);
});

test('buildValidatedBlindDrawAssignments produces strict 6-to-6 UID bijection and valid private/seal map even with colliding usernames and displayNames', () => {
  // All 6 participants share identical displayName & colliding usernames, differing ONLY by Firebase UID (including case-sensitive uid_Alpha1 vs uid_alpha1)
  const participants = makeSixParticipants(
    Array.from({ length: 6 }, () => ({
      displayName: 'Aynı İsim',
      username: 'same_user',
    })),
  );
  const participantUids = participants.map((p) => p.uid);

  const room = {
    id: 'draw-6',
    title: '2027 Yılbaşı Çekilişi',
    budget: '500 TL',
    deliveryDate: '2026-12-31',
    preventMutualPairs: true,
    participantUids,
    exclusions: [
      encodeExclusion('uid_Alpha1', 'uid_alpha1', true),
      encodeExclusion('uid_Beta2', 'departed_uid_999', true), // stale exclusion must be stripped
    ],
  };

  for (let run = 0; run < 200; run++) {
    const payloads = buildValidatedBlindDrawAssignments(room, participants);
    assert.equal(payloads.length, 6);

    const giverIds = new Set(payloads.map((p) => p.firestoreDoc.giverId));
    const receiverIds = new Set(payloads.map((p) => p.firestoreDoc.receiverId));
    assert.equal(giverIds.size, 6);
    assert.equal(receiverIds.size, 6);

    const rawPairs = payloads.map((p) => ({
      giverId: p.giverId,
      receiverId: p.receiverId,
    }));
    const sealPairs = buildSealPairs(rawPairs);
    const sealCheck = validateDrawResult(
      {
        participantIds: participantUids,
        preventMutualPairs: true,
        exclusions: [{ fromId: 'uid_Alpha1', toId: 'uid_alpha1', bidirectional: true }],
      },
      rawPairs,
      sealPairs,
    );
    assert.equal(sealCheck.valid, true, sealCheck.errors.join('; '));

    for (const item of payloads) {
      assert.equal(item.giverId, item.firestoreDoc.giverId);
      assert.equal(item.receiverId, item.firestoreDoc.receiverId);
      assert.equal(sealPairs[item.receiverId], item.giverId);
      assert.notEqual(item.giverId, item.receiverId);
      assert.ok(participantUids.includes(item.giverId));
      assert.ok(participantUids.includes(item.receiverId));
    }

    const byGiver = new Map(payloads.map((p) => [p.giverId, p.receiverId]));
    assert.notEqual(byGiver.get('uid_Alpha1'), 'uid_alpha1');
    assert.notEqual(byGiver.get('uid_alpha1'), 'uid_Alpha1');
    for (const [g, r] of byGiver.entries()) {
      assert.notEqual(byGiver.get(r), g);
    }
  }
});

test('validateAssignmentOwnership strictly rejects creator/other-user, wrong-room, missing, and self assignments', () => {
  const creatorUid = 'FlXRqfUR9fgVQyBJTrhyyVExAVh1';
  const viewerUid = 'viewer_uid_2';
  const receiverUid = 'receiver_uid_3';

  // Valid own assignment
  assert.equal(
    validateAssignmentOwnership(
      { drawId: 'draw-1', giverUid: viewerUid, receiverUid },
      { expectedDrawId: 'draw-1', expectedViewerUid: viewerUid },
    ),
    true,
  );

  // Rejects creator's assignment shown to another viewer
  assert.equal(
    validateAssignmentOwnership(
      { drawId: 'draw-1', giverUid: creatorUid, receiverUid },
      { expectedDrawId: 'draw-1', expectedViewerUid: viewerUid },
    ),
    false,
  );

  // Rejects assignment from another draw room
  assert.equal(
    validateAssignmentOwnership(
      { drawId: 'draw-other', giverUid: viewerUid, receiverUid },
      { expectedDrawId: 'draw-1', expectedViewerUid: viewerUid },
    ),
    false,
  );

  // Rejects self-assignment or missing receiver/assignment
  assert.equal(
    validateAssignmentOwnership(
      { drawId: 'draw-1', giverUid: viewerUid, receiverUid: viewerUid },
      { expectedDrawId: 'draw-1', expectedViewerUid: viewerUid },
    ),
    false,
  );
  assert.equal(
    validateAssignmentOwnership(null, { expectedDrawId: 'draw-1', expectedViewerUid: viewerUid }),
    false,
  );
});

test('App.tsx does not render legacy #s=/#f=/#g= URL hash ticket routes that bypass auth', () => {
  const appPath = path.resolve(process.cwd(), 'src/App.tsx');
  const appSource = fs.readFileSync(appPath, 'utf8');
  assert.equal(appSource.includes('<RevealView'), false);
  assert.equal(appSource.includes('isUrlTicketRoute'), false);
});
