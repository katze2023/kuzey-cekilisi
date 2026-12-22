import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import type { TFunction } from 'i18next';

import tr from '../locales/tr.json';
import en from '../locales/en.json';
import pl from '../locales/pl.json';
import de from '../locales/de.json';
import fr from '../locales/fr.json';
import es from '../locales/es.json';
import { LETTER_EDIT_DEADLINE_MS, TREE_UNLOCK_EPOCH_MS } from './treeLock';

export const SUPPORTED_LANGUAGES = ['tr', 'en', 'pl', 'de', 'fr', 'es'] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const LANGUAGE_STORAGE_KEY = 'kuzey_cekilisi_lang';

export interface LanguageMetadata {
  code: string;
  nativeName: string;
  locale: string;
}

export const LANGUAGE_META: Record<SupportedLanguage, LanguageMetadata> = {
  tr: { code: 'TR', nativeName: 'Türkçe', locale: 'tr-TR' },
  en: { code: 'EN', nativeName: 'English', locale: 'en-US' },
  pl: { code: 'PL', nativeName: 'Polski', locale: 'pl-PL' },
  de: { code: 'DE', nativeName: 'Deutsch', locale: 'de-DE' },
  fr: { code: 'FR', nativeName: 'Français', locale: 'fr-FR' },
  es: { code: 'ES', nativeName: 'Español', locale: 'es-ES' },
};

export const LOCALE_MAP: Record<SupportedLanguage, string> = {
  tr: 'tr-TR',
  en: 'en-US',
  pl: 'pl-PL',
  de: 'de-DE',
  fr: 'fr-FR',
  es: 'es-ES',
};

export function getLocaleForLanguage(lang: SupportedLanguage = getActiveLanguage()): string {
  return LOCALE_MAP[lang] || 'tr-TR';
}

/**
 * Resolves a browser or stored language tag to one of ['tr', 'en', 'pl', 'de', 'fr', 'es'].
 * Requirement:
 * - Default and fallback language is 'tr' when no language input is provided.
 * - Regional tags (e.g. de-AT, fr-CA, es-MX) map to their primary language code.
 * - If browser language is outside tr/en/pl/de/fr/es (and no valid preference is saved), resolve to 'en'.
 */
export function resolveSupportedLanguage(rawLang?: string | null): SupportedLanguage {
  if (!rawLang || typeof rawLang !== 'string') {
    return 'tr';
  }
  const trimmed = rawLang.trim();
  if (!trimmed) {
    return 'tr';
  }
  const normalized = trimmed.toLowerCase().split(/[-_]/)[0];
  if ((SUPPORTED_LANGUAGES as readonly string[]).includes(normalized)) {
    return normalized as SupportedLanguage;
  }
  return 'en';
}

const customLanguageDetector = {
  name: 'kuzeyLanguageDetector',
  lookup(): SupportedLanguage {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
        if (stored && (SUPPORTED_LANGUAGES as readonly string[]).includes(stored)) {
          return stored as SupportedLanguage;
        }
      }
      if (typeof navigator !== 'undefined') {
        const navLang =
          (Array.isArray(navigator.languages) && navigator.languages[0]) ||
          navigator.language;
        if (navLang) {
          return resolveSupportedLanguage(navLang);
        }
      }
    } catch {
      // ignore storage/navigator errors in restricted environments
    }
    return 'tr';
  },
  cacheUserLanguage(lng: string): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lng);
      }
    } catch {
      // ignore storage errors
    }
  },
};

const languageDetector = new LanguageDetector();
languageDetector.addDetector(customLanguageDetector);

export function isDevRuntime(): boolean {
  try {
    return (
      typeof import.meta !== 'undefined' &&
      Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV)
    );
  } catch {
    return false;
  }
}

export function reportMissingTranslationKey(
  lngs: readonly string[],
  ns: string,
  key: string,
  devOverride?: boolean,
  logger: (message: string) => void = (msg) => console.warn(msg),
): void {
  const shouldLog = devOverride !== undefined ? devOverride : isDevRuntime();
  if (!shouldLog) return;
  const languages = lngs.length > 0 ? lngs.join(', ') : 'unknown';
  logger(`[i18n] Missing translation key: "${key}" (ns: ${ns}, lng: ${languages})`);
}

const IS_DEV = isDevRuntime();

void i18n
  .use(languageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      tr: { translation: tr },
      en: { translation: en },
      pl: { translation: pl },
      de: { translation: de },
      fr: { translation: fr },
      es: { translation: es },
    },
    fallbackLng: 'tr',
    supportedLngs: ['tr', 'en', 'pl', 'de', 'fr', 'es'],
    detection: {
      order: ['kuzeyLanguageDetector'],
      caches: ['kuzeyLanguageDetector'],
    },
    interpolation: {
      escapeValue: false, // React already escapes values safely
    },
    saveMissing: IS_DEV,
    missingKeyHandler: (lngs, ns, key) => {
      reportMissingTranslationKey(lngs, ns, key, IS_DEV);
    },
    returnNull: false,
    returnEmptyString: false,
  });

function syncDocumentLangAndTitle(lng: string): void {
  if (typeof document === 'undefined') return;
  const resolved = (SUPPORTED_LANGUAGES as readonly string[]).includes(lng)
    ? (lng as SupportedLanguage)
    : 'tr';
  document.documentElement.lang = resolved;
  const title = i18n.t('common.appTitle', { lng: resolved });
  if (title && title !== 'common.appTitle') {
    document.title = title;
  }
}

syncDocumentLangAndTitle(i18n.language || 'tr');
i18n.on('languageChanged', (lng) => {
  syncDocumentLangAndTitle(lng);
});

