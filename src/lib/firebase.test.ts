import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_FIREBASE_CONFIG,
  FIELD_LIMITS,
  INVITE_CODE_REGEX,
  USERNAME_REGEX,
  firebaseConfig,
  generateInviteCode,
  isValidInviteCode,
  normalizeInviteCode,
  normalizeUsername,
  parseUrlRoutingParams,
  resolveFirebaseConfig,
  sanitizeFirestoreDatabaseId,
  validateUsername,
  isFirebaseConfigured,
} from './firebase';
import {
  buildCreateDrawBatchPayloads,
  buildGoogleUsernameCandidate,
  buildJoinDrawParticipantPayload,
  closeOpenDrawRoom,
  createDrawRoom,
  decodeExclusion,
  encodeExclusion,
  formatFirestoreUserError,
  formatGoogleAuthError,
  getMinDrawParticipants,
  hangLetterOnTreeBatch,
  isPermissionDeniedError,
  joinDrawByInviteCode,
  leaveDrawRoom,
  normalizeTreeAtmosphereSettings,
  prepareActiveDrawInputs,
  registerWithEmailAndUsername,
  updateDrawRulesConfig,
  updateMyDrawClue,
  updateTreeGreeting,
  updateTreeSettings,
  updateUserDisplayName,
  type DrawRoomRecord,
} from './drawService';


// Testlerde gerçek Firebase projesi yoktur (ayarlar yalnızca .env.local'dan gelir).
// Firebase yapılandırılmışsa oturumsuz çağrılar NOT_SIGNED_IN, yapılandırılmamışsa OFFLINE ile reddedilir.
const EXPECTED_NO_SESSION_CODE = isFirebaseConfigured ? 'NOT_SIGNED_IN' : 'OFFLINE';

test('validateUsername enforces lowercase ^[a-z0-9._-]{3,20}$ and normalizes leading @ and casing', () => {
  assert.equal(normalizeUsername('  @Ayse.Yilmaz_27 '), 'ayse.yilmaz_27');
  assert.deepEqual(validateUsername('@Ayse.Yilmaz_27'), {
    valid: true,
    normalized: 'ayse.yilmaz_27',
  });
  assert.deepEqual(validateUsername('@ayse.yilmaz_27'), {
    valid: true,
    normalized: 'ayse.yilmaz_27',
  });
  assert.equal(validateUsername('ab').valid, false);
  assert.equal(validateUsername('a'.repeat(21)).valid, false);
  assert.equal(validateUsername('ayse yilmaz').valid, false);
  assert.equal(validateUsername('ayşe').valid, false);
  assert.equal(validateUsername('AYŞE').valid, false);
});

test('USERNAME_REGEX validates strictly lowercase handles and rejects uppercase, spaces, Turkish chars, symbols, and < 3 chars', () => {
  assert.equal(USERNAME_REGEX.test('ayse.yilmaz-26_1'), true);
  assert.equal(USERNAME_REGEX.test('fatih_kaya'), true);
  assert.equal(USERNAME_REGEX.test('abc'), true);
  assert.equal(USERNAME_REGEX.test('Ayse.Yilmaz-26_1'), false);
  assert.equal(USERNAME_REGEX.test('FATIH_KAYA'), false);
  assert.equal(USERNAME_REGEX.test('ABC'), false);
  assert.equal(USERNAME_REGEX.test('ab'), false);
  assert.equal(USERNAME_REGEX.test('ayse '), false);
  assert.equal(USERNAME_REGEX.test(' ayse'), false);
  assert.equal(USERNAME_REGEX.test('ayşe'), false);
  assert.equal(USERNAME_REGEX.test('ÇAĞRI'), false);
  assert.equal(USERNAME_REGEX.test('@ayse'), false);
  assert.equal(USERNAME_REGEX.test('ayse!'), false);
});

test('normalizeInviteCode, isValidInviteCode, and generateInviteCode adhere to trim+toUpperCase and ^[A-Za-z0-9_-]{4,20}$', () => {
  assert.equal(normalizeInviteCode('  d6nfyw '), 'D6NFYW');
  assert.equal(normalizeInviteCode('hq7zyc'), 'HQ7ZYC');
  assert.equal(isValidInviteCode('D6NFYW'), true);
  assert.equal(isValidInviteCode('HQ7ZYC'), true);
  assert.equal(isValidInviteCode('AB_12-CD'), true);
  assert.equal(isValidInviteCode('ABC'), false);
  assert.equal(isValidInviteCode('AB!123'), false);

  const seen = new Set<string>();
  for (let i = 0; i < 40; i++) {
    const code = generateInviteCode();
    assert.match(code, INVITE_CODE_REGEX);
    assert.equal(code, code.toUpperCase());
    seen.add(code);
  }
  assert.ok(seen.size > 30);
});

