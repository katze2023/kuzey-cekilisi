import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import type { Analytics } from 'firebase/analytics';
import { getAuth, type Auth } from 'firebase/auth';
import {
  doc,
  getDoc,
  getFirestore,
  initializeFirestore,
  setLogLevel,
  type Firestore,
} from 'firebase/firestore';
import { cryptoRandomInt } from './solver';

export interface ResolvedFirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId?: string;
  firestoreDatabaseId?: string;
}

// Gerçek proje değerleri kaynak koda yazılmaz. Yapılandırma yalnızca
// VITE_FIREBASE_* ortam değişkenlerinden (.env.local) okunur; eksikse
// uygulama FirebaseSetupCard ile kurulum yönergesini gösterir.
export const DEFAULT_FIREBASE_CONFIG: ResolvedFirebaseConfig = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  storageBucket: '',
  messagingSenderId: '',
  appId: '',
};

export const REQUIRED_FIREBASE_ENV_KEYS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
] as const;

/**
 * Verbatim schema constants synchronized with firebase-blueprint.json & firestore.rules
 */
export const USERNAME_REGEX = /^[a-z0-9._-]{3,20}$/;
export const INVITE_CODE_REGEX = /^[A-Za-z0-9_-]{4,20}$/;
export const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

export const PENDING_INVITE_STORAGE_KEY = 'pendingInviteCode';

export const FIELD_LIMITS = {
  USERNAME_MIN: 3,
  USERNAME_MAX: 20,
  DISPLAY_NAME_MIN: 1,
  DISPLAY_NAME_MAX: 50,
  EMAIL_MIN: 3,
  EMAIL_MAX: 120,
  TREE_GREETING_MAX: 200,
  TREE_LETTER_MIN: 1,
  TREE_LETTER_MAX: 1000,
  DRAW_TITLE_MAX: 80,
  DRAW_BUDGET_MAX: 40,
  DRAW_DELIVERY_DATE_MAX: 40,
  PARTICIPANT_CLUE_MAX: 300,
  MAX_MEMBERS: 50,
  MAX_EXCLUSIONS: 100,
} as const;

export const DEFAULT_TREE_GREETING = 'Yeni yıl dileklerini ağacıma asabilirsin!';

export class ServiceError extends Error {
  public readonly code: string;
  public readonly params?: Record<string, string | number>;

  constructor(
    code: string,
    message: string,
    params?: Record<string, string | number>,
  ) {
    super(message);
    this.name = 'ServiceError';
    this.code = code;
    this.params = params;
  }
}

/**
 * Normalizes a raw username input by trimming whitespace, stripping leading '@', and lowercasing.
 */
export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@+/, '').toLowerCase();
}

/**
 * Validates a username against ^[a-z0-9._-]{3,20}$.
 */
export function validateUsername(raw: string): {
  valid: boolean;
  normalized: string;
  code?: 'USERNAME_INVALID';
  error?: string;
} {
  const normalized = normalizeUsername(raw);
  if (normalized.length < FIELD_LIMITS.USERNAME_MIN) {
    return {
      valid: false,
      normalized,
      code: 'USERNAME_INVALID',
      error: 'Kullanıcı adı en az 3 karakter olmalıdır.',
    };
  }
  if (normalized.length > FIELD_LIMITS.USERNAME_MAX) {
    return {
      valid: false,
      normalized,
      code: 'USERNAME_INVALID',
      error: 'Kullanıcı adı en fazla 20 karakter olabilir.',
    };
  }
  if (!USERNAME_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      code: 'USERNAME_INVALID',
      error:
        'Kullanıcı adı yalnızca küçük İngilizce harf (a-z), rakam (0-9), nokta (.), alt çizgi (_) ve tire (-) içerebilir.',
    };
  }
  return { valid: true, normalized };
}

export const EMAIL_FORMAT_REGEX = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * Normalizes a raw email input by trimming whitespace and lowercasing.
 */
export function normalizeEmail(raw?: string | null): string {
  return String(raw ?? '').trim().toLowerCase();
}

