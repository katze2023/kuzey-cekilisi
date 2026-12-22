import {
  EmailAuthProvider,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  reauthenticateWithRedirect,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updatePassword,
  updateProfile,
  verifyBeforeUpdateEmail,
} from 'firebase/auth';
import {
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { DEFAULT_VOLUME, clampVolume } from './audioEngine';
import { clearGiftAdviceCache, resetGiftRateLimitForTests } from './giftAdvisor';
import { LANGUAGE_STORAGE_KEY, SUPPORTED_LANGUAGES, getActiveLanguage } from './i18n';
import {
  DEFAULT_TREE_GREETING,
  FIELD_LIMITS,
  INVITE_CODE_REGEX,
  OperationType,
  ServiceError,
  auth,
  db,
  firebaseConfig,
  generateInviteCode,
  handleFirestoreError,
  isFirebaseConfigured,
  isValidEmailFormat,
  isValidInviteCode,
  normalizeEmail,
  normalizeInviteCode,
  normalizeUsername,
  validateUsername,
} from './firebase';
import {
  SanitizeError,
  UNSAFE_PAYLOAD_ERROR,
  assertNoUnsafePayload,
  assertSafeSingleLine,
  containsUnsafePayload,
  sanitizePlainText,
} from './sanitize';
import {
  SolverError,
  assertValidDrawBijection,
  buildSealPairs,
  getMinParticipantsForConfig,
  solveSecretSantaById,
  validateDrawResult,
  type IdExclusionRule,
} from './solver';
import {
  LETTER_EDIT_DEADLINE_MS,
  TREE_UNLOCK_EPOCH_MS,
  isValidLetterOrnamentStyle,
  type LetterOrnamentStyle,
} from './treeLock';
import { sessionDataCache, sharedListenerHub } from './sessionCache';

export type TreeSnowDensity = 'normal' | 'intense' | 'off';

export interface TreeAtmosphereSettings {
  snowDensity: TreeSnowDensity;
  musicVolume: number;
}

export const DEFAULT_TREE_SETTINGS: TreeAtmosphereSettings = {
  snowDensity: 'normal',
  musicVolume: DEFAULT_VOLUME,
};

export function isValidTreeSnowDensity(value: unknown): value is TreeSnowDensity {
  return value === 'normal' || value === 'intense' || value === 'off';
}

export function normalizeTreeAtmosphereSettings(
  input?: {
    snowDensity?: unknown;
    musicVolume?: unknown;
  } | null,
): TreeAtmosphereSettings {
  const snowDensity: TreeSnowDensity = isValidTreeSnowDensity(input?.snowDensity)
    ? input.snowDensity
    : DEFAULT_TREE_SETTINGS.snowDensity;

  const rawVolume =
    typeof input?.musicVolume === 'number'
      ? input.musicVolume
      : typeof input?.musicVolume === 'string' && input.musicVolume.trim() !== ''
        ? Number(input.musicVolume)
        : DEFAULT_TREE_SETTINGS.musicVolume;

  const musicVolume = Math.round(clampVolume(rawVolume) * 100) / 100;
  return { snowDensity, musicVolume };
}

export interface UserAccount {
  uid: string;
  username: string;
  displayName: string;
  email: string;
}

export interface TreeRecord {
  ownerId: string;
  ownerUsername: string;
  ownerDisplayName: string;
  greeting: string;
  snowDensity?: TreeSnowDensity;
  musicVolume?: number;
  createdAt?: number;
}

export interface TreeOrnamentRecord {
  id: string;
  style: LetterOrnamentStyle;
  createdAtMs: number;
}

export interface TreeLetterSecretRecord {
  id: string;
  senderId: string;
  senderDisplayName: string;
  senderUsername: string;
  message: string;
  style: LetterOrnamentStyle;
  createdAtMs: number;
  updatedAtMs?: number;
}

export interface DrawRoomRecord {
  id: string;
  title: string;
  budget: string;
  deliveryDate: string;
  inviteCode: string;
  creatorUid: string;
  creatorUsername: string;
  creatorDisplayName: string;
  status: 'open' | 'drawn';
  preventMutualPairs: boolean;
  memberUids: string[];
  participantUids: string[];
  exclusions: string[];
  createdAtMs: number;
}

export interface DrawParticipantRecord {
  drawId: string;
  uid: string;
  username: string;
  displayName: string;
  clue: string;
  joinedAtMs: number;
}

export interface DrawAssignmentRecord {
  drawId: string;
  giverUid: string;
  giverUsername: string;
  giverDisplayName: string;
  receiverUid: string;
  receiverUsername: string;
  receiverDisplayName: string;
  receiverClue: string;
  eventTitle: string;
  budget: string;
  deliveryDate: string;
  createdAtMs: number;
}

export interface ExclusionEntry {
  raw: string;
  fromUid: string;
  toUid: string;
  bidirectional: boolean;
}

/**
 * Encodes & decodes exclusion strings stored in draw.exclusions ('uidA->uidB' or 'uidA<->uidB').
 */
export function encodeExclusion(
  fromUid: string,
  toUid: string,
  bidirectional: boolean,
): string {
  return `${fromUid}${bidirectional ? '<->' : '->'}${toUid}`;
}

export function decodeExclusion(raw: string): ExclusionEntry | null {
  if (raw.includes('<->')) {
    const [fromUid, toUid] = raw.split('<->');
    if (fromUid && toUid && fromUid !== toUid) {
      return { raw, fromUid, toUid, bidirectional: true };
    }
    return null;
  }
  if (raw.includes('->')) {
    const [fromUid, toUid] = raw.split('->');
    if (fromUid && toUid && fromUid !== toUid) {
      return { raw, fromUid, toUid, bidirectional: false };
    }
    return null;
  }
  return null;
}

function toMillis(val: unknown): number {
  if (!val) return Date.now();
  if (typeof val === 'number') return val;
  if (typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  return Date.now();
}

let isRegistrationInFlight = false;
let pendingRegistrationUid: string | null = null;
let isDeletingAccount = false;

const activeSnapshotUnsubscribes = new Set<() => void>();

export function isAccountDeletionInProgress(): boolean {
  return isDeletingAccount;
}

export function registerActiveSnapshot(unsub: () => void): () => void {
  let called = false;
  const wrapped = () => {
    if (called) return;
    called = true;
    activeSnapshotUnsubscribes.delete(wrapped);
    try {
      unsub();
    } catch {
      // Ignore listener teardown errors
    }
  };
  activeSnapshotUnsubscribes.add(wrapped);
  return wrapped;
}

export function cancelAllActiveSnapshots(): void {
  sharedListenerHub.flushAllImmediately();
  const snapshots = Array.from(activeSnapshotUnsubscribes);
  activeSnapshotUnsubscribes.clear();
  for (const unsub of snapshots) {
    try {
      unsub();
    } catch {
      // Ignore listener teardown errors
    }
  }
}

export function setAccountDeletionInProgress(inProgress: boolean): void {
  isDeletingAccount = inProgress;
  if (inProgress) {
    cancelAllActiveSnapshots();
  }
}

function hasAuthenticatedNonAnonymousUser(): boolean {
  return Boolean(
    isFirebaseConfigured &&
      db &&
      auth &&
      auth.currentUser &&
      !auth.currentUser.isAnonymous,
  );
}

function requireAuthenticatedFirestore(expectedUid?: string): { uid: string } {
  if (!isFirebaseConfigured || !db || !auth) {
    throw new ServiceError(
      'OFFLINE',
      'Sunucuya şu an ulaşılamıyor. İnternet bağlantını kontrol edip tekrar dene.',
    );
  }
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.isAnonymous) {
    throw new ServiceError(
      'NOT_SIGNED_IN',
      'Bu işlemi yapmak için önce giriş yapmalısınız.',
    );
  }
  if (expectedUid && currentUser.uid !== expectedUid) {
    throw new ServiceError(
      'NOT_SIGNED_IN',
      'Oturum kimliği doğrulanamadı. Lütfen sayfayı yenileyip tekrar giriş yapın.',
    );
  }
  return { uid: currentUser.uid };
}

function isNetworkOrOfflineError(err: unknown): boolean {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '').toLowerCase()
      : '';
  const msg = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();
  return (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    msg.includes('client is offline') ||
    msg.includes('network') ||
    msg.includes('firestore_timeout')
  );
}

function withFirestoreTimeout<T>(promise: Promise<T>, timeoutMs = 8000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('FIRESTORE_TIMEOUT'));
    }, timeoutMs);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

// ============================================================================
// Authentication & Atomic Registration (writeBatch: usernames + users + trees)
// ============================================================================

export function subscribeToAuthAccount(
  onChange: (account: UserAccount | null, isReady: boolean) => void,
): () => void {
  let firebaseActiveUser: UserAccount | null = null;
  let firebaseResolved = !isFirebaseConfigured;
  let authEventSeq = 0;
  let lastAuthenticatedUid: string | null = null;

  const emit = () => {
    if (isDeletingAccount) {
      return;
    }
    if (firebaseActiveUser && auth?.currentUser && !auth.currentUser.isAnonymous) {
      onChange(firebaseActiveUser, true);
      return;
    }
    onChange(null, firebaseResolved);
  };

  if (!isFirebaseConfigured || !auth || !db) {
    firebaseResolved = true;
    emit();
    return () => {};
  }

  const unsubFirebase = onAuthStateChanged(auth, async (fbUser) => {
    const seq = ++authEventSeq;
    if (!fbUser) {
      firebaseActiveUser = null;
      firebaseResolved = true;
      if (lastAuthenticatedUid !== null) {
        clearUserSessionState();
        lastAuthenticatedUid = null;
      } else {
        cancelAllActiveSnapshots();
        sessionDataCache.clearAll();
        clearGiftAdviceCache();
      }
      if (!isDeletingAccount) {
        emit();
      }
      return;
    }

    // Updated Firestore security rules forbid anonymous users from accessing any data.
    if (fbUser.isAnonymous) {
      firebaseActiveUser = null;
      firebaseResolved = true;
      clearUserSessionState();
      lastAuthenticatedUid = null;
      void firebaseSignOut(auth).catch(() => {});
      if (!isDeletingAccount) {
        emit();
      }
      return;
    }

    // While account deletion or atomic registration is in progress, never read/recreate profile documents
    if (isDeletingAccount) {
      return;
    }

    if (isRegistrationInFlight || (pendingRegistrationUid && pendingRegistrationUid === fbUser.uid)) {
      return;
    }

    // On account switch on the same device (uidA -> uidB), wipe all previous-user listeners, caches, and storage
    if (lastAuthenticatedUid !== null && lastAuthenticatedUid !== fbUser.uid) {
      clearUserSessionState();
    }
    lastAuthenticatedUid = fbUser.uid;

    // Clear previous account's session cache if UID changed
    sessionDataCache.syncActiveUid(fbUser.uid);

    // Serve own user profile from in-memory session cache if already loaded for this UID
    const cachedProfile = sessionDataCache.getUserProfile(fbUser.uid);
    if (cachedProfile) {
      firebaseActiveUser = cachedProfile;
      firebaseResolved = true;
      emit();
      return;
    }

    try {
      const userDocRef = doc(db, 'users', fbUser.uid);
      const snap = await withFirestoreTimeout(getDoc(userDocRef), 6000);
      if (seq !== authEventSeq || auth.currentUser?.uid !== fbUser.uid || isDeletingAccount) return;
      if (snap.exists()) {
        const data = snap.data();
        const authEmail = sanitizePlainText(
          String(fbUser.email || '').toLowerCase(),
          FIELD_LIMITS.EMAIL_MAX,
          false,
        );
        const storedEmail = sanitizePlainText(
          String(data.email || '').toLowerCase(),
          FIELD_LIMITS.EMAIL_MAX,
          false,
        );
        let resolvedEmail = storedEmail || authEmail;

        // If user verified a new email via verifyBeforeUpdateEmail, sync users/{uid}.email automatically
        if (authEmail && authEmail !== storedEmail) {
          resolvedEmail = authEmail;
          void updateDoc(userDocRef, {
            email: authEmail,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }

        firebaseActiveUser = {
          uid: fbUser.uid,
          username: normalizeUsername(String(data.username || '')),
          displayName: String(data.displayName || fbUser.displayName || ''),
          email: resolvedEmail,
        };
        sessionDataCache.setUserProfile(firebaseActiveUser);
      } else {
        firebaseActiveUser = {
          uid: fbUser.uid,
          username: normalizeUsername(fbUser.email?.split('@')[0] || 'kullanici'),
          displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Kullanıcı',
          email: fbUser.email || '',
        };
      }
    } catch {
      if (seq !== authEventSeq || auth.currentUser?.uid !== fbUser.uid || isDeletingAccount) return;
      firebaseActiveUser = {
        uid: fbUser.uid,
        username: normalizeUsername(fbUser.email?.split('@')[0] || 'kullanici'),
        displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Kullanıcı',
        email: fbUser.email || '',
      };
    }
    firebaseResolved = true;
    emit();
  });

  // Safety fallback so initial auth readiness never hangs indefinitely
  const readyTimer = setTimeout(() => {
    if (!firebaseResolved) {
      firebaseResolved = true;
      emit();
    }
  }, 6000);

  return () => {
    clearTimeout(readyTimer);
    unsubFirebase();
  };
}

/**
 * Registers a user with Display Name, Unique Lowercase Username (^[a-z0-9._-]{3,20}$), Email, and Password.
 * Executes Firebase Auth creation first (no unauthenticated usernames read), then commits a single atomic writeBatch:
 * 1. usernames/{usernameLower} ({ uid, username: usernameLower, displayName, createdAt: serverTimestamp() }) — NO email!
 * 2. users/{uid} ({ username: usernameLower, displayName, email, createdAt: serverTimestamp() })
 * 3. trees/{uid} ({ ownerId: uid, ownerUsername: usernameLower, ownerDisplayName: displayName, greeting, snowDensity, musicVolume, createdAt: serverTimestamp() })
 */
export async function registerWithEmailAndUsername(input: {
  displayName: string;
  username: string;
  email: string;
  password: string;
}): Promise<UserAccount> {
  assertSafeSingleLine(input.displayName, input.username, input.email);

  const cleanedDisplayName = sanitizePlainText(input.displayName, Number.POSITIVE_INFINITY, false);
  const email = sanitizePlainText(input.email, Number.POSITIVE_INFINITY, false).toLowerCase();
  const password = input.password;

  if (!cleanedDisplayName) {
    throw new ServiceError('DISPLAY_NAME_REQUIRED', 'Lütfen görünen adınızı girin.');
  }
  if (cleanedDisplayName.length > FIELD_LIMITS.DISPLAY_NAME_MAX) {
    throw new ServiceError(
      'DISPLAY_NAME_INVALID',
      `Görünen ad en fazla ${FIELD_LIMITS.DISPLAY_NAME_MAX} karakter olabilir.`,
    );
  }
  const displayName = sanitizePlainText(cleanedDisplayName, FIELD_LIMITS.DISPLAY_NAME_MAX, false);
  const usernameCheck = validateUsername(sanitizePlainText(input.username, 60, false));
  if (!usernameCheck.valid) {
    throw new ServiceError(
      usernameCheck.code || 'USERNAME_INVALID',
      usernameCheck.error || 'Geçersiz kullanıcı adı.',
    );
  }
  const usernameLower = usernameCheck.normalized;

  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    throw new ServiceError('INVALID_EMAIL', 'Lütfen geçerli bir e-posta adresi girin.');
  }
  if (email.length > FIELD_LIMITS.EMAIL_MAX) {
    throw new ServiceError(
      'INVALID_EMAIL',
      `E-posta adresi en fazla ${FIELD_LIMITS.EMAIL_MAX} karakter olabilir.`,
    );
  }
  if (password.length < 6) {
    throw new ServiceError('WEAK_PASSWORD', 'Şifreniz en az 6 karakter olmalıdır.');
  }

  if (!isFirebaseConfigured || !db || !auth) {
    throw new ServiceError(
      'OFFLINE',
      'Sunucuya şu an ulaşılamıyor. İnternet bağlantını kontrol edip tekrar dene.',
    );
  }

  // 1. Create Firebase Auth user first (usernames/{usernameLower} requires isSignedIn())
  isRegistrationInFlight = true;
  let credential;
  try {
    credential = await createUserWithEmailAndPassword(auth, email, password);
  } catch (createErr) {
    isRegistrationInFlight = false;
    throw mapFirebaseAuthErrorToServiceError(createErr, 'Kayıt sırasında bir hata oluştu.');
  }

  const uid = credential.user.uid;
  pendingRegistrationUid = uid;

  try {
    await updateProfile(credential.user, { displayName }).catch(() => {});

    // 2. Single atomic writeBatch for usernames/{usernameLower}, users/{uid}, and trees/{uid}
    const batch = writeBatch(db);
    const usernameRef = doc(db, 'usernames', usernameLower);
    const userRef = doc(db, 'users', uid);
    const treeRef = doc(db, 'trees', uid);

    batch.set(usernameRef, {
      uid,
      username: usernameLower,
      displayName,
      createdAt: serverTimestamp(),
    });

    batch.set(userRef, {
      username: usernameLower,
      displayName,
      email,
      createdAt: serverTimestamp(),
    });

    batch.set(treeRef, {
      ownerId: uid,
      ownerUsername: usernameLower,
      ownerDisplayName: displayName,
      greeting: DEFAULT_TREE_GREETING,
      snowDensity: DEFAULT_TREE_SETTINGS.snowDensity,
      musicVolume: DEFAULT_TREE_SETTINGS.musicVolume,
      createdAt: serverTimestamp(),
    });

    try {
      await withFirestoreTimeout(batch.commit(), 10000);
    } catch (batchErr) {
      // Clean up newly created Auth user so retrying with a different username won't hit auth/email-already-in-use
      await deleteUser(credential.user).catch(() => {});

      const errCode = (batchErr as { code?: string })?.code ?? '';
      if (isPermissionDeniedError(batchErr) || errCode === 'already-exists') {
        throw new ServiceError(
          'USERNAME_TAKEN',
          'Bu kullanıcı adı alınmış, başka bir tane dene',
        );
      }
      try {
        handleFirestoreError(batchErr, OperationType.WRITE, `users/${uid}`);
      } catch (wrappedErr) {
        throw createFirestoreServiceError(
          wrappedErr,
          'Kayıt tamamlanırken bir hata oluştu. Lütfen tekrar dene.',
        );
      }
    }
  } finally {
    isRegistrationInFlight = false;
    pendingRegistrationUid = null;
  }

  const registeredAccount: UserAccount = {
    uid,
    username: usernameLower,
    displayName,
    email,
  };
  sessionDataCache.setUserProfile(registeredAccount);
  return registeredAccount;
}

/**
 * Signs in a user using Email + Password.
 * Under updated Firestore rules, unauthenticated users cannot read `usernames/*`,
 * so signing in strictly requires an email address.
 */
export async function loginWithEmailOrUsername(input: {
  identifier: string;
  password: string;
}): Promise<UserAccount> {
  if (containsUnsafePayload(input.identifier)) {
    throw new SanitizeError('UNSAFE_TEXT', UNSAFE_PAYLOAD_ERROR);
  }
  const rawIdentifier = sanitizePlainText(input.identifier, FIELD_LIMITS.EMAIL_MAX, false);
  const password = input.password;

  if (!rawIdentifier) {
    throw new ServiceError('EMAIL_REQUIRED', 'Lütfen e-posta adresinizi girin.');
  }
  if (!password) {
    throw new ServiceError('PASSWORD_REQUIRED', 'Lütfen şifrenizi girin.');
  }

  if (!rawIdentifier.includes('@')) {
    throw new ServiceError(
      'EMAIL_LOGIN_REQUIRED',
      'Güvenlik kuralları gereği giriş için lütfen kullanıcı adı yerine e-posta adresinizi girin.',
    );
  }

  const resolvedEmail = rawIdentifier.toLowerCase();

  if (!isFirebaseConfigured || !auth || !db) {
    throw new ServiceError(
      'OFFLINE',
      'Sunucuya şu an ulaşılamıyor. İnternet bağlantını kontrol edip tekrar dene.',
    );
  }

  let cred;
  try {
    cred = await signInWithEmailAndPassword(auth, resolvedEmail, password);
  } catch (authErr) {
    const code = (authErr as { code?: string })?.code ?? '';
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found'
    ) {
      throw new ServiceError('INVALID_CREDENTIALS', 'E-posta veya şifre hatalı.');
    }
    throw mapFirebaseAuthErrorToServiceError(authErr, 'Giriş yapılamadı. Lütfen tekrar dene.');
  }

  if (cred.user.isAnonymous) {
    await firebaseSignOut(auth).catch(() => {});
    throw new ServiceError('NOT_SIGNED_IN', 'Anonim oturum desteklenmiyor. Lütfen hesabınla giriş yap.');
  }

  try {
    const userDocRef = doc(db, 'users', cred.user.uid);
    const userSnap = await withFirestoreTimeout(getDoc(userDocRef), 6000);
    if (userSnap.exists()) {
      const d = userSnap.data();
      const authEmail = sanitizePlainText(
        String(cred.user.email || resolvedEmail).toLowerCase(),
        FIELD_LIMITS.EMAIL_MAX,
        false,
      );
      const storedEmail = sanitizePlainText(
        String(d.email || '').toLowerCase(),
        FIELD_LIMITS.EMAIL_MAX,
        false,
      );
      let finalEmail = storedEmail || authEmail;
      if (authEmail && authEmail !== storedEmail) {
        finalEmail = authEmail;
        void updateDoc(userDocRef, {
          email: authEmail,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }

      return {
        uid: cred.user.uid,
        username: normalizeUsername(String(d.username || '')),
        displayName: String(d.displayName || cred.user.displayName || ''),
        email: finalEmail,
      };
    }
  } catch (profileErr) {
    if (isPermissionDeniedError(profileErr)) {
      throw createFirestoreServiceError(
        profileErr,
        'Profil bilgileri okunurken yetki hatası oluştu.',
        'PERMISSION_DENIED',
      );
    }
  }

  return {
    uid: cred.user.uid,
    username: normalizeUsername(cred.user.email?.split('@')[0] || 'kullanici'),
    displayName: cred.user.displayName || 'Kullanıcı',
    email: cred.user.email || resolvedEmail,
  };
}

export class GoogleAuthActionError extends Error {
  code?: string;
  unauthorizedDomain?: string;

  constructor(
    message: string,
    options?: { code?: string; unauthorizedDomain?: string },
  ) {
    super(message);
    this.name = 'GoogleAuthActionError';
    this.code = options?.code;
    this.unauthorizedDomain = options?.unauthorizedDomain;
  }
}

/**
 * Generates a guaranteed valid USERNAME_REGEX candidate from a Google account's email and uid.
 */
export function buildGoogleUsernameCandidate(
  email: string,
  uid: string,
  attempt = 0,
): string {
  const localPart = email.split('@')[0] ?? '';
  const sanitizedBase = localPart
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 14);
  const safeBase =
    sanitizedBase.length >= 3 ? sanitizedBase : `${sanitizedBase || 'kuzey'}123`.slice(0, 14);
  if (attempt === 0) {
    return safeBase;
  }
  const uidChunk =
    uid
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 4) || '2026';
  const suffix = attempt === 1 ? uidChunk : `${uidChunk.slice(0, 3)}${attempt}`;
  return `${safeBase.slice(0, FIELD_LIMITS.USERNAME_MAX - suffix.length - 1)}_${suffix}`;
}