test('parseUrlRoutingParams extracts valid ?join=KOD and lowercase ?tree=kullaniciadi query parameters', () => {
  assert.deepEqual(parseUrlRoutingParams('?join=d6nfyw'), {
    joinCode: 'D6NFYW',
    treeUsername: null,
  });
  assert.deepEqual(parseUrlRoutingParams('?tree=@Ayse.Yilmaz'), {
    joinCode: null,
    treeUsername: 'ayse.yilmaz',
  });
  assert.deepEqual(parseUrlRoutingParams('?join=AB!&tree=a'), {
    joinCode: null,
    treeUsername: null,
  });
});

test('DEFAULT_FIREBASE_CONFIG ships without real project credentials', () => {
  assert.equal(DEFAULT_FIREBASE_CONFIG.apiKey, '');
  assert.equal(DEFAULT_FIREBASE_CONFIG.projectId, '');
  assert.equal(DEFAULT_FIREBASE_CONFIG.appId, '');
  assert.equal(resolveFirebaseConfig({}, DEFAULT_FIREBASE_CONFIG).isConfigured, false);
  if (!process.env.VITE_FIREBASE_PROJECT_ID) {
    assert.equal(firebaseConfig.projectId, '');
  }
});

test('resolveFirebaseConfig flags missing VITE_FIREBASE_* keys when no fallback exists', () => {
  const missing = resolveFirebaseConfig({}, null);
  assert.equal(missing.isConfigured, false);
  assert.equal(missing.missingKeys.length, 6);

  const valid = resolveFirebaseConfig(
    {
      VITE_FIREBASE_API_KEY: 'key',
      VITE_FIREBASE_AUTH_DOMAIN: 'proj.firebaseapp.com',
      VITE_FIREBASE_PROJECT_ID: 'proj',
      VITE_FIREBASE_STORAGE_BUCKET: 'proj.firebasestorage.app',
      VITE_FIREBASE_MESSAGING_SENDER_ID: '123',
      VITE_FIREBASE_APP_ID: '1:123:web:abc',
    },
    null,
  );
  assert.equal(valid.isConfigured, true);
  assert.equal(valid.missingKeys.length, 0);
});

test('sanitizeFirestoreDatabaseId cleans malformed env values and prevents cross-project database ID leakage', () => {
  assert.equal(sanitizeFirestoreDatabaseId('VITE_FIREBASE_DATABASE_ID=(default)'), undefined);
  assert.equal(sanitizeFirestoreDatabaseId('(default)'), undefined);
  assert.equal(sanitizeFirestoreDatabaseId('   '), undefined);
  assert.equal(sanitizeFirestoreDatabaseId('ai-studio-custom-db'), 'ai-studio-custom-db');

  const resolvedOtherProject = resolveFirebaseConfig(
    {
      VITE_FIREBASE_API_KEY: 'key',
      VITE_FIREBASE_AUTH_DOMAIN: 'ornek-proje.firebaseapp.com',
      VITE_FIREBASE_PROJECT_ID: 'ornek-proje',
      VITE_FIREBASE_STORAGE_BUCKET: 'ornek-proje.firebasestorage.app',
      VITE_FIREBASE_MESSAGING_SENDER_ID: '123',
      VITE_FIREBASE_APP_ID: '1:123:web:abc',
      VITE_FIREBASE_DATABASE_ID: 'VITE_FIREBASE_DATABASE_ID=(default)',
    },
    {
      projectId: 'baska-proje',
      firestoreDatabaseId: 'ai-studio-db-id',
    },
  );
  assert.equal(resolvedOtherProject.config.projectId, 'ornek-proje');
  assert.equal(resolvedOtherProject.config.firestoreDatabaseId, undefined);
});

