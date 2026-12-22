import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import {
  AlertCircle,
  ArrowLeft,
  AtSign,
  Check,
  CheckCircle2,
  Copy,
  Gift,
  Info,
  KeyRound,
  Loader2,
  LogIn,
  Mail,
  Sparkles,
  TreePine,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { FrostCard } from './FrostCard';
import {
  GoogleAuthActionError,
  loginWithEmailOrUsername,
  loginWithGooglePopup,
  registerWithEmailAndUsername,
  sendPasswordResetForEmail,
  type UserAccount,
} from '../lib/drawService';
import {
  FIELD_LIMITS,
  USERNAME_REGEX,
  isValidEmailFormat,
  normalizeEmail,
} from '../lib/firebase';
import { translateError } from '../lib/i18n';
import {
  containsUnsafePayload,
  hasDisallowedSingleLineChars,
  sanitizePlainText,
} from '../lib/sanitize';
import { getTurkishSuffix } from '../lib/utils';

interface AuthViewProps {
  pendingJoinCode: string | null;
  pendingTreeUsername: string | null;
  accountDeletedNotice?: boolean;
  onDismissAccountDeletedNotice?: () => void;
  onAuthenticated: (account: UserAccount) => void;
}

type AuthMode = 'login' | 'register';

export const PASSWORD_RESET_COOLDOWN_SECONDS = 60;

export function AuthView({
  pendingJoinCode,
  pendingTreeUsername,
  accountDeletedNotice = false,
  onDismissAccountDeletedNotice,
  onAuthenticated,
}: AuthViewProps) {
  const { t, i18n } = useTranslation();
  const [mode, setMode] = useState<AuthMode>('login');
  const [isResetPanelOpen, setIsResetPanelOpen] = useState(false);
  const [submittingAction, setSubmittingAction] = useState<'email' | 'google' | 'reset' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isCredentialError, setIsCredentialError] = useState(false);
  const [resetSuccessMessage, setResetSuccessMessage] = useState<string | null>(null);
  const [resetCooldownSeconds, setResetCooldownSeconds] = useState(0);
  const [unauthorizedDomain, setUnauthorizedDomain] = useState<string | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);

  const isSubmitting = submittingAction !== null;

  // Login form state
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Forgot password panel state
  const [resetEmail, setResetEmail] = useState('');

  // Register form state
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [registerPassword, setRegisterPassword] = useState('');

  // Accessibility focus refs
  const loginEmailInputRef = useRef<HTMLInputElement | null>(null);
  const loginPasswordInputRef = useRef<HTMLInputElement | null>(null);
  const resetEmailInputRef = useRef<HTMLInputElement | null>(null);

  const trimmedUsername = username.trim().replace(/^@+/, '').toLowerCase();
  const isUsernameNonEmpty = trimmedUsername.length > 0;
  const isUsernameValid = USERNAME_REGEX.test(trimmedUsername);
  const hasUsernameError = isUsernameNonEmpty && !isUsernameValid;

  // 60-second cooldown countdown timer for password reset rate limiting
  useEffect(() => {
    if (resetCooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setResetCooldownSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resetCooldownSeconds]);

  // Close forgot-password panel via Escape key when no submission is in flight
  useEffect(() => {
    if (!isResetPanelOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        event.preventDefault();
        setError(null);
        setIsCredentialError(false);
        setIsResetPanelOpen(false);
        window.requestAnimationFrame(() => {
          loginEmailInputRef.current?.focus();
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isResetPanelOpen, isSubmitting]);

  const clearErrorState = () => {
    setError(null);
    setIsCredentialError(false);
    setResetSuccessMessage(null);
    setUnauthorizedDomain(null);
    setCopiedDomain(false);
  };

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setIsResetPanelOpen(false);
    clearErrorState();
  };

  const handleOpenResetPanel = () => {
    clearErrorState();
    const prefilled = normalizeEmail(
      sanitizePlainText(loginIdentifier, FIELD_LIMITS.EMAIL_MAX, false),
    );
    if (prefilled) {
      setResetEmail(prefilled);
    } else if (!resetEmail) {
      setResetEmail('');
    }
    setIsResetPanelOpen(true);
    window.requestAnimationFrame(() => {
      resetEmailInputRef.current?.focus();
    });
  };

  const handleCloseResetPanel = () => {
    setError(null);
    setIsCredentialError(false);
    const currentResetEmail = normalizeEmail(
      sanitizePlainText(resetEmail, FIELD_LIMITS.EMAIL_MAX, false),
    );
    if (currentResetEmail && currentResetEmail.includes('@')) {
      setLoginIdentifier(currentResetEmail);
    }
    setIsResetPanelOpen(false);
    window.requestAnimationFrame(() => {
      if (currentResetEmail || loginIdentifier.trim()) {
        loginPasswordInputRef.current?.focus();
      } else {
        loginEmailInputRef.current?.focus();
      }
    });
  };

  const handleCopyDomain = async () => {
    if (!unauthorizedDomain) return;
    try {
      await navigator.clipboard.writeText(unauthorizedDomain);
      setCopiedDomain(true);
      window.setTimeout(() => setCopiedDomain(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleResetSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isSubmitting || resetCooldownSeconds > 0) return;
    clearErrorState();

    if (containsUnsafePayload(resetEmail)) {
      setError(t('errors.UNSAFE_TEXT'));
      return;
    }
    if (hasDisallowedSingleLineChars(resetEmail)) {
      setError(t('errors.SINGLE_LINE_INVALID'));
      return;
    }

    const sanitized = sanitizePlainText(resetEmail, Number.POSITIVE_INFINITY, false);
    const normalized = normalizeEmail(sanitized);

    if (!normalized) {
      setError(t('errors.EMAIL_REQUIRED'));
      return;
    }
    if (!isValidEmailFormat(normalized)) {
      setError(t('errors.INVALID_EMAIL'));
      return;
    }

    setResetEmail(normalized);
    setLoginIdentifier(normalized);
    setSubmittingAction('reset');

    try {
      await sendPasswordResetForEmail(normalized, i18n.language);
      setResetSuccessMessage(t('auth.forgotPasswordSuccess'));
      setResetCooldownSeconds(PASSWORD_RESET_COOLDOWN_SECONDS);
    } catch (err) {
      setError(translateError(err, t));
    } finally {
      setSubmittingAction(null);
    }
  };

  const handleLoginSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isSubmitting) return;
    clearErrorState();

    if (containsUnsafePayload(loginIdentifier)) {
      setError(t('errors.UNSAFE_TEXT'));
      return;
    }
    if (hasDisallowedSingleLineChars(loginIdentifier)) {
      setError(t('errors.SINGLE_LINE_INVALID'));
      return;
    }

    const cleanedIdentifier = normalizeEmail(
      sanitizePlainText(loginIdentifier, Number.POSITIVE_INFINITY, false),
    );
    if (!cleanedIdentifier) {
      setError(t('errors.EMAIL_REQUIRED'));
      return;
    }
    if (!cleanedIdentifier.includes('@')) {
      setError(t('errors.EMAIL_LOGIN_REQUIRED'));
      return;
    }
    if (!isValidEmailFormat(cleanedIdentifier)) {
      setError(t('errors.INVALID_EMAIL'));
      return;
    }
    if (!loginPassword) {
      setError(t('errors.PASSWORD_REQUIRED'));
      return;
    }

    setLoginIdentifier(cleanedIdentifier);
    setSubmittingAction('email');

    try {
      const account = await loginWithEmailOrUsername({
        identifier: cleanedIdentifier,
        password: loginPassword,
      });
      onAuthenticated(account);
    } catch (err) {
      const errCode =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      const isWrongCreds =
        errCode === 'INVALID_CREDENTIALS' ||
        errCode === 'WRONG_PASSWORD' ||
        errCode === 'auth/invalid-credential' ||
        errCode === 'auth/wrong-password' ||
        errCode === 'auth/user-not-found';
      setIsCredentialError(isWrongCreds);
      setError(translateError(err, t));
    } finally {
      setSubmittingAction(null);
    }
  };

  const handleRegisterSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isSubmitting) return;
    clearErrorState();

    if (
      containsUnsafePayload(displayName) ||
      containsUnsafePayload(username) ||
      containsUnsafePayload(email)
    ) {
      setError(t('errors.UNSAFE_TEXT'));
      return;
    }
    if (
      hasDisallowedSingleLineChars(displayName) ||
      hasDisallowedSingleLineChars(username) ||
      hasDisallowedSingleLineChars(email)
    ) {
      setError(t('errors.SINGLE_LINE_INVALID'));
      return;
    }

    const rawDisplayName = sanitizePlainText(displayName, Number.POSITIVE_INFINITY, false);
    const cleanedUsername = sanitizePlainText(username, 60, false)
      .replace(/^@+/, '')
      .toLowerCase();
    const cleanedEmail = normalizeEmail(
      sanitizePlainText(email, Number.POSITIVE_INFINITY, false),
    );

    if (!rawDisplayName) {
      setError(t('errors.DISPLAY_NAME_REQUIRED'));
      return;
    }
    if (rawDisplayName.length > FIELD_LIMITS.DISPLAY_NAME_MAX) {
      setError(t('errors.DISPLAY_NAME_INVALID'));
      return;
    }
    const cleanedDisplayName = sanitizePlainText(
      rawDisplayName,
      FIELD_LIMITS.DISPLAY_NAME_MAX,
      false,
    );
    if (
      cleanedUsername.length < FIELD_LIMITS.USERNAME_MIN ||
      cleanedUsername.length > FIELD_LIMITS.USERNAME_MAX ||
      !USERNAME_REGEX.test(cleanedUsername)
    ) {
      setError(t('errors.USERNAME_INVALID'));
      return;
    }
    if (!cleanedEmail) {
      setError(t('errors.EMAIL_REQUIRED'));
      return;
    }
    if (!isValidEmailFormat(cleanedEmail)) {
      setError(t('errors.INVALID_EMAIL'));
      return;
    }

    setSubmittingAction('email');

    try {
      const account = await registerWithEmailAndUsername({
        displayName: cleanedDisplayName,
        username: cleanedUsername,
        email: cleanedEmail,
        password: registerPassword,
      });
      onAuthenticated(account);
    } catch (err) {
      setError(translateError(err, t));
    } finally {
      setSubmittingAction(null);
    }
  };

  const handleGoogleSignIn = async () => {
    if (isSubmitting) return;
    clearErrorState();
    setSubmittingAction('google');
    try {
      const account = await loginWithGooglePopup();
      onAuthenticated(account);
    } catch (err) {
      if (err instanceof GoogleAuthActionError && err.unauthorizedDomain) {
        setUnauthorizedDomain(err.unauthorizedDomain);
      }
      setError(translateError(err, t));
    } finally {
      setSubmittingAction(null);
    }
  };

  return (
    <div className="w-full max-w-lg mx-auto pt-20 sm:pt-24 pb-14 sm:pb-16 px-3 sm:px-4" data-testid="auth-view">
      <FrostCard className="p-5 sm:p-9 space-y-5 sm:space-y-6">
        {/* Header */}
        <div className="text-center space-y-2 pb-4 border-b border-[var(--panel-divider,rgba(203,213,225,0.75))]">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--panel-accent,#0284C7)]">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('auth.headerKicker')}</span>
          </div>
          <h1
            className="font-display text-3xl sm:text-4xl font-semibold text-[var(--panel-ink,#0F172A)]"
            style={{ textWrap: 'balance' }}
          >
            {mode === 'login' ? t('auth.loginTitle') : t('auth.registerTitle')}
          </h1>
          <p className="text-sm text-[var(--panel-ink-muted,#475569)]">
            {mode === 'login' ? t('auth.loginSubtitle') : t('auth.registerSubtitle')}
          </p>
        </div>

        {/* Account Deleted Success Notice */}
        {accountDeletedNotice && (
          <div
            role="status"
            data-testid="auth-account-deleted-banner"
            className="rounded-2xl bg-emerald-50/95 border border-emerald-300 px-4 py-3 text-xs font-medium text-emerald-900 flex items-center justify-between gap-2.5"
          >
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>{t('auth.accountDeletedBanner')}</span>
            </div>
            {onDismissAccountDeletedNotice && (
              <button
                type="button"
                onClick={onDismissAccountDeletedNotice}
                aria-label={t('common.close')}
                className="inline-flex items-center justify-center p-2 rounded-lg hover:bg-emerald-100 text-emerald-700 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        {/* Deep-link Redirect Notice (?join=KOD or ?tree=kullaniciadi) */}
        {(pendingJoinCode || pendingTreeUsername) && (
          <div
            data-testid="auth-redirect-banner"
            className="rounded-2xl bg-[var(--panel-surface-soft,#F0F9FF)] border border-[var(--panel-accent-border,#7DD3FC)] p-3.5 flex items-center gap-3 text-xs text-[var(--panel-ink,#0F172A)]"
          >
            {pendingJoinCode ? (
              <>
                <Gift className="w-4 h-4 text-[var(--panel-accent,#0284C7)] shrink-0" aria-hidden="true" />
                <span>
                  <Trans
                    i18nKey="auth.redirectJoinNotice"
                    values={{ code: pendingJoinCode }}
                    components={{ 1: <strong className="font-mono" /> }}
                  />
                </span>
              </>
            ) : (
              <>
                <TreePine className="w-4 h-4 text-[var(--panel-accent,#0284C7)] shrink-0" aria-hidden="true" />
                <span>
                  <Trans
                    i18nKey="auth.redirectTreeNotice"
                    values={{
                      username: pendingTreeUsername ?? '',
                      suffix: getTurkishSuffix(pendingTreeUsername ?? ''),
                    }}
                    components={{ 1: <strong className="font-mono" /> }}
                  />
                </span>
              </>
            )}
          </div>
        )}

        {/* Mode Switcher Tabs */}
        <div
          role="tablist"
          aria-label={t('auth.modeTabsAria')}
          className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-[var(--panel-surface,rgba(255,255,255,0.82))] border border-[var(--panel-input-border,#CBD5E1)]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            data-testid="auth-tab-login"
            onClick={() => switchMode('login')}
            className={`inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              mode === 'login'
                ? 'bg-[var(--panel-cta-bg,#0F172A)] text-white shadow-xs'
                : 'text-[var(--panel-ink-secondary,#334155)] hover:bg-[var(--panel-surface-soft,#F0F9FF)]'
            }`}
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            <span>{t('auth.tabLogin')}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            data-testid="auth-tab-register"
            onClick={() => switchMode('register')}
            className={`inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              mode === 'register'
                ? 'bg-[var(--panel-cta-bg,#0F172A)] text-white shadow-xs'
                : 'text-[var(--panel-ink-secondary,#334155)] hover:bg-[var(--panel-surface-soft,#F0F9FF)]'
            }`}
          >
            <UserPlus className="w-4 h-4" aria-hidden="true" />
            <span>{t('auth.tabRegister')}</span>
          </button>
        </div>

        {/* Password Reset Success Alert */}
        {resetSuccessMessage && (
          <div
            role="status"
            data-testid="auth-reset-success-banner"
            className="rounded-2xl bg-emerald-50/95 border border-emerald-300 px-4 py-3 text-xs font-medium text-emerald-900 flex items-start gap-2.5"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span className="leading-relaxed">{resetSuccessMessage}</span>
          </div>
        )}

        {/* Error Alert */}
        {error && (
          <div
            role="alert"
            data-testid="auth-error-banner"
            className="rounded-2xl bg-rose-50/95 border border-rose-300 px-4 py-3 text-xs font-medium text-rose-900 space-y-2.5"
          >
            <div className="flex items-start justify-between gap-2.5 flex-wrap">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span className="leading-relaxed">{error}</span>
              </div>
              {mode === 'login' && isCredentialError && !isResetPanelOpen && (
                <button
                  type="button"
                  onClick={handleOpenResetPanel}
                  data-testid="auth-error-forgot-password-link"
                  className="ml-6 sm:ml-0 text-xs font-semibold text-rose-800 underline hover:text-rose-950 transition-colors cursor-pointer shrink-0"
                >
                  {t('auth.forgotPasswordPromptAfterError')}
                </button>
              )}
            </div>
            {unauthorizedDomain && (
              <div className="flex flex-wrap items-center justify-between gap-2 pl-6 pt-1">
                <code className="px-2 py-1 rounded-lg bg-white/90 border border-rose-200 font-mono text-[11px] text-rose-950 break-all">
                  {unauthorizedDomain}
                </code>
                <button
                  type="button"
                  onClick={handleCopyDomain}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
                >
                  {copiedDomain ? (
                    <>
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t('common.copied')}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t('auth.copyDomainBtn')}</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}

        {/* LOGIN FORM OR FORGOT PASSWORD PANEL */}
        {mode === 'login' ? (
          isResetPanelOpen ? (
            <form
              onSubmit={handleResetSubmit}
              noValidate
              data-testid="forgot-password-panel"
              aria-labelledby="forgot-password-heading"
              className="rounded-2xl bg-[var(--panel-surface-soft,#F0F9FF)]/80 border border-[var(--panel-accent-border,#7DD3FC)] p-4 sm:p-5 space-y-4"
            >
              <div className="space-y-1">
                <h2
                  id="forgot-password-heading"
                  className="text-sm sm:text-base font-semibold text-[var(--panel-ink,#0F172A)]"
                >
                  {t('auth.forgotPasswordTitle')}
                </h2>
                <p className="text-xs text-[var(--panel-ink-muted,#475569)] leading-relaxed">
                  {t('auth.forgotPasswordDesc')}
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="reset-email"
                  className="block text-xs font-semibold text-[var(--panel-ink-secondary,#334155)]"
                >
                  {t('auth.emailLabel')}
                </label>
                <div className="relative">
                  <Mail
                    className="w-4 h-4 text-[var(--panel-ink-muted,#64748B)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    ref={resetEmailInputRef}
                    id="reset-email"
                    data-testid="reset-email-input"
                    type="email"
                    required
                    autoComplete="email"
                    maxLength={FIELD_LIMITS.EMAIL_MAX}
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder={t('auth.emailPlaceholder')}
                    className="w-full rounded-xl bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] focus:border-[var(--panel-accent,#0284C7)] pl-10 pr-3.5 py-2.5 text-sm text-[var(--panel-ink,#0F172A)] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--panel-accent)]/20"
                  />
                </div>
              </div>

              {/* Google Account Information Note */}
              <div
                data-testid="forgot-password-google-note"
                className="rounded-xl bg-white/90 border border-[var(--panel-input-border,#CBD5E1)] px-3.5 py-2.5 flex items-start gap-2.5 text-[11px] sm:text-xs text-[var(--panel-ink-secondary,#334155)]"
              >
                <Info
                  className="w-4 h-4 text-[var(--panel-accent,#0284C7)] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span className="leading-relaxed">{t('auth.forgotPasswordGoogleNote')}</span>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={isSubmitting || resetCooldownSeconds > 0}
                  data-testid="forgot-password-submit-button"
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold text-white bg-[var(--panel-cta-bg,#0F172A)] hover:bg-[var(--panel-cta-hover,#1E293B)] disabled:opacity-60 disabled:cursor-not-allowed shadow-sm transition-all cursor-pointer"
                >
                  {submittingAction === 'reset' ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>{t('auth.forgotPasswordSending')}</span>
                    </>
                  ) : resetCooldownSeconds > 0 ? (
                    <span>
                      {t('auth.forgotPasswordCooldown', { seconds: resetCooldownSeconds })}
                    </span>
                  ) : (
                    <>
                      <Mail
                        className="w-4 h-4 text-[var(--panel-cta-icon,#7DD3FC)]"
                        aria-hidden="true"
                      />
                      <span>{t('auth.forgotPasswordSubmit')}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleCloseResetPanel}
                  disabled={isSubmitting}
                  data-testid="forgot-password-back-button"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold text-[var(--panel-ink-secondary,#334155)] bg-[var(--panel-surface-strong,#FFFFFF)] hover:bg-slate-100 border border-[var(--panel-input-border,#CBD5E1)] disabled:opacity-60 transition-all cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  <span>{t('auth.backToLoginBtn')}</span>
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleLoginSubmit} className="space-y-4" data-testid="login-form">
              <div className="space-y-1.5">
                <label
                  htmlFor="login-identifier"
                  className="block text-xs font-semibold text-[var(--panel-ink-secondary,#334155)]"
                >
                  {t('auth.emailLabel')}
                </label>
                <div className="relative">
                  <Mail
                    className="w-4 h-4 text-[var(--panel-ink-muted,#64748B)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    ref={loginEmailInputRef}
                    id="login-identifier"
                    data-testid="login-identifier-input"
                    type="email"
                    required
                    autoComplete="email"
                    maxLength={FIELD_LIMITS.EMAIL_MAX}
                    value={loginIdentifier}
                    onChange={(e) => setLoginIdentifier(e.target.value)}
                    placeholder={t('auth.emailPlaceholder')}
                    className="w-full rounded-xl bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] focus:border-[var(--panel-accent,#0284C7)] pl-10 pr-3.5 py-2.5 text-sm text-[var(--panel-ink,#0F172A)] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--panel-accent)]/20"
                  />
                </div>
                <p className="text-[11px] text-[var(--panel-ink-muted,#64748B)]">
                  {t('auth.loginEmailHint')}
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold text-[var(--panel-ink-secondary,#334155)]"
                >
                  {t('auth.passwordLabel')}
                </label>
                <div className="relative">
                  <KeyRound
                    className="w-4 h-4 text-[var(--panel-ink-muted,#64748B)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    ref={loginPasswordInputRef}
                    id="login-password"
                    data-testid="login-password-input"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder={t('auth.passwordPlaceholder')}
                    className="w-full rounded-xl bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] focus:border-[var(--panel-accent,#0284C7)] pl-10 pr-3.5 py-2.5 text-sm text-[var(--panel-ink,#0F172A)] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--panel-accent)]/20"
                  />
                </div>
                <div className="flex justify-end pt-0.5">
                  <button
                    type="button"
                    onClick={handleOpenResetPanel}
                    disabled={isSubmitting}
                    data-testid="auth-forgot-password-button"
                    className="inline-flex items-center px-2 text-xs font-semibold text-[var(--panel-accent,#0284C7)] hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    {t('auth.forgotPasswordBtn')}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                data-testid="login-submit-button"
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-xl text-sm font-semibold text-white bg-[var(--panel-cta-bg,#0F172A)] hover:bg-[var(--panel-cta-hover,#1E293B)] disabled:opacity-65 shadow-sm transition-all cursor-pointer"
              >
                {submittingAction === 'email' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>{t('auth.loggingIn')}</span>
                  </>
                ) : (
                  <>
                    <LogIn className="w-4 h-4 text-[var(--panel-cta-icon,#7DD3FC)]" aria-hidden="true" />
                    <span>{t('auth.loginSubmit')}</span>
                  </>
                )}
              </button>
            </form>
          )
        ) : (
          /* REGISTER FORM */
          <form onSubmit={handleRegisterSubmit} className="space-y-4" data-testid="register-form">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="register-display-name"
                  className="block text-xs font-semibold text-[var(--panel-ink-secondary,#334155)]"
                >
                  {t('auth.displayNameLabel')}
                </label>
                <span
                  data-testid="register-display-name-counter"
                  className="text-[11px] font-mono text-[var(--panel-ink-muted,#64748B)]"
                >
                  {displayName.length} / {FIELD_LIMITS.DISPLAY_NAME_MAX}
                </span>
              </div>
              <div className="relative">
                <User
                  className="w-4 h-4 text-[var(--panel-ink-muted,#64748B)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="register-display-name"
                  data-testid="register-display-name-input"
                  type="text"
                  required
                  maxLength={50}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={t('auth.displayNamePlaceholder')}
                  className="w-full rounded-xl bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] focus:border-[var(--panel-accent,#0284C7)] pl-10 pr-3.5 py-2.5 text-sm text-[var(--panel-ink,#0F172A)] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--panel-accent)]/20"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="register-username"
                  className="block text-xs font-semibold text-[var(--panel-ink-secondary,#334155)]"
                >
                  {t('auth.usernameLabel')}
                </label>
                <span
                  data-testid="register-username-counter"
                  className="text-[11px] font-mono text-[var(--panel-ink-muted,#64748B)]"
                >
                  {username.length} / {FIELD_LIMITS.USERNAME_MAX}
                </span>
              </div>
              <div className="relative">
                <AtSign
                  className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                    hasUsernameError
                      ? 'text-rose-500'
                      : isUsernameValid
                        ? 'text-emerald-600'
                        : 'text-[var(--panel-ink-muted,#64748B)]'
                  }`}
                  aria-hidden="true"
                />
                <input
                  id="register-username"
                  data-testid="register-username-input"
                  type="text"
                  required
                  minLength={3}
                  maxLength={20}
                  aria-invalid={hasUsernameError}
                  aria-describedby={hasUsernameError ? 'register-username-error' : 'register-username-hint'}
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase())}
                  placeholder={t('auth.usernamePlaceholder')}
                  className={`w-full rounded-xl bg-[var(--panel-surface-strong,#FFFFFF)] border pl-10 pr-3.5 py-2.5 text-sm font-mono text-[var(--panel-ink,#0F172A)] placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-colors ${
                    hasUsernameError
                      ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/25 bg-rose-50/30'
                      : isUsernameValid
                        ? 'border-emerald-400 focus:border-emerald-500 focus:ring-emerald-500/20'
                        : 'border-[var(--panel-input-border,#CBD5E1)] focus:border-[var(--panel-accent,#0284C7)] focus:ring-[var(--panel-accent)]/20'
                  }`}
                />
              </div>
              {hasUsernameError ? (
                <p
                  id="register-username-error"
                  data-testid="register-username-error"
                  role="alert"
                  className="text-[11px] font-medium text-rose-600 flex items-center gap-1.5"
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-600" aria-hidden="true" />
                  <span>{t('auth.usernameErrorInline')}</span>
                </p>
              ) : (
                <div
                  id="register-username-hint"
                  className="flex items-center justify-between gap-2 text-[11px] text-[var(--panel-ink-muted,#64748B)]"
                >
                  <span>{t('auth.usernameHintInline')}</span>
                  {isUsernameValid && (
                    <span
                      data-testid="register-username-preview"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50/90 border border-emerald-200 font-mono font-semibold text-emerald-700 break-words [overflow-wrap:anywhere]"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                      <span>@{trimmedUsername}</span>
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="register-email"
                className="block text-xs font-semibold text-[var(--panel-ink-secondary,#334155)]"
              >
                {t('auth.emailLabel')}
              </label>
              <div className="relative">
                <Mail
                  className="w-4 h-4 text-[var(--panel-ink-muted,#64748B)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="register-email"
                  data-testid="register-email-input"
                  type="email"
                  required
                  autoComplete="email"
                  maxLength={FIELD_LIMITS.EMAIL_MAX}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t('auth.emailPlaceholder')}
                  className="w-full rounded-xl bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] focus:border-[var(--panel-accent,#0284C7)] pl-10 pr-3.5 py-2.5 text-sm text-[var(--panel-ink,#0F172A)] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--panel-accent)]/20"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="register-password"
                className="block text-xs font-semibold text-[var(--panel-ink-secondary,#334155)]"
              >
                {t('auth.registerPasswordLabel')}
              </label>
              <div className="relative">
                <KeyRound
                  className="w-4 h-4 text-[var(--panel-ink-muted,#64748B)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="register-password"
                  data-testid="register-password-input"
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={registerPassword}
                  onChange={(e) => setRegisterPassword(e.target.value)}
                  placeholder={t('auth.registerPasswordPlaceholder')}
                  className="w-full rounded-xl bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] focus:border-[var(--panel-accent,#0284C7)] pl-10 pr-3.5 py-2.5 text-sm text-[var(--panel-ink,#0F172A)] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--panel-accent)]/20"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting || !isUsernameValid}
              data-testid="register-submit-button"
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-xl text-sm font-semibold text-white bg-[var(--panel-cta-bg,#0F172A)] hover:bg-[var(--panel-cta-hover,#1E293B)] disabled:opacity-50 disabled:cursor-not-allowed shadow-sm transition-all cursor-pointer"
            >
              {submittingAction === 'email' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>{t('auth.registering')}</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4 text-[var(--panel-cta-icon,#7DD3FC)]" aria-hidden="true" />
                  <span>{t('auth.registerSubmit')}</span>
                </>
              )}
            </button>
          </form>
        )}

        {/* Google Popup Sign-In Alternative */}
        <div className="pt-3 border-t border-[var(--panel-divider,rgba(203,213,225,0.75))] space-y-3">
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={isSubmitting}
            data-testid="google-signin-button"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold text-[var(--panel-ink,#0F172A)] bg-[var(--panel-surface-strong,#FFFFFF)] hover:bg-[var(--panel-surface-soft,#F0F9FF)] disabled:opacity-65 border border-[var(--panel-input-border,#CBD5E1)] transition-all cursor-pointer"
          >
            {submittingAction === 'google' ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-[var(--panel-accent,#0284C7)]" aria-hidden="true" />
                <span>{t('auth.googleConnecting')}</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-[var(--panel-accent,#0284C7)]" aria-hidden="true" />
                <span>{t('auth.googleSignIn')}</span>
              </>
            )}
          </button>
        </div>
      </FrostCard>
    </div>
  );
}