/**
 * Translates Firebase Google Auth errors into clear, actionable user messages without leaking raw SDK strings.
 */
export function formatGoogleAuthError(
  error: unknown,
  context?: { hostname?: string; projectId?: string },
): {
  message: string;
  code?: string;
  unauthorizedDomain?: string;
} {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';
  const rawMessage = error instanceof Error ? error.message : String(error ?? '');
  const hostname =
    context?.hostname ||
    (typeof window !== 'undefined' ? window.location.hostname : '');
  const projectId = context?.projectId || firebaseConfig.projectId || '';

  if (
    code === 'auth/unauthorized-domain' ||
    rawMessage.includes('auth/unauthorized-domain')
  ) {
    const projectHint = projectId ? `"${projectId}" Firebase projesinin ` : 'Firebase projesinin ';
    const domainHint = hostname ? `(${hostname}) ` : '';
    return {
      code: 'auth/unauthorized-domain',
      unauthorizedDomain: hostname || undefined,
      message: `Bu alan adı ${domainHint}${projectHint}Authentication → Settings → Authorized domains (Yetkili alan adları) listesinde tanımlı değil. Alan adını listeye ekledikten sonra tekrar deneyin.`,
    };
  }

  if (
    code === 'auth/operation-not-allowed' ||
    rawMessage.includes('OPERATION_NOT_ALLOWED')
  ) {
    const projectHint = projectId ? `"${projectId}" Firebase projesinde ` : 'Firebase projesinde ';
    return {
      code: 'auth/operation-not-allowed',
      message: `${projectHint}Google ile giriş sağlayıcısı henüz etkin değil. Firebase Console → Authentication → Sign-in method bölümünden Google sağlayıcısını etkinleştirin.`,
    };
  }

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return {
      code,
      message: 'Google giriş penceresi tamamlanmadan kapatıldı. Tekrar deneyebilirsiniz.',
    };
  }

  if (code === 'auth/popup-blocked') {
    return {
      code,
      message:
        'Tarayıcı Google giriş penceresini engelledi. Lütfen bu site için açılır pencerelere izin verip tekrar deneyin.',
    };
  }

  if (code === 'auth/account-exists-with-different-credential') {
    return {
      code,
      message:
        'Bu e-posta adresi farklı bir giriş yöntemiyle kayıtlı. Lütfen e-posta ve şifrenizle giriş yapın.',
    };
  }

  if (code === 'auth/network-request-failed') {
    return {
      code,
      message: 'Ağ bağlantısı kurulamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.',
    };
  }

  return {
    code: code || undefined,
    message:
      'Google ile giriş yapılamadı. Lütfen tekrar deneyin veya e-posta ile devam edin.',
  };
}

/**
 * Signs in with Google Popup and initializes usernames/{usernameLower}, users/{uid}, and trees/{uid} via writeBatch if new.
 */
export async function loginWithGooglePopup(): Promise<UserAccount> {
  if (!isFirebaseConfigured || !auth || !db) {
    throw new ServiceError(
      'OFFLINE',
      'Sunucuya şu an ulaşılamıyor. İnternet bağlantını kontrol edip tekrar dene.',
    );
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  let cred;
  try {
    cred = await signInWithPopup(auth, provider);
  } catch (err) {
    const formatted = formatGoogleAuthError(err);
    throw new GoogleAuthActionError(formatted.message, {
      code: formatted.code || 'GENERIC_ERROR',
      unauthorizedDomain: formatted.unauthorizedDomain,
    });
  }

  const uid = cred.user.uid;
  const email = (cred.user.email || `${uid.slice(0, 8)}@user.local`).toLowerCase();
  const displayName =
    sanitizePlainText(
      cred.user.displayName || email.split('@')[0] || 'Kullanıcı',
      FIELD_LIMITS.DISPLAY_NAME_MAX,
      false,
    ) || 'Kullanıcı';

  pendingRegistrationUid = uid;
  try {
    const userRef = doc(db, 'users', uid);
    let existingUserSnap;
    try {
      existingUserSnap = await withFirestoreTimeout(getDoc(userRef), 8000);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.GET, `users/${uid}`);
      } catch (wrappedErr) {
        throw createFirestoreServiceError(
          wrappedErr,
          'Kullanıcı profili okunurken bir hata oluştu. Lütfen tekrar dene.',
        );
      }
    }

    const hasExistingDoc = existingUserSnap.exists();
    const existingData = hasExistingDoc ? existingUserSnap.data() : null;
    const existingUsernameRaw =
      existingData && typeof existingData.username === 'string'
        ? normalizeUsername(existingData.username)
        : '';

    if (hasExistingDoc && validateUsername(existingUsernameRaw).valid) {
      const storedEmail = sanitizePlainText(
        String(existingData?.email || '').toLowerCase(),
        FIELD_LIMITS.EMAIL_MAX,
        false,
      );
      const authEmail = sanitizePlainText(email, FIELD_LIMITS.EMAIL_MAX, false);
      let finalEmail = storedEmail || authEmail;
      if (authEmail && authEmail !== storedEmail) {
        finalEmail = authEmail;
        void updateDoc(userRef, {
          email: authEmail,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }

      return {
        uid,
        username: existingUsernameRaw,
        displayName:
          sanitizePlainText(
            String(existingData?.displayName || displayName),
            FIELD_LIMITS.DISPLAY_NAME_MAX,
            false,
          ) || displayName,
        email: finalEmail,
      };
    }

    // Try up to 5 lowercase username candidates in atomic writeBatch
    let claimedUsername = '';
    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate = normalizeUsername(buildGoogleUsernameCandidate(email, uid, attempt));
      try {
        const existingNameSnap = await withFirestoreTimeout(
          getDoc(doc(db, 'usernames', candidate)),
          6000,
        );
        if (existingNameSnap.exists()) {
          continue;
        }
      } catch {
        // Proceed to atomic batch attempt or next candidate
      }

      const batch = writeBatch(db);
      batch.set(doc(db, 'usernames', candidate), {
        uid,
        username: candidate,
        displayName,
        createdAt: serverTimestamp(),
      });
      if (hasExistingDoc) {
        batch.update(userRef, {
          username: candidate,
          displayName,
          email,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(userRef, {
          username: candidate,
          displayName,
          email,
          createdAt: serverTimestamp(),
        });
      }
      batch.set(
        doc(db, 'trees', uid),
        {
          ownerId: uid,
          ownerUsername: candidate,
          ownerDisplayName: displayName,
          greeting: DEFAULT_TREE_GREETING,
          snowDensity: DEFAULT_TREE_SETTINGS.snowDensity,
          musicVolume: DEFAULT_TREE_SETTINGS.musicVolume,
          createdAt: serverTimestamp(),
        },
        { merge: true },
      );

      try {
        await withFirestoreTimeout(batch.commit(), 10000);
        claimedUsername = candidate;
        break;
      } catch (err) {
        const errCode = (err as { code?: string })?.code ?? '';
        if ((isPermissionDeniedError(err) || errCode === 'already-exists') && attempt < 4) {
          continue;
        }
        try {
          handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
        } catch (wrappedErr) {
          throw createFirestoreServiceError(
            wrappedErr,
            'Google hesabı ilk kurulumu tamamlanamadı. Lütfen tekrar dene.',
          );
        }
      }
    }

    if (!claimedUsername) {
      throw new ServiceError('USERNAME_TAKEN', 'Bu kullanıcı adı alınmış, başka bir tane dene');
    }

    const googleAccount: UserAccount = {
      uid,
      username: claimedUsername,
      displayName,
      email,
    };
    sessionDataCache.setUserProfile(googleAccount);
    return googleAccount;
  } finally {
    pendingRegistrationUid = null;
  }
}

/**
 * Updates ONLY the user's displayName on users/{uid} and ownerDisplayName on trees/{uid} in a single writeBatch.
 */
export async function updateUserDisplayName(
  account: UserAccount,
  newDisplayName: string,
): Promise<UserAccount> {
  assertSafeSingleLine(newDisplayName);

  const rawName = sanitizePlainText(newDisplayName, Number.POSITIVE_INFINITY, false);
  if (!rawName) {
    throw new ServiceError('DISPLAY_NAME_REQUIRED', 'Görünen ad boş bırakılamaz.');
  }
  if (rawName.length > FIELD_LIMITS.DISPLAY_NAME_MAX) {
    throw new ServiceError(
      'DISPLAY_NAME_INVALID',
      `Görünen ad en fazla ${FIELD_LIMITS.DISPLAY_NAME_MAX} karakter olabilir.`,
    );
  }
  const cleanDisplayName = sanitizePlainText(rawName, FIELD_LIMITS.DISPLAY_NAME_MAX, false);

  requireAuthenticatedFirestore(account.uid);

  const batch = writeBatch(db);
  batch.update(doc(db, 'users', account.uid), {
    displayName: cleanDisplayName,
    updatedAt: serverTimestamp(),
  });
  batch.set(
    doc(db, 'trees', account.uid),
    {
      ownerId: account.uid,
      ownerUsername: normalizeUsername(account.username),
      ownerDisplayName: cleanDisplayName,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );

  try {
    await withFirestoreTimeout(batch.commit(), 10000);
    if (auth.currentUser) {
      await updateProfile(auth.currentUser, { displayName: cleanDisplayName }).catch(() => {});
    }
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.UPDATE, `users/${account.uid}`);
    } catch (wrappedErr) {
      throw createFirestoreServiceError(
        wrappedErr,
        'Görünen ad güncellenemedi. Lütfen tekrar dene.',
      );
    }
  }

  const updatedAccount: UserAccount = {
    ...account,
    displayName: cleanDisplayName,
  };
  sessionDataCache.setUserProfile(updatedAccount);
  sessionDataCache.patchTree(account.uid, { ownerDisplayName: cleanDisplayName });
  return updatedAccount;
}

export async function signOutAccount(): Promise<void> {
  clearUserSessionState();
  if (isFirebaseConfigured && auth && auth.currentUser) {
    try {
      await firebaseSignOut(auth);
    } catch {
      // Ignore sign-out errors
    }
  }
}

// ============================================================================
// Account Settings: Auth Provider, Username Change Batch, Email, Password,
// and Full Idempotent Account Closure
// ============================================================================

export type AccountAuthProvider = 'password' | 'google';

/**
 * Determines whether the currently signed-in user authenticates with Email/Password ('password')
 * or Google ('google') by inspecting `auth.currentUser.providerData`.
 */
export function getAccountAuthProvider(_account?: UserAccount | null): AccountAuthProvider {
  const providerData = auth?.currentUser?.providerData ?? [];
  const providerIds = providerData.map((p) => p?.providerId).filter(Boolean);
  if (providerIds.includes('password')) {
    return 'password';
  }
  if (providerIds.includes('google.com')) {
    return 'google';
  }
  return 'password';
}

function mapFirebaseAuthErrorToServiceError(err: unknown, fallbackMessage: string): ServiceError {
  if (err instanceof ServiceError) {
    return err;
  }
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';

  switch (code) {
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return new ServiceError('WRONG_PASSWORD', 'Mevcut şifren hatalı. Lütfen kontrol edip tekrar dene.');
    case 'auth/requires-recent-login':
    case 'auth/credential-too-old-login-again':
      return new ServiceError(
        'REQUIRES_RECENT_LOGIN',
        'Güvenlik nedeniyle oturumunu yenilemen gerekiyor. Lütfen mevcut şifreni gir veya tekrar giriş yap.',
      );
    case 'auth/email-already-in-use':
    case 'auth/account-exists-with-different-credential':
      return new ServiceError(
        'EMAIL_IN_USE',
        'Bu e-posta adresiyle zaten bir hesap oluşturulmuş.',
      );
    case 'auth/invalid-email':
      return new ServiceError('INVALID_EMAIL', 'Lütfen geçerli bir e-posta adresi girin.');
    case 'auth/weak-password':
      return new ServiceError('WEAK_PASSWORD', 'Şifre en az 6 karakter olmalıdır.');
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return new ServiceError(
        'POPUP_CLOSED',
        'Google doğrulama penceresi tamamlanmadan kapatıldı. Tekrar deneyebilirsiniz.',
      );
    case 'auth/popup-blocked':
      return new ServiceError(
        'POPUP_BLOCKED',
        'Tarayıcı Google doğrulama penceresini engelledi. Lütfen açılır pencerelere izin verip tekrar deneyin.',
      );
    case 'auth/network-request-failed':
      return new ServiceError(
        'OFFLINE',
        'İnternet bağlantısı kurulamadı. Lütfen bağlantınızı kontrol edin.',
      );
    case 'auth/too-many-requests':
      return new ServiceError(
        'TOO_MANY_REQUESTS',
        'Çok fazla deneme yapıldı. Lütfen biraz bekleyip tekrar dene.',
      );
    default:
      return new ServiceError('GENERIC_ERROR', fallbackMessage);
  }
}

/**
 * Atomically changes a user's username in a single `writeBatch(db)`:
 * 1. Normalizes via `toLowerCase().trim()` and validates against `^[a-z0-9._-]{3,20}$`.
 * 2. Checks availability via `getDoc(doc(db, 'usernames', newUsername))`.
 * 3. Verifies whether `usernames/{oldUsername}` exists and belongs to `uid` before scheduling its delete.
 * 4. In a single `writeBatch(db)`:
 *    - Updates `users/{uid}` with `{ username: newUsername }`.
 *    - Creates `usernames/{newUsername}` with ONLY `{ uid, username: newUsername, displayName, createdAt: serverTimestamp() }`.
 *    - Deletes `usernames/{oldUsername}` if it exists and is owned by `uid`.
 *    - Updates `trees/{uid}` with `{ ownerUsername: newUsername }` (merge).
 */
export async function updateUsernameBatch(
  account: UserAccount,
  newUsernameInput: string,
): Promise<UserAccount> {
  assertSafeSingleLine(newUsernameInput);

  const check = validateUsername(sanitizePlainText(newUsernameInput, 60, false));
  if (!check.valid) {
    throw new ServiceError(
      'USERNAME_INVALID',
      check.error || 'Kullanıcı adı 3–20 karakter arasında olmalı ve yalnızca a-z, 0-9, . _ - içermelidir.',
    );
  }
  const newUsername = check.normalized;
  const localOldUsername = normalizeUsername(account.username || '');

  if (newUsername === localOldUsername && validateUsername(localOldUsername).valid) {
    return account;
  }

  requireAuthenticatedFirestore(account.uid);

  const safeDisplayName =
    sanitizePlainText(
      String(account.displayName || '').replace(/[<>\r\n]/g, ''),
      FIELD_LIMITS.DISPLAY_NAME_MAX,
      false,
    ) || newUsername;

  const uid = account.uid;
  const newUsernameRef = doc(db, 'usernames', newUsername);
  const userRef = doc(db, 'users', uid);
  const treeRef = doc(db, 'trees', uid);

  // 1. Pre-check if newUsername is already reserved in usernames/{newUsername}
  try {
    const existingNameSnap = await withFirestoreTimeout(getDoc(newUsernameRef), 8000);
    if (existingNameSnap.exists()) {
      const existingOwnerUid = String(existingNameSnap.data()?.uid || '');
      if (existingOwnerUid !== uid) {
        throw new ServiceError(
          'USERNAME_TAKEN',
          'Bu kullanıcı adı alınmış, başka bir tane dene.',
        );
      }
    }
  } catch (err) {
    if (err instanceof ServiceError) {
      throw err;
    }
    try {
      handleFirestoreError(err, OperationType.GET, `usernames/${newUsername}`);
    } catch (wrappedErr) {
      throw createFirestoreServiceError(
        wrappedErr,
        'Kullanıcı adı uygunluğu kontrol edilemedi. Lütfen tekrar dene.',
      );
    }
  }

  // 2. Determine the current username recorded on users/{uid} (if any)
  let oldUsername = localOldUsername;
  try {
    const userSnap = await withFirestoreTimeout(getDoc(userRef), 8000);
    if (userSnap.exists()) {
      const rawServerUsername = userSnap.data()?.username;
      oldUsername =
        typeof rawServerUsername === 'string' && rawServerUsername.trim()
          ? normalizeUsername(rawServerUsername)
          : '';
    }
  } catch {
    // Use localOldUsername if users/{uid} read fails
  }

  if (newUsername === oldUsername && validateUsername(oldUsername).valid) {
    return { ...account, username: newUsername };
  }

  // 3. Check whether oldUsername reservation exists and is owned by uid before deleting
  let shouldDeleteOldUsername = false;
  if (oldUsername && validateUsername(oldUsername).valid && oldUsername !== newUsername) {
    try {
      const oldUsernameSnap = await withFirestoreTimeout(
        getDoc(doc(db, 'usernames', oldUsername)),
        8000,
      );
      if (
        oldUsernameSnap.exists() &&
        String(oldUsernameSnap.data()?.uid || '') === uid
      ) {
        shouldDeleteOldUsername = true;
      }
    } catch (oldErr) {
      try {
        handleFirestoreError(oldErr, OperationType.GET, `usernames/${oldUsername}`);
      } catch (wrappedErr) {
        throw createFirestoreServiceError(
          wrappedErr,
          'Mevcut kullanıcı adı rezervasyonu doğrulanamadı. Lütfen tekrar dene.',
        );
      }
    }
  }

  // 4. Single atomic writeBatch(db) touching ONLY users/{uid}, usernames/{newUsername},
  //    usernames/{oldUsername} (when owned by uid), and trees/{uid}
  const batch = writeBatch(db);

  batch.update(userRef, {
    username: newUsername,
  });

  batch.set(newUsernameRef, {
    uid,
    username: newUsername,
    displayName: safeDisplayName,
    createdAt: serverTimestamp(),
  });

  if (shouldDeleteOldUsername && oldUsername) {
    batch.delete(doc(db, 'usernames', oldUsername));
  }

  batch.set(
    treeRef,
    {
      ownerUsername: newUsername,
    },
    { merge: true },
  );

  try {
    await withFirestoreTimeout(batch.commit(), 10000);
  } catch (err) {
    const errCode = (err as { code?: string })?.code ?? '';
    if (isPermissionDeniedError(err) || errCode === 'already-exists') {
      try {
        const checkAgain = await getDoc(newUsernameRef);
        if (checkAgain.exists() && String(checkAgain.data()?.uid || '') !== uid) {
          throw new ServiceError(
            'USERNAME_TAKEN',
            'Bu kullanıcı adı alınmış, başka bir tane dene.',
          );
        }
      } catch (recheckErr) {
        if (recheckErr instanceof ServiceError) {
          throw recheckErr;
        }
      }
    }
    try {
      handleFirestoreError(err, OperationType.WRITE, `usernames/${newUsername}`);
    } catch (wrappedErr) {
      throw createFirestoreServiceError(
        wrappedErr,
        'Kullanıcı adı güncellenemedi. Lütfen tekrar dene.',
      );
    }
  }

  const updatedAccount: UserAccount = {
    ...account,
    username: newUsername,
  };
  if (oldUsername && oldUsername !== newUsername) {
    sessionDataCache.deleteUsername(oldUsername);
  }
  sessionDataCache.setUserProfile(updatedAccount);
  sessionDataCache.patchTree(uid, { ownerUsername: newUsername });
  return updatedAccount;
}

/**
 * Reauthenticates a password user with their current password and sends a verification link
 * to `newEmailInput` via `verifyBeforeUpdateEmail(user, newEmail)`.
 */
export async function changeUserEmailWithVerification(
  account: UserAccount,
  currentPassword: string,
  newEmailInput: string,
): Promise<void> {
  assertSafeSingleLine(newEmailInput);

  const cleanedEmail = sanitizePlainText(newEmailInput, Number.POSITIVE_INFINITY, false)
    .trim()
    .toLowerCase();

  if (!cleanedEmail) {
    throw new ServiceError('EMAIL_REQUIRED', 'Lütfen yeni e-posta adresinizi girin.');
  }
  if (
    cleanedEmail.length > FIELD_LIMITS.EMAIL_MAX ||
    !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanedEmail)
  ) {
    throw new ServiceError('INVALID_EMAIL', 'Lütfen geçerli bir e-posta adresi girin.');
  }
  if (!currentPassword) {
    throw new ServiceError('PASSWORD_REQUIRED', 'Lütfen mevcut şifrenizi girin.');
  }

  requireAuthenticatedFirestore(account.uid);
  const fbUser = auth.currentUser!;
  const currentEmail = fbUser.email || account.email;
  if (!currentEmail) {
    throw new ServiceError('EMAIL_REQUIRED', 'Mevcut e-posta adresiniz bulunamadı.');
  }

  try {
    const credential = EmailAuthProvider.credential(currentEmail, currentPassword);
    await reauthenticateWithCredential(fbUser, credential);
    await verifyBeforeUpdateEmail(fbUser, cleanedEmail);
  } catch (err) {
    throw mapFirebaseAuthErrorToServiceError(
      err,
      'E-posta doğrulama bağlantısı gönderilemedi. Lütfen tekrar dene.',
    );
  }
}

