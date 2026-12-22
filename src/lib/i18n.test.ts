import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import i18n, {
  AppError,
  SUPPORTED_LANGUAGES,
  formatEditDeadlineDate,
  formatUnlockDate,
  reportMissingTranslationKey,
  resolveSupportedLanguage,
  setAppLanguage,
  translateError,
} from './i18n';
import {
  FIELD_LIMITS,
  ServiceError,
  isValidEmailFormat,
  normalizeEmail,
} from './firebase';
import {
  classifyPasswordResetError,
  resolvePasswordResetAuthLanguage,
} from './drawService';
import { SanitizeError } from './sanitize';
import { SolverError } from './solver';
import { LETTER_EDIT_DEADLINE_MS, TREE_UNLOCK_EPOCH_MS } from './treeLock';
import tr from '../locales/tr.json';
import en from '../locales/en.json';
import pl from '../locales/pl.json';
import de from '../locales/de.json';
import fr from '../locales/fr.json';
import es from '../locales/es.json';

function collectBaseKeys(obj: Record<string, unknown>, prefix = ''): Set<string> {
  const keys = new Set<string>();
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      for (const child of collectBaseKeys(v as Record<string, unknown>, full)) {
        keys.add(child);
      }
    } else {
      // Normalize i18next plural suffixes (_one, _few, _many, _other) to base key
      const normalized = full.replace(/_(one|few|many|other)$/, '');
      keys.add(normalized);
    }
  }
  return keys;
}