/**
 * Validates that a normalized email satisfies FIELD_LIMITS.EMAIL_MIN..FIELD_LIMITS.EMAIL_MAX (120)
 * and standard single-line email syntax.
 */
export function isValidEmailFormat(rawEmail?: string | null): boolean {
  const normalized = normalizeEmail(rawEmail);
  return (
    normalized.length >= FIELD_LIMITS.EMAIL_MIN &&
    normalized.length <= FIELD_LIMITS.EMAIL_MAX &&
    EMAIL_FORMAT_REGEX.test(normalized)
  );
}

/**
 * Single canonical invite code normalization function used across code generation,
 * deep-link parsing, manual form entry, and Firestore lookups.
 * Always performs trim() + toUpperCase() and never lowercases.
 */
export function normalizeInviteCode(raw?: string | null): string {
  return String(raw ?? '').trim().toUpperCase();
}

/**
 * Validates a normalized invite code against ^[A-Za-z0-9_-]{4,20}$ (matching firestore.rules).
 */
export function isValidInviteCode(code: string): boolean {
  return INVITE_CODE_REGEX.test(code);
}

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Generates a cryptographically random 6-character uppercase alphanumeric invite code.
 */
export function generateInviteCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    const idx = cryptoRandomInt(INVITE_ALPHABET.length);
    code += INVITE_ALPHABET[idx];
  }
  return normalizeInviteCode(code);
}

/**
 * Persists a pending invite code in both sessionStorage and localStorage under "pendingInviteCode".
 */
export function savePendingInviteCode(rawCode: string): string | null {
  const normalized = normalizeInviteCode(rawCode);
  if (!normalized) return null;
  try {
    if (typeof window !== 'undefined') {
      window.sessionStorage?.setItem(PENDING_INVITE_STORAGE_KEY, normalized);
      window.localStorage?.setItem(PENDING_INVITE_STORAGE_KEY, normalized);
    }
  } catch {
    // Ignore storage access errors in restricted frames
  }
  return normalized;
}

/**
 * Reads a pending invite code from URL (?join=KOD) or falls back to sessionStorage / localStorage ("pendingInviteCode").
 * When present in the URL, immediately stores it in sessionStorage and localStorage so it is never lost across auth flows.
 */
