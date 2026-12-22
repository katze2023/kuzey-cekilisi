import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertValidDrawBijection,
  buildSealPairs,
  cryptoRandomInt,
  cryptoShuffle,
  normalizeName,
  solveSecretSanta,
  solveSecretSantaById,
  validateDrawResult,
  verifyAssignment,
  verifyAssignmentById,
  type IdDrawConfig,
  type IdExclusionRule,
} from './solver';
import type { DrawConfig, Participant } from '../types/santa';

function makeParticipants(names: string[]): Participant[] {
  return names.map((name, idx) => ({
    id: `p-${idx + 1}`,
    name,
    clue: `${name} için ipucu`,
  }));
}

function makeConfig(overrides: Partial<DrawConfig> = {}): DrawConfig {
  return {
    eventTitle: '2026 Yılbaşı Çekilişi',
    budget: '500 TL',
    deliveryDate: '2026-12-25',
    preventMutualPairs: true,
    participants: makeParticipants(['Ayşe', 'Mehmet', 'Zeynep', 'Can', 'Elif']),
    exclusions: [],
    ...overrides,
  };
}

function makeUidList(n: number): string[] {
  return Array.from({ length: n }, (_, i) => `uid_${String(i + 1).padStart(2, '0')}`);
}

test('cryptoShuffle preserves all items without mutating input', () => {
  const input = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const snapshot = [...input];
  const shuffled = cryptoShuffle(input);

  assert.deepEqual(input, snapshot);
  assert.equal(shuffled.length, input.length);
  assert.deepEqual([...shuffled].sort((a, b) => a - b), input);
});

test('cryptoRandomInt stays within [0, maxExclusive)', () => {
  for (let i = 0; i < 200; i++) {
    const val = cryptoRandomInt(7);
    assert.ok(val >= 0 && val < 7 && Number.isInteger(val));
  }
  assert.equal(cryptoRandomInt(1), 0);
  assert.throws(() => cryptoRandomInt(0), RangeError);
});

test('rejects fewer than 3 participants when preventMutualPairs is true', () => {
  const config = makeConfig({
    preventMutualPairs: true,
    participants: makeParticipants(['Ayşe', 'Mehmet']),
  });
  assert.throws(() => solveSecretSanta(config), /en az 3 katılımcı/i);
  assert.throws(
    () =>
      solveSecretSantaById({
        participantIds: ['u1', 'u2'],
        preventMutualPairs: true,
      }),
    /en az 3 katılımcı/i,
  );
});

test('solves 2 participants when preventMutualPairs is false and rejects fewer than 2', () => {
  const twoPersonConfig = makeConfig({
    preventMutualPairs: false,
    participants: makeParticipants(['Ayşe', 'Mehmet']),
  });
  const assignments = solveSecretSanta(twoPersonConfig);
  const check = verifyAssignment(twoPersonConfig, assignments);
  assert.equal(check.valid, true, check.errors.join('; '));
  const map = new Map(assignments.map((a) => [a.giver.name, a.receiver.name]));
  assert.equal(map.get('Ayşe'), 'Mehmet');
  assert.equal(map.get('Mehmet'), 'Ayşe');

  const singleConfig = makeConfig({
    preventMutualPairs: false,
    participants: makeParticipants(['Ayşe']),
  });
  assert.throws(() => solveSecretSanta(singleConfig), /en az 2 katılımcı/i);
  assert.throws(
    () =>
      solveSecretSantaById({
        participantIds: ['u1'],
        preventMutualPairs: false,
      }),
    /en az 2 katılımcı/i,
  );
});

test('rejects duplicate names case-insensitively with trimming', () => {
  const config = makeConfig({
    participants: makeParticipants(['  Ayşe ', 'ayşe', 'Mehmet', 'Can']),
  });
  assert.throws(() => solveSecretSanta(config), /benzersiz/i);
});

test('rejects Turkish dotted/dotless I case-insensitive duplicates', () => {
  assert.equal(normalizeName(' İREM '), normalizeName('irem'));
  const config = makeConfig({
    participants: makeParticipants(['İREM', 'irem', 'Mehmet']),
  });
  assert.throws(() => solveSecretSanta(config), /benzersiz/i);
});