/**
 * Reauthenticates a password user with their current password and updates their password
 * via `updatePassword(user, newPassword)` (minimum 6 characters).
 */
export async function changeUserPassword(
  account: UserAccount,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  if (!currentPassword) {
    throw new ServiceError('PASSWORD_REQUIRED', 'Lütfen mevcut şifrenizi girin.');
  }
  if (!newPassword || newPassword.length < 6) {
    throw new ServiceError('WEAK_PASSWORD', 'Şifre en az 6 karakter olmalıdır.');
  }

  requireAuthenticatedFirestore(account.uid);
  const fbUser = auth.currentUser!;
  const currentEmail = fbUser.email || account.email;
  if (!currentEmail) {
    throw new ServiceError('EMAIL_REQUIRED', 'Mevcut e-posta adresiniz bulunamadı.');
  }

  try {
    const credential = EmailAuthProvider.credential(currentEmail, currentPassword);
    await reauthenticateWithCredential(fbUser, credential);
    await updatePassword(fbUser, newPassword);
  } catch (err) {
    throw mapFirebaseAuthErrorToServiceError(
      err,
      'Şifre güncellenemedi. Lütfen tekrar dene.',
    );
  }
}

/**
 * Resolves the active app language code for Firebase Auth email templates (`auth.languageCode`).
 * Returns the language if it is in `['tr', 'en', 'pl', 'de', 'fr', 'es']`, otherwise `'en'`.
 */
export function resolvePasswordResetAuthLanguage(rawLang?: string | null): string {
  const candidate = String(rawLang || getActiveLanguage() || '')
    .trim()
    .toLowerCase()
    .split(/[-_]/)[0];
  return (SUPPORTED_LANGUAGES as readonly string[]).includes(candidate) ? candidate : 'en';
}

/**
 * Classifies errors from `sendPasswordResetEmail` with strict Account Enumeration Protection:
 * - Only `auth/invalid-email` -> `INVALID_EMAIL`, `auth/too-many-requests` -> `TOO_MANY_REQUESTS`,
 *   and network/offline errors (`auth/network-request-failed`, `unavailable`) -> `OFFLINE` are surfaced.
 * - Any other Firebase Auth error (including `auth/user-not-found`, `auth/invalid-credential`, etc.)
 *   returns `null` so the caller resolves normally and never leaks whether an account exists.
 */
export function classifyPasswordResetError(err: unknown): ServiceError | null {
  if (!err) return null;
  if (err instanceof ServiceError) {
    if (
      err.code === 'INVALID_EMAIL' ||
      err.code === 'EMAIL_REQUIRED' ||
      err.code === 'TOO_MANY_REQUESTS' ||
      err.code === 'OFFLINE' ||
      err.code === 'UNSAFE_TEXT' ||
      err.code === 'SINGLE_LINE_INVALID'
    ) {
      return err;
    }
    return null;
  }

  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';

  if (code === 'auth/invalid-email') {
    return new ServiceError('INVALID_EMAIL', 'Lütfen geçerli bir e-posta adresi girin.');
  }
  if (code === 'auth/too-many-requests') {
    return new ServiceError(
      'TOO_MANY_REQUESTS',
      'Çok fazla deneme yapıldı. Lütfen biraz bekleyip tekrar dene.',
    );
  }
  if (code === 'auth/network-request-failed' || isNetworkOrOfflineError(err)) {
    return new ServiceError(
      'OFFLINE',
      'İnternet bağlantısı kurulamadı. Lütfen bağlantınızı kontrol edin.',
    );
  }

  // Account enumeration protection: swallow auth/user-not-found and any other account-existence error
  return null;
}

/**
 * Sends a password reset email via `sendPasswordResetEmail(auth, normalizeEmail(email))`
 * without `actionCodeSettings`.
 */
export async function sendPasswordResetForEmail(
  emailInput: string,
  languageCode?: string,
): Promise<string> {
  assertSafeSingleLine(emailInput);

  const sanitized = sanitizePlainText(emailInput, Number.POSITIVE_INFINITY, false);
  const cleanedEmail = normalizeEmail(sanitized);

  if (!cleanedEmail) {
    throw new ServiceError('EMAIL_REQUIRED', 'Lütfen e-posta adresinizi girin.');
  }
  if (!isValidEmailFormat(cleanedEmail)) {
    throw new ServiceError('INVALID_EMAIL', 'Lütfen geçerli bir e-posta adresi girin.');
  }

  const resolvedLang = resolvePasswordResetAuthLanguage(languageCode);

  if (!isFirebaseConfigured || !auth) {
    throw new ServiceError(
      'OFFLINE',
      'Sunucuya şu an ulaşılamıyor. İnternet bağlantını kontrol edip tekrar dene.',
    );
  }

  auth.languageCode = resolvedLang;
  try {
    await sendPasswordResetEmail(auth, cleanedEmail);
    return cleanedEmail;
  } catch (err) {
    const classified = classifyPasswordResetError(err);
    if (classified) {
      throw classified;
    }
    return cleanedEmail;
  }
}

export interface AccountDeletionRoomsSummary {
  hostedOpenRooms: DrawRoomRecord[];
  joinedOpenRooms: DrawRoomRecord[];
  drawnRooms: DrawRoomRecord[];
}

/**
 * Queries the user's draw rooms once (`where('participantIds', 'array-contains', uid)`)
 * to categorize open hosted rooms, open joined rooms, and completed ('drawn') rooms
 * for the Close Account confirmation modal.
 */
export async function fetchUserRoomsForDeletionSummary(
  account: UserAccount,
): Promise<AccountDeletionRoomsSummary> {
  requireAuthenticatedFirestore(account.uid);

  const hostedOpenRooms: DrawRoomRecord[] = [];
  const joinedOpenRooms: DrawRoomRecord[] = [];
  const drawnRooms: DrawRoomRecord[] = [];

  try {
    const roomsQuery = query(
      collection(db, 'draws'),
      where('participantIds', 'array-contains', account.uid),
    );
    const snap = await withFirestoreTimeout(getDocs(roomsQuery), 10000);
    const rooms = snap.docs
      .map((d) => mapFirestoreDrawRecord(d.id, d.data()))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);

    for (const room of rooms) {
      if (room.status === 'open') {
        if (room.creatorUid === account.uid) {
          hostedOpenRooms.push(room);
        } else {
          joinedOpenRooms.push(room);
        }
      } else if (room.status === 'drawn') {
        drawnRooms.push(room);
      }
    }
    return { hostedOpenRooms, joinedOpenRooms, drawnRooms };
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.LIST, 'draws');
    } catch (wrappedErr) {
      throw createFirestoreServiceError(
        wrappedErr,
        'Çekiliş odaları okunamadı. Lütfen tekrar dene.',
      );
    }
  }
}

export interface StorageLike {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  clear(): void;
}

export function clearAppStoragePreservingLanguage(storages?: {
  sessionStorage?: StorageLike | null;
  localStorage?: StorageLike | null;
}): void {
  const sessionStore =
    storages && 'sessionStorage' in storages
      ? storages.sessionStorage
      : typeof window !== 'undefined'
        ? window.sessionStorage
        : null;
  const localStore =
    storages && 'localStorage' in storages
      ? storages.localStorage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;

  try {
    sessionStore?.clear();
  } catch {
    // Ignore sessionStorage errors
  }

  try {
    if (localStore) {
      const savedLang = localStore.getItem(LANGUAGE_STORAGE_KEY);
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStore.length; i++) {
        const key = localStore.key(i);
        if (key && key !== LANGUAGE_STORAGE_KEY) {
          keysToRemove.push(key);
        }
      }
      for (const key of keysToRemove) {
        localStore.removeItem(key);
      }
      if (savedLang) {
        localStore.setItem(LANGUAGE_STORAGE_KEY, savedLang);
      }
    }
  } catch {
    // Ignore localStorage errors
  }
}

/**
 * Tears down all active Firestore listeners, clears all in-memory session caches
 * (profiles, trees, ornaments, gift advice, rate limits), and wipes sessionStorage
 * plus user-specific localStorage entries while preserving the selected language.
 */
export function clearUserSessionState(): void {
  cancelAllActiveSnapshots();
  sessionDataCache.clearAll();
  clearGiftAdviceCache();
  resetGiftRateLimitForTests();
  clearAppStoragePreservingLanguage();
}

/**
 * Permanently closes and deletes the user's account in the exact required order (a → b → c → d → e → f):
 * a. Reauthenticate (`reauthenticateWithCredential` for password users, `reauthenticateWithPopup` with
 *    `reauthenticateWithRedirect` fallback for Google users). If reauth fails, stop immediately.
 * b. Set `isDeletingAccount = true` and cancel all active `onSnapshot` listeners.
 * c. Query `draws` where `participantIds` array-contains `uid` once:
 *    - `status === 'open'` and `creatorId === uid` -> `closeOpenDrawRoom`
 *    - `status === 'open'` and `creatorId !== uid` -> `leaveDrawRoom`
 *    - `status === 'drawn'` -> do not touch.
 * d. Single `writeBatch(db)`:
 *    - Delete `users/{uid}`
 *    - Delete `trees/{uid}` (never touch `ornaments` or `letterSecrets` subcollections!)
 *    - If user has a username, check `getDoc(doc(db, 'usernames', username))` first; only if it exists
 *      and `data().uid === uid`, add `batch.delete(doc(db, 'usernames', username))` to the batch.
 *    - Commit the batch; if it fails, stop and surface the error.
 * e. Call `deleteUser(auth.currentUser)`. On failure, retry once. If it still fails, throw
 *    `ServiceError('ACCOUNT_DELETE_PARTIAL')`. Idempotent if retried after re-login.
 * f. Clear sessionStorage and localStorage app data (preserving language preference).
 */
