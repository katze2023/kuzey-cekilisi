/**
 * Pure in-memory session cache and deduplicated listener hub for Firestore reads.
 *
 * Design invariants:
 * - Strictly in-memory (NO IndexedDB / persistentLocalCache).
 * - Cleared immediately on sign-out, account deletion, or active UID switch.
 * - Deduplicates concurrent subscriptions by logical key (e.g. StrictMode double-mount)
 *   so at most ONE Firestore `onSnapshot` listener is open per document/query per screen.
 */

export interface CachedTreeOwnerData {
  ownerId: string;
  ownerUsername: string;
  ownerDisplayName: string;
  greeting: string;
  snowDensity?: 'off' | 'normal' | 'intense';
  musicVolume?: number;
  createdAt?: number;
}

export interface CachedUserProfile {
  uid: string;
  username: string;
  displayName: string;
  email: string;
}

export interface CachedSentLetter {
  id: string;
  senderId: string;
  senderDisplayName: string;
  senderUsername: string;
  message: string;
  style: string;
  createdAtMs: number;
  updatedAtMs?: number;
}

export interface CachedParticipant {
  drawId: string;
  uid: string;
  username: string;
  displayName: string;
  clue: string;
  joinedAtMs: number;
}

export class SessionDataCache {
  private activeUid: string | null = null;
  private userProfiles = new Map<string, CachedUserProfile>();
  private usernameToUid = new Map<string, string>();
  private trees = new Map<string, CachedTreeOwnerData>();
  private mySentLetters = new Map<string, CachedSentLetter | null>();
  private drawnParticipants = new Map<string, CachedParticipant[]>();
  private giftAdvice = new Map<string, unknown>();

  public getActiveUid(): string | null {
    return this.activeUid;
  }

  public syncActiveUid(nextUid: string | null): void {
    if (this.activeUid !== nextUid) {
      this.clearAll();
      this.activeUid = nextUid;
    }
  }

  public clearAll(): void {
    this.activeUid = null;
    this.userProfiles.clear();
    this.usernameToUid.clear();
    this.trees.clear();
    this.mySentLetters.clear();
    this.drawnParticipants.clear();
    this.giftAdvice.clear();
  }

  public getUserProfile(uid: string): CachedUserProfile | undefined {
    return this.userProfiles.get(uid);
  }

  public setUserProfile(profile: CachedUserProfile): void {
    this.activeUid = profile.uid;
    this.userProfiles.set(profile.uid, profile);
    if (profile.username) {
      this.usernameToUid.set(profile.username.toLowerCase(), profile.uid);
    }
  }

  public getUidByUsername(usernameLower: string): string | undefined {
    return this.usernameToUid.get(usernameLower.toLowerCase());
  }

  public setUidForUsername(usernameLower: string, uid: string): void {
    if (!usernameLower || !uid) return;
    this.usernameToUid.set(usernameLower.toLowerCase(), uid);
  }

  public deleteUsername(usernameLower: string): void {
    if (!usernameLower) return;
    this.usernameToUid.delete(usernameLower.toLowerCase());
  }

  public getTree(ownerUid: string): CachedTreeOwnerData | undefined {
    return this.trees.get(ownerUid);
  }

  public setTree(tree: CachedTreeOwnerData): void {
    this.trees.set(tree.ownerId, tree);
    if (tree.ownerUsername) {
      this.usernameToUid.set(tree.ownerUsername.toLowerCase(), tree.ownerId);
    }
  }

  public patchTree(ownerUid: string, patch: Partial<CachedTreeOwnerData>): void {
    const existing = this.trees.get(ownerUid);
    if (!existing) return;
    const updated: CachedTreeOwnerData = { ...existing, ...patch };
    this.trees.set(ownerUid, updated);
    if (patch.ownerUsername) {
      this.usernameToUid.set(patch.ownerUsername.toLowerCase(), ownerUid);
    }
  }

  public getMySentLetter(
    senderUid: string,
    ownerUid: string,
  ): { hit: boolean; value: CachedSentLetter | null } {
    const key = `${senderUid}:${ownerUid}`;
    if (!this.mySentLetters.has(key)) {
      return { hit: false, value: null };
    }
    return { hit: true, value: this.mySentLetters.get(key) ?? null };
  }

  public setMySentLetter(
    senderUid: string,
    ownerUid: string,
    letter: CachedSentLetter | null,
  ): void {
    this.mySentLetters.set(`${senderUid}:${ownerUid}`, letter);
  }