test('solves 3 participants with preventMutualPairs=true as a valid 3-cycle', () => {
  const config = makeConfig({
    participants: makeParticipants(['Ali', 'Veli', 'Selin']),
    preventMutualPairs: true,
  });

  for (let run = 0; run < 20; run++) {
    const assignments = solveSecretSanta(config);
    const check = verifyAssignment(config, assignments);
    assert.equal(check.valid, true, check.errors.join('; '));
  }
});

test('respects bidirectional and unidirectional exclusions', () => {
  const config = makeConfig({
    participants: makeParticipants(['Ayşe', 'Mehmet', 'Zeynep', 'Can', 'Elif']),
    preventMutualPairs: true,
    exclusions: [
      { id: 'e1', fromName: 'Ayşe', toName: 'Mehmet', bidirectional: true },
      { id: 'e2', fromName: 'Zeynep', toName: 'Can', bidirectional: false },
      { id: 'e3', fromName: 'Elif', toName: 'Ayşe', bidirectional: true },
    ],
  });

  for (let run = 0; run < 40; run++) {
    const assignments = solveSecretSanta(config);
    const check = verifyAssignment(config, assignments);
    assert.equal(check.valid, true, check.errors.join('; '));

    const map = new Map(assignments.map((a) => [a.giver.name, a.receiver.name]));
    assert.notEqual(map.get('Ayşe'), 'Mehmet');
    assert.notEqual(map.get('Mehmet'), 'Ayşe');
    assert.notEqual(map.get('Zeynep'), 'Can');
    assert.notEqual(map.get('Elif'), 'Ayşe');
    assert.notEqual(map.get('Ayşe'), 'Elif');
  }
});

test('solves tightly constrained MRV graph with unique Hamiltonian cycle', () => {
  // 4 participants where only A->B->C->D->A is allowed
  const config = makeConfig({
    participants: makeParticipants(['A', 'B', 'C', 'D']),
    preventMutualPairs: true,
    exclusions: [
      { id: '1', fromName: 'A', toName: 'C', bidirectional: false },
      { id: '2', fromName: 'A', toName: 'D', bidirectional: false },
      { id: '3', fromName: 'B', toName: 'A', bidirectional: false },
      { id: '4', fromName: 'B', toName: 'D', bidirectional: false },
      { id: '5', fromName: 'C', toName: 'A', bidirectional: false },
      { id: '6', fromName: 'C', toName: 'B', bidirectional: false },
      { id: '7', fromName: 'D', toName: 'B', bidirectional: false },
      { id: '8', fromName: 'D', toName: 'C', bidirectional: false },
    ],
  });

  const assignments = solveSecretSanta(config);
  const map = new Map(assignments.map((a) => [a.giver.name, a.receiver.name]));
  assert.equal(map.get('A'), 'B');
  assert.equal(map.get('B'), 'C');
  assert.equal(map.get('C'), 'D');
  assert.equal(map.get('D'), 'A');
});

test('throws clear Turkish error when constraints are unsatisfiable', () => {
  // 4 participants: A<->B allowed only to each other, C<->D allowed only to each other -> forces 2-cycles!
  const config = makeConfig({
    participants: makeParticipants(['A', 'B', 'C', 'D']),
    preventMutualPairs: true,
    exclusions: [
      { id: '1', fromName: 'A', toName: 'C', bidirectional: true },
      { id: '2', fromName: 'A', toName: 'D', bidirectional: true },
      { id: '3', fromName: 'B', toName: 'C', bidirectional: true },
      { id: '4', fromName: 'B', toName: 'D', bidirectional: true },
    ],
  });

  assert.throws(
    () => solveSecretSanta(config),
    /Bu kısıtlarla geçerli bir eşleşme mümkün değil/,
  );

  // Same graph succeeds if preventMutualPairs is false
  const relaxed = solveSecretSanta({ ...config, preventMutualPairs: false });
  assert.equal(verifyAssignment({ ...config, preventMutualPairs: false }, relaxed).valid, true);
});