export async function deleteUserAccountCompletely(
  account: UserAccount,
  options?: { currentPassword?: string },
): Promise<void> {
  if (!account || !account.uid) {
    throw new ServiceError('NOT_SIGNED_IN', 'Bu işlemi yapmak için önce giriş yapmalısınız.');
  }

  requireAuthenticatedFirestore(account.uid);
  const fbUser = auth.currentUser!;
  const providerType = getAccountAuthProvider(account);

  // Step a: Reauthentication (MUST succeed before anything else is touched)
  if (providerType === 'password') {
    const currentPassword = options?.currentPassword ?? '';
    if (!currentPassword) {
      throw new ServiceError('PASSWORD_REQUIRED', 'Lütfen mevcut şifrenizi girin.');
    }
    const userEmail = fbUser.email || account.email;
    if (!userEmail) {
      throw new ServiceError('EMAIL_REQUIRED', 'E-posta adresiniz doğrulanamadı.');
    }
    try {
      const credential = EmailAuthProvider.credential(userEmail, currentPassword);
      await reauthenticateWithCredential(fbUser, credential);
    } catch (reauthErr) {
      throw mapFirebaseAuthErrorToServiceError(
        reauthErr,
        'Kimlik doğrulaması başarısız oldu. Lütfen şifreni kontrol edip tekrar dene.',
      );
    }
  } else {
    const googleProvider = new GoogleAuthProvider();
    googleProvider.setCustomParameters({ prompt: 'select_account' });
    try {
      await reauthenticateWithPopup(fbUser, googleProvider);
    } catch (popupErr) {
      const errCode = (popupErr as { code?: string })?.code ?? '';
      if (errCode === 'auth/popup-blocked') {
        try {
          await reauthenticateWithRedirect(fbUser, googleProvider);
        } catch (redirectErr) {
          throw mapFirebaseAuthErrorToServiceError(
            redirectErr,
            'Google doğrulama penceresi açılamadı.',
          );
        }
        throw new ServiceError(
          'POPUP_BLOCKED',
          'Tarayıcı açılır pencereyi engelledi. Yönlendirme sonrası tekrar deneyin.',
        );
      }
      throw mapFirebaseAuthErrorToServiceError(
        popupErr,
        'Google kimlik doğrulaması tamamlanamadı.',
      );
    }
  }

  // Step b: Set protection flag and cancel all active onSnapshot listeners
  setAccountDeletionInProgress(true);

  try {
    // Step c: Clean up open draw rooms via one-time getDocs query
    try {
      const roomsQuery = query(
        collection(db, 'draws'),
        where('participantIds', 'array-contains', account.uid),
      );
      const roomsSnap = await withFirestoreTimeout(getDocs(roomsQuery), 10000);
      for (const roomDoc of roomsSnap.docs) {
        const room = mapFirestoreDrawRecord(roomDoc.id, roomDoc.data());
        if (room.status === 'open') {
          if (room.creatorUid === account.uid) {
            await closeOpenDrawRoom(account, room);
          } else {
            await leaveDrawRoom(account, room.id);
          }
        }
        // status === 'drawn' rooms are intentionally untouched
      }
    } catch (roomsErr) {
      if (roomsErr instanceof ServiceError) {
        throw roomsErr;
      }
      try {
        handleFirestoreError(roomsErr, OperationType.LIST, 'draws');
      } catch (wrappedErr) {
        throw createFirestoreServiceError(
          wrappedErr,
          'Çekiliş odaları temizlenirken bir hata oluştu. Lütfen tekrar dene.',
        );
      }
    }

    // Step d: Single atomic writeBatch for users/{uid}, trees/{uid}, and usernames/{username}
    const userRef = doc(db, 'users', account.uid);
    const treeRef = doc(db, 'trees', account.uid);

    let candidateUsername = normalizeUsername(account.username || '');
    if (!candidateUsername) {
      try {
        const userSnap = await withFirestoreTimeout(getDoc(userRef), 6000);
        if (userSnap.exists()) {
          candidateUsername = normalizeUsername(String(userSnap.data()?.username || ''));
        }
      } catch {
        // Ignore if users/{uid} was already deleted in a prior attempt
      }
    }

    let shouldDeleteUsernameDoc = false;
    if (candidateUsername && validateUsername(candidateUsername).valid) {
      try {
        const usernameRef = doc(db, 'usernames', candidateUsername);
        const usernameSnap = await withFirestoreTimeout(getDoc(usernameRef), 6000);
        if (
          usernameSnap.exists() &&
          String(usernameSnap.data()?.uid || '') === account.uid
        ) {
          shouldDeleteUsernameDoc = true;
        }
      } catch (uErr) {
        try {
          handleFirestoreError(uErr, OperationType.GET, `usernames/${candidateUsername}`);
        } catch (wrappedErr) {
          throw createFirestoreServiceError(
            wrappedErr,
            'Kullanıcı adı rezervasyonu kontrol edilirken bir hata oluştu.',
          );
        }
      }
    }

    const batch = writeBatch(db);
    batch.delete(userRef);
    batch.delete(treeRef);
    if (shouldDeleteUsernameDoc && candidateUsername) {
      batch.delete(doc(db, 'usernames', candidateUsername));
    }

    try {
      await withFirestoreTimeout(batch.commit(), 10000);
    } catch (batchErr) {
      try {
        handleFirestoreError(batchErr, OperationType.DELETE, `users/${account.uid}`);
      } catch (wrappedErr) {
        throw createFirestoreServiceError(
          wrappedErr,
          'Hesap belgeleri silinirken bir hata oluştu. Lütfen tekrar dene.',
        );
      }
    }

    // Step e: Delete Firebase Auth user (retry once on failure)
    const currentAuthUser = auth.currentUser;
    if (currentAuthUser && currentAuthUser.uid === account.uid) {
      try {
        await deleteUser(currentAuthUser);
      } catch {
        try {
          await deleteUser(currentAuthUser);
        } catch {
          throw new ServiceError(
            'ACCOUNT_DELETE_PARTIAL',
            'Giriş kaydın silinemedi, çıkış yapıp tekrar giriş yaparak yeniden dene.',
          );
        }
      }
    }
  } catch (err) {
    setAccountDeletionInProgress(false);
    throw err;
  }

  // Step f: Post-success cleanup
  clearAppStoragePreservingLanguage();
  setAccountDeletionInProgress(false);
}

// ============================================================================
// Draw Room Creation, Join by Code, Real-time Listeners, and Blind Draw Batch
// ============================================================================

/**
 * Detects Firestore permission-denied errors across SDK errors and wrapped payloads.
 */
export function isPermissionDeniedError(err: unknown): boolean {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '').toLowerCase()
      : '';
  const msg = (err instanceof Error ? err.message : typeof err === 'string' ? err : '').toLowerCase();
  return (
    code.includes('permission-denied') ||
    msg.includes('permission-denied') ||
    msg.includes('missing or insufficient permissions')
  );
}

function sanitizeAccountIdentity(account: UserAccount): {
  uid: string;
  username: string;
  displayName: string;
} {
  const uid = account.uid.trim();
  const normalizedUsername = normalizeUsername(account.username || 'kullanici');
  const usernameCheck = validateUsername(normalizedUsername);
  const safeUsername = usernameCheck.valid
    ? usernameCheck.normalized
    : buildGoogleUsernameCandidate(account.email || 'kullanici', uid || '2026', 0);

  const cleanedDisplayName = sanitizePlainText(
    String(account.displayName || '').replace(/[<>\r\n]/g, ''),
    FIELD_LIMITS.DISPLAY_NAME_MAX,
    false,
  );
  const displayName = cleanedDisplayName || safeUsername || 'Kullanıcı';

  return {
    uid,
    username: safeUsername,
    displayName,
  };
}

/**
 * Pure payload builder for createDrawRoom that guarantees 100% key/type alignment
 * with firestore.rules (creatorId, creatorName, creatorUsername, participantIds, noMutual, inviteCodes/drawInvites).
 */
export function buildCreateDrawBatchPayloads(
  account: UserAccount,
  input: {
    title: string;
    budget: string;
    deliveryDate: string;
    creatorParticipates?: boolean;
    creatorClue: string;
    preventMutualPairs: boolean;
  },
  drawId: string,
  inviteCode: string,
) {
  assertSafeSingleLine(input.title, input.budget, input.deliveryDate);
  assertNoUnsafePayload(input.creatorClue);

  const identity = sanitizeAccountIdentity(account);
  const normalizedCode = normalizeInviteCode(inviteCode);
  if (!isValidInviteCode(normalizedCode)) {
    throw new ServiceError(
      'INVITE_NOT_FOUND',
      'Geçersiz davet kodu oluşturuldu. Lütfen tekrar deneyin.',
    );
  }

  const rawTitle = sanitizePlainText(input.title, Number.POSITIVE_INFINITY, false);
  const rawBudget = sanitizePlainText(input.budget, Number.POSITIVE_INFINITY, false);
  const rawDeliveryDate = sanitizePlainText(input.deliveryDate, Number.POSITIVE_INFINITY, false);
  const rawCreatorClue = sanitizePlainText(input.creatorClue, Number.POSITIVE_INFINITY, true);

  if (!rawTitle) {
    throw new ServiceError('ROOM_TITLE_REQUIRED', 'Lütfen çekiliş odası adını girin.');
  }
  if (rawTitle.length > FIELD_LIMITS.DRAW_TITLE_MAX) {
    throw new ServiceError(
      'ROOM_TITLE_TOO_LONG',
      `Çekiliş odası adı en fazla ${FIELD_LIMITS.DRAW_TITLE_MAX} karakter olabilir.`,
      { max: FIELD_LIMITS.DRAW_TITLE_MAX },
    );
  }
  if (!rawBudget) {
    throw new ServiceError('ROOM_BUDGET_REQUIRED', 'Lütfen hediye bütçesini girin.');
  }
  if (rawBudget.length > FIELD_LIMITS.DRAW_BUDGET_MAX) {
    throw new ServiceError(
      'ROOM_BUDGET_TOO_LONG',
      `Hediye bütçesi en fazla ${FIELD_LIMITS.DRAW_BUDGET_MAX} karakter olabilir.`,
      { max: FIELD_LIMITS.DRAW_BUDGET_MAX },
    );
  }
  if (!rawDeliveryDate) {
    throw new ServiceError('ROOM_DATE_REQUIRED', 'Lütfen teslim tarihini seçin.');
  }
  if (rawDeliveryDate.length > FIELD_LIMITS.DRAW_DELIVERY_DATE_MAX) {
    throw new ServiceError(
      'ROOM_DATE_TOO_LONG',
      `Teslim tarihi en fazla ${FIELD_LIMITS.DRAW_DELIVERY_DATE_MAX} karakter olabilir.`,
      { max: FIELD_LIMITS.DRAW_DELIVERY_DATE_MAX },
    );
  }
  if (rawCreatorClue.length > FIELD_LIMITS.PARTICIPANT_CLUE_MAX) {
    throw new ServiceError(
      'CLUE_TOO_LONG',
      `Hediye ipucu en fazla ${FIELD_LIMITS.PARTICIPANT_CLUE_MAX} karakter olabilir.`,
      { max: FIELD_LIMITS.PARTICIPANT_CLUE_MAX },
    );
  }

  const title = sanitizePlainText(rawTitle, FIELD_LIMITS.DRAW_TITLE_MAX, false);
  const budget = sanitizePlainText(rawBudget, FIELD_LIMITS.DRAW_BUDGET_MAX, false);
  const deliveryDate = sanitizePlainText(
    rawDeliveryDate,
    FIELD_LIMITS.DRAW_DELIVERY_DATE_MAX,
    false,
  );
  const creatorClue = sanitizePlainText(
    rawCreatorClue,
    FIELD_LIMITS.PARTICIPANT_CLUE_MAX,
    true,
  );

  // Firestore rules strictly require participantIds == [request.auth.uid] on create
  const participantIds = [identity.uid];

  return {
    identity,
    normalizedCode,
    drawFields: {
      title,
      budget,
      deliveryDate,
      inviteCode: normalizedCode,
      creatorId: identity.uid,
      creatorName: identity.displayName,
      creatorUsername: identity.username,
      status: 'open' as const,
      noMutual: Boolean(input.preventMutualPairs),
      participantIds,
      exclusions: [] as string[],
    },
    inviteFields: {
      drawId,
      inviteCode: normalizedCode,
      title,
      creatorId: identity.uid,
    },
    participantFields: {
      drawId,
      uid: identity.uid,
      username: identity.username,
      displayName: identity.displayName,
      clue: creatorClue,
    },
  };
}

/**
 * Pure payload builder for joinDrawByInviteCode that guarantees 100% key/type alignment
 * with firestore.rules (isSelfJoiningOrLeaving, participants/{userId}).
 */
export function buildJoinDrawParticipantPayload(
  account: UserAccount,
  drawId: string,
  clue?: string,
) {
  assertNoUnsafePayload(clue);

  const identity = sanitizeAccountIdentity(account);
  const rawClue = sanitizePlainText(clue ?? '', Number.POSITIVE_INFINITY, true);
  if (rawClue.length > FIELD_LIMITS.PARTICIPANT_CLUE_MAX) {
    throw new ServiceError(
      'CLUE_TOO_LONG',
      `Hediye ipucu en fazla ${FIELD_LIMITS.PARTICIPANT_CLUE_MAX} karakter olabilir.`,
      { max: FIELD_LIMITS.PARTICIPANT_CLUE_MAX },
    );
  }
  const sanitizedClue = sanitizePlainText(rawClue, FIELD_LIMITS.PARTICIPANT_CLUE_MAX, true);

  return {
    identity,
    participantFields: {
      drawId,
      uid: identity.uid,
      username: identity.username,
      displayName: identity.displayName,
      clue: sanitizedClue,
    },
  };
}

export async function createDrawRoom(
  account: UserAccount,
  input: {
    title: string;
    budget: string;
    deliveryDate: string;
    creatorParticipates: boolean;
    creatorClue: string;
    preventMutualPairs: boolean;
  },
): Promise<DrawRoomRecord> {
  const inviteCode = generateInviteCode();
  // Validate inputs first even before checking Firestore connection
  buildCreateDrawBatchPayloads(account, input, 'preview', inviteCode);

  requireAuthenticatedFirestore(account.uid);

  const drawRef = doc(collection(db, 'draws'));
  const drawId = drawRef.id;
  const payloads = buildCreateDrawBatchPayloads(account, input, drawId, inviteCode);
  const inviteCodeRef = doc(db, 'inviteCodes', payloads.normalizedCode);
  const drawInviteRef = doc(db, 'drawInvites', payloads.normalizedCode);
  const batch = writeBatch(db);

  const drawDocPayload = {
    ...payloads.drawFields,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const inviteDocPayload = {
    ...payloads.inviteFields,
    createdAt: serverTimestamp(),
  };

  batch.set(drawRef, drawDocPayload);
  batch.set(inviteCodeRef, inviteDocPayload);
  batch.set(drawInviteRef, inviteDocPayload);

  if (payloads.participantFields) {
    // Document ID MUST strictly be user.uid (never addDoc)
    const partRef = doc(db, 'draws', drawId, 'participants', payloads.identity.uid);
    batch.set(partRef, {
      ...payloads.participantFields,
      joinedAt: serverTimestamp(),
    });
  }

  try {
    await withFirestoreTimeout(batch.commit(), 10000);
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, `draws/${drawId}`);
    } catch (wrappedErr) {
      throw createFirestoreServiceError(
        wrappedErr,
        'Çekiliş odası oluşturulurken bir hata oluştu. Lütfen tekrar dene.',
      );
    }
  }

  return {
    id: drawId,
    title: payloads.drawFields.title,
    budget: payloads.drawFields.budget,
    deliveryDate: payloads.drawFields.deliveryDate,
    inviteCode: payloads.normalizedCode,
    creatorUid: payloads.identity.uid,
    creatorUsername: payloads.identity.username,
    creatorDisplayName: payloads.identity.displayName,
    status: 'open',
    preventMutualPairs: payloads.drawFields.noMutual,
    memberUids: [payloads.identity.uid],
    participantUids: payloads.drawFields.participantIds,
    exclusions: [],
    createdAtMs: Date.now(),
  };
}

/**
 * Joins an open draw room using its 6-character invite code.
 * - Looks up inviteCodes/{code} (with fallback to drawInvites/{code}).
 * - If user is already in participantIds, skips any write and opens the room directly.
 * - Otherwise commits draws/{drawId} { participantIds: arrayUnion(user.uid), updatedAt: serverTimestamp() }
 *   + draws/{drawId}/participants/{user.uid} in a single atomic writeBatch aligned 100% with firestore.rules.
 */
export async function joinDrawByInviteCode(
  account: UserAccount,
  input: {
    inviteCode: string;
    clue?: string;
  },
): Promise<string> {
  assertNoUnsafePayload(input.inviteCode, input.clue);

  const code = normalizeInviteCode(input.inviteCode);
  const rawClue = sanitizePlainText(input.clue ?? '', Number.POSITIVE_INFINITY, true);

  if (!code) {
    throw new ServiceError('INVITE_CODE_REQUIRED', 'Davet kodu boş bırakılamaz.');
  }

  if (!isValidInviteCode(code)) {
    throw new ServiceError(
      'INVITE_NOT_FOUND',
      'Davet kodu geçersiz veya bu koda ait davet kaydı bulunamadı.',
    );
  }

  if (rawClue.length > FIELD_LIMITS.PARTICIPANT_CLUE_MAX) {
    throw new ServiceError(
      'CLUE_TOO_LONG',
      `Hediye ipucu en fazla ${FIELD_LIMITS.PARTICIPANT_CLUE_MAX} karakter olabilir.`,
      { max: FIELD_LIMITS.PARTICIPANT_CLUE_MAX },
    );
  }

  if (!account || !account.uid) {
    throw new ServiceError('NOT_SIGNED_IN', 'Devam etmek için giriş yapmalısın.');
  }

  requireAuthenticatedFirestore(account.uid);

  const inviteCodeRef = doc(db, 'inviteCodes', code);
  const drawInviteRef = doc(db, 'drawInvites', code);
  let drawId = '';

  try {
    const inviteSnap = await withFirestoreTimeout(getDoc(inviteCodeRef), 8000);
    if (inviteSnap.exists()) {
      drawId = String(inviteSnap.data().drawId || '').trim();
    }
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.GET, `inviteCodes/${code}`);
    } catch (wrappedErr) {
      throw createFirestoreServiceError(
        wrappedErr,
        'Davet kodu doğrulanırken bir hata oluştu.',
      );
    }
  }

  if (!drawId) {
    try {
      const legacyInviteSnap = await withFirestoreTimeout(getDoc(drawInviteRef), 8000);
      if (legacyInviteSnap.exists()) {
        drawId = String(legacyInviteSnap.data().drawId || '').trim();
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.GET, `drawInvites/${code}`);
      } catch (wrappedErr) {
        throw createFirestoreServiceError(
          wrappedErr,
          'Davet kodu doğrulanırken bir hata oluştu.',
        );
      }
    }
  }

  if (!drawId) {
    throw new ServiceError(
      'INVITE_NOT_FOUND',
      `"${code}" davet koduna ait bir davet kaydı bulunamadı.`,
    );
  }

  const drawRef = doc(db, 'draws', drawId);
  let drawData: Record<string, unknown>;
  try {
    const drawSnap = await withFirestoreTimeout(getDoc(drawRef), 8000);
    if (!drawSnap.exists()) {
      throw new ServiceError(
        'DRAW_NOT_FOUND',
        'Davet kodu bulundu ancak çekiliş odası silinmiş veya mevcut değil.',
      );
    }
    drawData = drawSnap.data();
  } catch (err) {
    if (err instanceof ServiceError) {
      throw err;
    }
    try {
      handleFirestoreError(err, OperationType.GET, `draws/${drawId}`);
    } catch (wrappedErr) {
      throw createFirestoreServiceError(
        wrappedErr,
        'Çekiliş odası bilgileri okunamadı.',
      );
    }
  }

  const creatorId = String(drawData.creatorId || drawData.creatorUid || '');
  const currentParticipantIds: string[] = Array.isArray(drawData.participantIds)
    ? drawData.participantIds.map(String)
    : Array.isArray(drawData.participantUids)
      ? drawData.participantUids.map(String)
      : [];

  // Already a participant: skip any write/update and open the room directly
  if (currentParticipantIds.includes(account.uid)) {
    return drawId;
  }

  if (drawData.status !== 'open') {
    if (creatorId === account.uid) {
      return drawId;
    }
    throw new ServiceError(
      'DRAW_ALREADY_DRAWN',
      'Bu odada çekiliş tamamlandığı için yeni katılımcı kabul edilmiyor.',
    );
  }

  if (currentParticipantIds.length >= FIELD_LIMITS.MAX_MEMBERS) {
    throw new ServiceError(
      'DRAW_FULL',
      `Bu çekiliş odası maksimum katılımcı kapasitesine (${FIELD_LIMITS.MAX_MEMBERS} kişi) ulaştı.`,
    );
  }

  const { identity, participantFields } = buildJoinDrawParticipantPayload(
    account,
    drawId,
    input.clue,
  );

  // Strictly update ONLY participantIds and updatedAt to match isSelfJoiningOrLeaving() in firestore.rules
  const batch = writeBatch(db);
  batch.update(drawRef, {
    participantIds: arrayUnion(identity.uid),
    updatedAt: serverTimestamp(),
  });
  // Document ID MUST strictly be user.uid (never addDoc)
  batch.set(doc(db, 'draws', drawId, 'participants', identity.uid), {
    ...participantFields,
    joinedAt: serverTimestamp(),
  });

  try {
    await withFirestoreTimeout(batch.commit(), 10000);
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, `draws/${drawId}/participants/${identity.uid}`);
    } catch (wrappedErr) {
      throw createFirestoreServiceError(
        wrappedErr,
        'Odaya katılırken bir hata oluştu. Lütfen davet kodunu kontrol edip tekrar dene.',
      );
    }
  }
  return drawId;
}