  public invalidateMySentLetter(senderUid: string, ownerUid: string): void {
    this.mySentLetters.delete(`${senderUid}:${ownerUid}`);
  }

  public getDrawnParticipants(drawId: string): CachedParticipant[] | undefined {
    return this.drawnParticipants.get(drawId);
  }

  public setDrawnParticipants(drawId: string, participants: CachedParticipant[]): void {
    this.drawnParticipants.set(drawId, participants);
  }

  public getGiftAdvice<T>(cacheKey: string): T | undefined {
    return this.giftAdvice.get(cacheKey) as T | undefined;
  }

  public setGiftAdvice<T>(cacheKey: string, value: T): void {
    this.giftAdvice.set(cacheKey, value);
  }

  public clearGiftAdvice(): void {
    this.giftAdvice.clear();
  }
}

interface ListenerSubscriber<T, E> {
  onData: (data: T) => void;
  onError?: (err: E) => void;
}

interface SharedChannel<T, E> {
  key: string;
  subscribers: Set<ListenerSubscriber<T, E>>;
  hasValue: boolean;
  lastValue: T | undefined;
  stopUpstream: () => void;
  teardownTimer: ReturnType<typeof setTimeout> | null;
}

/**
 * Coordinates reference-counted live subscriptions so multiple mounts or React StrictMode
 * double-invocations share a single upstream Firestore listener without duplicate reads.
 */
export class SharedListenerHub {
  private channels = new Map<string, SharedChannel<unknown, unknown>>();
  private readonly teardownGraceMs: number;

  constructor(teardownGraceMs = 80) {
    this.teardownGraceMs = teardownGraceMs;
  }

  public subscribe<T, E = unknown>(
    key: string,
    startUpstream: (
      emitData: (value: T) => void,
      emitError: (err: E) => void,
    ) => () => void,
    onData: (value: T) => void,
    onError?: (err: E) => void,
  ): () => void {
    let channel = this.channels.get(key) as SharedChannel<T, E> | undefined;

    if (!channel) {
      const subscribers = new Set<ListenerSubscriber<T, E>>();
      const created: SharedChannel<T, E> = {
        key,
        subscribers,
        hasValue: false,
        lastValue: undefined,
        stopUpstream: () => {},
        teardownTimer: null,
      };
      this.channels.set(key, created as SharedChannel<unknown, unknown>);

      const emitData = (value: T) => {
        created.hasValue = true;
        created.lastValue = value;
        for (const sub of Array.from(created.subscribers)) {
          sub.onData(value);
        }
      };

      const emitError = (err: E) => {
        for (const sub of Array.from(created.subscribers)) {
          sub.onError?.(err);
        }
      };

      created.stopUpstream = startUpstream(emitData, emitError);
      channel = created;
    } else if (channel.teardownTimer !== null) {
      clearTimeout(channel.teardownTimer);
      channel.teardownTimer = null;
    }

    const subscriber: ListenerSubscriber<T, E> = { onData, onError };
    channel.subscribers.add(subscriber);

    // Replay latest cached snapshot immediately to newly attached subscriber
    if (channel.hasValue) {
      onData(channel.lastValue as T);
    }

    let released = false;
    return () => {
      if (released) return;
      released = true;
      const active = this.channels.get(key);
      if (!active) return;
      active.subscribers.delete(subscriber as ListenerSubscriber<unknown, unknown>);

      if (active.subscribers.size === 0 && active.teardownTimer === null) {
        if (this.teardownGraceMs <= 0) {
          this.disposeChannel(key);
        } else {
          active.teardownTimer = setTimeout(() => {
            const current = this.channels.get(key);
            if (current && current.subscribers.size === 0) {
              this.disposeChannel(key);
            }
          }, this.teardownGraceMs);
        }
      }
    };
  }

  public disposeChannel(key: string): void {
    const channel = this.channels.get(key);
    if (!channel) return;
    if (channel.teardownTimer !== null) {
      clearTimeout(channel.teardownTimer);
      channel.teardownTimer = null;
    }
    this.channels.delete(key);
    try {
      channel.stopUpstream();
    } catch {
      // Ignore upstream cleanup errors
    }
  }

  public flushAllImmediately(): void {
    for (const key of Array.from(this.channels.keys())) {
      this.disposeChannel(key);
    }
  }

  public getActiveChannelCount(): number {
    return this.channels.size;
  }
}

export const sessionDataCache = new SessionDataCache();
export const sharedListenerHub = new SharedListenerHub(80);