test('buildGoogleUsernameCandidate always returns a valid USERNAME_REGEX handle across collisions', () => {
  for (const email of ['ayse.yilmaz@gmail.com', 'a@b.com', 'çağrı!@test.org', '@x.com']) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const candidate = buildGoogleUsernameCandidate(email, 'AbCd1234EfGh', attempt);
      assert.match(candidate, USERNAME_REGEX);
    }
  }
  assert.notEqual(
    buildGoogleUsernameCandidate('ayse@gmail.com', 'AbCd1234', 0),
    buildGoogleUsernameCandidate('ayse@gmail.com', 'AbCd1234', 1),
  );
});

test('formatGoogleAuthError maps unauthorized-domain and operation-not-allowed into clear Turkish guidance without raw SDK leaks', () => {
  const unauth = formatGoogleAuthError(
    { code: 'auth/unauthorized-domain', message: 'Firebase: Error (auth/unauthorized-domain).' },
    { hostname: 'ais-dev-demo.run.app', projectId: 'ornek-proje' },
  );
  assert.equal(unauth.code, 'auth/unauthorized-domain');
  assert.equal(unauth.unauthorizedDomain, 'ais-dev-demo.run.app');
  assert.match(unauth.message, /ais-dev-demo\.run\.app/);
  assert.match(unauth.message, /Authorized domains/);

  const disabled = formatGoogleAuthError(
    { code: 'auth/operation-not-allowed', message: 'OPERATION_NOT_ALLOWED' },
    { projectId: 'ornek-proje' },
  );
  assert.equal(disabled.code, 'auth/operation-not-allowed');
  assert.match(disabled.message, /Google ile giriş sağlayıcısı henüz etkin değil/);

  const closed = formatGoogleAuthError({ code: 'auth/popup-closed-by-user' });
  assert.match(closed.message, /kapatıldı/);

  const unknown = formatGoogleAuthError({ code: 'auth/internal-error', message: 'RAW_SDK_STACK_LEAK' });
  assert.equal(unknown.message.includes('RAW_SDK_STACK_LEAK'), false);
});

test('encodeExclusion and decodeExclusion round-trip unidirectional and bidirectional rules', () => {
  const bi = encodeExclusion('uid_1', 'uid_2', true);
  assert.equal(bi, 'uid_1<->uid_2');
  assert.deepEqual(decodeExclusion(bi), {
    raw: 'uid_1<->uid_2',
    fromUid: 'uid_1',
    toUid: 'uid_2',
    bidirectional: true,
  });

  const uni = encodeExclusion('uid_1', 'uid_2', false);
  assert.equal(uni, 'uid_1->uid_2');
  assert.deepEqual(decodeExclusion(uni), {
    raw: 'uid_1->uid_2',
    fromUid: 'uid_1',
    toUid: 'uid_2',
    bidirectional: false,
  });
});

test('getMinDrawParticipants requires 3 when preventMutualPairs is true and 2 when false', () => {
  assert.equal(getMinDrawParticipants(true), 3);
  assert.equal(getMinDrawParticipants(false), 2);
});

test('prepareActiveDrawInputs syncs only active participantUids and strips stale exclusions from departed users', () => {
  const room = {
    participantUids: ['u1', 'u2', 'u3'],
    exclusions: ['u1<->u2', 'u2->u_left', 'u_left<->u3', 'malformed'],
  };
  const participants = [
    { drawId: 'd1', uid: 'u1', username: 'ayse', displayName: 'Ayşe', clue: 'Kitap', joinedAtMs: 1 },
    { drawId: 'd1', uid: 'u2', username: 'mehmet', displayName: 'Mehmet', clue: '', joinedAtMs: 2 },
    { drawId: 'd1', uid: 'u_left', username: 'eski', displayName: 'Eski Üye', clue: '', joinedAtMs: 3 },
  ];

  const prepared = prepareActiveDrawInputs(room, participants);
  assert.deepEqual(prepared.activeUids, ['u1', 'u2', 'u3']);
  assert.deepEqual(
    prepared.activeParticipants.map((p) => p.uid),
    ['u1', 'u2'],
  );
  assert.deepEqual(prepared.missingUids, ['u3']);
  assert.deepEqual(prepared.activeExclusionRaws, ['u1<->u2']);
  assert.equal(prepared.staleExclusionsCount, 3);
});