/**
 * Removes the current user from an open draw room in a single atomic writeBatch:
 * 1. draws/{drawId} -> { participantIds: arrayRemove(account.uid), updatedAt: serverTimestamp() }
 * 2. delete draws/{drawId}/participants/{account.uid}
 * Strictly satisfies `isSelfJoiningOrLeaving()` and `participants/{userId} allow delete` in firestore.rules.
 */
export async function leaveDrawRoom(
  account: UserAccount,
  drawId: string,
): Promise<void> {
  if (!drawId || !drawId.trim()) {
    throw new ServiceError('ROOM_NOT_FOUND', 'Geçersiz çekiliş odası kimliği.');
  }

  requireAuthenticatedFirestore(account.uid);

  const drawRef = doc(db, 'draws', drawId);
  const partRef = doc(db, 'draws', drawId, 'participants', account.uid);

  const batch = writeBatch(db);
  batch.update(drawRef, {
    participantIds: arrayRemove(account.uid),
    updatedAt: serverTimestamp(),
  });
  batch.delete(partRef);

  try {
    await withFirestoreTimeout(batch.commit(), 10000);
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, `draws/${drawId}/participants/${account.uid}`);
    } catch (wrappedErr) {
      throw createFirestoreServiceError(
        wrappedErr,
        'Çekiliş odasından ayrılırken bir hata oluştu. Lütfen tekrar dene.',
      );
    }
  }
}

/**
 * Updates the current user's gift clue inside an open draw room.
 */
export async function updateMyDrawClue(
  account: UserAccount,
  drawId: string,
  clue: string,
): Promise<void> {
  assertNoUnsafePayload(clue);

  const rawClue = sanitizePlainText(clue, Number.POSITIVE_INFINITY, true);
  if (rawClue.length > FIELD_LIMITS.PARTICIPANT_CLUE_MAX) {
    throw new ServiceError(
      'CLUE_TOO_LONG',
      `Hediye ipucu en fazla ${FIELD_LIMITS.PARTICIPANT_CLUE_MAX} karakter olabilir.`,
      { max: FIELD_LIMITS.PARTICIPANT_CLUE_MAX },
    );
  }
  const sanitizedClue = sanitizePlainText(rawClue, FIELD_LIMITS.PARTICIPANT_CLUE_MAX, true);
  const safeDisplayName =
    sanitizePlainText(account.displayName, FIELD_LIMITS.DISPLAY_NAME_MAX, false) ||
    normalizeUsername(account.username);

  requireAuthenticatedFirestore(account.uid);

  const partRef = doc(db, 'draws', drawId, 'participants', account.uid);
  try {
    await withFirestoreTimeout(
      updateDoc(partRef, {
        clue: sanitizedClue,
        displayName: safeDisplayName,
      }),
      8000,
    );
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.UPDATE, `draws/${drawId}/participants/${account.uid}`);
    } catch (wrappedErr) {
      throw createFirestoreServiceError(
        wrappedErr,
        'Hediye ipucun güncellenemedi. Lütfen tekrar dene.',
      );
    }
  }
}

/**
 * Updates exclusion rules and noMutual toggle (Creator only, while status === 'open').
 * Enforces Firestore's maximum exclusion count (`FIELD_LIMITS.MAX_EXCLUSIONS = 100`).
 */
export async function updateDrawRulesConfig(
  account: UserAccount,
  drawId: string,
  config: {
    exclusions: string[];
    preventMutualPairs: boolean;
  },
): Promise<void> {
  const uniqueExclusions = Array.from(
    new Set(config.exclusions.map((item) => String(item || '').trim()).filter(Boolean)),
  );
  if (uniqueExclusions.length > FIELD_LIMITS.MAX_EXCLUSIONS) {
    throw new ServiceError(
      'EXCLUSION_LIMIT',
      `En fazla ${FIELD_LIMITS.MAX_EXCLUSIONS} adet hariç tutma kuralı ekleyebilirsiniz.`,
      { max: FIELD_LIMITS.MAX_EXCLUSIONS },
    );
  }

  requireAuthenticatedFirestore(account.uid);

  const drawRef = doc(db, 'draws', drawId);
  try {
    await withFirestoreTimeout(
      updateDoc(drawRef, {
        exclusions: uniqueExclusions,
        noMutual: config.preventMutualPairs,
        updatedAt: serverTimestamp(),
      }),
      8000,
    );
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.UPDATE, `draws/${drawId}`);
    } catch (wrappedErr) {
      throw createFirestoreServiceError(
        wrappedErr,
        'Çekiliş kuralları güncellenemedi. Lütfen tekrar dene.',
      );
    }
  }
}

export interface ActiveDrawInputs {
  activeUids: string[];
  activeParticipants: DrawParticipantRecord[];
  missingUids: string[];
  activeExclusions: ExclusionEntry[];
  activeExclusionRaws: string[];
  staleExclusionsCount: number;
}

/**
 * Minimum participant threshold:
 * - 3 active participants when mutual pairs are prohibited (A <-> B disallowed)
 * - 2 active participants when mutual pairs are allowed
 */
export function getMinDrawParticipants(preventMutualPairs: boolean): number {
  return getMinParticipantsForConfig(preventMutualPairs);
}

/**
 * Synchronizes draw inputs strictly against room.participantUids:
 * - Includes ONLY active participants whose UID exists in room.participantUids.
 * - Flags any participantUids whose participant profile document hasn't synced yet.
 * - Automatically strips stale exclusions referencing users who left the room.
 */
export function prepareActiveDrawInputs(
  room: Pick<DrawRoomRecord, 'participantUids' | 'exclusions'>,
  participants: readonly DrawParticipantRecord[],
): ActiveDrawInputs {
  const activeUids: string[] = [];
  const activeUidSet = new Set<string>();
  for (const rawUid of room.participantUids ?? []) {
    const uid = String(rawUid || '').trim();
    if (!uid || activeUidSet.has(uid)) continue;
    activeUidSet.add(uid);
    activeUids.push(uid);
  }

  const participantByUid = new Map<string, DrawParticipantRecord>();
  for (const p of participants) {
    if (p && activeUidSet.has(p.uid) && !participantByUid.has(p.uid)) {
      participantByUid.set(p.uid, p);
    }
  }

  const activeParticipants: DrawParticipantRecord[] = [];
  const missingUids: string[] = [];
  for (const uid of activeUids) {
    const record = participantByUid.get(uid);
    if (record) {
      activeParticipants.push(record);
    } else {
      missingUids.push(uid);
    }
  }

  const activeExclusions: ExclusionEntry[] = [];
  const activeExclusionRaws: string[] = [];
  const seenExclusions = new Set<string>();
  let staleExclusionsCount = 0;

  for (const raw of room.exclusions ?? []) {
    const parsed = decodeExclusion(raw);
    if (!parsed) {
      staleExclusionsCount++;
      continue;
    }
    if (!activeUidSet.has(parsed.fromUid) || !activeUidSet.has(parsed.toUid)) {
      staleExclusionsCount++;
      continue;
    }
    if (seenExclusions.has(parsed.raw)) continue;
    seenExclusions.add(parsed.raw);
    activeExclusions.push(parsed);
    activeExclusionRaws.push(parsed.raw);
  }

  return {
    activeUids,
    activeParticipants,
    missingUids,
    activeExclusions,
    activeExclusionRaws,
    staleExclusionsCount,
  };
}

/**
 * Converts Firestore SDK errors and structured handleFirestoreError JSON payloads
 * into clear, human-readable user messages (never dumps raw JSON or swallows errors).
 */
export function formatFirestoreUserError(err: unknown, fallback: string): string {
  const rawCode =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const rawMessage = err instanceof Error ? err.message : typeof err === 'string' ? err : '';

  let innerMessage = rawMessage;

  if (rawMessage.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(rawMessage) as {
        error?: unknown;
      };
      if (typeof parsed.error === 'string' && parsed.error.trim()) {
        innerMessage = parsed.error;
      }
    } catch {
      // Not valid JSON; inspect rawMessage directly
    }
  }

  const combined = `${rawCode} ${innerMessage}`.toLowerCase();

  if (combined.includes('already-exists')) {
    return 'Bu kayıt zaten mevcut. Lütfen farklı bir değerle tekrar dene.';
  }

  if (
    combined.includes('permission-denied') ||
    combined.includes('missing or insufficient permissions')
  ) {
    return 'Bu işlem için Firestore güvenlik yetkisi reddedildi. Lütfen oturumunu ve oda durumunu kontrol edip tekrar dene.';
  }

  if (combined.includes('unauthenticated')) {
    return 'Oturumun sona ermiş görünüyor. Lütfen tekrar giriş yapıp dene.';
  }

  if (
    combined.includes('unavailable') ||
    combined.includes('network') ||
    combined.includes('offline') ||
    combined.includes('zaman aşım') ||
    combined.includes('deadline-exceeded') ||
    combined.includes('firestore_timeout')
  ) {
    return 'Sunucuya şu an ulaşılamıyor. İnternet bağlantını kontrol edip tekrar dene.';
  }

  if (combined.includes('failed-precondition') || combined.includes('aborted')) {
    return 'Oda durumu eşzamanlı olarak değişti. Lütfen güncel katılımcı listesini kontrol edip tekrar dene.';
  }

  if (combined.includes('not-found')) {
    return 'İstenen kayıt bulunamadı.';
  }

  if (combined.includes('resource-exhausted') || combined.includes('quota')) {
    return 'Veritabanı günlük kullanım kotasına ulaşıldı. Lütfen daha sonra tekrar dene.';
  }

  if (
    innerMessage &&
    !innerMessage.trim().startsWith('{') &&
    !/^(firebase|firestore|firebaseerror|typeerror|error:)/i.test(innerMessage.trim())
  ) {
    return innerMessage;
  }

  return fallback;
}

export function resolveFirestoreServiceErrorCode(
  err: unknown,
  fallbackCode = 'GENERIC_ERROR',
): string {
  const rawCode =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const rawMessage = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  let innerMessage = rawMessage;

  if (rawMessage.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(rawMessage) as { error?: unknown };
      if (typeof parsed.error === 'string' && parsed.error.trim()) {
        innerMessage = parsed.error;
      }
    } catch {
      // ignore JSON parse error
    }
  }

  const combined = `${rawCode} ${innerMessage}`.toLowerCase();

  if (
    combined.includes('permission-denied') ||
    combined.includes('missing or insufficient permissions') ||
    combined.includes('already-exists')
  ) {
    return 'PERMISSION_DENIED';
  }
  if (combined.includes('unauthenticated')) {
    return 'NOT_SIGNED_IN';
  }
  if (
    combined.includes('unavailable') ||
    combined.includes('network') ||
    combined.includes('offline') ||
    combined.includes('deadline-exceeded') ||
    combined.includes('firestore_timeout')
  ) {
    return 'OFFLINE';
  }
  if (combined.includes('not-found')) {
    return 'NOT_FOUND';
  }
  return fallbackCode;
}

export function createFirestoreServiceError(
  err: unknown,
  fallbackMessage: string,
  fallbackCode = 'GENERIC_ERROR',
): ServiceError {
  return new ServiceError(
    resolveFirestoreServiceErrorCode(err, fallbackCode),
    formatFirestoreUserError(err, fallbackMessage),
  );
}

export interface ValidatedBlindDrawAssignment {
  giverId: string;
  receiverId: string;
  firestoreDoc: {
    drawId: string;
    giverId: string;
    giverUsername: string;
    giverDisplayName: string;
    receiverId: string;
    receiverUsername: string;
    receiverDisplayName: string;
    receiverClue: string;
    eventTitle: string;
    budget: string;
    deliveryDate: string;
  };
}

/**
 * Pure, deterministic-structure assignment builder keyed strictly by Firebase UID.
 * Guarantees:
 * - Immune to duplicate displayNames or changed/colliding usernames.
 * - Strictly 1-to-1 bijection over active room.participantUids (every UID gives once and receives once).
 * - Zero self-assignments, zero exclusion violations, zero 2-cycles when preventMutualPairs is true.
 * - Re-validates the final Firestore payloads and private/seal map before returning.
 */
export function buildValidatedBlindDrawAssignments(
  room: Pick<
    DrawRoomRecord,
    'id' | 'title' | 'budget' | 'deliveryDate' | 'preventMutualPairs' | 'participantUids' | 'exclusions'
  >,
  participants: readonly DrawParticipantRecord[],
): ValidatedBlindDrawAssignment[] {
  const prepared = prepareActiveDrawInputs(room, participants);
  if (prepared.missingUids.length > 0) {
    throw new ServiceError(
      'GENERIC_ERROR',
      'Katılımcı bilgileri henüz tam senkronize olmadı. Lütfen birkaç saniye bekleyip tekrar deneyin.',
    );
  }

  const minParticipants = getMinDrawParticipants(room.preventMutualPairs);
  if (prepared.activeParticipants.length < minParticipants) {
    if (room.preventMutualPairs) {
      throw new ServiceError(
        'MIN_PARTICIPANTS',
        `Karşılıklı eşleşme yasağı açıkken çekilişi başlatmak için en az 3 aktif katılımcı gereklidir (şu an ${prepared.activeParticipants.length} katılımcı var).`,
      );
    }
    throw new ServiceError(
      'MIN_PARTICIPANTS',
      `Çekilişi başlatmak için en az 2 aktif katılımcı gereklidir (şu an ${prepared.activeParticipants.length} katılımcı var).`,
    );
  }

  const activeUidSet = new Set(prepared.activeUids);
  const byUid = new Map<string, DrawParticipantRecord>();
  for (const p of prepared.activeParticipants) {
    if (!p.uid || !activeUidSet.has(p.uid)) continue;
    byUid.set(p.uid, p);
  }
  if (byUid.size !== prepared.activeUids.length) {
    throw new ServiceError(
      'GENERIC_ERROR',
      'Katılımcı listesinde tutarsızlık tespit edildi. Lütfen sayfayı yenileyip tekrar deneyin.',
    );
  }

  const idExclusions: IdExclusionRule[] = prepared.activeExclusions.map((parsed) => ({
    fromId: parsed.fromUid,
    toId: parsed.toUid,
    bidirectional: parsed.bidirectional,
  }));

  const idConfig = {
    participantIds: prepared.activeUids,
    exclusions: idExclusions,
    preventMutualPairs: room.preventMutualPairs,
  };

  // Run MRV Backtracking + crypto.getRandomValues keyed STRICTLY by exact UID
  const solvedPairs = solveSecretSantaById(idConfig);

  const safeEventTitle =
    sanitizePlainText(room.title, FIELD_LIMITS.DRAW_TITLE_MAX, false) || 'Yılbaşı Çekilişi';
  const safeBudget =
    sanitizePlainText(room.budget, FIELD_LIMITS.DRAW_BUDGET_MAX, false) || 'Belirtilmedi';
  const safeDeliveryDate =
    sanitizePlainText(room.deliveryDate, FIELD_LIMITS.DRAW_DELIVERY_DATE_MAX, false) ||
    'Belirtilmedi';

  const validatedPayloads: ValidatedBlindDrawAssignment[] = [];
  const writtenGiverIds = new Set<string>();
  const writtenReceiverIds = new Set<string>();

  for (const pair of solvedPairs) {
    const giverDoc = byUid.get(pair.giverId);
    const receiverDoc = byUid.get(pair.receiverId);
    if (
      !giverDoc ||
      !receiverDoc ||
      giverDoc.uid !== pair.giverId ||
      receiverDoc.uid !== pair.receiverId ||
      giverDoc.uid === receiverDoc.uid ||
      !activeUidSet.has(giverDoc.uid) ||
      !activeUidSet.has(receiverDoc.uid) ||
      writtenGiverIds.has(giverDoc.uid) ||
      writtenReceiverIds.has(receiverDoc.uid)
    ) {
      throw new ServiceError(
        'SOLVER_NO_SOLUTION',
        'Eşleşme doğrulaması başarısız oldu: aktif olmayan veya yinelenen katılımcı tespit edildi.',
      );
    }

    writtenGiverIds.add(giverDoc.uid);
    writtenReceiverIds.add(receiverDoc.uid);

    const safeGiverUsername = normalizeUsername(
      sanitizePlainText(giverDoc.username, FIELD_LIMITS.USERNAME_MAX, false),
    );
    const safeGiverDisplayName =
      sanitizePlainText(giverDoc.displayName, FIELD_LIMITS.DISPLAY_NAME_MAX, false) ||
      safeGiverUsername;
    const safeReceiverUsername = normalizeUsername(
      sanitizePlainText(receiverDoc.username, FIELD_LIMITS.USERNAME_MAX, false),
    );
    const safeReceiverDisplayName =
      sanitizePlainText(receiverDoc.displayName, FIELD_LIMITS.DISPLAY_NAME_MAX, false) ||
      safeReceiverUsername;
    const safeReceiverClue = sanitizePlainText(
      receiverDoc.clue || '',
      FIELD_LIMITS.PARTICIPANT_CLUE_MAX,
      true,
    );

    validatedPayloads.push({
      giverId: giverDoc.uid,
      receiverId: receiverDoc.uid,
      firestoreDoc: {
        drawId: room.id,
        giverId: giverDoc.uid,
        giverUsername: safeGiverUsername,
        giverDisplayName: safeGiverDisplayName,
        receiverId: receiverDoc.uid,
        receiverUsername: safeReceiverUsername,
        receiverDisplayName: safeReceiverDisplayName,
        receiverClue: safeReceiverClue,
        eventTitle: safeEventTitle,
        budget: safeBudget,
        deliveryDate: safeDeliveryDate,
      },
    });
  }

  // Final defense-in-depth bijection + seal validation over the EXACT Firestore write payloads
  const payloadPairs = validatedPayloads.map((item) => ({
    giverId: item.firestoreDoc.giverId,
    receiverId: item.firestoreDoc.receiverId,
  }));
  assertValidDrawBijection(idConfig, payloadPairs);

  const sealPairs = buildSealPairs(payloadPairs);
  const sealValidation = validateDrawResult(idConfig, payloadPairs, sealPairs);
  if (
    !sealValidation.valid ||
    validatedPayloads.length !== prepared.activeUids.length ||
    writtenGiverIds.size !== prepared.activeUids.length ||
    writtenReceiverIds.size !== prepared.activeUids.length
  ) {
    throw new ServiceError(
      'SOLVER_NO_SOLUTION',
      'Birebir eşleşme doğrulaması başarısız oldu. Lütfen çekilişi tekrar başlatın.',
    );
  }

  return validatedPayloads;
}