export function getActiveLanguage(): SupportedLanguage {
  const current = i18n.language;
  if (current && (SUPPORTED_LANGUAGES as readonly string[]).includes(current)) {
    return current as SupportedLanguage;
  }
  return 'tr';
}

export async function setAppLanguage(lng: SupportedLanguage): Promise<void> {
  await i18n.changeLanguage(lng);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lng);
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Formats the unlock date (2026-12-31T17:00:00.000Z = 1798736400000 ms)
 * dynamically using Intl.DateTimeFormat in the active language and the user's local timezone.
 */
export function formatUnlockDate(
  timestampMs: number = TREE_UNLOCK_EPOCH_MS,
  lang: SupportedLanguage = getActiveLanguage(),
  timeZone?: string,
): string {
  const locale = LOCALE_MAP[lang] || 'tr-TR';
  const resolvedTimeZone =
    timeZone ||
    (() => {
      try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone;
      } catch {
        return undefined;
      }
    })();

  try {
    return new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'long',
      hour: '2-digit',
      minute: '2-digit',
      timeZoneName: 'short',
      ...(resolvedTimeZone ? { timeZone: resolvedTimeZone } : {}),
    }).format(new Date(timestampMs));
  } catch {
    return new Date(timestampMs).toLocaleString(locale);
  }
}

/**
 * Formats the letter edit/delete deadline (2026-12-31T16:00:00.000Z = 1798732800000 ms,
 * 1 hour before TREE_UNLOCK_EPOCH_MS) dynamically in the user's local timezone and active language
 * (e.g., "31 Aralık 19:00" in Europe/Istanbul, "31 grudnia, 17:00" in Europe/Warsaw).
 */
export function formatEditDeadlineDate(
  timestampMs: number = LETTER_EDIT_DEADLINE_MS,
  lang: SupportedLanguage = getActiveLanguage(),
  timeZone?: string,
): string {
  return formatUnlockDate(timestampMs, lang, timeZone);
}

export type AppErrorCode = keyof typeof tr.errors;

export class AppError extends Error {
  public readonly code: AppErrorCode;
  public readonly params?: Record<string, string | number>;

  constructor(
    code: AppErrorCode,
    defaultMessage?: string,
    params?: Record<string, string | number>,
  ) {
    const fallbackMsg =
      defaultMessage ||
      (i18n.t(`errors.${code}`, { lng: 'tr', ...(params || {}) }) as string) ||
      code;
    super(fallbackMsg);
    this.name = 'AppError';
    this.code = code;
    this.params = params;
  }
}

/**
 * Translates any error (AppError, ServiceError, SanitizeError, SolverError, or Firebase Auth/Firestore error)
 * strictly by its structured `err.code` property into a localized string without comparing error message text.
 * Unknown or permission errors are NEVER translated to ROOM_NOT_FOUND.
 */
export function translateError(
  err: unknown,
  t: TFunction,
  fallbackCode: AppErrorCode = 'GENERIC_ERROR',
): string {
  if (!err) {
    return t(`errors.${fallbackCode}`);
  }

  if (err instanceof AppError) {
    return t(`errors.${err.code}`, (err.params ?? {}) as Record<string, unknown>);
  }

  const anyErr = err as {
    code?: unknown;
    params?: Record<string, unknown>;
  };

  const rawCode = typeof anyErr.code === 'string' ? anyErr.code : '';
  if (!rawCode) {
    return t(`errors.${fallbackCode}`);
  }

  // Direct match against known application error codes (AppErrorCode)
  if (rawCode in tr.errors) {
    return t(`errors.${rawCode}`, anyErr.params ?? {});
  }

  // Map Firebase Auth & Firestore SDK error codes strictly by code
  switch (rawCode) {
    case 'permission-denied':
    case 'firestore/permission-denied':
    case 'already-exists':
    case 'firestore/already-exists':
      return t('errors.PERMISSION_DENIED');
    case 'unavailable':
    case 'firestore/unavailable':
    case 'deadline-exceeded':
    case 'firestore/deadline-exceeded':
    case 'auth/network-request-failed':
      return t('errors.OFFLINE');
    case 'unauthenticated':
    case 'firestore/unauthenticated':
      return t('errors.NOT_SIGNED_IN');
    case 'not-found':
    case 'firestore/not-found':
      return t('errors.NOT_FOUND');
    case 'auth/invalid-email':
      return t('errors.INVALID_EMAIL');
    case 'auth/weak-password':
      return t('errors.WEAK_PASSWORD');
    case 'auth/email-already-in-use':
    case 'auth/account-exists-with-different-credential':
      return t('errors.EMAIL_IN_USE');
    case 'auth/wrong-password':
      return t('errors.WRONG_PASSWORD');
    case 'auth/requires-recent-login':
    case 'auth/credential-too-old-login-again':
      return t('errors.REQUIRES_RECENT_LOGIN');
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
      return t('errors.INVALID_CREDENTIALS');
    case 'auth/too-many-requests':
      return t('errors.TOO_MANY_REQUESTS');
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return t('errors.POPUP_CLOSED');
    case 'auth/popup-blocked':
      return t('errors.POPUP_BLOCKED');
    case 'auth/unauthorized-domain':
      return t('errors.UNAUTHORIZED_DOMAIN');
    case 'auth/operation-not-allowed':
    case 'auth/configuration-not-found':
    case 'auth/admin-restricted-operation':
      return t('errors.PROVIDER_NOT_ENABLED');
    default:
      return t(`errors.${fallbackCode}`);
  }
}

export default i18n;

