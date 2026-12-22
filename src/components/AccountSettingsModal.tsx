import { useEffect, useState, type FormEvent } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import {
  AlertCircle,
  AlertTriangle,
  AtSign,
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldAlert,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { FrostCard } from './FrostCard';
import { Modal } from './Modal';
import {
  changeUserEmailWithVerification,
  changeUserPassword,
  deleteUserAccountCompletely,
  fetchUserRoomsForDeletionSummary,
  getAccountAuthProvider,
  sendPasswordResetForEmail,
  updateUserDisplayName,
  updateUsernameBatch,
  type AccountDeletionRoomsSummary,
  type UserAccount,
} from '../lib/drawService';
import { FIELD_LIMITS, USERNAME_REGEX, normalizeUsername } from '../lib/firebase';
import { formatEditDeadlineDate, getActiveLanguage, translateError } from '../lib/i18n';
import {
  containsUnsafePayload,
  hasDisallowedSingleLineChars,
  sanitizePlainText,
} from '../lib/sanitize';

interface AccountSettingsModalProps {
  account: UserAccount;
  isOpen: boolean;
  onClose: () => void;
  onAccountUpdated: (updated: UserAccount) => void;
  onAccountDeleted: () => void;
}

export function AccountSettingsModal({
  account,
  isOpen,
  onClose,
  onAccountUpdated,
  onAccountDeleted,
}: AccountSettingsModalProps) {
  const { t, i18n } = useTranslation();
  const authProvider = getAccountAuthProvider(account);

  // 1) Display Name state
  const [displayNameDraft, setDisplayNameDraft] = useState(account.displayName);
  const [isSavingDisplayName, setIsSavingDisplayName] = useState(false);
  const [displayNameError, setDisplayNameError] = useState<string | null>(null);
  const [displayNameSuccess, setDisplayNameSuccess] = useState<string | null>(null);

  // 2) Username state
  const [usernameDraft, setUsernameDraft] = useState(account.username);
  const [isSavingUsername, setIsSavingUsername] = useState(false);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [usernameSuccess, setUsernameSuccess] = useState<string | null>(null);

  // 3) Email state (Password provider only)
  const [newEmailDraft, setNewEmailDraft] = useState('');
  const [emailCurrentPassword, setEmailCurrentPassword] = useState('');
  const [isSavingEmail, setIsSavingEmail] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailSuccess, setEmailSuccess] = useState<string | null>(null);

  // 4) Password state (Password provider only)
  const [currentPasswordDraft, setCurrentPasswordDraft] = useState('');
  const [newPasswordDraft, setNewPasswordDraft] = useState('');
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [isSendingReset, setIsSendingReset] = useState(false);

  // 5) Close Account confirmation modal state
  const [isCloseConfirmOpen, setIsCloseConfirmOpen] = useState(false);
  const [roomsSummary, setRoomsSummary] = useState<AccountDeletionRoomsSummary | null>(null);
  const [isLoadingRoomsSummary, setIsLoadingRoomsSummary] = useState(false);
  const [confirmTextDraft, setConfirmTextDraft] = useState('');
  const [deleteCurrentPassword, setDeleteCurrentPassword] = useState('');
  const [isDeletingAccountState, setIsDeletingAccountState] = useState(false);
  const [deleteAccountError, setDeleteAccountError] = useState<string | null>(null);

  useEffect(() => {
    setDisplayNameDraft(account.displayName);
    setUsernameDraft(account.username);
  }, [account.displayName, account.username]);

  useEffect(() => {
    if (!isOpen) {
      setIsCloseConfirmOpen(false);
      setDisplayNameError(null);
      setDisplayNameSuccess(null);
      setUsernameError(null);
      setUsernameSuccess(null);
      setEmailError(null);
      setEmailSuccess(null);
      setPasswordError(null);
      setPasswordSuccess(null);
      setDeleteAccountError(null);
    }
  }, [isOpen]);

  if (!isOpen) {
    return null;
  }

  const normalizedUsernameCandidate = normalizeUsername(usernameDraft);
  const isUsernameFormatValid =
    normalizedUsernameCandidate.length === 0 ||
    USERNAME_REGEX.test(normalizedUsernameCandidate);

  const expectedConfirmToken =
    account.username && account.username.trim().length >= 3
      ? normalizeUsername(account.username)
      : t('account.FallbackDeleteWord');

  const isConfirmationTokenMatched =
    confirmTextDraft.trim().toLowerCase() === expectedConfirmToken.trim().toLowerCase();

  const canSubmitAccountDeletion =
    !isDeletingAccountState &&
    isConfirmationTokenMatched &&
    (authProvider === 'google' || deleteCurrentPassword.length > 0);

  const handleSaveDisplayName = async (event: FormEvent) => {
    event.preventDefault();
    if (isSavingDisplayName) return;
    setDisplayNameError(null);
    setDisplayNameSuccess(null);

    if (containsUnsafePayload(displayNameDraft)) {
      setDisplayNameError(t('errors.UNSAFE_TEXT'));
      return;
    }
    if (hasDisallowedSingleLineChars(displayNameDraft)) {
      setDisplayNameError(t('errors.SINGLE_LINE_INVALID'));
      return;
    }

    const rawName = sanitizePlainText(displayNameDraft, Number.POSITIVE_INFINITY, false);
    if (!rawName) {
      setDisplayNameError(t('errors.DISPLAY_NAME_REQUIRED'));
      return;
    }
    if (rawName.length > FIELD_LIMITS.DISPLAY_NAME_MAX) {
      setDisplayNameError(t('errors.DISPLAY_NAME_INVALID'));
      return;
    }

    setIsSavingDisplayName(true);
    try {
      const updated = await updateUserDisplayName(account, rawName);
      onAccountUpdated(updated);
      setDisplayNameDraft(updated.displayName);
      setDisplayNameSuccess(t('account.displayNameSavedMsg'));
    } catch (err) {
      setDisplayNameError(translateError(err, t));
    } finally {
      setIsSavingDisplayName(false);
    }
  };

  const handleSaveUsername = async (event: FormEvent) => {
    event.preventDefault();
    if (isSavingUsername) return;
    setUsernameError(null);
    setUsernameSuccess(null);

    if (containsUnsafePayload(usernameDraft)) {
      setUsernameError(t('errors.UNSAFE_TEXT'));
      return;
    }
    if (hasDisallowedSingleLineChars(usernameDraft)) {
      setUsernameError(t('errors.SINGLE_LINE_INVALID'));
      return;
    }

    const normalized = normalizeUsername(usernameDraft);
    if (!USERNAME_REGEX.test(normalized)) {
      setUsernameError(t('errors.USERNAME_INVALID'));
      return;
    }

    setIsSavingUsername(true);
    try {
      const updated = await updateUsernameBatch(account, normalized);
      onAccountUpdated(updated);
      setUsernameDraft(updated.username);
      setUsernameSuccess(t('account.usernameSavedMsg', { username: updated.username }));
    } catch (err) {
      setUsernameError(translateError(err, t));
    } finally {
      setIsSavingUsername(false);
    }
  };

  const handleSaveEmail = async (event: FormEvent) => {
    event.preventDefault();
    if (isSavingEmail) return;
    setEmailError(null);
    setEmailSuccess(null);

    if (containsUnsafePayload(newEmailDraft)) {
      setEmailError(t('errors.UNSAFE_TEXT'));
      return;
    }
    if (hasDisallowedSingleLineChars(newEmailDraft)) {
      setEmailError(t('errors.SINGLE_LINE_INVALID'));
      return;
    }

    setIsSavingEmail(true);
    try {
      await changeUserEmailWithVerification(account, emailCurrentPassword, newEmailDraft);
      setEmailCurrentPassword('');
      setNewEmailDraft('');
      setEmailSuccess(t('account.emailVerificationSentNotice'));
    } catch (err) {
      setEmailError(translateError(err, t));
    } finally {
      setIsSavingEmail(false);
    }
  };

  const handleSavePassword = async (event: FormEvent) => {
    event.preventDefault();
    if (isSavingPassword) return;
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!currentPasswordDraft) {
      setPasswordError(t('errors.PASSWORD_REQUIRED'));
      return;
    }
    if (newPasswordDraft.length < 6) {
      setPasswordError(t('errors.WEAK_PASSWORD'));
      return;
    }

    setIsSavingPassword(true);
    try {
      await changeUserPassword(account, currentPasswordDraft, newPasswordDraft);
      setCurrentPasswordDraft('');
      setNewPasswordDraft('');
      setPasswordSuccess(t('account.passwordSavedMsg'));
    } catch (err) {
      setPasswordError(translateError(err, t));
    } finally {
      setIsSavingPassword(false);
    }
  };

  const handleSendPasswordReset = async () => {
    if (isSendingReset || !account.email) return;
    setPasswordError(null);
    setPasswordSuccess(null);
    setIsSendingReset(true);
    try {
      await sendPasswordResetForEmail(account.email);
      setPasswordSuccess(t('account.passwordResetSentMsg', { email: account.email }));
    } catch (err) {
      setPasswordError(translateError(err, t));
    } finally {
      setIsSendingReset(false);
    }
  };

  const handleOpenCloseAccountModal = async () => {
    setDeleteAccountError(null);
    setConfirmTextDraft('');
    setDeleteCurrentPassword('');
    setIsCloseConfirmOpen(true);
    setIsLoadingRoomsSummary(true);
    try {
      const summary = await fetchUserRoomsForDeletionSummary(account);
      setRoomsSummary(summary);
    } catch {
      setRoomsSummary({
        hostedOpenRooms: [],
        joinedOpenRooms: [],
        drawnRooms: [],
      });
    } finally {
      setIsLoadingRoomsSummary(false);
    }
  };

  const handleConfirmDeleteAccount = async (event: FormEvent) => {
    event.preventDefault();
    if (!canSubmitAccountDeletion) {
      if (!isConfirmationTokenMatched) {
        setDeleteAccountError(t('errors.CONFIRMATION_MISMATCH'));
      }
      return;
    }

    setDeleteAccountError(null);
    setIsDeletingAccountState(true);
    try {
      await deleteUserAccountCompletely(account, {
        currentPassword: deleteCurrentPassword,
      });
      onAccountDeleted();
    } catch (err) {
      setDeleteAccountError(translateError(err, t));
      setIsDeletingAccountState(false);
    }
  };

  const deadlineFormatted = formatEditDeadlineDate(undefined, getActiveLanguage());

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        closeDisabled={isDeletingAccountState || isCloseConfirmOpen}
        ariaLabelledBy="account-settings-modal-title"
        testId="account-settings-modal"
        maxWidthClass="max-w-2xl"
        backdropClassName="bg-slate-950/65 backdrop-blur-xs"
      >
        <FrostCard className="w-full p-5 sm:p-7 space-y-6 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-[var(--panel-divider,rgba(203,213,225,0.75))]">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="account-settings-modal-title"
                className="font-display text-2xl sm:text-3xl font-semibold text-[var(--panel-ink,#0F172A)]"
              >
                {t('account.modalTitle')}
              </h2>
              <span
                data-testid="account-provider-badge"
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-semibold bg-[var(--panel-accent-soft,#E0F2FE)] text-[var(--panel-accent,#0284C7)] border border-[var(--panel-accent-border,#BAE6FD)]"
              >
                {authProvider === 'google'
                  ? t('account.providerBadgeGoogle')
                  : t('account.providerBadgePassword')}
              </span>
            </div>
            <p className="text-xs text-[var(--panel-ink-muted,#475569)]">
              {t('account.modalSubtitle')}
            </p>
          </div>
          <button
            type="button"
            disabled={isDeletingAccountState}
            onClick={onClose}
            aria-label={t('account.closeModalAria')}
            data-testid="close-account-settings-modal-button"
            className="p-1.5 rounded-lg text-[var(--panel-ink-muted,#64748B)] hover:bg-[var(--panel-surface-soft,#F0F9FF)] cursor-pointer disabled:opacity-40 shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* 1) Display Name Section */}
        <section
          className="rounded-2xl bg-[var(--panel-surface,rgba(255,255,255,0.85))] border border-[var(--panel-input-border,#CBD5E1)] p-4 sm:p-5 space-y-3.5"
          data-testid="account-section-display-name"
        >
          <div className="space-y-0.5">
            <h3 className="font-display text-lg font-semibold text-[var(--panel-ink,#0F172A)] flex items-center gap-2">
              <User className="w-4 h-4 text-[var(--panel-accent,#0284C7)]" aria-hidden="true" />
              <span>{t('account.displayNameSectionTitle')}</span>
            </h3>
            <p className="text-xs text-[var(--panel-ink-muted,#475569)]">
              {t('account.displayNameSectionDesc')}
            </p>
          </div>

          {displayNameError && (
            <div
              role="alert"
              data-testid="account-display-name-error"
              className="rounded-xl bg-rose-50 border border-rose-300 px-3 py-2 text-xs font-medium text-rose-900 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{displayNameError}</span>
            </div>
          )}

          {displayNameSuccess && (
            <div
              role="status"
              data-testid="account-display-name-success"
              className="rounded-xl bg-emerald-50 border border-emerald-300 px-3 py-2 text-xs font-medium text-emerald-900 flex items-start gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{displayNameSuccess}</span>
            </div>
          )}

          <form onSubmit={handleSaveDisplayName} className="space-y-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="account-display-name-input"
                  className="text-xs font-semibold text-[var(--panel-ink-secondary,#334155)]"
                >
                  {t('account.displayNameLabel')}
                </label>
                <span className="text-[11px] font-mono text-[var(--panel-ink-muted,#64748B)]">
                  {displayNameDraft.length} / {FIELD_LIMITS.DISPLAY_NAME_MAX}
                </span>
              </div>
              <input
                id="account-display-name-input"
                data-testid="account-display-name-input"
                type="text"
                required
                maxLength={FIELD_LIMITS.DISPLAY_NAME_MAX}
                value={displayNameDraft}
                onChange={(e) => setDisplayNameDraft(e.target.value)}
                placeholder={t('account.displayNamePlaceholder')}
                className="w-full rounded-xl bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] focus:border-[var(--panel-accent,#0284C7)] px-3.5 py-2 text-sm text-[var(--panel-ink,#0F172A)] focus:outline-none focus:ring-2 focus:ring-[var(--panel-accent)]/20"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isSavingDisplayName}
                data-testid="account-display-name-submit"
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[var(--panel-cta-bg,#0F172A)] hover:bg-[var(--panel-cta-hover,#1E293B)] disabled:opacity-50 cursor-pointer"
              >
                {isSavingDisplayName ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    <span>{t('common.saving')}</span>
                  </>
                ) : (
                  <span>{t('account.displayNameSaveBtn')}</span>
                )}
              </button>
            </div>
          </form>
        </section>

        {/* 2) Username Section */}
        <section
          className="rounded-2xl bg-[var(--panel-surface,rgba(255,255,255,0.85))] border border-[var(--panel-input-border,#CBD5E1)] p-4 sm:p-5 space-y-3.5"
          data-testid="account-section-username"
        >
          <div className="space-y-0.5">
            <h3 className="font-display text-lg font-semibold text-[var(--panel-ink,#0F172A)] flex items-center gap-2 break-words [overflow-wrap:anywhere]">
              <AtSign className="w-4 h-4 text-[var(--panel-accent,#0284C7)] shrink-0" aria-hidden="true" />
              <span>{t('account.usernameSectionTitle', { username: account.username })}</span>
            </h3>
            <p className="text-xs text-[var(--panel-ink-muted,#475569)]">
              {t('account.usernameSectionDesc')}
            </p>
          </div>

          <div
            data-testid="account-username-warning"
            className="rounded-xl bg-amber-50/90 border border-amber-300 px-3 py-2.5 text-xs text-amber-950 flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{t('account.usernameWarningNotice', { username: account.username })}</span>
          </div>

          {usernameError && (
            <div
              role="alert"
              data-testid="account-username-error"
              className="rounded-xl bg-rose-50 border border-rose-300 px-3 py-2 text-xs font-medium text-rose-900 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{usernameError}</span>
            </div>
          )}

          {usernameSuccess && (
            <div
              role="status"
              data-testid="account-username-success"
              className="rounded-xl bg-emerald-50 border border-emerald-300 px-3 py-2 text-xs font-medium text-emerald-900 flex items-start gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{usernameSuccess}</span>
            </div>
          )}

          <form onSubmit={handleSaveUsername} className="space-y-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="account-username-input"
                  className="text-xs font-semibold text-[var(--panel-ink-secondary,#334155)]"
                >
                  {t('account.usernameLabel')}
                </label>
                <span className="text-[11px] font-mono text-[var(--panel-ink-muted,#64748B)]">
                  {normalizedUsernameCandidate.length} / {FIELD_LIMITS.USERNAME_MAX}
                </span>
              </div>
              <div className="relative">
                <AtSign
                  className="w-4 h-4 text-[var(--panel-ink-muted,#64748B)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="account-username-input"
                  data-testid="account-username-input"
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.USERNAME_MAX}
                  value={usernameDraft}
                  onChange={(e) => setUsernameDraft(normalizeUsername(e.target.value))}
                  placeholder={t('account.usernamePlaceholder')}
                  className="w-full rounded-xl bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] focus:border-[var(--panel-accent,#0284C7)] pl-9 pr-3.5 py-2 text-sm font-mono text-[var(--panel-ink,#0F172A)] focus:outline-none focus:ring-2 focus:ring-[var(--panel-accent)]/20"
                />
              </div>
              {!isUsernameFormatValid && (
                <p className="text-[11px] font-medium text-rose-600">
                  {t('auth.usernameErrorInline')}
                </p>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={
                  isSavingUsername ||
                  !USERNAME_REGEX.test(normalizedUsernameCandidate) ||
                  normalizedUsernameCandidate === normalizeUsername(account.username)
                }
                data-testid="account-username-submit"
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[var(--panel-cta-bg,#0F172A)] hover:bg-[var(--panel-cta-hover,#1E293B)] disabled:opacity-50 cursor-pointer"
              >
                {isSavingUsername ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    <span>{t('common.saving')}</span>
                  </>
                ) : (
                  <span>{t('account.usernameSaveBtn')}</span>
                )}
              </button>
            </div>
          </form>
        </section>

        {/* 3 & 4) Email & Password Sections (Password Provider vs Google Provider Notice) */}
        {authProvider === 'google' ? (
          <section
            className="rounded-2xl bg-[var(--panel-surface,rgba(255,255,255,0.85))] border border-[var(--panel-input-border,#CBD5E1)] p-4 sm:p-5 space-y-2"
            data-testid="account-managed-by-google-section"
          >
            <h3 className="font-display text-lg font-semibold text-[var(--panel-ink,#0F172A)] flex items-center gap-2">
              <Lock className="w-4 h-4 text-[var(--panel-accent,#0284C7)]" aria-hidden="true" />
              <span>{t('account.managedByGoogleTitle')}</span>
            </h3>
            <p className="text-xs text-[var(--panel-ink-secondary,#334155)]">
              {t('account.emailSectionDesc', { email: account.email })}
            </p>
            <p
              data-testid="account-managed-by-google-notice"
              className="text-xs font-medium text-[var(--panel-accent,#0284C7)]"
            >
              {t('account.managedByGoogleNotice')}
            </p>
          </section>
        ) : (
          <>
            {/* 3) Email Change Section */}
            <section
              className="rounded-2xl bg-[var(--panel-surface,rgba(255,255,255,0.85))] border border-[var(--panel-input-border,#CBD5E1)] p-4 sm:p-5 space-y-3.5"
              data-testid="account-section-email"
            >
              <div className="space-y-0.5">
                <h3 className="font-display text-lg font-semibold text-[var(--panel-ink,#0F172A)] flex items-center gap-2">
                  <Mail className="w-4 h-4 text-[var(--panel-accent,#0284C7)]" aria-hidden="true" />
                  <span>{t('account.emailSectionTitle')}</span>
                </h3>
                <p className="text-xs text-[var(--panel-ink-muted,#475569)] break-words [overflow-wrap:anywhere]">
                  {t('account.emailSectionDesc', { email: account.email })}
                </p>
              </div>

              {emailError && (
                <div
                  role="alert"
                  data-testid="account-email-error"
                  className="rounded-xl bg-rose-50 border border-rose-300 px-3 py-2 text-xs font-medium text-rose-900 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{emailError}</span>
                </div>
              )}

              {emailSuccess && (
                <div
                  role="status"
                  data-testid="account-email-success"
                  className="rounded-xl bg-emerald-50 border border-emerald-300 px-3 py-2 text-xs font-medium text-emerald-900 flex items-start gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{emailSuccess}</span>
                </div>
              )}

              <form onSubmit={handleSaveEmail} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="account-new-email-input"
                      className="block text-xs font-semibold text-[var(--panel-ink-secondary,#334155)]"
                    >
                      {t('account.newEmailLabel')}
                    </label>
                    <input
                      id="account-new-email-input"
                      data-testid="account-new-email-input"
                      type="email"
                      required
                      maxLength={FIELD_LIMITS.EMAIL_MAX}
                      value={newEmailDraft}
                      onChange={(e) => setNewEmailDraft(e.target.value)}
                      placeholder={t('account.newEmailPlaceholder')}
                      className="w-full rounded-xl bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] focus:border-[var(--panel-accent,#0284C7)] px-3.5 py-2 text-sm text-[var(--panel-ink,#0F172A)] focus:outline-none focus:ring-2 focus:ring-[var(--panel-accent)]/20"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="account-email-current-password-input"
                      className="block text-xs font-semibold text-[var(--panel-ink-secondary,#334155)]"
                    >
                      {t('account.currentPasswordForEmailLabel')}
                    </label>
                    <input
                      id="account-email-current-password-input"
                      data-testid="account-email-current-password-input"
                      type="password"
                      required
                      value={emailCurrentPassword}
                      onChange={(e) => setEmailCurrentPassword(e.target.value)}
                      placeholder={t('account.currentPasswordPlaceholder')}
                      className="w-full rounded-xl bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] focus:border-[var(--panel-accent,#0284C7)] px-3.5 py-2 text-sm text-[var(--panel-ink,#0F172A)] focus:outline-none focus:ring-2 focus:ring-[var(--panel-accent)]/20"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isSavingEmail || !newEmailDraft.trim() || !emailCurrentPassword}
                    data-testid="account-email-submit"
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[var(--panel-cta-bg,#0F172A)] hover:bg-[var(--panel-cta-hover,#1E293B)] disabled:opacity-50 cursor-pointer"
                  >
                    {isSavingEmail ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        <span>{t('common.saving')}</span>
                      </>
                    ) : (
                      <span>{t('account.emailSaveBtn')}</span>
                    )}
                  </button>
                </div>
              </form>
            </section>

            {/* 4) Password Change Section */}
            <section
              className="rounded-2xl bg-[var(--panel-surface,rgba(255,255,255,0.85))] border border-[var(--panel-input-border,#CBD5E1)] p-4 sm:p-5 space-y-3.5"
              data-testid="account-section-password"
            >
              <div className="space-y-0.5">
                <h3 className="font-display text-lg font-semibold text-[var(--panel-ink,#0F172A)] flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[var(--panel-accent,#0284C7)]" aria-hidden="true" />
                  <span>{t('account.passwordSectionTitle')}</span>
                </h3>
                <p className="text-xs text-[var(--panel-ink-muted,#475569)]">
                  {t('account.passwordSectionDesc')}
                </p>
              </div>

              {passwordError && (
                <div
                  role="alert"
                  data-testid="account-password-error"
                  className="rounded-xl bg-rose-50 border border-rose-300 px-3 py-2 text-xs font-medium text-rose-900 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{passwordError}</span>
                </div>
              )}

              {passwordSuccess && (
                <div
                  role="status"
                  data-testid="account-password-success"
                  className="rounded-xl bg-emerald-50 border border-emerald-300 px-3 py-2 text-xs font-medium text-emerald-900 flex items-start gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{passwordSuccess}</span>
                </div>
              )}

              <form onSubmit={handleSavePassword} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="account-current-password-input"
                      className="block text-xs font-semibold text-[var(--panel-ink-secondary,#334155)]"
                    >
                      {t('account.currentPasswordLabel')}
                    </label>
                    <input
                      id="account-current-password-input"
                      data-testid="account-current-password-input"
                      type="password"
                      required
                      value={currentPasswordDraft}
                      onChange={(e) => setCurrentPasswordDraft(e.target.value)}
                      placeholder={t('account.currentPasswordPlaceholder')}
                      className="w-full rounded-xl bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] focus:border-[var(--panel-accent,#0284C7)] px-3.5 py-2 text-sm text-[var(--panel-ink,#0F172A)] focus:outline-none focus:ring-2 focus:ring-[var(--panel-accent)]/20"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="account-new-password-input"
                      className="block text-xs font-semibold text-[var(--panel-ink-secondary,#334155)]"
                    >
                      {t('account.newPasswordLabel')}
                    </label>
                    <input
                      id="account-new-password-input"
                      data-testid="account-new-password-input"
                      type="password"
                      required
                      minLength={6}
                      value={newPasswordDraft}
                      onChange={(e) => setNewPasswordDraft(e.target.value)}
                      placeholder={t('account.newPasswordPlaceholder')}
                      className="w-full rounded-xl bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] focus:border-[var(--panel-accent,#0284C7)] px-3.5 py-2 text-sm text-[var(--panel-ink,#0F172A)] focus:outline-none focus:ring-2 focus:ring-[var(--panel-accent)]/20"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isSendingReset}
                    onClick={handleSendPasswordReset}
                    data-testid="account-forgot-password-button"
                    className="text-xs font-semibold text-[var(--panel-accent,#0284C7)] hover:underline cursor-pointer disabled:opacity-50"
                  >
                    {t('account.forgotPasswordLinkBtn')}
                  </button>

                  <button
                    type="submit"
                    disabled={
                      isSavingPassword || !currentPasswordDraft || newPasswordDraft.length < 6
                    }
                    data-testid="account-password-submit"
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[var(--panel-cta-bg,#0F172A)] hover:bg-[var(--panel-cta-hover,#1E293B)] disabled:opacity-50 cursor-pointer"
                  >
                    {isSavingPassword ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        <span>{t('common.saving')}</span>
                      </>
                    ) : (
                      <span>{t('account.passwordSaveBtn')}</span>
                    )}
                  </button>
                </div>
              </form>
            </section>
          </>
        )}

        {/* 5) Danger Zone: Close Account */}
        <section
          className="rounded-2xl bg-rose-50/85 border border-rose-300 p-4 sm:p-5 space-y-3"
          data-testid="account-section-danger-zone"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-0.5">
              <h3 className="font-display text-lg font-semibold text-rose-950 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-600" aria-hidden="true" />
                <span>{t('account.dangerZoneTitle')}</span>
              </h3>
              <p className="text-xs text-rose-900">{t('account.dangerZoneDesc')}</p>
            </div>
            <button
              type="button"
              onClick={handleOpenCloseAccountModal}
              data-testid="open-close-account-modal-button"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 transition-colors cursor-pointer shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t('account.openCloseAccountModalBtn')}</span>
            </button>
          </div>
        </section>
        </FrostCard>
      </Modal>

      {/* Nested Confirmation Modal for Closing Account */}
      <Modal
        isOpen={isCloseConfirmOpen}
        onClose={() => setIsCloseConfirmOpen(false)}
        closeDisabled={isDeletingAccountState}
        ariaLabelledBy="close-account-confirm-title"
        testId="close-account-confirm-modal"
        zIndexClass="z-60"
        maxWidthClass="max-w-lg"
        backdropClassName="bg-slate-950/75 backdrop-blur-xs"
      >
        <FrostCard className="w-full p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h3
                  id="close-account-confirm-title"
                  className="font-display text-2xl font-semibold text-rose-950 flex items-center gap-2"
                >
                  <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0" aria-hidden="true" />
                  <span>{t('account.closeModalTitle')}</span>
                </h3>
                <p className="text-xs text-[var(--panel-ink-muted,#475569)]">
                  {t('account.closeModalSubtitle')}
                </p>
              </div>
              <button
                type="button"
                disabled={isDeletingAccountState}
                onClick={() => setIsCloseConfirmOpen(false)}
                aria-label={t('common.close')}
                className="p-1.5 rounded-lg text-[var(--panel-ink-muted,#64748B)] hover:bg-[var(--panel-surface-soft,#F0F9FF)] cursor-pointer disabled:opacity-40"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Consequences Breakdown */}
            <div className="rounded-xl bg-rose-50/90 border border-rose-200 p-3.5 space-y-3 text-xs text-rose-950">
              <p className="font-medium">
                • {t('account.consequenceProfileTree', { username: account.username || expectedConfirmToken })}
              </p>

              {isLoadingRoomsSummary ? (
                <div className="flex items-center gap-2 text-rose-800 py-1">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  <span>{t('account.loadingRoomsSummary')}</span>
                </div>
              ) : (
                roomsSummary && (
                  <div className="space-y-2.5">
                    {/* Open Hosted Rooms */}
                    <div data-testid="close-account-hosted-open-rooms">
                      <p className="font-semibold">
                        •{' '}
                        {t('account.consequenceHostedOpenTitle', {
                          count: roomsSummary.hostedOpenRooms.length,
                        })}
                      </p>
                      {roomsSummary.hostedOpenRooms.length === 0 ? (
                        <p className="pl-3 text-[11px] text-rose-800/80">
                          {t('account.consequenceHostedOpenNone')}
                        </p>
                      ) : (
                        <ul className="pl-4 list-disc space-y-0.5 text-[11px] font-medium">
                          {roomsSummary.hostedOpenRooms.map((r) => (
                            <li key={r.id} className="break-words [overflow-wrap:anywhere]">
                              {r.title} <span className="font-mono">(#{r.inviteCode})</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {/* Open Joined Rooms */}
                    <div data-testid="close-account-joined-open-rooms">
                      <p className="font-semibold">
                        •{' '}
                        {t('account.consequenceJoinedOpenTitle', {
                          count: roomsSummary.joinedOpenRooms.length,
                        })}
                      </p>
                      {roomsSummary.joinedOpenRooms.length === 0 ? (
                        <p className="pl-3 text-[11px] text-rose-800/80">
                          {t('account.consequenceJoinedOpenNone')}
                        </p>
                      ) : (
                        <ul className="pl-4 list-disc space-y-0.5 text-[11px] font-medium">
                          {roomsSummary.joinedOpenRooms.map((r) => (
                            <li key={r.id} className="break-words [overflow-wrap:anywhere]">
                              {r.title} <span className="font-mono">(#{r.inviteCode})</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {/* Completed (Drawn) Rooms */}
                    <div data-testid="close-account-drawn-rooms">
                      <p className="font-semibold">
                        •{' '}
                        {t('account.consequenceDrawnTitle', {
                          count: roomsSummary.drawnRooms.length,
                        })}
                      </p>
                      {roomsSummary.drawnRooms.length === 0 ? (
                        <p className="pl-3 text-[11px] text-rose-800/80">
                          {t('account.consequenceDrawnNone')}
                        </p>
                      ) : (
                        <ul className="pl-4 list-disc space-y-0.5 text-[11px] font-medium">
                          {roomsSummary.drawnRooms.map((r) => (
                            <li key={r.id} className="break-words [overflow-wrap:anywhere]">
                              {r.title} <span className="font-mono">(#{r.inviteCode})</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                )
              )}

              {/* Letters Warning */}
              <div className="pt-1 border-t border-rose-200/80">
                <p className="font-medium text-rose-900">
                  • {t('account.consequenceLettersWarning', { deadlineDate: deadlineFormatted })}
                </p>
              </div>
            </div>

            {deleteAccountError && (
              <div
                role="alert"
                data-testid="close-account-error"
                className="rounded-xl bg-rose-100 border border-rose-300 px-3.5 py-2.5 text-xs font-medium text-rose-950 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{deleteAccountError}</span>
              </div>
            )}

            <form onSubmit={handleConfirmDeleteAccount} className="space-y-3.5">
              {authProvider === 'password' ? (
                <div className="space-y-1">
                  <label
                    htmlFor="close-account-password-input"
                    className="block text-xs font-semibold text-[var(--panel-ink-secondary,#334155)]"
                  >
                    {t('account.reauthPasswordLabel')}
                  </label>
                  <input
                    id="close-account-password-input"
                    data-testid="close-account-password-input"
                    type="password"
                    required
                    disabled={isDeletingAccountState}
                    value={deleteCurrentPassword}
                    onChange={(e) => setDeleteCurrentPassword(e.target.value)}
                    placeholder={t('account.currentPasswordPlaceholder')}
                    className="w-full rounded-xl bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] focus:border-rose-500 px-3.5 py-2 text-sm text-[var(--panel-ink,#0F172A)] focus:outline-none"
                  />
                </div>
              ) : (
                <p
                  data-testid="close-account-google-reauth-notice"
                  className="text-xs font-medium text-[var(--panel-ink-secondary,#334155)] bg-slate-100 rounded-xl px-3 py-2"
                >
                  {t('account.reauthGoogleNotice')}
                </p>
              )}

              <div className="space-y-1">
                <label
                  htmlFor="close-account-confirm-input"
                  className="block text-xs font-semibold text-[var(--panel-ink-secondary,#334155)]"
                >
                  <Trans
                    i18nKey="account.typeConfirmLabel"
                    values={{ expected: expectedConfirmToken }}
                    components={{
                      1: <strong className="font-mono text-rose-700 select-all" />,
                    }}
                  />
                </label>
                <input
                  id="close-account-confirm-input"
                  data-testid="close-account-confirm-input"
                  type="text"
                  required
                  disabled={isDeletingAccountState}
                  value={confirmTextDraft}
                  onChange={(e) => setConfirmTextDraft(e.target.value)}
                  placeholder={t('account.typeConfirmPlaceholder', {
                    expected: expectedConfirmToken,
                  })}
                  className="w-full rounded-xl bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] focus:border-rose-500 px-3.5 py-2 text-sm font-mono text-[var(--panel-ink,#0F172A)] focus:outline-none"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={isDeletingAccountState}
                  onClick={() => setIsCloseConfirmOpen(false)}
                  data-testid="cancel-close-account-button"
                  className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl text-xs font-semibold text-[var(--panel-ink,#0F172A)] bg-[var(--panel-surface-strong,#FFFFFF)] hover:bg-[var(--panel-surface-soft,#F0F9FF)] border border-[var(--panel-input-border,#CBD5E1)] cursor-pointer disabled:opacity-50"
                >
                  {t('common.giveUp')}
                </button>
                <button
                  type="submit"
                  disabled={!canSubmitAccountDeletion}
                  data-testid="confirm-close-account-submit"
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isDeletingAccountState ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>{t('account.deletingAccountProgress')}</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                      <span>{t('account.confirmDeleteAccountBtn')}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </FrostCard>
      </Modal>
    </>
  );
}