/**
 * Executes the Blind Secret Santa Draw using crypto.getRandomValues + MRV Backtracking (solveSecretSantaById).
 * CRITICAL PRIVACY, CONCURRENCY & FIRESTORE RULE INVARIANTS:
 * - Runs inside a single atomic `runTransaction` reading authoritative `draws/{drawId}` and
 *   `draws/{drawId}/participants/{uid}` documents from the server first.
 * - Matches strictly by exact Firebase UID and validates a 1-to-1 bijection, exclusions, noMutual,
 *   and `private/seal` map (`{ pairs: { [receiverId]: giverId } }`) BEFORE writing a single document.
 * - Creates `draws/{drawId}/private/seal` with ONLY `{ pairs }` (never read by client!),
 *   writes all `draws/{drawId}/assignments/{giverId}`, and updates `draws/{drawId}` to `status: 'drawn'`
 *   in the exact same transaction.
 * - Clears local pairs and seal map from memory in `finally` immediately after commit.
 */
export async function executeBlindDrawBatch(
  account: UserAccount,
  room: DrawRoomRecord,
  _participants: readonly DrawParticipantRecord[],
): Promise<void> {
  if (room.creatorUid !== account.uid) {
    throw new ServiceError(
      'NOT_ROOM_HOST',
      'Çekilişi yalnızca odayı oluşturan kurucu başlatabilir.',
    );
  }
  if (room.status !== 'open') {
    throw new ServiceError('ROOM_ALREADY_DRAWN', 'Bu odada çekiliş zaten tamamlanmış.');
  }

  requireAuthenticatedFirestore(account.uid);

  const drawRef = doc(db, 'draws', room.id);
  const sealRef = doc(db, 'draws', room.id, 'private', 'seal');

  try {
    await runTransaction(db, async (tx) => {
      const drawSnap = await tx.get(drawRef);
      if (!drawSnap.exists()) {
        throw new ServiceError('ROOM_NOT_FOUND', 'Çekiliş odası bulunamadı.');
      }

      const authoritativeRoom = mapFirestoreDrawRecord(drawSnap.id, drawSnap.data());
      if (authoritativeRoom.creatorUid !== account.uid) {
        throw new ServiceError(
          'NOT_ROOM_HOST',
          'Çekilişi yalnızca odayı oluşturan kurucu başlatabilir.',
        );
      }
      if (authoritativeRoom.status !== 'open') {
        throw new ServiceError('ROOM_ALREADY_DRAWN', 'Bu odada çekiliş zaten tamamlanmış.');
      }

      const authoritativeUids = Array.from(
        new Set(authoritativeRoom.participantUids.map((u) => String(u || '').trim()).filter(Boolean)),
      );

      if (authoritativeUids.length < 2) {
        throw new ServiceError(
          'MIN_PARTICIPANTS',
          `Çekilişi başlatmak için en az 2 aktif katılımcı gereklidir (şu an ${authoritativeUids.length} katılımcı var).`,
        );
      }

      // Read every active participant document inside the transaction so concurrent joins/leaves/edits abort & retry
      const partSnaps = await Promise.all(
        authoritativeUids.map((uid) =>
          tx.get(doc(db, 'draws', room.id, 'participants', uid)),
        ),
      );

      const authoritativeParticipants: DrawParticipantRecord[] = [];
      for (let i = 0; i < authoritativeUids.length; i++) {
        const partSnap = partSnaps[i];
        if (!partSnap.exists()) {
          throw new ServiceError(
            'GENERIC_ERROR',
            'Katılımcı bilgileri henüz tam senkronize olmadı. Lütfen birkaç saniye bekleyip tekrar deneyin.',
          );
        }
        const pd = partSnap.data();
        authoritativeParticipants.push({
          drawId: room.id,
          uid: partSnap.id,
          username: String(pd.username || ''),
          displayName: String(pd.displayName || ''),
          clue: String(pd.clue || ''),
          joinedAtMs: toMillis(pd.joinedAt),
        });
      }

      let validatedPayloads: ValidatedBlindDrawAssignment[] = [];
      let sealPairs: Record<string, string> = {};
      try {
        validatedPayloads = buildValidatedBlindDrawAssignments(
          authoritativeRoom,
          authoritativeParticipants,
        );

        const prepared = prepareActiveDrawInputs(authoritativeRoom, authoritativeParticipants);
        const idConfig = {
          participantIds: prepared.activeUids,
          exclusions: prepared.activeExclusions.map((parsed) => ({
            fromId: parsed.fromUid,
            toId: parsed.toUid,
            bidirectional: parsed.bidirectional,
          })),
          preventMutualPairs: authoritativeRoom.preventMutualPairs,
        };

        const rawPairs = validatedPayloads.map((item) => ({
          giverId: item.giverId,
          receiverId: item.receiverId,
        }));
        sealPairs = buildSealPairs(rawPairs);

        // Mandatory pre-write verification: if ANYTHING fails, abort before touching Firestore
        const validation = validateDrawResult(idConfig, rawPairs, sealPairs);
        if (!validation.valid) {
          throw new SolverError(
            'SOLVER_NO_SOLUTION',
            validation.errors.join(' ') || 'Birebir eşleşme doğrulaması başarısız oldu.',
          );
        }

        // 1. Create private/seal with ONLY { pairs: { [receiverId]: giverId } } (write-only, never read)
        tx.set(sealRef, { pairs: { ...sealPairs } });

        // 2. Create every participant's private assignment matching seal.pairs[receiverId] == giverId
        for (const item of validatedPayloads) {
          const assignRef = doc(db, 'draws', room.id, 'assignments', item.giverId);
          tx.set(assignRef, {
            ...item.firestoreDoc,
            createdAt: serverTimestamp(),
          });
        }

        // 3. Transition draw status from 'open' -> 'drawn' atomically
        tx.update(drawRef, {
          status: 'drawn',
          drawnAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } finally {
        validatedPayloads.length = 0;
        for (const key of Object.keys(sealPairs)) {
          delete sealPairs[key];
        }
      }
    });
  } catch (err) {
    if (err instanceof ServiceError || err instanceof SolverError) {
      throw err;
    }
    try {
      handleFirestoreError(err, OperationType.WRITE, `draws/${room.id}/assignments`);
    } catch (wrappedErr) {
      throw createFirestoreServiceError(
        wrappedErr,
        'Çekiliş Firestore üzerine kaydedilemedi. Oda açık durumda korundu; lütfen tekrar dene.',
      );
    }
  }
}

/**
 * Closes (cancels and deletes) a draw room that has NOT been started yet.
 * - Strictly restricted to the room creator (room.creatorUid === account.uid).
 * - Strictly restricted to unstarted rooms (room.status === 'open').
 * - Atomically deletes draws/{drawId}, inviteCodes/{inviteCode} / drawInvites/{inviteCode},
 *   and draws/{drawId}/participants/{uid} in a single writeBatch aligned 100% with firestore.rules.
 */
export async function closeOpenDrawRoom(
  account: UserAccount,
  room: Pick<
    DrawRoomRecord,
    'id' | 'creatorUid' | 'status' | 'inviteCode' | 'participantUids'
  >,
): Promise<void> {
  if (!room.id || !room.id.trim()) {
    throw new ServiceError('ROOM_NOT_FOUND', 'Geçersiz çekiliş odası kimliği.');
  }
  if (room.creatorUid !== account.uid) {
    throw new ServiceError(
      'NOT_ROOM_HOST',
      'Çekiliş odasını yalnızca odayı oluşturan kurucu kapatabilir.',
    );
  }
  if (room.status !== 'open') {
    throw new ServiceError(
      'ROOM_ALREADY_DRAWN',
      'Başlatılmış veya tamamlanmış bir çekiliş odası kapatılamaz.',
    );
  }

  requireAuthenticatedFirestore(account.uid);

  const normalizedInviteCode = (room.inviteCode || '').trim().toUpperCase();
  const uniqueParticipantUids = Array.from(
    new Set((room.participantUids || []).map((u) => u.trim()).filter(Boolean)),
  );

  const batch = writeBatch(db);

  for (const participantUid of uniqueParticipantUids) {
    const partRef = doc(db, 'draws', room.id, 'participants', participantUid);
    batch.delete(partRef);
  }

  if (INVITE_CODE_REGEX.test(normalizedInviteCode)) {
    const inviteCodeRef = doc(db, 'inviteCodes', normalizedInviteCode);
    const drawInviteRef = doc(db, 'drawInvites', normalizedInviteCode);
    try {
      const [inviteCodeSnap, drawInviteSnap] = await Promise.all([
        getDoc(inviteCodeRef).catch(() => null),
        getDoc(drawInviteRef).catch(() => null),
      ]);
      if (inviteCodeSnap?.exists()) {
        batch.delete(inviteCodeRef);
      }
      if (drawInviteSnap?.exists()) {
        batch.delete(drawInviteRef);
      }
    } catch {
      // Proceed with deleting draw and participants
    }
  }

  batch.delete(doc(db, 'draws', room.id));

  try {
    await withFirestoreTimeout(batch.commit(), 10000);
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.DELETE, `draws/${room.id}`);
    } catch (wrappedErr) {
      throw createFirestoreServiceError(
        wrappedErr,
        'Çekiliş odası kapatılırken bir hata oluştu. Lütfen tekrar dene.',
      );
    }
  }
}

function mapFirestoreDrawRecord(id: string, data: Record<string, unknown>): DrawRoomRecord {
  const creatorUid = String(data.creatorId || data.creatorUid || '');
  const creatorDisplayName = String(
    data.creatorName || data.creatorDisplayName || data.creatorUsername || '',
  );
  const creatorUsername = String(data.creatorUsername || '');
  const participantUids: string[] = Array.isArray(data.participantIds)
    ? data.participantIds.map(String)
    : Array.isArray(data.participantUids)
      ? data.participantUids.map(String)
      : [];
  const memberUids = Array.from(
    new Set([creatorUid, ...participantUids].filter(Boolean)),
  );
  const preventMutualPairs =
    typeof data.noMutual === 'boolean'
      ? data.noMutual
      : typeof data.preventMutualPairs === 'boolean'
        ? data.preventMutualPairs
        : true;

  return {
    id,
    title: String(data.title || ''),
    budget: String(data.budget || ''),
    deliveryDate: String(data.deliveryDate || ''),
    inviteCode: String(data.inviteCode || ''),
    creatorUid,
    creatorUsername,
    creatorDisplayName,
    status: data.status === 'drawn' ? 'drawn' : 'open',
    preventMutualPairs,
    memberUids,
    participantUids,
    exclusions: Array.isArray(data.exclusions) ? data.exclusions.map(String) : [],
    createdAtMs: toMillis(data.createdAt),
  };
}

/**
 * Real-time subscription to all draw rooms where user is the creator or a participant.
 * Uses two queries that each statically satisfy `allow list: if isDrawMember(resource.data);`:
 * 1. `where('participantIds', 'array-contains', account.uid)`
 * 2. `where('creatorId', '==', account.uid)`
 */
export function subscribeToUserDraws(
  account: UserAccount,
  onData: (draws: DrawRoomRecord[]) => void,
  onError?: (error: ServiceError) => void,
): () => void {
  if (!hasAuthenticatedNonAnonymousUser()) {
    onData([]);
    onError?.(
      new ServiceError(
        'OFFLINE',
        'Sunucuya şu an ulaşılamıyor. İnternet bağlantını kontrol edip tekrar dene.',
      ),
    );
    return () => {};
  }

  // Every created room always includes creatorId in participantIds (enforced by firestore.rules
  // on create and host cannot leave), so a single participantIds array-contains query covers both
  // hosted and joined rooms while halving Firestore read & listener costs.
  const channelKey = `draws:user:${account.uid}`;
  const unsubShared = sharedListenerHub.subscribe<DrawRoomRecord[], ServiceError>(
    channelKey,
    (emitData, emitError) => {
      const byParticipantQuery = query(
        collection(db, 'draws'),
        where('participantIds', 'array-contains', account.uid),
      );
      return onSnapshot(
        byParticipantQuery,
        (snap) => {
          const list = snap.docs
            .map((d) => mapFirestoreDrawRecord(d.id, d.data()))
            .sort((a, b) => b.createdAtMs - a.createdAtMs);
          emitData(list);
        },
        (err) => {
          if (isDeletingAccount) return;
          try {
            handleFirestoreError(err, OperationType.LIST, 'draws');
          } catch (wrappedErr) {
            emitError(
              createFirestoreServiceError(
                wrappedErr,
                'Çekiliş odaları yüklenirken bir hata oluştu.',
              ),
            );
            emitData([]);
          }
        },
      );
    },
    onData,
    onError,
  );

  return registerActiveSnapshot(unsubShared);
}

/**
 * Real-time subscription (onSnapshot) to a single draw room and all of its enrolled participants.
 * Deduplicated via sharedListenerHub so React StrictMode never doubles open listeners.
 * When `status === 'drawn'`, participant documents are immutable under firestore.rules, so all
 * per-participant live listeners are immediately detached and served from in-memory session cache.
 */
export function subscribeToDrawRoomAndParticipants(
  account: UserAccount,
  drawId: string,
  onUpdate: (payload: {
    room: DrawRoomRecord | null;
    participants: DrawParticipantRecord[];
  }) => void,
  onError?: (error: ServiceError) => void,
): () => void {
  if (!hasAuthenticatedNonAnonymousUser()) {
    onUpdate({ room: null, participants: [] });
    onError?.(
      new ServiceError(
        'OFFLINE',
        'Sunucuya şu an ulaşılamıyor. İnternet bağlantını kontrol edip tekrar dene.',
      ),
    );
    return () => {};
  }

  const channelKey = `draw:${account.uid}:${drawId}`;
  const unsubShared = sharedListenerHub.subscribe<
    { room: DrawRoomRecord | null; participants: DrawParticipantRecord[] },
    ServiceError
  >(
    channelKey,
    (emitData, emitError) => {
      let disposed = false;
      let currentRoom: DrawRoomRecord | null = null;
      const participantMap = new Map<string, DrawParticipantRecord>();
      const partUnsubs = new Map<string, () => void>();
      let fetchedFrozenParticipants = false;

      const detachAllParticipantListeners = () => {
        for (const unsub of partUnsubs.values()) {
          unsub();
        }
        partUnsubs.clear();
      };

      const emit = () => {
        if (disposed) return;
        if (!currentRoom) {
          emitData({ room: null, participants: [] });
          return;
        }
        const ordered = currentRoom.participantUids
          .map((uid) => participantMap.get(uid))
          .filter((p): p is DrawParticipantRecord => Boolean(p));
        emitData({ room: currentRoom, participants: ordered });
      };

      const drawRef = doc(db, 'draws', drawId);
      const unsubRoom = onSnapshot(
        drawRef,
        (snap) => {
          if (disposed) return;
          if (!snap.exists()) {
            currentRoom = null;
            detachAllParticipantListeners();
            emit();
            return;
          }
          currentRoom = mapFirestoreDrawRecord(snap.id, snap.data());
          const nextParticipantUids = currentRoom.participantUids;
          const canReadParticipants =
            currentRoom.creatorUid === account.uid ||
            nextParticipantUids.includes(account.uid);

          if (!canReadParticipants) {
            detachAllParticipantListeners();
            participantMap.clear();
            emit();
            return;
          }

          // Completed draws are immutable: detach live participant listeners and use one-time read + cache
          if (currentRoom.status === 'drawn') {
            detachAllParticipantListeners();
            const cachedFrozen = sessionDataCache.getDrawnParticipants(drawId);
            if (cachedFrozen && cachedFrozen.length > 0) {
              participantMap.clear();
              for (const p of cachedFrozen) {
                participantMap.set(p.uid, p);
              }
              emit();
              return;
            }

            const missingUids = nextParticipantUids.filter((uid) => !participantMap.has(uid));
            if (missingUids.length === 0) {
              const ordered = nextParticipantUids
                .map((uid) => participantMap.get(uid))
                .filter((p): p is DrawParticipantRecord => Boolean(p));
              sessionDataCache.setDrawnParticipants(drawId, ordered);
              emit();
              return;
            }

            if (!fetchedFrozenParticipants) {
              fetchedFrozenParticipants = true;
              void Promise.all(
                missingUids.map(async (uid) => {
                  try {
                    const partSnap = await withFirestoreTimeout(
                      getDoc(doc(db, 'draws', drawId, 'participants', uid)),
                      8000,
                    );
                    if (partSnap.exists()) {
                      const pd = partSnap.data();
                      participantMap.set(partSnap.id, {
                        drawId: String(pd.drawId || drawId),
                        uid: partSnap.id,
                        username: String(pd.username || ''),
                        displayName: String(pd.displayName || ''),
                        clue: String(pd.clue || ''),
                        joinedAtMs: toMillis(pd.joinedAt),
                      });
                    }
                  } catch {
                    // Individual missing/offline participant fetch is tolerated gracefully
                  }
                }),
              ).then(() => {
                if (disposed || !currentRoom) return;
                const ordered = currentRoom.participantUids
                  .map((uid) => participantMap.get(uid))
                  .filter((p): p is DrawParticipantRecord => Boolean(p));
                sessionDataCache.setDrawnParticipants(drawId, ordered);
                emit();
              });
            }

            emit();
            return;
          }

          // Room is open: detach listeners for departed participants
          const nextSet = new Set(nextParticipantUids);
          for (const [uid, unsub] of partUnsubs.entries()) {
            if (!nextSet.has(uid)) {
              unsub();
              partUnsubs.delete(uid);
              participantMap.delete(uid);
            }
          }

          // Attach single-document onSnapshot listeners for each active participant UID
          for (const uid of nextParticipantUids) {
            if (partUnsubs.has(uid)) continue;
            const partRef = doc(db, 'draws', drawId, 'participants', uid);
            const unsubPart = onSnapshot(
              partRef,
              (partSnap) => {
                if (disposed) return;
                if (partSnap.exists()) {
                  const pd = partSnap.data();
                  participantMap.set(partSnap.id, {
                    drawId: String(pd.drawId || drawId),
                    uid: partSnap.id,
                    username: String(pd.username || ''),
                    displayName: String(pd.displayName || ''),
                    clue: String(pd.clue || ''),
                    joinedAtMs: toMillis(pd.joinedAt),
                  });
                } else {
                  participantMap.delete(uid);
                }
                emit();
              },
              (err) => {
                if (disposed || isDeletingAccount) return;
                try {
                  handleFirestoreError(
                    err,
                    OperationType.GET,
                    `draws/${drawId}/participants/${uid}`,
                  );
                } catch (wrappedErr) {
                  emitError(
                    createFirestoreServiceError(
                      wrappedErr,
                      'Katılımcı bilgileri okunurken bir hata oluştu.',
                    ),
                  );
                }
              },
            );
            partUnsubs.set(uid, unsubPart);
          }

          emit();
        },
        (err) => {
          if (disposed || isDeletingAccount) return;
          try {
            handleFirestoreError(err, OperationType.GET, `draws/${drawId}`);
          } catch (wrappedErr) {
            emitError(
              createFirestoreServiceError(
                wrappedErr,
                'Çekiliş odası yüklenirken bir hata oluştu.',
              ),
            );
          }
          emitData({ room: null, participants: [] });
        },
      );

      return () => {
        disposed = true;
        unsubRoom();
        detachAllParticipantListeners();
      };
    },
    onUpdate,
    onError,
  );

  return registerActiveSnapshot(unsubShared);
}