test('formatFirestoreUserError turns JSON handleFirestoreError payloads into readable Turkish messages', () => {
  const unverifiedErr = new Error(
    JSON.stringify({
      error: 'Missing or insufficient permissions.',
      operationType: 'write',
      path: 'draws/d1/assignments',
      authInfo: { emailVerified: false },
    }),
  );
  assert.match(formatFirestoreUserError(unverifiedErr, 'Fallback'), /güvenlik yetkisi reddedildi/i);

  const permErr = new Error(
    JSON.stringify({
      error: 'permission-denied',
      authInfo: { emailVerified: true },
    }),
  );
  assert.match(formatFirestoreUserError(permErr, 'Fallback'), /güvenlik yetkisi reddedildi/i);

  const offlineErr = { code: 'unavailable', message: 'Failed to get document because the client is offline.' };
  assert.match(formatFirestoreUserError(offlineErr, 'Fallback'), /ulaşılamıyor/i);

  const existsErr = { code: 'already-exists', message: 'Document already exists.' };
  assert.match(formatFirestoreUserError(existsErr, 'Fallback'), /zaten mevcut/i);

  const domainErr = new Error('Bu kısıtlarla geçerli bir eşleşme mümkün değil.');
  assert.equal(
    formatFirestoreUserError(domainErr, 'Fallback'),
    'Bu kısıtlarla geçerli bir eşleşme mümkün değil.',
  );
});

test('buildCreateDrawBatchPayloads emits exact firestore.rules keys with participantIds == [uid] and lowercase username', () => {
  const account = {
    uid: 'uid_creator_1',
    username: '@Ayse.Yilmaz ',
    displayName: '  Ayşe Yılmaz ',
    email: 'ayse@example.com',
  };

  const withParticipant = buildCreateDrawBatchPayloads(
    account,
    {
      title: '  2027 Yılbaşı Çekilişi ',
      budget: ' 500 TL ',
      deliveryDate: '2026-12-31',
      creatorParticipates: true,
      creatorClue: '  Kışlık bere veya roman  ',
      preventMutualPairs: true,
    },
    'draw_abc123',
    'k7m9p2',
  );

  assert.equal(withParticipant.normalizedCode, 'K7M9P2');
  assert.deepEqual(
    Object.keys(withParticipant.drawFields).sort(),
    [
      'budget',
      'creatorId',
      'creatorName',
      'creatorUsername',
      'deliveryDate',
      'exclusions',
      'inviteCode',
      'noMutual',
      'participantIds',
      'status',
      'title',
    ].sort(),
  );
  assert.deepEqual(withParticipant.drawFields.participantIds, ['uid_creator_1']);
  assert.equal(withParticipant.drawFields.creatorUsername, 'ayse.yilmaz');
  assert.deepEqual(
    Object.keys(withParticipant.inviteFields).sort(),
    ['creatorId', 'drawId', 'inviteCode', 'title'].sort(),
  );
  assert.ok(withParticipant.participantFields);
  assert.deepEqual(
    Object.keys(withParticipant.participantFields).sort(),
    ['clue', 'displayName', 'drawId', 'uid', 'username'].sort(),
  );
  assert.equal(withParticipant.participantFields.clue, 'Kışlık bere veya roman');

  // Tightened rules require participantIds == [uid] on create regardless of creatorParticipates flag
  const creatorStillIncluded = buildCreateDrawBatchPayloads(
    account,
    {
      title: 'Ofis Çekilişi',
      budget: '300 TL',
      deliveryDate: '2026-12-28',
      creatorParticipates: false,
      creatorClue: 'Kupa',
      preventMutualPairs: false,
    },
    'draw_xyz789',
    'A1B2C3',
  );
  assert.deepEqual(creatorStillIncluded.drawFields.participantIds, ['uid_creator_1']);
  assert.ok(creatorStillIncluded.participantFields);
  assert.equal(creatorStillIncluded.participantFields.uid, 'uid_creator_1');
});

test('buildJoinDrawParticipantPayload and isPermissionDeniedError align with joinDraw batch rules', () => {
  const joinPayload = buildJoinDrawParticipantPayload(
    {
      uid: 'uid_guest_2',
      username: 'Mehmet_K',
      displayName: ' Mehmet Kaya ',
      email: 'mehmet@example.com',
    },
    'draw_abc123',
    '  Kahve fincanı  ',
  );

  assert.deepEqual(
    Object.keys(joinPayload.participantFields).sort(),
    ['clue', 'displayName', 'drawId', 'uid', 'username'].sort(),
  );
  assert.equal(joinPayload.participantFields.uid, 'uid_guest_2');
  assert.equal(joinPayload.participantFields.username, 'mehmet_k');
  assert.equal(joinPayload.participantFields.clue, 'Kahve fincanı');

  assert.equal(isPermissionDeniedError({ code: 'permission-denied' }), true);
  assert.equal(
    isPermissionDeniedError(new Error('FirebaseError: Missing or insufficient permissions.')),
    true,
  );
  assert.equal(isPermissionDeniedError(new Error('Ağ hatası')), false);
});

