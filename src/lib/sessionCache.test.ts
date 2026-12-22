import test from 'node:test';
import assert from 'node:assert/strict';
import { SessionDataCache, SharedListenerHub } from './sessionCache';

test('SessionDataCache stores, serves, patches, and clears in-memory session data on UID switch or sign-out', () => {
  const cache = new SessionDataCache();
  assert.equal(cache.getActiveUid(), null);

  cache.syncActiveUid('uid_alice');
  assert.equal(cache.getActiveUid(), 'uid_alice');

  cache.setUserProfile({
    uid: 'uid_alice',
    username: 'alice',
    displayName: 'Alice',
    email: 'alice@example.com',
  });
  cache.setTree({
    ownerId: 'uid_alice',
    ownerUsername: 'alice',
    ownerDisplayName: 'Alice',
    greeting: 'Mutlu yıllar!',
    snowDensity: 'normal',
    musicVolume: 0.4,
    createdAt: 1000,
  });
  cache.setMySentLetter('uid_alice', 'uid_bob', {
    id: 'uid_alice',
    senderId: 'uid_alice',
    senderDisplayName: 'Alice',
    senderUsername: 'alice',
    message: 'Sevgiler',
    style: 'wax-envelope',
    createdAtMs: 2000,
  });
  cache.setDrawnParticipants('draw_1', [
    {
      drawId: 'draw_1',
      uid: 'uid_alice',
      username: 'alice',
      displayName: 'Alice',
      clue: 'Kahve',
      joinedAtMs: 1000,
    },
  ]);
  cache.setGiftAdvice('k1', { ok: true, ideas: [] });

  assert.equal(cache.getUidByUsername('ALICE'), 'uid_alice');
  assert.equal(cache.getUserProfile('uid_alice')?.displayName, 'Alice');
  assert.equal(cache.getTree('uid_alice')?.greeting, 'Mutlu yıllar!');
  assert.equal(cache.getMySentLetter('uid_alice', 'uid_bob').hit, true);
  assert.equal(cache.getDrawnParticipants('draw_1')?.length, 1);
  assert.ok(cache.getGiftAdvice('k1'));

  cache.patchTree('uid_alice', { greeting: 'Yeni mesaj' });
  assert.equal(cache.getTree('uid_alice')?.greeting, 'Yeni mesaj');

  // Switching UID clears every cached entry belonging to the previous user
  cache.syncActiveUid('uid_bob');
  assert.equal(cache.getActiveUid(), 'uid_bob');
  assert.equal(cache.getUserProfile('uid_alice'), undefined);
  assert.equal(cache.getTree('uid_alice'), undefined);
  assert.equal(cache.getMySentLetter('uid_alice', 'uid_bob').hit, false);
  assert.equal(cache.getDrawnParticipants('draw_1'), undefined);
  assert.equal(cache.getGiftAdvice('k1'), undefined);

  // Explicit clearAll resets activeUid back to null
  cache.clearAll();
  assert.equal(cache.getActiveUid(), null);
});

test('SharedListenerHub deduplicates concurrent subscribers, replays last value, and handles StrictMode remounts without reopening upstream', async () => {
  const hub = new SharedListenerHub(40);
  let upstreamOpens = 0;
  let upstreamCloses = 0;
  const box: { emit: ((val: string) => void) | null } = { emit: null };

  const startUpstream = (emitData: (val: string) => void) => {
    upstreamOpens += 1;
    box.emit = emitData;
    return () => {
      upstreamCloses += 1;
    };
  };

  const receivedA: string[] = [];
  const receivedB: string[] = [];

  const unsubA = hub.subscribe('draws:uid_1', startUpstream, (v) => receivedA.push(v));
  assert.equal(upstreamOpens, 1);
  assert.equal(hub.getActiveChannelCount(), 1);

  box.emit?.('snap-1');
  assert.deepEqual(receivedA, ['snap-1']);

  // Second subscriber on the same key reuses the single upstream listener and gets latest snapshot immediately
  const unsubB = hub.subscribe('draws:uid_1', startUpstream, (v) => receivedB.push(v));
  assert.equal(upstreamOpens, 1);
  assert.deepEqual(receivedB, ['snap-1']);

  // Simulate React StrictMode unmount + immediate remount within grace period
  unsubA();
  unsubB();
  assert.equal(upstreamCloses, 0);

  const receivedC: string[] = [];
  const unsubC = hub.subscribe('draws:uid_1', startUpstream, (v) => receivedC.push(v));
  assert.equal(upstreamOpens, 1, 'remount within grace period must reuse upstream');
  assert.deepEqual(receivedC, ['snap-1']);

  // Flush immediately (e.g. sign-out) tears down upstream synchronously without waiting for grace timer
  unsubC();
  hub.flushAllImmediately();
  assert.equal(upstreamCloses, 1);
  assert.equal(hub.getActiveChannelCount(), 0);
});

test('clearAppStoragePreservingLanguage wipes sessionStorage and user-specific localStorage while preserving language preference', async () => {
  const { LANGUAGE_STORAGE_KEY } = await import('./i18n');
  const { clearAppStoragePreservingLanguage } = await import('./drawService');

  const createMemoryStorage = (initial: Record<string, string>) => {
    const map = new Map<string, string>(Object.entries(initial));
    return {
      get length() {
        return map.size;
      },
      key(index: number) {
        return Array.from(map.keys())[index] ?? null;
      },
      getItem(key: string) {
        return map.get(key) ?? null;
      },
      setItem(key: string, value: string) {
        map.set(key, value);
      },
      removeItem(key: string) {
        map.delete(key);
      },
      clear() {
        map.clear();
      },
    };
  };

  const fakeSession = createMemoryStorage({
    kuzey_cekilisi_pending_invite: 'ABC123',
    draft_letter: 'secret',
  });
  const fakeLocal = createMemoryStorage({
    [LANGUAGE_STORAGE_KEY]: 'de',
    kuzey_cekilisi_tree_read_letters_uid1: '["letter_1"]',
    kuzey_gift_rl_uid1: '[1700000000000]',
    kuzey_cekilisi_pending_invite: 'ABC123',
  });

  clearAppStoragePreservingLanguage({
    sessionStorage: fakeSession,
    localStorage: fakeLocal,
  });

  assert.equal(fakeSession.length, 0);
  assert.equal(fakeLocal.getItem(LANGUAGE_STORAGE_KEY), 'de');
  assert.equal(fakeLocal.getItem('kuzey_cekilisi_tree_read_letters_uid1'), null);
  assert.equal(fakeLocal.getItem('kuzey_gift_rl_uid1'), null);
  assert.equal(fakeLocal.getItem('kuzey_cekilisi_pending_invite'), null);
  assert.equal(fakeLocal.length, 1);
});