/**
 * Strictly validates that a fetched assignment record belongs to the exact viewing user and draw room.
 * Prevents ever rendering another user's (e.g. creator's) or another room's assignment.
 */
export function validateAssignmentOwnership(
  assignment: Pick<DrawAssignmentRecord, 'drawId' | 'giverUid' | 'receiverUid'> | null | undefined,
  expected: { expectedDrawId: string; expectedViewerUid: string },
): boolean {
  if (!assignment) return false;
  const expectedDrawId = String(expected.expectedDrawId || '').trim();
  const expectedViewerUid = String(expected.expectedViewerUid || '').trim();
  if (!expectedDrawId || !expectedViewerUid) return false;

  const drawId = String(assignment.drawId || '').trim();
  const giverUid = String(assignment.giverUid || '').trim();
  const receiverUid = String(assignment.receiverUid || '').trim();

  if (drawId !== expectedDrawId) return false;
  if (giverUid !== expectedViewerUid) return false;
  if (!receiverUid || receiverUid === expectedViewerUid) return false;
  return true;
}

/**
 * Fetches ONLY the current user's single blind assignment document via getDoc:
 * doc(db, 'draws', drawId, 'assignments', auth.currentUser.uid).
 * Never uses getDocs or where queries (collection list is strictly forbidden in firestore.rules).
 * Never falls back to creatorId or any other participant's assignment.
 */
export async function fetchMyDrawAssignment(
  account: UserAccount,
  drawId: string,
): Promise<DrawAssignmentRecord | null> {
  const { uid: activeAuthUid } = requireAuthenticatedFirestore(account.uid);

  const assignRef = doc(db, 'draws', drawId, 'assignments', activeAuthUid);
  try {
    let snap;
    try {
      snap = await withFirestoreTimeout(getDocFromServer(assignRef), 10000);
    } catch (serverErr) {
      if (!isNetworkOrOfflineError(serverErr)) {
        throw serverErr;
      }
      snap = await withFirestoreTimeout(getDoc(assignRef), 10000);
    }
    if (!snap.exists()) {
      return null;
    }
    const d = snap.data();
    const docDrawId = String(d.drawId || drawId);
    const giverUid = String(d.giverId || d.giverUid || snap.id);
    const receiverUid = String(d.receiverId || d.receiverUid || '');
    const record: DrawAssignmentRecord = {
      drawId: docDrawId,
      giverUid,
      giverUsername: String(d.giverUsername || account.username),
      giverDisplayName: String(d.giverDisplayName || account.displayName),
      receiverUid,
      receiverUsername: String(d.receiverUsername || ''),
      receiverDisplayName: String(d.receiverDisplayName || ''),
      receiverClue: String(d.receiverClue || ''),
      eventTitle: String(d.eventTitle || ''),
      budget: String(d.budget || ''),
      deliveryDate: String(d.deliveryDate || ''),
      createdAtMs: toMillis(d.createdAt),
    };

    if (
      snap.id !== activeAuthUid ||
      !validateAssignmentOwnership(record, {
        expectedDrawId: drawId,
        expectedViewerUid: activeAuthUid,
      })
    ) {
      throw new ServiceError(
        'GENERIC_ERROR',
        'Kişisel çekiliş zarfında tutarsız eşleşme verisi tespit edildi.',
      );
    }

    return record;
  } catch (err) {
    if (err instanceof ServiceError) {
      throw err;
    }
    try {
      handleFirestoreError(
        err,
        OperationType.GET,
        `draws/${drawId}/assignments/${activeAuthUid}`,
      );
    } catch (wrappedErr) {
      throw createFirestoreServiceError(
        wrappedErr,
        'Kişisel çekiliş zarfın okunamadı. Lütfen bağlantını kontrol edip tekrar dene.',
      );
    }
  }
}

/**
 * Resolves a personal Christmas tree by ownerUsername (or ownerId) for TreeView.
 */
export async function fetchTreeByUsernameOrUid(
  account: UserAccount,
  target: { uid?: string; username?: string },
): Promise<TreeRecord | null> {
  requireAuthenticatedFirestore(account.uid);
  sessionDataCache.syncActiveUid(account.uid);

  const cleanUsernameLower = target.username ? normalizeUsername(target.username) : '';
  let resolvedUid = target.uid ?? '';

  if (!resolvedUid && cleanUsernameLower) {
    const cachedUid = sessionDataCache.getUidByUsername(cleanUsernameLower);
    if (cachedUid) {
      resolvedUid = cachedUid;
    } else {
      try {
        const uSnap = await withFirestoreTimeout(
          getDoc(doc(db, 'usernames', cleanUsernameLower)),
          8000,
        );
        if (uSnap.exists()) {
          resolvedUid = String(uSnap.data().uid || '');
          if (resolvedUid) {
            sessionDataCache.setUidForUsername(cleanUsernameLower, resolvedUid);
          }
        }
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.GET, `usernames/${cleanUsernameLower}`);
        } catch (wrappedErr) {
          throw createFirestoreServiceError(
            wrappedErr,
            'Yılbaşı ağacı bulunurken bir hata oluştu. Lütfen tekrar dene.',
          );
        }
      }
    }
  }

  if (!resolvedUid) {
    return null;
  }

  const cachedTree = sessionDataCache.getTree(resolvedUid);
  if (cachedTree) {
    return cachedTree;
  }

  try {
    const treeSnap = await withFirestoreTimeout(getDoc(doc(db, 'trees', resolvedUid)), 8000);
    if (!treeSnap.exists()) {
      return null;
    }
    const d = treeSnap.data();
    const hasSavedSnow = isValidTreeSnowDensity(d.snowDensity);
    const hasSavedVol = typeof d.musicVolume === 'number' && Number.isFinite(d.musicVolume);
    const record: TreeRecord = {
      ownerId: String(d.ownerId || resolvedUid),
      ownerUsername: normalizeUsername(String(d.ownerUsername || cleanUsernameLower)),
      ownerDisplayName: String(d.ownerDisplayName || ''),
      greeting: String(d.greeting || DEFAULT_TREE_GREETING),
      ...(hasSavedSnow ? { snowDensity: d.snowDensity } : {}),
      ...(hasSavedVol ? { musicVolume: clampVolume(d.musicVolume) } : {}),
      createdAt: toMillis(d.createdAt),
    };
    sessionDataCache.setTree(record);
    return record;
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.GET, `trees/${resolvedUid}`);
    } catch (wrappedErr) {
      throw createFirestoreServiceError(
        wrappedErr,
        'Yılbaşı ağacı yüklenemedi. Lütfen bağlantını kontrol edip tekrar dene.',
      );
    }
  }
}

/**
 * Updates the welcome greeting of the user's own personal Christmas tree.
 */
export async function updateTreeGreeting(
  account: UserAccount,
  ownerUid: string,
  newGreeting: string,
): Promise<string> {
  if (account.uid !== ownerUid) {
    throw new ServiceError(
      'PERMISSION_DENIED',
      'Yalnızca kendi yılbaşı ağacınızın karşılama mesajını düzenleyebilirsiniz.',
    );
  }
  assertNoUnsafePayload(newGreeting);

  const rawGreeting = sanitizePlainText(newGreeting, Number.POSITIVE_INFINITY, true);
  if (!rawGreeting) {
    throw new ServiceError('TREE_GREETING_EMPTY', 'Karşılama mesajı boş bırakılamaz.');
  }
  if (rawGreeting.length > FIELD_LIMITS.TREE_GREETING_MAX) {
    throw new ServiceError(
      'TREE_GREETING_TOO_LONG',
      `Karşılama mesajı en fazla ${FIELD_LIMITS.TREE_GREETING_MAX} karakter olabilir.`,
      { max: FIELD_LIMITS.TREE_GREETING_MAX },
    );
  }
  const sanitized = sanitizePlainText(rawGreeting, FIELD_LIMITS.TREE_GREETING_MAX, true);
  const safeDisplayName =
    sanitizePlainText(account.displayName, FIELD_LIMITS.DISPLAY_NAME_MAX, false) ||
    account.username;

  requireAuthenticatedFirestore(account.uid);

  const treeRef = doc(db, 'trees', ownerUid);
  try {
    await withFirestoreTimeout(
      setDoc(
        treeRef,
        {
          ownerId: ownerUid,
          ownerUsername: normalizeUsername(account.username),
          ownerDisplayName: safeDisplayName,
          greeting: sanitized,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      ),
      8000,
    );
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.UPDATE, `trees/${ownerUid}`);
    } catch (wrappedErr) {
      throw createFirestoreServiceError(
        wrappedErr,
        'Yılbaşı ağacı karşılama mesajı güncellenemedi.',
      );
    }
  }

  sessionDataCache.patchTree(ownerUid, { greeting: sanitized });
  return sanitized;
}

/**
 * Permanently saves background snow density and music box volume settings for the user's own tree.
 */
export async function updateTreeSettings(
  account: UserAccount,
  ownerUid: string,
  input: {
    snowDensity: TreeSnowDensity;
    musicVolume: number;
  },
): Promise<TreeAtmosphereSettings> {
  if (account.uid !== ownerUid) {
    throw new ServiceError(
      'PERMISSION_DENIED',
      'Yalnızca kendi yılbaşı ağacınızın atmosfer ayarlarını düzenleyebilirsiniz.',
    );
  }

  const normalized = normalizeTreeAtmosphereSettings(input);
  const safeDisplayName =
    sanitizePlainText(account.displayName, FIELD_LIMITS.DISPLAY_NAME_MAX, false) ||
    account.username;

  requireAuthenticatedFirestore(account.uid);

  const treeRef = doc(db, 'trees', ownerUid);
  try {
    await withFirestoreTimeout(
      updateDoc(treeRef, {
        snowDensity: normalized.snowDensity,
        musicVolume: normalized.musicVolume,
        updatedAt: serverTimestamp(),
      }),
      8000,
    );
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'not-found') {
      try {
        await withFirestoreTimeout(
          setDoc(
            treeRef,
            {
              ownerId: ownerUid,
              ownerUsername: normalizeUsername(account.username),
              ownerDisplayName: safeDisplayName,
              greeting: DEFAULT_TREE_GREETING,
              snowDensity: normalized.snowDensity,
              musicVolume: normalized.musicVolume,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          ),
          8000,
        );
      } catch (setErr) {
        try {
          handleFirestoreError(setErr, OperationType.WRITE, `trees/${ownerUid}`);
        } catch (wrappedErr) {
          throw createFirestoreServiceError(
            wrappedErr,
            'Ağaç atmosfer ayarları kaydedilemedi. Lütfen tekrar dene.',
          );
        }
      }
    } else {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `trees/${ownerUid}`);
      } catch (wrappedErr) {
        throw createFirestoreServiceError(
          wrappedErr,
          'Ağaç atmosfer ayarları kaydedilemedi. Lütfen tekrar dene.',
        );
      }
    }
  }

  sessionDataCache.patchTree(ownerUid, {
    snowDensity: normalized.snowDensity,
    musicVolume: normalized.musicVolume,
  });
  return normalized;
}

/**
 * Real-time subscription (onSnapshot) to `trees/{ownerUid}/ornaments` ONLY.
 * CRITICAL SECURITY INVARIANT:
 * - Never queries `trees/{ownerUid}/letterSecrets`.
 * - Each ornament record strictly contains `{ id, style, createdAtMs }` sorted by `createdAtMs` ascending.
 * - Deduplicated via sharedListenerHub so max 1 listener is open per tree.
 */
export function subscribeToTreeOrnaments(
  _account: UserAccount,
  ownerUid: string,
  onOrnaments: (ornaments: TreeOrnamentRecord[]) => void,
  onError?: (error: ServiceError) => void,
): () => void {
  if (!ownerUid) {
    onOrnaments([]);
    return () => {};
  }

  if (!hasAuthenticatedNonAnonymousUser()) {
    onOrnaments([]);
    onError?.(
      new ServiceError(
        'OFFLINE',
        'Sunucuya şu an ulaşılamıyor. İnternet bağlantını kontrol edip tekrar dene.',
      ),
    );
    return () => {};
  }

  const channelKey = `tree:ornaments:${ownerUid}`;
  const unsubShared = sharedListenerHub.subscribe<TreeOrnamentRecord[], ServiceError>(
    channelKey,
    (emitData, emitError) => {
      const ornamentsCol = collection(db, 'trees', ownerUid, 'ornaments');
      return onSnapshot(
        ornamentsCol,
        (snap) => {
          const list: TreeOrnamentRecord[] = snap.docs.map((d) => {
            const data = d.data();
            const rawStyle = data.style;
            return {
              id: d.id,
              style: isValidLetterOrnamentStyle(rawStyle) ? rawStyle : 'wax-envelope',
              createdAtMs: toMillis(data.createdAt),
            };
          });
          list.sort((a, b) => a.createdAtMs - b.createdAtMs);
          emitData(list);
        },
        (err) => {
          if (isDeletingAccount) return;
          try {
            handleFirestoreError(err, OperationType.LIST, `trees/${ownerUid}/ornaments`);
          } catch (wrappedErr) {
            emitError(
              createFirestoreServiceError(
                wrappedErr,
                'Yılbaşı ağacı süsleri yüklenirken bir hata oluştu.',
              ),
            );
          }
        },
      );
    },
    onOrnaments,
    onError,
  );
  return registerActiveSnapshot(unsubShared);
}

/**
 * Checks whether a given sender (`senderUid`) has already left a letter on `ownerUid`'s tree
 * by inspecting the live `ornaments` list (each ornament ID equals `sender.uid`).
 */
export function hasSenderLeftLetterOnTree(
  ownerUid: string,
  senderUid: string,
  ornaments?: TreeOrnamentRecord[],
): boolean {
  if (!ownerUid || !senderUid) return false;
  return Boolean(ornaments && ornaments.some((o) => o.id === senderUid));
}

/**
 * Hangs a new time-locked letter ornament on another user's Christmas tree.
 * Each user can leave at most 1 letter on a given user's tree:
 * `letterId` is strictly set to `sender.uid`, and two documents are written in a single atomic `writeBatch`:
 * 1. `trees/{ownerUid}/ornaments/{sender.uid}` -> `{ style, createdAt: serverTimestamp() }` (ONLY these two fields!)
 * 2. `trees/{ownerUid}/letterSecrets/{sender.uid}` -> `{ senderId, senderDisplayName, senderUsername, message, style, createdAt: serverTimestamp() }`
 */
export async function hangLetterOnTreeBatch(
  sender: UserAccount,
  input: {
    ownerUid: string;
    style: LetterOrnamentStyle;
    message: string;
  },
): Promise<TreeOrnamentRecord> {
  if (!input.ownerUid) {
    throw new ServiceError('TREE_NOT_FOUND', 'Hedef yılbaşı ağacı bulunamadı.');
  }
  if (sender.uid === input.ownerUid) {
    throw new ServiceError(
      'CANNOT_LETTER_OWN_TREE',
      'Kendi yılbaşı ağacınıza mektup bırakamazsınız.',
    );
  }
  if (!isValidLetterOrnamentStyle(input.style)) {
    throw new ServiceError('GENERIC_ERROR', 'Lütfen geçerli bir mektup süsü seçin.');
  }
  assertNoUnsafePayload(input.message);

  const rawMessage = sanitizePlainText(input.message, Number.POSITIVE_INFINITY, true);
  if (rawMessage.length < FIELD_LIMITS.TREE_LETTER_MIN) {
    throw new ServiceError(
      'LETTER_MESSAGE_EMPTY',
      'Lütfen boşluk hariç en az 1 karakter içeren yeni yıl mesajınızı yazın.',
    );
  }
  if (rawMessage.length > FIELD_LIMITS.TREE_LETTER_MAX) {
    throw new ServiceError(
      'LETTER_MESSAGE_TOO_LONG',
      `Yılbaşı mektubu en fazla ${FIELD_LIMITS.TREE_LETTER_MAX} karakter olabilir.`,
      { max: FIELD_LIMITS.TREE_LETTER_MAX },
    );
  }
  const message = sanitizePlainText(rawMessage, FIELD_LIMITS.TREE_LETTER_MAX, true);
  const safeSenderUsername = normalizeUsername(
    sanitizePlainText(sender.username, FIELD_LIMITS.USERNAME_MAX, false),
  );
  const safeSenderDisplayName =
    sanitizePlainText(sender.displayName, FIELD_LIMITS.DISPLAY_NAME_MAX, false) ||
    safeSenderUsername;

  requireAuthenticatedFirestore(sender.uid);

  const now = Date.now();
  const letterId = sender.uid;
  const ornamentRef = doc(db, 'trees', input.ownerUid, 'ornaments', letterId);
  const secretRef = doc(db, 'trees', input.ownerUid, 'letterSecrets', letterId);

  // Pre-check whether this sender already hung a letter on this tree in Firestore
  try {
    const existingSnap = await withFirestoreTimeout(getDoc(ornamentRef), 6000);
    if (existingSnap.exists()) {
      throw new ServiceError(
        'ALREADY_SENT_LETTER',
        'Bu yılbaşı ağacına zaten bir mektup bıraktınız. Her ağaca yalnızca 1 adet mektup bırakılabilir.',
      );
    }
  } catch (checkErr) {
    if (checkErr instanceof ServiceError) {
      throw checkErr;
    }
  }

  const batch = writeBatch(db);

  // 1. Ornament document: ONLY { style, createdAt }!
  batch.set(ornamentRef, {
    style: input.style,
    createdAt: serverTimestamp(),
  });

  // 2. Time-locked secret document
  batch.set(secretRef, {
    senderId: sender.uid,
    senderDisplayName: safeSenderDisplayName,
    senderUsername: safeSenderUsername,
    message,
    style: input.style,
    createdAt: serverTimestamp(),
  });

  try {
    await withFirestoreTimeout(batch.commit(), 10000);
  } catch (err) {
    const errCode = (err as { code?: string })?.code ?? '';
    if (errCode === 'already-exists' || isPermissionDeniedError(err)) {
      try {
        handleFirestoreError(
          err,
          OperationType.WRITE,
          `trees/${input.ownerUid}/ornaments/${letterId}`,
        );
      } catch {
        throw new ServiceError(
          'ALREADY_SENT_LETTER',
          'Mektup gönderilemedi. Bu ağaca daha önce mektup bırakmış olabilirsiniz veya içerik kurallara uymuyor.',
        );
      }
    }
    try {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `trees/${input.ownerUid}/ornaments/${letterId}`,
      );
    } catch (wrappedErr) {
      throw createFirestoreServiceError(
        wrappedErr,
        'Mektup ağaca asılamadı. Lütfen tekrar dene.',
      );
    }
  }

  sessionDataCache.setMySentLetter(sender.uid, input.ownerUid, {
    id: letterId,
    senderId: sender.uid,
    senderDisplayName: safeSenderDisplayName,
    senderUsername: normalizeUsername(sender.username),
    message,
    style: input.style,
    createdAtMs: now,
  });

  return {
    id: letterId,
    style: input.style,
    createdAtMs: now,
  };
}