test('closeOpenDrawRoom rejects non-creators, already-drawn rooms, and unauthenticated sessions without local fallback', async () => {
  const creator = {
    uid: 'uid_creator_close_1',
    username: 'ayse.kurucu',
    displayName: 'Ayşe Kurucu',
    email: 'ayse@example.com',
  };
  const guest = {
    uid: 'uid_guest_close_2',
    username: 'mehmet.katilimci',
    displayName: 'Mehmet Katılımcı',
    email: 'mehmet@example.com',
  };

  const openRoom: DrawRoomRecord = {
    id: 'draw_test_close_1',
    inviteCode: 'K7M9P2',
    title: 'Kapatılacak Test Odası',
    budget: '500 TL',
    deliveryDate: '2026-12-31',
    creatorUid: creator.uid,
    creatorUsername: creator.username,
    creatorDisplayName: creator.displayName,
    status: 'open',
    preventMutualPairs: true,
    memberUids: [creator.uid, guest.uid],
    participantUids: [creator.uid, guest.uid],
    exclusions: [],
    createdAtMs: Date.now(),
  };

  // Non-creator cannot close the room
  await assert.rejects(
    () => closeOpenDrawRoom(guest, openRoom),
    (err: unknown) => (err as { code?: string })?.code === 'NOT_ROOM_HOST',
  );

  // Already drawn room cannot be closed even by the creator
  await assert.rejects(
    () => closeOpenDrawRoom(creator, { ...openRoom, status: 'drawn' }),
    (err: unknown) => (err as { code?: string })?.code === 'ROOM_ALREADY_DRAWN',
  );

  // Without an active Firebase Auth session, Firestore writes must fail with NOT_SIGNED_IN (no LocalMirrorState fallback)
  await assert.rejects(
    () => closeOpenDrawRoom(creator, openRoom),
    (err: unknown) => (err as { code?: string })?.code === EXPECTED_NO_SESSION_CODE,
  );
});

