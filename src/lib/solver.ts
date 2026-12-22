import type {
  DrawAssignment,
  DrawConfig,
  Participant,
  VerificationResult,
} from '../types/santa';

const MAX_BACKTRACK_STEPS = 250_000;

export type SolverErrorCode = 'MIN_PARTICIPANTS' | 'SOLVER_NO_SOLUTION';

export class SolverError extends Error {
  public readonly code: SolverErrorCode;
  public readonly params?: Record<string, string | number>;

  constructor(
    code: SolverErrorCode,
    message: string,
    params?: Record<string, string | number>,
  ) {
    super(message);
    this.name = 'SolverError';
    this.code = code;
    this.params = params;
  }
}

/**
 * Normalizes a participant name for case-insensitive comparison.
 */
export function normalizeName(name: string): string {
  return name.trim().toLocaleLowerCase('tr-TR');
}

/**
 * Generates a cryptographically secure uniformly distributed integer in [0, maxExclusive).
 * Uses rejection sampling over crypto.getRandomValues to prevent modulo bias.
 * Never uses Math.random().
 */
export function cryptoRandomInt(maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new RangeError('maxExclusive pozitif bir tam sayı olmalıdır.');
  }
  if (maxExclusive === 1) {
    return 0;
  }

  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || typeof cryptoObj.getRandomValues !== 'function') {
    throw new Error('Güvenli rastgele sayı üreteci (crypto.getRandomValues) bu ortamda kullanılamıyor.');
  }

  const uint32Max = 0x1_0000_0000;
  const limit = uint32Max - (uint32Max % maxExclusive);
  const buffer = new Uint32Array(1);

  while (true) {
    cryptoObj.getRandomValues(buffer);
    const value = buffer[0];
    if (value < limit) {
      return value % maxExclusive;
    }
  }
}

/**
 * Fisher-Yates shuffle backed exclusively by crypto.getRandomValues.
 * Returns a new shuffled array without mutating the input.
 */
export function cryptoShuffle<T>(items: readonly T[]): T[] {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = cryptoRandomInt(i + 1);
    const temp = result[i];
    result[i] = result[j];
    result[j] = temp;
  }
  return result;
}

interface NormalizedContext {
  participants: Participant[];
  nameToIndex: Map<string, number>;
  blocked: boolean[][];
}

export function getMinParticipantsForConfig(preventMutualPairs: boolean): number {
  return preventMutualPairs ? 3 : 2;
}

function validateAndBuildContext(config: DrawConfig): NormalizedContext {
  const rawParticipants = config.participants ?? [];
  const minParticipants = getMinParticipantsForConfig(Boolean(config.preventMutualPairs));
  if (rawParticipants.length < minParticipants) {
    if (config.preventMutualPairs) {
      throw new SolverError(
        'MIN_PARTICIPANTS',
        'Karşılıklı eşleşme yasağı açıkken çekiliş başlatmak için en az 3 katılımcı gereklidir.',
      );
    }
    throw new SolverError(
      'MIN_PARTICIPANTS',
      'Çekiliş başlatmak için en az 2 katılımcı gereklidir.',
    );
  }

  const participants: Participant[] = [];
  const nameToIndex = new Map<string, number>();

  for (let i = 0; i < rawParticipants.length; i++) {
    const p = rawParticipants[i];
    const trimmedName = p.name.trim();
    if (!trimmedName) {
      throw new SolverError(
        'SOLVER_NO_SOLUTION',
        'Boş katılımcı ismi bulunamaz. Lütfen tüm katılımcı isimlerini doldurun.',
      );
    }

    const key = normalizeName(trimmedName);
    if (nameToIndex.has(key)) {
      throw new SolverError(
        'SOLVER_NO_SOLUTION',
        `Katılımcı isimleri benzersiz olmalıdır (büyük/küçük harf duyarsız): "${trimmedName}".`,
      );
    }

    nameToIndex.set(key, participants.length);
    participants.push({
      id: p.id,
      name: trimmedName,
      clue: p.clue?.trim() ?? '',
    });
  }

  const n = participants.length;
  const blocked: boolean[][] = Array.from({ length: n }, () => Array<boolean>(n).fill(false));

  // Rule: nobody can draw themselves
  for (let i = 0; i < n; i++) {
    blocked[i][i] = true;
  }

  // Apply explicit exclusion rules
  for (const rule of config.exclusions ?? []) {
    const fromKey = normalizeName(rule.fromName);
    const toKey = normalizeName(rule.toName);
    const fromIdx = nameToIndex.get(fromKey);
    const toIdx = nameToIndex.get(toKey);

    if (fromIdx === undefined || toIdx === undefined) {
      continue;
    }

    blocked[fromIdx][toIdx] = true;
    if (rule.bidirectional) {
      blocked[toIdx][fromIdx] = true;
    }
  }

  return { participants, nameToIndex, blocked };
}