export function readPendingInviteCode(search?: string): string | null {
  const queryString =
    search !== undefined
      ? search
      : typeof window !== 'undefined'
        ? window.location.search
        : '';
  const params = new URLSearchParams(queryString);
  const rawFromUrl = normalizeInviteCode(params.get('join'));
  if (rawFromUrl) {
    savePendingInviteCode(rawFromUrl);
    return rawFromUrl;
  }

  try {
    if (typeof window !== 'undefined') {
      const fromSession = normalizeInviteCode(
        window.sessionStorage?.getItem(PENDING_INVITE_STORAGE_KEY),
      );
      if (fromSession) return fromSession;
      const fromLocal = normalizeInviteCode(
        window.localStorage?.getItem(PENDING_INVITE_STORAGE_KEY),
      );
      if (fromLocal) return fromLocal;
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

/**
 * Clears "pendingInviteCode" from sessionStorage & localStorage and removes ?join=... from URL via history.replaceState.
 */
export function clearPendingInviteCodeAndUrl(): void {
  try {
    if (typeof window !== 'undefined') {
      window.sessionStorage?.removeItem(PENDING_INVITE_STORAGE_KEY);
      window.localStorage?.removeItem(PENDING_INVITE_STORAGE_KEY);

      if (window.location.search.includes('join=')) {
        const url = new URL(window.location.href);
        url.searchParams.delete('join');
        const nextSearch = url.searchParams.toString();
        const nextUrl = `${url.pathname}${nextSearch ? `?${nextSearch}` : ''}${url.hash}`;
        window.history.replaceState(null, '', nextUrl);
      }
    }
  } catch {
    // Ignore storage/history errors
  }
}

/**
 * Parses URL query parameters (?join=KOD or ?tree=kullaniciadi) for deep-link routing.
 */
export function parseUrlRoutingParams(search: string): {
  joinCode: string | null;
  treeUsername: string | null;
} {
  const params = new URLSearchParams(search);
  const rawJoin = normalizeInviteCode(params.get('join'));
  const rawTree = normalizeUsername(params.get('tree') ?? '');

  return {
    joinCode: isValidInviteCode(rawJoin) ? rawJoin : null,
    treeUsername: USERNAME_REGEX.test(rawTree) ? rawTree : null,
  };
}

/**
 * Normalizes a Firestore database ID from environment variables.
 * Handles accidental "VITE_FIREBASE_DATABASE_ID=(default)" prefixes and treats "(default)" as undefined.
 */
export function sanitizeFirestoreDatabaseId(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  let cleaned = raw.trim();
  if (/^VITE_FIREBASE_DATABASE_ID\s*=/i.test(cleaned)) {
    cleaned = cleaned.replace(/^VITE_FIREBASE_DATABASE_ID\s*=/i, '').trim();
  }
  cleaned = cleaned.replace(/^['"]|['"]$/g, '').trim();
  if (!cleaned || cleaned === '(default)') {
    return undefined;
  }
  return cleaned;
}

/**
 * Resolves Firebase configuration from VITE_FIREBASE_* environment variables,
 * falling back to DEFAULT_FIREBASE_CONFIG (boş; değerler .env.local dosyasından gelir).
 */
export function resolveFirebaseConfig(
  env: Record<string, string | undefined>,
  appletFallback?: Partial<ResolvedFirebaseConfig> | null,
): {
  config: ResolvedFirebaseConfig;
  isConfigured: boolean;
  missingKeys: string[];
} {
  const apiKey = (env.VITE_FIREBASE_API_KEY || appletFallback?.apiKey || '').trim();
  const authDomain = (
    env.VITE_FIREBASE_AUTH_DOMAIN ||
    appletFallback?.authDomain ||
    ''
  ).trim();
  const envProjectId = (env.VITE_FIREBASE_PROJECT_ID || '').trim();
  const fallbackProjectId = (appletFallback?.projectId || '').trim();
  const projectId = envProjectId || fallbackProjectId;
  const storageBucket = (
    env.VITE_FIREBASE_STORAGE_BUCKET ||
    appletFallback?.storageBucket ||
    ''
  ).trim();
  const messagingSenderId = (
    env.VITE_FIREBASE_MESSAGING_SENDER_ID ||
    appletFallback?.messagingSenderId ||
    ''
  ).trim();
  const appId = (env.VITE_FIREBASE_APP_ID || appletFallback?.appId || '').trim();
  const measurementId = (
    env.VITE_FIREBASE_MEASUREMENT_ID ||
    appletFallback?.measurementId ||
    ''
  ).trim();

  // Only inherit appletFallback.firestoreDatabaseId when targeting the same Firebase project
  const isDifferentEnvProject =
    Boolean(envProjectId) &&
    Boolean(fallbackProjectId) &&
    envProjectId !== fallbackProjectId;
  const rawDatabaseId =
    env.VITE_FIREBASE_DATABASE_ID !== undefined && env.VITE_FIREBASE_DATABASE_ID.trim() !== ''
      ? env.VITE_FIREBASE_DATABASE_ID
      : isDifferentEnvProject
        ? ''
        : appletFallback?.firestoreDatabaseId || '';
  const firestoreDatabaseId = sanitizeFirestoreDatabaseId(rawDatabaseId);

  const missingKeys: string[] = [];
  if (!apiKey) missingKeys.push('VITE_FIREBASE_API_KEY');
  if (!authDomain) missingKeys.push('VITE_FIREBASE_AUTH_DOMAIN');
  if (!projectId || projectId === 'remixed-project-id') {
    missingKeys.push('VITE_FIREBASE_PROJECT_ID');
  }
  if (!storageBucket) missingKeys.push('VITE_FIREBASE_STORAGE_BUCKET');
  if (!messagingSenderId) missingKeys.push('VITE_FIREBASE_MESSAGING_SENDER_ID');
  if (!appId) missingKeys.push('VITE_FIREBASE_APP_ID');

  return {
    config: {
      apiKey,
      authDomain,
      projectId,
      storageBucket,
      messagingSenderId,
      appId,
      measurementId: measurementId || undefined,
      firestoreDatabaseId,
    },
    isConfigured: missingKeys.length === 0,
    missingKeys,
  };
}

const metaEnv: Record<string, string | undefined> =
  typeof import.meta !== 'undefined' && import.meta.env
    ? (import.meta.env as unknown as Record<string, string | undefined>)
    : {};

// Always resolve against VITE_FIREBASE_* env vars. DEFAULT_FIREBASE_CONFIG is
// intentionally empty so no real project credentials live in source control.
const resolved = resolveFirebaseConfig(metaEnv, DEFAULT_FIREBASE_CONFIG);

export const firebaseConfig = resolved.config;
export const isFirebaseConfigured = resolved.isConfigured;
export const missingFirebaseEnvKeys = resolved.missingKeys;

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
export let analytics: Analytics | null = null;

if (isFirebaseConfigured) {
  // Silence internal @firebase/firestore console.error network/timeout banners so proxy/offline transitions
  // are handled cleanly by application error handlers without triggering uncaught console error overlays.
  try {
    setLogLevel('silent');
  } catch {
    // Ignore if setLogLevel is unavailable
  }

  appInstance = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  authInstance = getAuth(appInstance);

  // Enable experimentalAutoDetectLongPolling so iframe/proxy environments that buffer WebChannel streams
  // immediately fall back to HTTP long-polling instead of hanging for 10 seconds.
  try {
    dbInstance = firebaseConfig.firestoreDatabaseId
      ? initializeFirestore(
          appInstance,
          { experimentalAutoDetectLongPolling: true },
          firebaseConfig.firestoreDatabaseId,
        )
      : initializeFirestore(appInstance, {
          experimentalAutoDetectLongPolling: true,
        });
  } catch {
    dbInstance = firebaseConfig.firestoreDatabaseId
      ? getFirestore(appInstance, firebaseConfig.firestoreDatabaseId)
      : getFirestore(appInstance);
  }

  if (typeof window !== 'undefined' && firebaseConfig.measurementId) {
    const loadAnalytics = () => {
      void import('firebase/analytics')
        .then(async ({ getAnalytics, isSupported }) => {
          if ((await isSupported()) && appInstance) {
            analytics = getAnalytics(appInstance);
          }
        })
        .catch(() => {
          // Analytics unavailable in current environment
        });
    };
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(loadAnalytics, { timeout: 3000 });
    } else {
      window.setTimeout(loadAnalytics, 1500);
    }
  }
}

export const app = appInstance as FirebaseApp;
export const auth = authInstance as Auth;
export const db = dbInstance as Firestore;

/**
 * Structured Firestore Error Handling (required by firebase-integration-rpc skill)
 */
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const message = error instanceof Error ? error.message : String(error);
  const currentUser = authInstance?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: message,
    authInfo: {
      userId: currentUser?.uid ?? null,
      email: currentUser?.email ?? null,
      emailVerified: currentUser?.emailVerified ?? null,
      isAnonymous: currentUser?.isAnonymous ?? null,
      tenantId: currentUser?.tenantId ?? null,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
    operationType,
    path,
  };
  throw new Error(JSON.stringify(errInfo));
}

/**
 * Validate connection to Firestore on demand (authenticated non-anonymous users only)
 */
export async function testConnection(): Promise<void> {
  if (!dbInstance || !authInstance?.currentUser || authInstance.currentUser.isAnonymous) return;
  try {
    await getDoc(doc(dbInstance, 'users', authInstance.currentUser.uid));
  } catch {
    // Offline or permission-denied is handled gracefully by callers
  }
}