test('FIELD_LIMITS match security rules (including MAX_EXCLUSIONS=100) and service functions reject out-of-bounds inputs before Firestore calls', async () => {
  assert.equal(FIELD_LIMITS.USERNAME_MIN, 3);
  assert.equal(FIELD_LIMITS.USERNAME_MAX, 20);
  assert.equal(FIELD_LIMITS.DISPLAY_NAME_MIN, 1);
  assert.equal(FIELD_LIMITS.DISPLAY_NAME_MAX, 50);
  assert.equal(FIELD_LIMITS.DRAW_TITLE_MAX, 80);
  assert.equal(FIELD_LIMITS.DRAW_BUDGET_MAX, 40);
  assert.equal(FIELD_LIMITS.DRAW_DELIVERY_DATE_MAX, 40);
  assert.equal(FIELD_LIMITS.PARTICIPANT_CLUE_MAX, 300);
  assert.equal(FIELD_LIMITS.TREE_GREETING_MAX, 200);
  assert.equal(FIELD_LIMITS.TREE_LETTER_MIN, 1);
  assert.equal(FIELD_LIMITS.TREE_LETTER_MAX, 1000);
  assert.equal(FIELD_LIMITS.MAX_MEMBERS, 50);
  assert.equal(FIELD_LIMITS.MAX_EXCLUSIONS, 100);

  const account = {
    uid: 'uid_limits_1',
    username: 'fatih.kaya',
    displayName: 'Fatih Kaya',
    email: 'fatih@example.com',
  };

  // Empty title after trim
  assert.throws(
    () =>
      buildCreateDrawBatchPayloads(
        account,
        {
          title: '   ',
          budget: '500 TL',
          deliveryDate: '2026-12-31',
          creatorParticipates: true,
          creatorClue: 'Kitap',
          preventMutualPairs: true,
        },
        'draw_1',
        'A1B2C3',
      ),
    /çekiliş odası adını girin/i,
  );

  // Over-limit title (>80)
  assert.throws(
    () =>
      buildCreateDrawBatchPayloads(
        account,
        {
          title: 'A'.repeat(81),
          budget: '500 TL',
          deliveryDate: '2026-12-31',
          creatorParticipates: true,
          creatorClue: 'Kitap',
          preventMutualPairs: true,
        },
        'draw_1',
        'A1B2C3',
      ),
    /en fazla 80 karakter/i,
  );

  // Over-limit budget (>40)
  assert.throws(
    () =>
      buildCreateDrawBatchPayloads(
        account,
        {
          title: 'Test Oda',
          budget: 'B'.repeat(41),
          deliveryDate: '2026-12-31',
          creatorParticipates: true,
          creatorClue: 'Kitap',
          preventMutualPairs: true,
        },
        'draw_1',
        'A1B2C3',
      ),
    /Hediye bütçesi en fazla 40 karakter/i,
  );

  // Over-limit deliveryDate (>40)
  assert.throws(
    () =>
      buildCreateDrawBatchPayloads(
        account,
        {
          title: 'Test Oda',
          budget: '500 TL',
          deliveryDate: 'D'.repeat(41),
          creatorParticipates: true,
          creatorClue: 'Kitap',
          preventMutualPairs: true,
        },
        'draw_1',
        'A1B2C3',
      ),
    /Teslim tarihi en fazla 40 karakter/i,
  );

  // Over-limit clue (>300)
  assert.throws(
    () => buildJoinDrawParticipantPayload(account, 'draw_1', 'C'.repeat(301)),
    /Hediye ipucu en fazla 300 karakter/i,
  );

  await assert.rejects(
    () => updateMyDrawClue(account, 'draw_1', 'C'.repeat(301)),
    /Hediye ipucu en fazla 300 karakter/i,
  );

  // Over-limit exclusions (>100) rejected with EXCLUSION_LIMIT
  const tooManyExclusions = Array.from({ length: 101 }, (_, i) => `u${i}->u${i + 1}`);
  await assert.rejects(
    () =>
      updateDrawRulesConfig(account, 'draw_1', {
        preventMutualPairs: true,
        exclusions: tooManyExclusions,
      }),
    (err: unknown) => (err as { code?: string })?.code === 'EXCLUSION_LIMIT',
  );

  // Over-limit or empty tree greeting (>200)
  await assert.rejects(
    () => updateTreeGreeting(account, account.uid, '   '),
    /Karşılama mesajı boş bırakılamaz/i,
  );
  await assert.rejects(
    () => updateTreeGreeting(account, account.uid, 'G'.repeat(201)),
    /en fazla 200 karakter/i,
  );

  // Whitespace-only or over-limit letter (>1000)
  await assert.rejects(
    () =>
      hangLetterOnTreeBatch(account, {
        ownerUid: 'uid_owner_2',
        message: '   \n\t  ',
        style: 'wax-envelope',
      }),
    /boşluk hariç en az 1 karakter/i,
  );
  await assert.rejects(
    () =>
      hangLetterOnTreeBatch(account, {
        ownerUid: 'uid_owner_2',
        message: 'M'.repeat(1001),
        style: 'wax-envelope',
      }),
    /en fazla 1000 karakter/i,
  );
});

test('Unsafe HTML/script payloads are blocked with "Metin alanlarına HTML veya kod eklenemez." across all service actions', async () => {
  const account = {
    uid: 'uid_xss_1',
    username: 'fatih.kaya',
    displayName: 'Fatih Kaya',
    email: 'fatih@example.com',
  };

  assert.throws(
    () =>
      buildCreateDrawBatchPayloads(
        account,
        {
          title: '<script>alert(1)</script>',
          budget: '500 TL',
          deliveryDate: '2026-12-31',
          creatorParticipates: true,
          creatorClue: 'Kitap',
          preventMutualPairs: true,
        },
        'draw_xss',
        'A1B2C3',
      ),
    /Metin alanlarına HTML veya kod eklenemez\./,
  );

  assert.throws(
    () =>
      buildJoinDrawParticipantPayload(
        account,
        'draw_xss',
        '<img src=x onerror=alert(1)>',
      ),
    /Metin alanlarına HTML veya kod eklenemez\./,
  );

  await assert.rejects(
    () => updateMyDrawClue(account, 'draw_xss', 'javascript:alert(1)'),
    /Metin alanlarına HTML veya kod eklenemez\./,
  );

  await assert.rejects(
    () => updateTreeGreeting(account, account.uid, '<svg onload=alert(1)>'),
    /Metin alanlarına HTML veya kod eklenemez\./,
  );

  await assert.rejects(
    () =>
      hangLetterOnTreeBatch(account, {
        ownerUid: 'uid_owner_2',
        message: 'Merhaba <iframe src="https://evil.test"></iframe>',
        style: 'wax-envelope',
      }),
    /Metin alanlarına HTML veya kod eklenemez\./,
  );

  await assert.rejects(
    () =>
      registerWithEmailAndUsername({
        email: 'test@example.com',
        password: 'password123',
        username: 'test.user',
        displayName: '<script>evil()</script>',
      }),
    /Metin alanlarına HTML veya kod eklenemez\./,
  );
});