describe('i18n Multi-Language Configuration (tr, en, pl, de, fr, es)', () => {
  it('verifies TREE_UNLOCK_EPOCH_MS (2026-12-31T17:00:00.000Z) and LETTER_EDIT_DEADLINE_MS (2026-12-31T16:00:00.000Z)', () => {
    assert.equal(new Date(TREE_UNLOCK_EPOCH_MS).toISOString(), '2026-12-31T17:00:00.000Z');
    assert.equal(TREE_UNLOCK_EPOCH_MS, Date.UTC(2026, 11, 31, 17, 0, 0));

    assert.equal(new Date(LETTER_EDIT_DEADLINE_MS).toISOString(), '2026-12-31T16:00:00.000Z');
    assert.equal(LETTER_EDIT_DEADLINE_MS, TREE_UNLOCK_EPOCH_MS - 60 * 60 * 1000);
  });

  it('resolves supported languages (tr, en, pl, de, fr, es) including regional tags (de-AT, fr-CA, es-MX) and falls back to en for unsupported languages (ja)', () => {
    assert.deepEqual(SUPPORTED_LANGUAGES, ['tr', 'en', 'pl', 'de', 'fr', 'es']);
    assert.equal(resolveSupportedLanguage(undefined), 'tr');
    assert.equal(resolveSupportedLanguage(null), 'tr');
    assert.equal(resolveSupportedLanguage(''), 'tr');
    assert.equal(resolveSupportedLanguage('tr'), 'tr');
    assert.equal(resolveSupportedLanguage('tr-TR'), 'tr');
    assert.equal(resolveSupportedLanguage('en'), 'en');
    assert.equal(resolveSupportedLanguage('en-GB'), 'en');
    assert.equal(resolveSupportedLanguage('pl'), 'pl');
    assert.equal(resolveSupportedLanguage('pl-PL'), 'pl');
    assert.equal(resolveSupportedLanguage('de'), 'de');
    assert.equal(resolveSupportedLanguage('de-DE'), 'de');
    assert.equal(resolveSupportedLanguage('de-AT'), 'de');
    assert.equal(resolveSupportedLanguage('fr'), 'fr');
    assert.equal(resolveSupportedLanguage('fr-FR'), 'fr');
    assert.equal(resolveSupportedLanguage('fr-CA'), 'fr');
    assert.equal(resolveSupportedLanguage('es'), 'es');
    assert.equal(resolveSupportedLanguage('es-ES'), 'es');
    assert.equal(resolveSupportedLanguage('es-MX'), 'es');
    // Browser languages outside tr/en/pl/de/fr/es fall back to 'en'
    assert.equal(resolveSupportedLanguage('ja'), 'en');
    assert.equal(resolveSupportedLanguage('ja-JP'), 'en');
  });

  it('maintains 100% normalized key parity across all 6 locale files (tr, en, pl, de, fr, es)', () => {
    const trKeys = collectBaseKeys(tr as unknown as Record<string, unknown>);
    const localesMap: Record<string, Set<string>> = {
      en: collectBaseKeys(en as unknown as Record<string, unknown>),
      pl: collectBaseKeys(pl as unknown as Record<string, unknown>),
      de: collectBaseKeys(de as unknown as Record<string, unknown>),
      fr: collectBaseKeys(fr as unknown as Record<string, unknown>),
      es: collectBaseKeys(es as unknown as Record<string, unknown>),
    };

    for (const [lng, keys] of Object.entries(localesMap)) {
      const missing = [...trKeys].filter((k) => !keys.has(k));
      const extra = [...keys].filter((k) => !trKeys.has(k));
      assert.deepEqual(missing, [], `Missing keys in ${lng}.json: ${missing.join(', ')}`);
      assert.deepEqual(extra, [], `Extra keys in ${lng}.json: ${extra.join(', ')}`);
    }

    const requiredKeys = [
      'auth.forgotPasswordBtn',
      'auth.forgotPasswordPromptAfterError',
      'auth.forgotPasswordTitle',
      'auth.forgotPasswordDesc',
      'auth.forgotPasswordGoogleNote',
      'auth.forgotPasswordSubmit',
      'auth.forgotPasswordSending',
      'auth.forgotPasswordCooldown',
      'auth.forgotPasswordSuccess',
      'auth.backToLoginBtn',
      'errors.TOO_MANY_REQUESTS',
      'tree.mySentLetterCardTitle',
      'tree.editableUntilNotice',
      'tree.editDeadlinePassedNotice',
      'tree.editLetterBtn',
      'tree.deleteLetterBtn',
      'tree.editModalKicker',
      'tree.editModalTitle',
      'tree.updateLetterSubmitBtn',
      'tree.updatingLetter',
      'tree.confirmDeleteTitle',
      'tree.confirmDeleteDesc',
      'tree.confirmDeleteYes',
      'errors.LETTER_EDIT_LOCKED',
      'account.modalTitle',
      'account.usernameSectionTitle',
      'account.emailSectionTitle',
      'account.passwordSectionTitle',
      'account.dangerZoneTitle',
      'account.closeModalTitle',
      'account.typeConfirmLabel',
      'errors.WRONG_PASSWORD',
      'errors.REQUIRES_RECENT_LOGIN',
      'errors.ACCOUNT_DELETE_PARTIAL',
      'errors.CONFIRMATION_MISMATCH',
      'errors.INVITE_NOT_FOUND',
      'errors.DRAW_NOT_FOUND',
      'errors.DRAW_ALREADY_DRAWN',
      'errors.DRAW_FULL',
      'errors.NOT_SIGNED_IN',
      'errors.PERMISSION_DENIED',
      'errors.OFFLINE',
      'errors.USERNAME_TAKEN',
    ];
    for (const reqKey of requiredKeys) {
      assert.equal(trKeys.has(reqKey), true, `tr.json missing ${reqKey}`);
      for (const [lng, keys] of Object.entries(localesMap)) {
        assert.equal(keys.has(reqKey), true, `${lng}.json missing ${reqKey}`);
      }
    }

    // Legacy AES/fallback reveal mode keys must be removed across all 6 locales
    const allLocales = [tr, en, pl, de, fr, es];
    for (const loc of allLocales) {
      const revealObj = loc.draw.reveal as Record<string, unknown>;
      assert.equal('modeAesGcm' in revealObj, false);
      assert.equal('modeFallback' in revealObj, false);
      assert.match(loc.errors.EXCLUSION_LIMIT, /\b100\b/);
    }
  });

  it('normalizes email addresses, enforces FIELD_LIMITS.EMAIL_MAX (120), resolves auth.languageCode, and protects against account enumeration', () => {
    assert.equal(normalizeEmail('  Ayse.Yilmaz@Ornek.COM  '), 'ayse.yilmaz@ornek.com');
    assert.equal(isValidEmailFormat('  Ayse.Yilmaz@Ornek.COM  '), true);
    assert.equal(isValidEmailFormat('gecersiz-eposta'), false);
    assert.equal(isValidEmailFormat('a@b'), false);
    assert.equal(FIELD_LIMITS.EMAIL_MAX, 120);

    // 120 characters valid email vs 121 characters rejected
    const localPart108 = 'a'.repeat(108);
    const email120 = `${localPart108}@example.com`; // 108 + 12 = 120
    const email121 = `${localPart108}b@example.com`; // 121
    assert.equal(email120.length, 120);
    assert.equal(isValidEmailFormat(email120), true);
    assert.equal(isValidEmailFormat(email121), false);

    // auth.languageCode resolution for ['tr', 'en', 'pl', 'de', 'fr', 'es'], fallback 'en'
    for (const lng of SUPPORTED_LANGUAGES) {
      assert.equal(resolvePasswordResetAuthLanguage(lng), lng);
    }
    assert.equal(resolvePasswordResetAuthLanguage('de-AT'), 'de');
    assert.equal(resolvePasswordResetAuthLanguage('fr-CA'), 'fr');
    assert.equal(resolvePasswordResetAuthLanguage('es-MX'), 'es');
    assert.equal(resolvePasswordResetAuthLanguage('ja'), 'en');
    assert.equal(resolvePasswordResetAuthLanguage('it-IT'), 'en');

    // Account Enumeration Protection: auth/user-not-found and auth/invalid-credential resolve to null (success)
    assert.equal(classifyPasswordResetError({ code: 'auth/user-not-found' }), null);
    assert.equal(classifyPasswordResetError({ code: 'auth/invalid-credential' }), null);
    assert.equal(classifyPasswordResetError({ code: 'auth/operation-not-allowed' }), null);

    // Surfaced errors: INVALID_EMAIL, TOO_MANY_REQUESTS, OFFLINE
    assert.equal(
      classifyPasswordResetError({ code: 'auth/invalid-email' })?.code,
      'INVALID_EMAIL',
    );
    assert.equal(
      classifyPasswordResetError({ code: 'auth/too-many-requests' })?.code,
      'TOO_MANY_REQUESTS',
    );
    assert.equal(
      classifyPasswordResetError({ code: 'auth/network-request-failed' })?.code,
      'OFFLINE',
    );
  });

  it('renders natural countdown unit abbreviations across all 6 languages (tr, en, pl, de, fr, es)', async () => {
    await setAppLanguage('tr');
    assert.equal(i18n.t('tree.daysLabel'), 'G');
    assert.equal(i18n.t('tree.hoursLabel'), 'S');
    assert.equal(i18n.t('tree.minutesLabel'), 'D');
    assert.equal(i18n.t('tree.secondsLabel'), 'Sn');

    await setAppLanguage('en');
    assert.equal(i18n.t('tree.daysLabel'), 'd');
    assert.equal(i18n.t('tree.hoursLabel'), 'h');
    assert.equal(i18n.t('tree.minutesLabel'), 'm');
    assert.equal(i18n.t('tree.secondsLabel'), 's');

    await setAppLanguage('pl');
    assert.equal(i18n.t('tree.daysLabel'), 'dni');
    assert.equal(i18n.t('tree.hoursLabel'), 'godz.');
    assert.equal(i18n.t('tree.minutesLabel'), 'min');
    assert.equal(i18n.t('tree.secondsLabel'), 'sek.');

    await setAppLanguage('de');
    assert.equal(i18n.t('tree.daysLabel'), 'T');
    assert.equal(i18n.t('tree.hoursLabel'), 'Std');
    assert.equal(i18n.t('tree.minutesLabel'), 'Min');
    assert.equal(i18n.t('tree.secondsLabel'), 'Sek');

    await setAppLanguage('fr');
    assert.equal(i18n.t('tree.daysLabel'), 'j');
    assert.equal(i18n.t('tree.hoursLabel'), 'h');
    assert.equal(i18n.t('tree.minutesLabel'), 'min');
    assert.equal(i18n.t('tree.secondsLabel'), 's');

    await setAppLanguage('es');
    assert.equal(i18n.t('tree.daysLabel'), 'd');
    assert.equal(i18n.t('tree.hoursLabel'), 'h');
    assert.equal(i18n.t('tree.minutesLabel'), 'min');
    assert.equal(i18n.t('tree.secondsLabel'), 's');

    await setAppLanguage('tr');
  });

  it('renders Polish 4-form pluralization accurately (_one, _few, _many)', async () => {
    await setAppLanguage('pl');
    assert.equal(i18n.t('dashboard.personCount', { count: 1 }), '1 osoba');
    assert.equal(i18n.t('dashboard.personCount', { count: 3 }), '3 osoby');
    assert.equal(i18n.t('dashboard.personCount', { count: 5 }), '5 osób');

    assert.equal(i18n.t('draw.ruleCount', { count: 1 }), '1 reguła');
    assert.equal(i18n.t('draw.ruleCount', { count: 2 }), '2 reguły');
    assert.equal(i18n.t('draw.ruleCount', { count: 5 }), '5 reguł');

    assert.equal(i18n.t('dashboard.participantCount', { count: 1 }), '1 uczestnik');
    assert.equal(i18n.t('dashboard.participantCount', { count: 3 }), '3 uczestników');
    assert.equal(i18n.t('dashboard.participantCount', { count: 5 }), '5 uczestników');

    await setAppLanguage('tr');
  });

  it('renders German (de: 0, 1, 2), French (fr: 0, 1, 2, 5, 1000000), and Spanish (es: 0, 1, 2, 5, 1000000) pluralization accurately', async () => {
    // German (de): _one for 1, _other for 0, 2
    await setAppLanguage('de');
    assert.equal(i18n.t('dashboard.personCount', { count: 0 }), '0 Personen');
    assert.equal(i18n.t('dashboard.personCount', { count: 1 }), '1 Person');
    assert.equal(i18n.t('dashboard.personCount', { count: 2 }), '2 Personen');

    assert.equal(i18n.t('draw.ruleCount', { count: 0 }), '0 Regeln');
    assert.equal(i18n.t('draw.ruleCount', { count: 1 }), '1 Regel');
    assert.equal(i18n.t('draw.ruleCount', { count: 2 }), '2 Regeln');

    assert.equal(i18n.t('tree.lettersHungCount', { count: 0 }), '✉️ 0 Briefe aufgehängt');
    assert.equal(i18n.t('tree.lettersHungCount', { count: 1 }), '✉️ 1 Brief aufgehängt');
    assert.equal(i18n.t('tree.lettersHungCount', { count: 2 }), '✉️ 2 Briefe aufgehängt');

    // French (fr): _one for 0 and 1, _other for 2 and 5, _many for 1000000
    await setAppLanguage('fr');
    assert.equal(i18n.t('dashboard.participantCount', { count: 0 }), '0 participant');
    assert.equal(i18n.t('dashboard.participantCount', { count: 1 }), '1 participant');
    assert.equal(i18n.t('dashboard.participantCount', { count: 2 }), '2 participants');
    assert.equal(i18n.t('dashboard.participantCount', { count: 5 }), '5 participants');
    assert.equal(i18n.t('dashboard.participantCount', { count: 1000000 }), '1000000 participants');

    assert.equal(i18n.t('dashboard.personCount', { count: 0 }), '0 personne');
    assert.equal(i18n.t('dashboard.personCount', { count: 1 }), '1 personne');
    assert.equal(i18n.t('dashboard.personCount', { count: 2 }), '2 personnes');
    assert.equal(i18n.t('dashboard.personCount', { count: 5 }), '5 personnes');
    assert.equal(i18n.t('dashboard.personCount', { count: 1000000 }), '1000000 personnes');

    assert.equal(i18n.t('draw.ruleCount', { count: 0 }), '0 règle');
    assert.equal(i18n.t('draw.ruleCount', { count: 1 }), '1 règle');
    assert.equal(i18n.t('draw.ruleCount', { count: 2 }), '2 règles');
    assert.equal(i18n.t('draw.ruleCount', { count: 5 }), '5 règles');
    assert.equal(i18n.t('draw.ruleCount', { count: 1000000 }), '1000000 règles');

    assert.equal(i18n.t('tree.lettersHungCount', { count: 0 }), '✉️ 0 lettre accrochée');
    assert.equal(i18n.t('tree.lettersHungCount', { count: 1 }), '✉️ 1 lettre accrochée');
    assert.equal(i18n.t('tree.lettersHungCount', { count: 2 }), '✉️ 2 lettres accrochées');
    assert.equal(i18n.t('tree.lettersHungCount', { count: 5 }), '✉️ 5 lettres accrochées');
    assert.equal(
      i18n.t('tree.lettersHungCount', { count: 1000000 }),
      '✉️ 1000000 lettres accrochées',
    );

    // Spanish (es): _one for 1, _other for 0, 2, 5, _many for 1000000
    await setAppLanguage('es');
    assert.equal(i18n.t('dashboard.participantCount', { count: 0 }), '0 participantes');
    assert.equal(i18n.t('dashboard.participantCount', { count: 1 }), '1 participante');
    assert.equal(i18n.t('dashboard.participantCount', { count: 2 }), '2 participantes');
    assert.equal(i18n.t('dashboard.participantCount', { count: 5 }), '5 participantes');
    assert.equal(i18n.t('dashboard.participantCount', { count: 1000000 }), '1000000 participantes');

    assert.equal(i18n.t('dashboard.personCount', { count: 0 }), '0 personas');
    assert.equal(i18n.t('dashboard.personCount', { count: 1 }), '1 persona');
    assert.equal(i18n.t('dashboard.personCount', { count: 2 }), '2 personas');
    assert.equal(i18n.t('dashboard.personCount', { count: 5 }), '5 personas');
    assert.equal(i18n.t('dashboard.personCount', { count: 1000000 }), '1000000 personas');

    assert.equal(i18n.t('draw.ruleCount', { count: 0 }), '0 reglas');
    assert.equal(i18n.t('draw.ruleCount', { count: 1 }), '1 regla');
    assert.equal(i18n.t('draw.ruleCount', { count: 2 }), '2 reglas');
    assert.equal(i18n.t('draw.ruleCount', { count: 5 }), '5 reglas');
    assert.equal(i18n.t('draw.ruleCount', { count: 1000000 }), '1000000 reglas');

    assert.equal(i18n.t('tree.lettersHungCount', { count: 0 }), '✉️ 0 cartas colgadas');
    assert.equal(i18n.t('tree.lettersHungCount', { count: 1 }), '✉️ 1 carta colgada');
    assert.equal(i18n.t('tree.lettersHungCount', { count: 2 }), '✉️ 2 cartas colgadas');
    assert.equal(i18n.t('tree.lettersHungCount', { count: 5 }), '✉️ 5 cartas colgadas');
    assert.equal(
      i18n.t('tree.lettersHungCount', { count: 1000000 }),
      '✉️ 1000000 cartas colgadas',
    );

    await setAppLanguage('tr');
  });

  it('formats TREE_UNLOCK_EPOCH_MS and LETTER_EDIT_DEADLINE_MS dynamically in user local timezone via Intl.DateTimeFormat across all 6 languages', () => {
    for (const lng of SUPPORTED_LANGUAGES) {
      const formatted = formatUnlockDate(TREE_UNLOCK_EPOCH_MS, lng);
      assert.ok(formatted.length > 5, `Expected formatted date for ${lng}`);
    }

    // Verify unlock timezone adaptability: 2026-12-31T17:00:00Z is 20:00 in Europe/Istanbul, 18:00 in Europe/Berlin, Europe/Paris, Europe/Madrid, Europe/Warsaw
    const istanbulTr = formatUnlockDate(TREE_UNLOCK_EPOCH_MS, 'tr', 'Europe/Istanbul');
    const warsawPl = formatUnlockDate(TREE_UNLOCK_EPOCH_MS, 'pl', 'Europe/Warsaw');
    const berlinDe = formatUnlockDate(TREE_UNLOCK_EPOCH_MS, 'de', 'Europe/Berlin');
    const parisFr = formatUnlockDate(TREE_UNLOCK_EPOCH_MS, 'fr', 'Europe/Paris');
    const madridEs = formatUnlockDate(TREE_UNLOCK_EPOCH_MS, 'es', 'Europe/Madrid');

    assert.ok(istanbulTr.includes('20:00'));
    assert.ok(warsawPl.includes('18:00'));
    assert.ok(berlinDe.includes('18:00'));
    assert.ok(parisFr.includes('18:00'));
    assert.ok(madridEs.includes('18:00'));

    // Verify edit deadline timezone adaptability: 2026-12-31T16:00:00Z is 19:00 in Europe/Istanbul, 17:00 in Central Europe
    const berlinDeadlineDe = formatEditDeadlineDate(
      LETTER_EDIT_DEADLINE_MS,
      'de',
      'Europe/Berlin',
    );
    const madridDeadlineEs = formatEditDeadlineDate(
      LETTER_EDIT_DEADLINE_MS,
      'es',
      'Europe/Madrid',
    );
    assert.ok(berlinDeadlineDe.includes('17:00'));
    assert.ok(madridDeadlineEs.includes('17:00'));
  });

  it('translates errors strictly via structured err.code across all 6 languages', async () => {
    await setAppLanguage('en');
    const t = i18n.t.bind(i18n);

    assert.equal(
      translateError(new AppError('USERNAME_TAKEN'), t),
      'This username is already taken, please try another one.',
    );
    assert.equal(
      translateError({ code: 'auth/too-many-requests', message: 'Too many requests' }, t),
      'Too many attempts. Please wait a moment and try again.',
    );
    assert.equal(
      translateError(new ServiceError('TOO_MANY_REQUESTS', 'Çok fazla deneme yapıldı.'), t),
      'Too many attempts. Please wait a moment and try again.',
    );
    assert.equal(
      translateError(new ServiceError('INVITE_NOT_FOUND', 'Davet bulunamadı.'), t),
      'No invitation record was found for this invite code. Please check the code.',
    );
    assert.equal(
      translateError(new ServiceError('DRAW_NOT_FOUND', 'Oda bulunamadı.'), t),
      'The draw room linked to this invite code was not found or has been deleted.',
    );
    assert.equal(
      translateError(new ServiceError('DRAW_ALREADY_DRAWN', 'Çekiliş tamamlandı.'), t),
      'The draw has already been completed in this room, so new participants cannot join.',
    );
    assert.equal(
      translateError(new ServiceError('DRAW_FULL', 'Oda dolu.'), t),
      'This draw room has reached the maximum limit of 50 participants.',
    );
    assert.equal(
      translateError(new ServiceError('NOT_SIGNED_IN', 'Giriş yapmalısın.'), t),
      'You must sign in first to join a room or perform this action.',
    );
    assert.equal(
      translateError({ code: 'auth/wrong-password', message: 'Wrong password' }, t),
      'Your current password is incorrect. Please check and try again.',
    );
    assert.equal(
      translateError({ code: 'auth/requires-recent-login', message: 'Requires recent login' }, t),
      'For security reasons, please verify your recent sign-in or enter your current password.',
    );
    assert.equal(
      translateError(new ServiceError('CONFIRMATION_MISMATCH', 'Onay metni eşleşmiyor.'), t),
      'Confirmation text does not match. Please type the exact requested text.',
    );
    assert.equal(
      translateError(
        new ServiceError('PERMISSION_DENIED', 'Yetki reddedildi.'),
        t,
      ),
      'You do not have permission for this action or it was rejected by security rules.',
    );
    assert.equal(
      translateError(new SanitizeError('UNSAFE_TEXT', 'Metin alanlarına HTML veya kod eklenemez.'), t),
      'Disallowed content (HTML tags or scripts) was detected in the text.',
    );
    assert.equal(
      translateError(new SolverError('SOLVER_NO_SOLUTION', 'Bu kısıtlarla geçerli bir eşleşme mümkün değil.'), t),
      'No valid matching could be found with the current exclusion rules. Please remove some rules and try again.',
    );
    assert.equal(
      translateError({ code: 'auth/invalid-credential', message: 'Firebase: Error (auth/invalid-credential).' }, t),
      'Incorrect email or password.',
    );
    assert.equal(
      translateError({ code: 'permission-denied', message: 'Missing or insufficient permissions.' }, t),
      'You do not have permission for this action or it was rejected by security rules.',
    );
    // An Error without a structured code must NOT be matched by Turkish text content
    assert.equal(
      translateError(new Error('Bu kullanıcı adı alınmış, başka bir tane dene'), t),
      'An unexpected error occurred. Please try again.',
    );

    await setAppLanguage('de');
    assert.equal(
      translateError(new ServiceError('USERNAME_TAKEN', 'Bu kullanıcı adı alınmış'), i18n.t.bind(i18n)),
      'Dieser Benutzername ist bereits vergeben, bitte probiere einen anderen.',
    );

    await setAppLanguage('fr');
    assert.equal(
      translateError(new ServiceError('USERNAME_TAKEN', 'Bu kullanıcı adı alınmış'), i18n.t.bind(i18n)),
      'Ce nom d’utilisateur est déjà pris, essaies-en un autre.',
    );

    await setAppLanguage('es');
    assert.equal(
      translateError(new ServiceError('USERNAME_TAKEN', 'Bu kullanıcı adı alınmış'), i18n.t.bind(i18n)),
      'Este nombre de usuario ya está en uso, prueba con otro.',
    );

    await setAppLanguage('tr');
  });

  it('logs missing translation keys only in development mode via missingKeyHandler', () => {
    const devLogs: string[] = [];
    reportMissingTranslationKey(['de'], 'translation', 'missing.sample.key', true, (msg) =>
      devLogs.push(msg),
    );
    assert.equal(devLogs.length, 1);
    assert.match(devLogs[0], /missing\.sample\.key/);
    assert.match(devLogs[0], /de/);

    const prodLogs: string[] = [];
    reportMissingTranslationKey(['de'], 'translation', 'missing.sample.key', false, (msg) =>
      prodLogs.push(msg),
    );
    assert.equal(prodLogs.length, 0);
  });
});