test('verifyAssignment detects self-draw, mutual pairs, and rule violations', () => {
  const participants = makeParticipants(['A', 'B', 'C', 'D']);
  const config = makeConfig({
    participants,
    preventMutualPairs: true,
    exclusions: [{ id: 'e1', fromName: 'A', toName: 'B', bidirectional: false }],
  });

  // Violation: A->B (excluded) and mutual pair C<->D
  const bad = [
    { giver: participants[0], receiver: participants[1] },
    { giver: participants[1], receiver: participants[0] },
    { giver: participants[2], receiver: participants[3] },
    { giver: participants[3], receiver: participants[2] },
  ];

  const result = verifyAssignment(config, bad);
  assert.equal(result.valid, false);
  assert.ok(result.errors.length >= 2);
});

test('solveSecretSantaById treats UIDs case-sensitively and rejects duplicate receivers', () => {
  const config: IdDrawConfig = {
    participantIds: ['UidA', 'uida', 'UidB', 'UidC', 'UidD', 'UidE'],
    preventMutualPairs: true,
    exclusions: [{ fromId: 'UidA', toId: 'uida', bidirectional: true }],
  };

  const pairs = solveSecretSantaById(config);
  assert.equal(verifyAssignmentById(config, pairs).valid, true);
  assert.doesNotThrow(() => assertValidDrawBijection(config, pairs));

  const sealPairs = buildSealPairs(pairs);
  assert.equal(validateDrawResult(config, pairs, sealPairs).valid, true);

  const corrupted = pairs.map((p, idx) =>
    idx < 3 ? { giverId: p.giverId, receiverId: 'UidE' } : p,
  );
  assert.equal(verifyAssignmentById(config, corrupted).valid, false);
  assert.throws(() => assertValidDrawBijection(config, corrupted), /doğrulama hatası/i);
});

test('property-based: solveSecretSantaById + buildSealPairs + validateDrawResult hold across N=2..50 (noMutual=false, >=500 runs)', () => {
  let totalRuns = 0;
  for (let n = 2; n <= 50; n++) {
    const config: IdDrawConfig = {
      participantIds: makeUidList(n),
      preventMutualPairs: false,
      exclusions: [],
    };
    const runsForN = 12; // 49 * 12 = 588 runs
    for (let r = 0; r < runsForN; r++) {
      const pairs = solveSecretSantaById(config);
      const sealPairs = buildSealPairs(pairs);
      const check = validateDrawResult(config, pairs, sealPairs);
      assert.equal(check.valid, true, `N=${n}, run=${r}: ${check.errors.join('; ')}`);
      totalRuns++;
    }
  }
  assert.ok(totalRuns >= 500, `Expected >= 500 runs, got ${totalRuns}`);
});

test('property-based: solveSecretSantaById + buildSealPairs + validateDrawResult hold across N=3..50 (noMutual=true, >=500 runs)', () => {
  let totalRuns = 0;
  for (let n = 3; n <= 50; n++) {
    const config: IdDrawConfig = {
      participantIds: makeUidList(n),
      preventMutualPairs: true,
      exclusions: [],
    };
    const runsForN = 12; // 48 * 12 = 576 runs
    for (let r = 0; r < runsForN; r++) {
      const pairs = solveSecretSantaById(config);
      const sealPairs = buildSealPairs(pairs);
      const check = validateDrawResult(config, pairs, sealPairs);
      assert.equal(check.valid, true, `N=${n}, run=${r}: ${check.errors.join('; ')}`);
      totalRuns++;
    }
  }
  assert.ok(totalRuns >= 500, `Expected >= 500 runs, got ${totalRuns}`);
});