test('normalizeTreeAtmosphereSettings clamps values and updateTreeSettings / updateUserDisplayName / hangLetterOnTreeBatch enforce ownership & auth', async () => {
  assert.deepEqual(normalizeTreeAtmosphereSettings(undefined), {
    snowDensity: 'normal',
    musicVolume: 0.35,
  });
  assert.deepEqual(
    normalizeTreeAtmosphereSettings({ snowDensity: 'intense', musicVolume: 1.5 }),
    {
      snowDensity: 'intense',
      musicVolume: 1,
    },
  );
  assert.deepEqual(
    normalizeTreeAtmosphereSettings({ snowDensity: 'off', musicVolume: -0.5 }),
    {
      snowDensity: 'off',
      musicVolume: 0,
    },
  );

  const owner = {
    uid: 'uid_tree_owner_1',
    username: 'kuzey.sahibi',
    displayName: 'Kuzey Sahibi',
    email: 'kuzey@example.com',
  };
  const stranger = {
    uid: 'uid_stranger_2',
    username: 'yabanci.ziyaretci',
    displayName: 'Yabancı Ziyaretçi',
    email: 'yabanci@example.com',
  };

  // Stranger cannot edit owner's tree settings
  await assert.rejects(
    () =>
      updateTreeSettings(stranger, owner.uid, {
        snowDensity: 'intense',
        musicVolume: 0.8,
      }),
    (err: unknown) => (err as { code?: string })?.code === 'PERMISSION_DENIED',
  );

  // DisplayName rejects < > characters before hitting Firestore
  await assert.rejects(
    () => updateUserDisplayName(owner, 'Ayşe <Kurucu>'),
    /tek satırlık/i,
  );

  // Self-letter is blocked before hitting Firestore
  await assert.rejects(
    () =>
      hangLetterOnTreeBatch(owner, {
        ownerUid: owner.uid,
        style: 'wax-envelope',
        message: 'Kendime mektup',
      }),
    (err: unknown) => (err as { code?: string })?.code === 'CANNOT_LETTER_OWN_TREE',
  );

  // Without a live Firebase Auth user, Firestore-backed calls reject with NOT_SIGNED_IN (no local fallback)
  await assert.rejects(
    () =>
      createDrawRoom(owner, {
        title: 'Test Odası',
        budget: '500 TL',
        deliveryDate: '2026-12-31',
        creatorParticipates: true,
        creatorClue: 'Kupa',
        preventMutualPairs: true,
      }),
    (err: unknown) => (err as { code?: string })?.code === EXPECTED_NO_SESSION_CODE,
  );
  await assert.rejects(
    () => joinDrawByInviteCode(stranger, { inviteCode: 'K7M9P2' }),
    (err: unknown) => (err as { code?: string })?.code === EXPECTED_NO_SESSION_CODE,
  );
  await assert.rejects(
    () => leaveDrawRoom(stranger, 'draw_1'),
    (err: unknown) => (err as { code?: string })?.code === EXPECTED_NO_SESSION_CODE,
  );
  await assert.rejects(
    () =>
      hangLetterOnTreeBatch(stranger, {
        ownerUid: owner.uid,
        style: 'wax-envelope',
        message: 'Mutlu yıllar! <3',
      }),
    (err: unknown) => (err as { code?: string })?.code === EXPECTED_NO_SESSION_CODE,
  );
});