/**
 * Verifies that a Secret Santa assignment satisfies every constraint:
 * - Minimum 3 participants
 * - Every participant gives exactly once and receives exactly once
 * - No self-assignment
 * - No violated ExclusionRules
 * - No 2-cycles (A -> B and B -> A) when preventMutualPairs is active
 */
export function verifyAssignment(
  config: DrawConfig,
  assignments: readonly DrawAssignment[],
): VerificationResult {
  const errors: string[] = [];

  let ctx: NormalizedContext;
  try {
    ctx = validateAndBuildContext(config);
  } catch (err) {
    return {
      valid: false,
      errors: [err instanceof Error ? err.message : 'Geçersiz çekiliş yapılandırması.'],
    };
  }

  const { participants, nameToIndex, blocked } = ctx;
  const n = participants.length;

  if (assignments.length !== n) {
    errors.push(`Eşleşme sayısı (${assignments.length}) katılımcı sayısına (${n}) eşit değil.`);
    return { valid: false, errors };
  }

  const giverCounts = new Int32Array(n);
  const receiverCounts = new Int32Array(n);
  const giverToReceiver = new Int32Array(n).fill(-1);
  const seenGivers = new Set<number>();
  const seenReceivers = new Set<number>();

  for (const pair of assignments) {
    const gIdx = nameToIndex.get(normalizeName(pair.giver.name));
    const rIdx = nameToIndex.get(normalizeName(pair.receiver.name));

    if (gIdx === undefined || rIdx === undefined) {
      errors.push('Eşleşmede katılımcı listesinde olmayan bir isim bulundu.');
      continue;
    }

    giverCounts[gIdx]++;
    receiverCounts[rIdx]++;
    seenGivers.add(gIdx);
    seenReceivers.add(rIdx);
    giverToReceiver[gIdx] = rIdx;

    if (gIdx === rIdx) {
      errors.push(`Kendi kendini çekme ihlali tespit edildi: ${participants[gIdx].name}.`);
    } else if (blocked[gIdx][rIdx]) {
      errors.push(
        `Yasak kuralı ihlali tespit edildi: ${participants[gIdx].name} -> ${participants[rIdx].name}.`,
      );
    }
  }

  if (seenGivers.size !== n || seenReceivers.size !== n) {
    errors.push(
      `Birebir eşleşme (bijection) ihlali tespit edildi: ${seenGivers.size} benzersiz veren, ${seenReceivers.size} benzersiz alan (beklenen: ${n}).`,
    );
  }

  for (let i = 0; i < n; i++) {
    if (giverCounts[i] !== 1) {
      errors.push(`${participants[i].name} tam 1 kez veren olmalıdır (bulunan: ${giverCounts[i]}).`);
    }
    if (receiverCounts[i] !== 1) {
      errors.push(
        `${participants[i].name} tam 1 kez alan olmalıdır (bulunan: ${receiverCounts[i]}).`,
      );
    }
  }

  if (config.preventMutualPairs) {
    for (let i = 0; i < n; i++) {
      const target = giverToReceiver[i];
      if (target > i && giverToReceiver[target] === i) {
        errors.push(
          `Karşılıklı eşleşme (2'li döngü) ihlali tespit edildi: ${participants[i].name} <-> ${participants[target].name}.`,
        );
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export interface IdExclusionRule {
  fromId: string;
  toId: string;
  bidirectional: boolean;
}

export interface IdDrawConfig {
  participantIds: readonly string[];
  exclusions?: readonly IdExclusionRule[];
  preventMutualPairs: boolean;
}

export interface IdDrawPair {
  giverId: string;
  receiverId: string;
}

interface NormalizedIdContext {
  ids: string[];
  idToIndex: Map<string, number>;
  blocked: boolean[][];
}

function validateAndBuildIdContext(config: IdDrawConfig): NormalizedIdContext {
  const rawIds = config.participantIds ?? [];
  const minParticipants = getMinParticipantsForConfig(Boolean(config.preventMutualPairs));
  if (rawIds.length < minParticipants) {
    if (config.preventMutualPairs) {
      throw new SolverError(
        'MIN_PARTICIPANTS',
        'Karşılıklı eşleşme yasağı açıkken çekiliş başlatmak için en az 3 katılımcı gereklidir.',
      );
    }
    throw new SolverError(
      'MIN_PARTICIPANTS',
      'Çekiliş başlatmak için en az 2 katılımcı gereklidir.',
    );
  }

  const ids: string[] = [];
  const idToIndex = new Map<string, number>();

  for (let i = 0; i < rawIds.length; i++) {
    const cleanId = String(rawIds[i] ?? '').trim();
    if (!cleanId) {
      throw new SolverError(
        'SOLVER_NO_SOLUTION',
        'Boş katılımcı kimliği bulunamaz. Lütfen katılımcı listesini yenileyip tekrar deneyin.',
      );
    }
    if (idToIndex.has(cleanId)) {
      throw new SolverError(
        'SOLVER_NO_SOLUTION',
        `Katılımcı kimlikleri benzersiz olmalıdır: "${cleanId}".`,
      );
    }
    idToIndex.set(cleanId, ids.length);
    ids.push(cleanId);
  }

  const n = ids.length;
  const blocked: boolean[][] = Array.from({ length: n }, () => Array<boolean>(n).fill(false));

  for (let i = 0; i < n; i++) {
    blocked[i][i] = true;
  }

  for (const rule of config.exclusions ?? []) {
    const fromIdx = idToIndex.get(String(rule.fromId ?? '').trim());
    const toIdx = idToIndex.get(String(rule.toId ?? '').trim());
    if (fromIdx === undefined || toIdx === undefined) {
      continue;
    }
    blocked[fromIdx][toIdx] = true;
    if (rule.bidirectional) {
      blocked[toIdx][fromIdx] = true;
    }
  }

  return { ids, idToIndex, blocked };
}

/**
 * Verifies a strict 1-to-1 bijection keyed by exact case-sensitive participant IDs (e.g. Firebase UIDs).
 * Completely immune to duplicate/colliding usernames or display names.
 */
export function verifyAssignmentById(
  config: IdDrawConfig,
  pairs: readonly IdDrawPair[],
): VerificationResult {
  const errors: string[] = [];

  let ctx: NormalizedIdContext;
  try {
    ctx = validateAndBuildIdContext(config);
  } catch (err) {
    return {
      valid: false,
      errors: [err instanceof Error ? err.message : 'Geçersiz çekiliş yapılandırması.'],
    };
  }

  const { ids, idToIndex, blocked } = ctx;
  const n = ids.length;

  if (pairs.length !== n) {
    errors.push(`Eşleşme sayısı (${pairs.length}) katılımcı sayısına (${n}) eşit değil.`);
    return { valid: false, errors };
  }

  const giverCounts = new Int32Array(n);
  const receiverCounts = new Int32Array(n);
  const giverToReceiver = new Int32Array(n).fill(-1);
  const uniqueGiverIds = new Set<string>();
  const uniqueReceiverIds = new Set<string>();

  for (const pair of pairs) {
    const giverId = String(pair.giverId ?? '').trim();
    const receiverId = String(pair.receiverId ?? '').trim();
    const gIdx = idToIndex.get(giverId);
    const rIdx = idToIndex.get(receiverId);

    if (gIdx === undefined || rIdx === undefined) {
      errors.push('Eşleşmede aktif katılımcı listesinde olmayan bir kimlik bulundu.');
      continue;
    }

    uniqueGiverIds.add(giverId);
    uniqueReceiverIds.add(receiverId);
    giverCounts[gIdx]++;
    receiverCounts[rIdx]++;
    giverToReceiver[gIdx] = rIdx;

    if (gIdx === rIdx) {
      errors.push(`Kendi kendini çekme ihlali tespit edildi: ${giverId}.`);
    } else if (blocked[gIdx][rIdx]) {
      errors.push(`Yasak kuralı ihlali tespit edildi: ${giverId} -> ${receiverId}.`);
    }
  }

  if (uniqueGiverIds.size !== n || uniqueReceiverIds.size !== n) {
    errors.push(
      `Birebir eşleşme (bijection) ihlali: ${uniqueGiverIds.size} benzersiz veren, ${uniqueReceiverIds.size} benzersiz alan (beklenen: ${n}).`,
    );
  }

  for (let i = 0; i < n; i++) {
    if (giverCounts[i] !== 1) {
      errors.push(`Katılımcı (${ids[i]}) tam 1 kez veren olmalıdır (bulunan: ${giverCounts[i]}).`);
    }
    if (receiverCounts[i] !== 1) {
      errors.push(
        `Katılımcı (${ids[i]}) tam 1 kez alan olmalıdır (bulunan: ${receiverCounts[i]}).`,
      );
    }
  }

  if (config.preventMutualPairs) {
    for (let i = 0; i < n; i++) {
      const target = giverToReceiver[i];
      if (target > i && giverToReceiver[target] === i) {
        errors.push(
          `Karşılıklı eşleşme (2'li döngü) ihlali tespit edildi: ${ids[i]} <-> ${ids[target]}.`,
        );
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Throws SolverError if the given pairs do not form a strict 1-to-1 bijection
 * satisfying every exclusion and mutual-pair rule.
 */
export function assertValidDrawBijection(
  config: IdDrawConfig,
  pairs: readonly IdDrawPair[],
): void {
  const verification = verifyAssignmentById(config, pairs);
  if (!verification.valid) {
    throw new SolverError(
      'SOLVER_NO_SOLUTION',
      `Eşleşme doğrulama hatası: ${verification.errors.join(' ')}`,
    );
  }
}

/**
 * Builds the Firestore `draws/{drawId}/private/seal` `pairs` map:
 * `{ [receiverId]: giverId }`.
 * Every participant UID appears exactly once as a key (receiver) and once as a value (giver).
 */
export function buildSealPairs(pairs: readonly IdDrawPair[]): Record<string, string> {
  const sealPairs: Record<string, string> = {};
  for (const pair of pairs) {
    const giverId = String(pair.giverId ?? '').trim();
    const receiverId = String(pair.receiverId ?? '').trim();
    if (!giverId || !receiverId) {
      throw new SolverError(
        'SOLVER_NO_SOLUTION',
        'Mühür doğrulama hatası: boş katılımcı kimliği tespit edildi.',
      );
    }
    if (Object.prototype.hasOwnProperty.call(sealPairs, receiverId)) {
      throw new SolverError(
        'SOLVER_NO_SOLUTION',
        `Mühür doğrulama hatası: yinelenen alıcı tespit edildi (${receiverId}).`,
      );
    }
    sealPairs[receiverId] = giverId;
  }
  return sealPairs;
}

/**
 * Validates a complete draw result (and optional Firestore `private/seal` pairs map)
 * before committing to Firestore:
 * - Minimum participant count (2 when noMutual=false, 3 when noMutual=true)
 * - Strict 1-to-1 bijection over participantIds (every person gives once & receives once)
 * - No self-assignments
 * - All exclusions respected (both unidirectional and bidirectional)
 * - No mutual pairs (2-cycles) when preventMutualPairs is true
 * - If sealPairs is provided, keys & values match participantIds exactly and
 *   sealPairs[receiverId] === giverId for every assignment (matching Firestore rules).
 */
export function validateDrawResult(
  config: IdDrawConfig,
  pairs: readonly IdDrawPair[],
  sealPairs?: Readonly<Record<string, string>>,
): VerificationResult {
  const baseCheck = verifyAssignmentById(config, pairs);
  const errors = [...baseCheck.errors];

  if (sealPairs !== undefined) {
    const expectedIds = new Set(
      (config.participantIds ?? []).map((id) => String(id ?? '').trim()).filter(Boolean),
    );
    const sealKeys = Object.keys(sealPairs);
    const sealValues = Object.values(sealPairs);

    if (sealKeys.length !== expectedIds.size) {
      errors.push(
        `Mühür anahtar sayısı (${sealKeys.length}) katılımcı sayısına (${expectedIds.size}) eşit değil.`,
      );
    }

    const uniqueSealKeys = new Set(sealKeys);
    const uniqueSealValues = new Set(sealValues);
    if (uniqueSealKeys.size !== expectedIds.size || uniqueSealValues.size !== expectedIds.size) {
      errors.push('Mühür haritası katılımcılar üzerinde birebir eşleşme sağlamıyor.');
    }

    for (const id of expectedIds) {
      if (!uniqueSealKeys.has(id)) {
        errors.push(`Mühür anahtarlarında eksik katılımcı: ${id}.`);
      }
      if (!uniqueSealValues.has(id)) {
        errors.push(`Mühür değerlerinde eksik katılımcı: ${id}.`);
      }
    }

    for (const pair of pairs) {
      const mappedGiver = sealPairs[pair.receiverId];
      if (mappedGiver !== pair.giverId) {
        errors.push(
          `Mühür uyuşmazlığı: pairs[${pair.receiverId}] = ${String(mappedGiver)} (beklenen: ${pair.giverId}).`,
        );
      }
      if (config.preventMutualPairs && sealPairs[pair.giverId] === pair.receiverId) {
        errors.push(
          `Mühürde karşılıklı eşleşme (2'li döngü) tespit edildi: ${pair.giverId} <-> ${pair.receiverId}.`,
        );
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Shared MRV + forward checking + crypto-randomized backtracking core.
 * Returns an Int32Array mapping giver index -> receiver index, guaranteed to be a derangement bijection.
 */
function runMrvBacktrackingCore(
  n: number,
  blocked: boolean[][],
  preventMutualPairs: boolean,
  labels: readonly string[],
): Int32Array {
  // Build randomized candidate lists for each giver
  const allowedReceivers: number[][] = Array.from({ length: n }, (_, giver) => {
    const candidates: number[] = [];
    for (let receiver = 0; receiver < n; receiver++) {
      if (!blocked[giver][receiver]) {
        candidates.push(receiver);
      }
    }
    return cryptoShuffle(candidates);
  });

  // Quick infeasibility check before entering backtracking
  for (let i = 0; i < n; i++) {
    if (allowedReceivers[i].length === 0) {
      throw new SolverError(
        'SOLVER_NO_SOLUTION',
        `Bu kısıtlarla geçerli bir eşleşme mümkün değil: "${labels[i]}" için uygun hediye alıcısı kalmadı.`,
      );
    }
  }

  for (let r = 0; r < n; r++) {
    let incomingCount = 0;
    for (let g = 0; g < n; g++) {
      if (!blocked[g][r]) {
        incomingCount++;
      }
    }
    if (incomingCount === 0) {
      throw new SolverError(
        'SOLVER_NO_SOLUTION',
        `Bu kısıtlarla geçerli bir eşleşme mümkün değil: "${labels[r]}" kimse tarafından çekilemiyor.`,
      );
    }
  }

  // Randomized tie-break order for MRV selection
  const giverOrder = cryptoShuffle(Array.from({ length: n }, (_, idx) => idx));

  const assignment = new Int32Array(n).fill(-1);
  const usedReceiver = new Uint8Array(n);
  let steps = 0;
  let stepLimitReached = false;

  function backtrack(assignedCount: number): boolean {
    if (assignedCount === n) {
      return true;
    }

    if (steps >= MAX_BACKTRACK_STEPS) {
      stepLimitReached = true;
      return false;
    }
    steps++;

    // 1. MRV + Forward Checking on unassigned givers
    let bestGiver = -1;
    let bestDomain: number[] = [];
    let minDomainSize = Infinity;

    for (let oi = 0; oi < n; oi++) {
      const g = giverOrder[oi];
      if (assignment[g] !== -1) {
        continue;
      }

      const validForG: number[] = [];
      const candidates = allowedReceivers[g];
      for (let ci = 0; ci < candidates.length; ci++) {
        const r = candidates[ci];
        if (usedReceiver[r]) {
          continue;
        }
        if (preventMutualPairs && assignment[r] === g) {
          continue;
        }
        validForG.push(r);
      }

      if (validForG.length === 0) {
        // Dead end: an unassigned giver has no valid receivers left
        return false;
      }

      if (validForG.length < minDomainSize) {
        minDomainSize = validForG.length;
        bestGiver = g;
        bestDomain = validForG;
        if (minDomainSize === 1) {
          // Cannot beat domain size 1, but we still check remaining givers for 0-domain dead ends
          continue;
        }
      }
    }

    if (bestGiver === -1) {
      return false;
    }

    // 2. Forward Checking on unused receivers: every unused receiver must still have >= 1 possible unassigned giver
    for (let r = 0; r < n; r++) {
      if (usedReceiver[r]) {
        continue;
      }
      let hasPossibleGiver = false;
      for (let g = 0; g < n; g++) {
        if (assignment[g] !== -1) {
          continue;
        }
        if (blocked[g][r]) {
          continue;
        }
        if (preventMutualPairs && assignment[r] === g) {
          continue;
        }
        hasPossibleGiver = true;
        break;
      }
      if (!hasPossibleGiver) {
        return false;
      }
    }

    // 3. Branch over MRV giver's randomized candidates
    for (let i = 0; i < bestDomain.length; i++) {
      const receiver = bestDomain[i];
      assignment[bestGiver] = receiver;
      usedReceiver[receiver] = 1;

      if (backtrack(assignedCount + 1)) {
        return true;
      }

      assignment[bestGiver] = -1;
      usedReceiver[receiver] = 0;

      if (stepLimitReached) {
        return false;
      }
    }

    return false;
  }

  const solved = backtrack(0);
  if (!solved) {
    if (stepLimitReached) {
      throw new SolverError(
        'SOLVER_NO_SOLUTION',
        'Bu kısıtlarla geçerli bir eşleşme bulunamadı (arama sınırı aşıldı). Lütfen yasak kurallarını azaltıp tekrar deneyin.',
      );
    }
    throw new SolverError(
      'SOLVER_NO_SOLUTION',
      'Bu kısıtlarla geçerli bir eşleşme mümkün değil. Lütfen yasak kurallarını veya karşılıklı eşleşme kısıtını gözden geçirin.',
    );
  }

  return assignment;
}

/**
 * Solves Secret Santa matching strictly by exact case-sensitive participant IDs (Firebase UIDs).
 * Completely immune to duplicate/changed usernames or display names.
 * Automatically runs assertValidDrawBijection() before returning.
 */
export function solveSecretSantaById(config: IdDrawConfig): IdDrawPair[] {
  const { ids, blocked } = validateAndBuildIdContext(config);
  const assignment = runMrvBacktrackingCore(
    ids.length,
    blocked,
    Boolean(config.preventMutualPairs),
    ids,
  );

  const result: IdDrawPair[] = Array.from({ length: ids.length }, (_, i) => ({
    giverId: ids[i],
    receiverId: ids[assignment[i]],
  }));

  assertValidDrawBijection(config, result);
  return result;
}

/**
 * Solves Secret Santa matching using Minimum Remaining Values (MRV) heuristic
 * combined with forward checking and randomized backtracking (via crypto.getRandomValues).
 * Automatically runs verifyAssignment() before returning.
 */
export function solveSecretSanta(config: DrawConfig): DrawAssignment[] {
  const { participants, blocked } = validateAndBuildContext(config);
  const assignment = runMrvBacktrackingCore(
    participants.length,
    blocked,
    Boolean(config.preventMutualPairs),
    participants.map((p) => p.name),
  );

  const result: DrawAssignment[] = Array.from({ length: participants.length }, (_, i) => ({
    giver: participants[i],
    receiver: participants[assignment[i]],
  }));

  const verification = verifyAssignment(config, result);
  if (!verification.valid) {
    throw new SolverError(
      'SOLVER_NO_SOLUTION',
      `Eşleşme doğrulama hatası: ${verification.errors.join(' ')}`,
    );
  }

  return result;
}