/**
 * Fetches the letter that the current visitor (`sender.uid`) previously left on `ownerUid`'s tree
 * for preview/editing (allowed by `request.auth.uid == resource.data.senderId`).
 * Cached in-memory for the active session and invalidated on edit/delete/sign-out.
 */
export async function fetchMySentLetterOnTree(
  sender: UserAccount,
  ownerUid: string,
): Promise<TreeLetterSecretRecord | null> {
  if (!ownerUid || !sender.uid || sender.uid === ownerUid) {
    return null;
  }

  requireAuthenticatedFirestore(sender.uid);
  sessionDataCache.syncActiveUid(sender.uid);

  const cached = sessionDataCache.getMySentLetter(sender.uid, ownerUid);
  if (cached.hit) {
    return cached.value
      ? {
          ...cached.value,
          style: isValidLetterOrnamentStyle(cached.value.style)
            ? cached.value.style
            : 'wax-envelope',
        }
      : null;
  }

  const letterId = sender.uid;
  const secretRef = doc(db, 'trees', ownerUid, 'letterSecrets', letterId);

  try {
    const snap = await withFirestoreTimeout(getDoc(secretRef), 8000);
    if (!snap.exists()) {
      sessionDataCache.setMySentLetter(sender.uid, ownerUid, null);
      return null;
    }
    const data = snap.data();
    const rawStyle = data.style;
    const record: TreeLetterSecretRecord = {
      id: snap.id,
      senderId: String(data.senderId || sender.uid),
      senderDisplayName: String(data.senderDisplayName || sender.displayName),
      senderUsername: normalizeUsername(String(data.senderUsername || sender.username)),
      message: String(data.message || ''),
      style: isValidLetterOrnamentStyle(rawStyle) ? rawStyle : 'wax-envelope',
      createdAtMs: toMillis(data.createdAt),
      ...(data.updatedAt ? { updatedAtMs: toMillis(data.updatedAt) } : {}),
    };
    sessionDataCache.setMySentLetter(sender.uid, ownerUid, record);
    return record;
  } catch (err) {
    try {
      handleFirestoreError(
        err,
        OperationType.GET,
        `trees/${ownerUid}/letterSecrets/${letterId}`,
      );
    } catch (wrappedErr) {
      throw createFirestoreServiceError(
        wrappedErr,
        'Gönderdiğin mektup okunamadı. Lütfen bağlantını kontrol edip tekrar dene.',
      );
    }
  }
}

const LETTER_EDIT_DEADLINE_CLOCK_SKEW_MS = 2 * 60 * 1000;

export interface UpdateTreeLetterInput {
  message: string;
  style: LetterOrnamentStyle;
  previousStyle?: LetterOrnamentStyle;
}

/**
 * Updates the current sender's time-locked letter on `ownerUid`'s tree before `LETTER_EDIT_DEADLINE_MS`
 * (2026-12-31T16:00:00.000Z — 1 hour before `TREE_UNLOCK_EPOCH_MS`).
 *
 * Strictly complies with `firestore.rules`:
 * 1. Pre-checks `Date.now() >= LETTER_EDIT_DEADLINE_MS` and throws `ServiceError('LETTER_EDIT_LOCKED')`.
 * 2. Validates `message` (1–1000 chars) and `style` (1–40 chars, in `ORNAMENT_STYLES`).
 * 3. In a single `writeBatch(db)`:
 *    - Updates `trees/{ownerUid}/letterSecrets/{senderUid}` with ONLY `{ message, style, updatedAt: serverTimestamp() }`.
 *    - If `style` changed, updates `trees/{ownerUid}/ornaments/{senderUid}` in the SAME batch with ONLY `{ style }`.
 *    - If `style` did NOT change, does NOT write to `ornaments/{senderUid}` at all.
 */
export async function updateLetterOnTreeBatch(
  ownerUid: string,
  input: UpdateTreeLetterInput,
): Promise<TreeLetterSecretRecord>;
export async function updateLetterOnTreeBatch(
  sender: UserAccount,
  ownerUid: string,
  input: UpdateTreeLetterInput,
): Promise<TreeLetterSecretRecord>;
export async function updateLetterOnTreeBatch(
  senderOrOwnerUid: UserAccount | string,
  ownerUidOrInput: string | UpdateTreeLetterInput,
  maybeInput?: UpdateTreeLetterInput,
): Promise<TreeLetterSecretRecord> {
  const senderAccount: UserAccount | null =
    typeof senderOrOwnerUid === 'object' && senderOrOwnerUid !== null
      ? senderOrOwnerUid
      : null;
  const ownerUid: string =
    typeof senderOrOwnerUid === 'string'
      ? senderOrOwnerUid
      : (ownerUidOrInput as string);
  const input: UpdateTreeLetterInput =
    typeof senderOrOwnerUid === 'string'
      ? (ownerUidOrInput as UpdateTreeLetterInput)
      : (maybeInput as UpdateTreeLetterInput);

  // 1. Enforce edit deadline (1 hour before unlock: 2026-12-31T16:00:00.000Z)
  if (Date.now() >= LETTER_EDIT_DEADLINE_MS) {
    throw new ServiceError(
      'LETTER_EDIT_LOCKED',
      'Mektup düzenleme süresi doldu (kilit açılmasından 1 saat önce kapandı).',
    );
  }

  if (!ownerUid) {
    throw new ServiceError('TREE_NOT_FOUND', 'Hedef yılbaşı ağacı bulunamadı.');
  }

  const senderUid = senderAccount?.uid || auth?.currentUser?.uid || '';
  if (!senderUid) {
    throw new ServiceError(
      'NOT_SIGNED_IN',
      'Bu işlemi yapmak için önce giriş yapmalısınız.',
    );
  }

  if (senderUid === ownerUid) {
    throw new ServiceError(
      'CANNOT_LETTER_OWN_TREE',
      'Kendi yılbaşı ağacınıza mektup bırakamazsınız.',
    );
  }

  // 2. Validate style (1..40 chars and one of the 6 valid ornament styles)
  if (
    typeof input?.style !== 'string' ||
    input.style.length < 1 ||
    input.style.length > 40 ||
    !isValidLetterOrnamentStyle(input.style)
  ) {
    throw new ServiceError('GENERIC_ERROR', 'Lütfen geçerli bir mektup süsü seçin.');
  }
  assertNoUnsafePayload(input.style);

  // 3. Validate message (1..1000 chars, plain text safety)
  assertNoUnsafePayload(input.message);
  const rawMessage = sanitizePlainText(input.message, Number.POSITIVE_INFINITY, true);
  if (rawMessage.length < FIELD_LIMITS.TREE_LETTER_MIN) {
    throw new ServiceError(
      'LETTER_MESSAGE_EMPTY',
      'Lütfen boşluk hariç en az 1 karakter içeren yeni yıl mesajınızı yazın.',
    );
  }
  if (rawMessage.length > FIELD_LIMITS.TREE_LETTER_MAX) {
    throw new ServiceError(
      'LETTER_MESSAGE_TOO_LONG',
      `Yılbaşı mektubu en fazla ${FIELD_LIMITS.TREE_LETTER_MAX} karakter olabilir.`,
      { max: FIELD_LIMITS.TREE_LETTER_MAX },
    );
  }
  const message = sanitizePlainText(rawMessage, FIELD_LIMITS.TREE_LETTER_MAX, true);

  const { uid: activeUid } = requireAuthenticatedFirestore(senderUid);

  const secretRef = doc(db, 'trees', ownerUid, 'letterSecrets', activeUid);
  const ornamentRef = doc(db, 'trees', ownerUid, 'ornaments', activeUid);

  let previousStyle: LetterOrnamentStyle | undefined = isValidLetterOrnamentStyle(
    input.previousStyle,
  )
    ? input.previousStyle
    : undefined;

  if (!previousStyle) {
    try {
      const ornamentSnap = await withFirestoreTimeout(getDoc(ornamentRef), 6000);
      if (ornamentSnap.exists()) {
        const rawOrnamentStyle = ornamentSnap.data()?.style;
        if (isValidLetterOrnamentStyle(rawOrnamentStyle)) {
          previousStyle = rawOrnamentStyle;
        }
      }
    } catch {
      // Proceed with comparison if ornament read fails
    }
  }

  // Re-check deadline right before building batch
  if (Date.now() >= LETTER_EDIT_DEADLINE_MS) {
    throw new ServiceError(
      'LETTER_EDIT_LOCKED',
      'Mektup düzenleme süresi doldu (kilit açılmasından 1 saat önce kapandı).',
    );
  }

  const styleChanged = previousStyle !== input.style;
  const batch = writeBatch(db);

  // 1) Update letterSecrets/{uid} with ONLY { message, style, updatedAt }
  batch.update(secretRef, {
    message,
    style: input.style,
    updatedAt: serverTimestamp(),
  });

  // 2) ONLY if style changed, update ornaments/{uid} in the SAME batch with ONLY { style }
  if (styleChanged) {
    batch.update(ornamentRef, {
      style: input.style,
    });
  }

  try {
    await withFirestoreTimeout(batch.commit(), 10000);
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      if (Date.now() >= LETTER_EDIT_DEADLINE_MS - LETTER_EDIT_DEADLINE_CLOCK_SKEW_MS) {
        throw new ServiceError(
          'LETTER_EDIT_LOCKED',
          'Mektup düzenleme süresi doldu (kilit açılmasından 1 saat önce kapandı).',
        );
      }
      throw new ServiceError(
        'PERMISSION_DENIED',
        'Bu işlem için yetkiniz yok veya güvenlik kuralları tarafından reddedildi.',
      );
    }
    try {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `trees/${ownerUid}/letterSecrets/${activeUid}`,
      );
    } catch (wrappedErr) {
      throw createFirestoreServiceError(
        wrappedErr,
        'Mektup güncellenemedi. Lütfen tekrar dene.',
      );
    }
  }

  const now = Date.now();
  const updatedRecord: TreeLetterSecretRecord = {
    id: activeUid,
    senderId: activeUid,
    senderDisplayName: senderAccount?.displayName || auth.currentUser?.displayName || '',
    senderUsername: normalizeUsername(senderAccount?.username || ''),
    message,
    style: input.style,
    createdAtMs: now,
    updatedAtMs: now,
  };
  sessionDataCache.setMySentLetter(activeUid, ownerUid, updatedRecord);
  return updatedRecord;
}

/**
 * Deletes the current sender's time-locked letter and ornament from `ownerUid`'s tree
 * before `LETTER_EDIT_DEADLINE_MS` (2026-12-31T16:00:00.000Z — 1 hour before `TREE_UNLOCK_EPOCH_MS`).
 */
export async function deleteLetterFromTreeBatch(ownerUid: string): Promise<void>;
export async function deleteLetterFromTreeBatch(
  sender: UserAccount,
  ownerUid: string,
): Promise<void>;
export async function deleteLetterFromTreeBatch(
  senderOrOwnerUid: UserAccount | string,
  maybeOwnerUid?: string,
): Promise<void> {
  const senderAccount: UserAccount | null =
    typeof senderOrOwnerUid === 'object' && senderOrOwnerUid !== null
      ? senderOrOwnerUid
      : null;
  const ownerUid: string =
    typeof senderOrOwnerUid === 'string'
      ? senderOrOwnerUid
      : (maybeOwnerUid as string);

  // 1. Enforce edit/delete deadline (1 hour before unlock: 2026-12-31T16:00:00.000Z)
  if (Date.now() >= LETTER_EDIT_DEADLINE_MS) {
    throw new ServiceError(
      'LETTER_EDIT_LOCKED',
      'Mektup düzenleme süresi doldu (kilit açılmasından 1 saat önce kapandı).',
    );
  }

  if (!ownerUid) {
    throw new ServiceError('TREE_NOT_FOUND', 'Hedef yılbaşı ağacı bulunamadı.');
  }

  const senderUid = senderAccount?.uid || auth?.currentUser?.uid || '';
  if (!senderUid) {
    throw new ServiceError(
      'NOT_SIGNED_IN',
      'Bu işlemi yapmak için önce giriş yapmalısınız.',
    );
  }

  if (senderUid === ownerUid) {
    throw new ServiceError(
      'CANNOT_LETTER_OWN_TREE',
      'Kendi yılbaşı ağacınızdan mektup silemezsiniz.',
    );
  }

  const { uid: activeUid } = requireAuthenticatedFirestore(senderUid);
  const secretRef = doc(db, 'trees', ownerUid, 'letterSecrets', activeUid);
  const ornamentRef = doc(db, 'trees', ownerUid, 'ornaments', activeUid);

  if (Date.now() >= LETTER_EDIT_DEADLINE_MS) {
    throw new ServiceError(
      'LETTER_EDIT_LOCKED',
      'Mektup düzenleme süresi doldu (kilit açılmasından 1 saat önce kapandı).',
    );
  }

  const batch = writeBatch(db);
  batch.delete(secretRef);
  batch.delete(ornamentRef);

  try {
    await withFirestoreTimeout(batch.commit(), 10000);
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      if (Date.now() >= LETTER_EDIT_DEADLINE_MS - LETTER_EDIT_DEADLINE_CLOCK_SKEW_MS) {
        throw new ServiceError(
          'LETTER_EDIT_LOCKED',
          'Mektup düzenleme süresi doldu (kilit açılmasından 1 saat önce kapandı).',
        );
      }
      throw new ServiceError(
        'PERMISSION_DENIED',
        'Bu işlem için yetkiniz yok veya güvenlik kuralları tarafından reddedildi.',
      );
    }
    try {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `trees/${ownerUid}/letterSecrets/${activeUid}`,
      );
    } catch (wrappedErr) {
      throw createFirestoreServiceError(
        wrappedErr,
        'Mektup silinemedi. Lütfen tekrar dene.',
      );
    }
  }
  sessionDataCache.setMySentLetter(activeUid, ownerUid, null);
}

export const LETTER_SECRETS_CLOCK_SKEW_BUFFER_MS = 5_000;
export const LETTER_SECRETS_MAX_RETRIES = 3;
export const LETTER_SECRETS_RETRY_DELAY_MS = 5_000;

/**
 * Subscribes to `trees/{ownerUid}/letterSecrets` ONLY when `isUnlocked === true` AND `account.uid === ownerUid`
 * AND `Date.now() >= TREE_UNLOCK_EPOCH_MS`.
 * Deduplicated via sharedListenerHub so max 1 listener is open per unlocked tree.
 */
export function subscribeToUnlockedLetterSecrets(
  account: UserAccount,
  ownerUid: string,
  isUnlocked: boolean,
  onSecrets: (secretsById: Record<string, TreeLetterSecretRecord>) => void,
  onLocked?: (message: string) => void,
): () => void {
  // Never open the listener before the unlock state or for non-owners
  if (!isUnlocked || account.uid !== ownerUid) {
    onSecrets({});
    return () => {};
  }

  if (!hasAuthenticatedNonAnonymousUser()) {
    onSecrets({});
    return () => {};
  }

  const channelKey = `tree:secrets:${ownerUid}`;
  const unsubShared = sharedListenerHub.subscribe<
    Record<string, TreeLetterSecretRecord>,
    string
  >(
    channelKey,
    (emitData, emitError) => {
      const secretsCol = collection(db, 'trees', ownerUid, 'letterSecrets');
      let unsubFirestore: (() => void) | null = null;
      let timerId: ReturnType<typeof setTimeout> | null = null;
      let disposed = false;
      let retryCount = 0;

      const attachListener = () => {
        if (disposed) return;
        if (unsubFirestore) {
          unsubFirestore();
          unsubFirestore = null;
        }

        unsubFirestore = onSnapshot(
          secretsCol,
          (snap) => {
            if (disposed) return;
            retryCount = 0;
            const map: Record<string, TreeLetterSecretRecord> = {};
            for (const d of snap.docs) {
              const data = d.data();
              const rawStyle = data.style;
              map[d.id] = {
                id: d.id,
                senderId: String(data.senderId || ''),
                senderDisplayName: String(data.senderDisplayName || ''),
                senderUsername: String(data.senderUsername || ''),
                message: String(data.message || ''),
                style: isValidLetterOrnamentStyle(rawStyle) ? rawStyle : 'wax-envelope',
                createdAtMs: toMillis(data.createdAt),
              };
            }
            emitData(map);
          },
          (err) => {
            if (disposed || isDeletingAccount) return;
            if (unsubFirestore) {
              unsubFirestore();
              unsubFirestore = null;
            }

            if (isPermissionDeniedError(err)) {
              if (retryCount < LETTER_SECRETS_MAX_RETRIES) {
                retryCount++;
                timerId = setTimeout(attachListener, LETTER_SECRETS_RETRY_DELAY_MS);
                return;
              }
              emitData({});
              emitError("Mektuplar 31 Aralık 2026 20:00'de açılacak");
              return;
            }

            try {
              handleFirestoreError(err, OperationType.LIST, `trees/${ownerUid}/letterSecrets`);
            } catch {
              emitData({});
            }
          },
        );
      };

      // Wait until TREE_UNLOCK_EPOCH_MS + 5 seconds (for server clock skew) before opening onSnapshot
      const targetOpenMs = TREE_UNLOCK_EPOCH_MS + LETTER_SECRETS_CLOCK_SKEW_BUFFER_MS;
      const initialDelayMs = Math.max(0, targetOpenMs - Date.now());
      if (initialDelayMs > 0) {
        timerId = setTimeout(attachListener, initialDelayMs);
      } else {
        attachListener();
      }

      return () => {
        disposed = true;
        if (timerId !== null) {
          clearTimeout(timerId);
          timerId = null;
        }
        if (unsubFirestore) {
          unsubFirestore();
          unsubFirestore = null;
        }
      };
    },
    onSecrets,
    onLocked,
  );

  return registerActiveSnapshot(unsubShared);
}

const READ_LETTERS_STORAGE_PREFIX = 'kuzey_cekilisi_read_tree_letters_';

export function getReadLetterIds(ownerUid: string): Set<string> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return new Set();
    const raw = window.localStorage.getItem(`${READ_LETTERS_STORAGE_PREFIX}${ownerUid}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

export function markLetterAsRead(ownerUid: string, letterId: string): Set<string> {
  const current = getReadLetterIds(ownerUid);
  current.add(letterId);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        `${READ_LETTERS_STORAGE_PREFIX}${ownerUid}`,
        JSON.stringify(Array.from(current)),
      );
    }
  } catch {
    // Ignore storage errors
  }
  return current;
}