test('property-based: solveSecretSantaById respects random exclusions across N=5..50 (>=500 runs) and rejects unsolvable graphs', () => {
  let totalRuns = 0;
  for (let run = 0; run < 520; run++) {
    const n = 5 + (run % 46); // covers every N from 5 to 50
    const participantIds = makeUidList(n);
    const preventMutualPairs = run % 2 === 0;

    // Guarantee solvability by preserving a random Hamiltonian cycle while forbidding random non-cycle edges
    const cycle = cryptoShuffle(participantIds);
    const protectedEdges = new Set<string>();
    for (let i = 0; i < n; i++) {
      protectedEdges.add(`${cycle[i]}->${cycle[(i + 1) % n]}`);
    }

    const exclusions: IdExclusionRule[] = [];
    const targetRules = Math.min(20, Math.max(2, Math.floor(n / 2)));
    for (let attempt = 0; attempt < targetRules * 3 && exclusions.length < targetRules; attempt++) {
      const a = participantIds[cryptoRandomInt(n)];
      const b = participantIds[cryptoRandomInt(n)];
      if (a === b) continue;
      const bidirectional = cryptoRandomInt(2) === 1;
      if (protectedEdges.has(`${a}->${b}`)) continue;
      if (bidirectional && protectedEdges.has(`${b}->${a}`)) continue;
      exclusions.push({ fromId: a, toId: b, bidirectional });
    }

    const config: IdDrawConfig = {
      participantIds,
      preventMutualPairs,
      exclusions,
    };
    const pairs = solveSecretSantaById(config);
    const sealPairs = buildSealPairs(pairs);
    const check = validateDrawResult(config, pairs, sealPairs);
    assert.equal(check.valid, true, `run=${run}, N=${n}: ${check.errors.join('; ')}`);
    totalRuns++;
  }
  assert.ok(totalRuns >= 500);

  // Unsolvable case: participant u1 is excluded from giving to everyone else
  const unsolvableConfig: IdDrawConfig = {
    participantIds: ['u1', 'u2', 'u3', 'u4'],
    preventMutualPairs: false,
    exclusions: [
      { fromId: 'u1', toId: 'u2', bidirectional: false },
      { fromId: 'u1', toId: 'u3', bidirectional: false },
      { fromId: 'u1', toId: 'u4', bidirectional: false },
    ],
  };
  assert.throws(() => solveSecretSantaById(unsolvableConfig), /mümkün değil/i);
});

test('validateDrawResult and buildSealPairs catch every rule violation and seal tampering', () => {
  const config: IdDrawConfig = {
    participantIds: ['u1', 'u2', 'u3', 'u4'],
    preventMutualPairs: true,
    exclusions: [{ fromId: 'u1', toId: 'u3', bidirectional: false }],
  };

  const validPairs = [
    { giverId: 'u1', receiverId: 'u2' },
    { giverId: 'u2', receiverId: 'u3' },
    { giverId: 'u3', receiverId: 'u4' },
    { giverId: 'u4', receiverId: 'u1' },
  ];
  const validSeal = buildSealPairs(validPairs);
  assert.deepEqual(validSeal, { u2: 'u1', u3: 'u2', u4: 'u3', u1: 'u4' });
  assert.equal(validateDrawResult(config, validPairs, validSeal).valid, true);

  // 1. Tampered seal mapping (swapped values)
  const tamperedSeal = { ...validSeal, u2: 'u4', u1: 'u1' };
  const tamperedRes = validateDrawResult(config, validPairs, tamperedSeal);
  assert.equal(tamperedRes.valid, false);
  assert.ok(tamperedRes.errors.some((e) => e.includes('Mühür')));

  // 2. Missing key in seal
  const incompleteSeal = { u2: 'u1', u3: 'u2', u4: 'u3' };
  assert.equal(validateDrawResult(config, validPairs, incompleteSeal).valid, false);

  // 3. Duplicate receiver rejected by buildSealPairs
  assert.throws(
    () =>
      buildSealPairs([
        { giverId: 'u1', receiverId: 'u2' },
        { giverId: 'u3', receiverId: 'u2' },
      ]),
    /yinelenen alıcı/i,
  );

  // 4. Exclusion violation caught by validateDrawResult
  const excludedPairs = [
    { giverId: 'u1', receiverId: 'u3' },
    { giverId: 'u3', receiverId: 'u4' },
    { giverId: 'u4', receiverId: 'u2' },
    { giverId: 'u2', receiverId: 'u1' },
  ];
  assert.equal(
    validateDrawResult(config, excludedPairs, buildSealPairs(excludedPairs)).valid,
    false,
  );

  // 5. Mutual pair (2-cycle) caught when preventMutualPairs is true
  const mutualPairs = [
    { giverId: 'u1', receiverId: 'u2' },
    { giverId: 'u2', receiverId: 'u1' },
    { giverId: 'u3', receiverId: 'u4' },
    { giverId: 'u4', receiverId: 'u3' },
  ];
  const mutualRes = validateDrawResult(config, mutualPairs, buildSealPairs(mutualPairs));
  assert.equal(mutualRes.valid, false);
  assert.ok(mutualRes.errors.some((e) => e.includes('Karşılıklı') || e.includes('karşılıklı')));
});
