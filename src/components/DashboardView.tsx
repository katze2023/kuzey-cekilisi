import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  Gift,
  KeyRound,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  TreePine,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { FrostCard } from './FrostCard';
import { Modal } from './Modal';
import {
  closeOpenDrawRoom,
  createDrawRoom,
  joinDrawByInviteCode,
  subscribeToUserDraws,
  updateUserDisplayName,
  type DrawRoomRecord,
  type UserAccount,
} from '../lib/drawService';
import { FIELD_LIMITS, isValidInviteCode, normalizeInviteCode } from '../lib/firebase';
import { translateError } from '../lib/i18n';
import {
  containsUnsafePayload,
  hasDisallowedSingleLineChars,
  sanitizePlainText,
} from '../lib/sanitize';
import { getTurkishSuffix } from '../lib/utils';

interface DashboardViewProps {
  account: UserAccount;
  initialJoinError?: string | null;
  onAccountUpdated?: (account: UserAccount) => void;
  onOpenDrawRoom: (drawId: string) => void;
  onOpenMyTree: () => void;
}

export function DashboardView({
  account,
  initialJoinError,
  onAccountUpdated,
  onOpenDrawRoom,
  onOpenMyTree,
}: DashboardViewProps) {
  const { t } = useTranslation();
  const [draws, setDraws] = useState<DrawRoomRecord[]>([]);
  const [isLoadingDraws, setIsLoadingDraws] = useState(true);
  const [drawsError, setDrawsError] = useState<string | null>(null);

  // Inline displayName edit state (username is immutable under Firestore rules)
  const [isEditingDisplayName, setIsEditingDisplayName] = useState(false);
  const [displayNameDraft, setDisplayNameDraft] = useState(account.displayName);
  const [isSavingDisplayName, setIsSavingDisplayName] = useState(false);
  const [displayNameError, setDisplayNameError] = useState<string | null>(null);

  // Create Draw Room form state
  const [title, setTitle] = useState(() => t('dashboard.defaultRoomTitle'));
  const [budget, setBudget] = useState(() => t('dashboard.defaultBudget'));
  const [deliveryDate, setDeliveryDate] = useState('2026-12-31');
  const [creatorClue, setCreatorClue] = useState('');
  const [preventMutualPairs, setPreventMutualPairs] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Join by Invite Code form state
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [joinClueInput, setJoinClueInput] = useState('');
  const [isJoining, setIsJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(initialJoinError ?? null);

  // Creator Close Unstarted Draw Room modal state
  const [roomToClose, setRoomToClose] = useState<DrawRoomRecord | null>(null);
  const [isClosingRoom, setIsClosingRoom] = useState(false);
  const isClosingRoomRef = useRef(false);
  const [closeRoomError, setCloseRoomError] = useState<string | null>(null);

  useEffect(() => {
    if (initialJoinError) {
      setJoinError(initialJoinError);
    }
  }, [initialJoinError]);

  const accountRef = useRef(account);
  accountRef.current = account;
  const tRef = useRef(t);
  tRef.current = t;

  useEffect(() => {
    setIsLoadingDraws(true);
    setDrawsError(null);
    const unsub = subscribeToUserDraws(
      accountRef.current,
      (nextDraws) => {
        setDraws(nextDraws);
        setDrawsError(null);
        setIsLoadingDraws(false);
      },
      (err) => {
        setDrawsError(translateError(err, tRef.current));
        setIsLoadingDraws(false);
      },
    );
    return () => unsub();
  }, [account.uid]);

  useEffect(() => {
    if (!roomToClose) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isClosingRoomRef.current) {
        setRoomToClose(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [roomToClose]);

  const handleRequestCloseRoom = (room: DrawRoomRecord) => {
    if (
      room.creatorUid !== account.uid ||
      room.status !== 'open' ||
      isClosingRoomRef.current ||
      isClosingRoom
    ) {
      return;
    }
    setCloseRoomError(null);
    setRoomToClose(room);
  };

  const handleConfirmCloseRoom = async () => {
    if (
      !roomToClose ||
      roomToClose.creatorUid !== account.uid ||
      roomToClose.status !== 'open' ||
      isClosingRoomRef.current ||
      isClosingRoom
    ) {
      return;
    }
    isClosingRoomRef.current = true;
    setCloseRoomError(null);
    setIsClosingRoom(true);
    try {
      await closeOpenDrawRoom(account, roomToClose);
      setRoomToClose(null);
    } catch (err) {
      setRoomToClose(null);
      setCloseRoomError(translateError(err, t));
    } finally {
      isClosingRoomRef.current = false;
      setIsClosingRoom(false);
    }
  };

  const handleSaveDisplayName = async (event: FormEvent) => {
    event.preventDefault();
    if (isSavingDisplayName) return;
    setDisplayNameError(null);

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
      onAccountUpdated?.(updated);
      setDisplayNameDraft(updated.displayName);
      setIsEditingDisplayName(false);
    } catch (err) {
      setDisplayNameError(translateError(err, t));
    } finally {
      setIsSavingDisplayName(false);
    }
  };

  const handleCreateSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isCreating) return;
    setCreateError(null);

    if (
      containsUnsafePayload(title) ||
      containsUnsafePayload(budget) ||
      containsUnsafePayload(deliveryDate) ||
      containsUnsafePayload(creatorClue)
    ) {
      setCreateError(t('errors.UNSAFE_TEXT'));
      return;
    }
    if (
      hasDisallowedSingleLineChars(title) ||
      hasDisallowedSingleLineChars(budget) ||
      hasDisallowedSingleLineChars(deliveryDate)
    ) {
      setCreateError(t('errors.SINGLE_LINE_INVALID'));
      return;
    }

    const rawTitle = sanitizePlainText(title, Number.POSITIVE_INFINITY, false);
    const rawBudget = sanitizePlainText(budget, Number.POSITIVE_INFINITY, false);
    const rawDeliveryDate = sanitizePlainText(deliveryDate, Number.POSITIVE_INFINITY, false);
    const rawCreatorClue = sanitizePlainText(creatorClue, Number.POSITIVE_INFINITY, true);

    if (!rawTitle) {
      setCreateError(t('errors.ROOM_TITLE_REQUIRED'));
      return;
    }
    if (rawTitle.length > FIELD_LIMITS.DRAW_TITLE_MAX) {
      setCreateError(t('errors.ROOM_TITLE_TOO_LONG', { max: FIELD_LIMITS.DRAW_TITLE_MAX }));
      return;
    }
    if (!rawBudget) {
      setCreateError(t('errors.ROOM_BUDGET_REQUIRED'));
      return;
    }
    if (rawBudget.length > FIELD_LIMITS.DRAW_BUDGET_MAX) {
      setCreateError(t('errors.ROOM_BUDGET_TOO_LONG', { max: FIELD_LIMITS.DRAW_BUDGET_MAX }));
      return;
    }
    if (!rawDeliveryDate) {
      setCreateError(t('errors.ROOM_DATE_REQUIRED'));
      return;
    }
    if (rawDeliveryDate.length > FIELD_LIMITS.DRAW_DELIVERY_DATE_MAX) {
      setCreateError(
        t('errors.ROOM_DATE_TOO_LONG', { max: FIELD_LIMITS.DRAW_DELIVERY_DATE_MAX }),
      );
      return;
    }
    if (rawCreatorClue.length > FIELD_LIMITS.PARTICIPANT_CLUE_MAX) {
      setCreateError(t('errors.CLUE_TOO_LONG', { max: FIELD_LIMITS.PARTICIPANT_CLUE_MAX }));
      return;
    }

    const cleanedTitle = sanitizePlainText(rawTitle, FIELD_LIMITS.DRAW_TITLE_MAX, false);
    const cleanedBudget = sanitizePlainText(rawBudget, FIELD_LIMITS.DRAW_BUDGET_MAX, false);
    const cleanedDeliveryDate = sanitizePlainText(
      rawDeliveryDate,
      FIELD_LIMITS.DRAW_DELIVERY_DATE_MAX,
      false,
    );
    const cleanedCreatorClue = sanitizePlainText(
      rawCreatorClue,
      FIELD_LIMITS.PARTICIPANT_CLUE_MAX,
      true,
    );

    setIsCreating(true);

    try {
      const created = await createDrawRoom(account, {
        title: cleanedTitle,
        budget: cleanedBudget,
        deliveryDate: cleanedDeliveryDate,
        creatorParticipates: true,
        creatorClue: cleanedCreatorClue,
        preventMutualPairs,
      });
      onOpenDrawRoom(created.id);
    } catch (err) {
      setCreateError(translateError(err, t));
    } finally {
      setIsCreating(false);
    }
  };

  const handleJoinSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isJoining) return;
    setJoinError(null);

    if (containsUnsafePayload(inviteCodeInput) || containsUnsafePayload(joinClueInput)) {
      setJoinError(t('errors.UNSAFE_TEXT'));
      return;
    }

    const cleanedCode = normalizeInviteCode(inviteCodeInput);
    const rawClue = sanitizePlainText(joinClueInput, Number.POSITIVE_INFINITY, true);

    if (!cleanedCode) {
      setJoinError(t('errors.INVITE_CODE_REQUIRED'));
      return;
    }
    if (!isValidInviteCode(cleanedCode)) {
      setJoinError(t('errors.INVITE_NOT_FOUND'));
      return;
    }
    if (rawClue.length > FIELD_LIMITS.PARTICIPANT_CLUE_MAX) {
      setJoinError(t('errors.CLUE_TOO_LONG', { max: FIELD_LIMITS.PARTICIPANT_CLUE_MAX }));
      return;
    }
    const cleanedClue = sanitizePlainText(rawClue, FIELD_LIMITS.PARTICIPANT_CLUE_MAX, true);

    setIsJoining(true);

    try {
      const drawId = await joinDrawByInviteCode(account, {
        inviteCode: cleanedCode,
        clue: cleanedClue,
      });
      setInviteCodeInput('');
      setJoinClueInput('');
      onOpenDrawRoom(drawId);
    } catch (err) {
      setJoinError(translateError(err, t));
    } finally {
      setIsJoining(false);
    }
  };

  return (
    <div className="w-full max-w-5xl mx-auto pt-20 sm:pt-24 pb-14 sm:pb-16 px-3 sm:px-4 space-y-5 sm:space-y-6" data-testid="dashboard-view">
      {/* Welcome & Personal Tree Shortcut Banner */}
      <FrostCard className="p-5 sm:p-8">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--panel-accent,#0284C7)] break-words [overflow-wrap:anywhere]">
              <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t('dashboard.welcomeBadge', { username: account.username })}</span>
            </div>
            {isEditingDisplayName ? (
              <form
                onSubmit={handleSaveDisplayName}
                data-testid="edit-display-name-form"
                className="space-y-1.5 max-w-md pt-0.5"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.DISPLAY_NAME_MAX}
                    value={displayNameDraft}
                    onChange={(e) => setDisplayNameDraft(e.target.value)}
                    data-testid="edit-display-name-input"
                    placeholder={t('dashboard.editNamePlaceholder')}
                    className="flex-1 min-w-[180px] rounded-xl bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] focus:border-[var(--panel-accent,#0284C7)] px-3 py-1.5 text-sm text-[var(--panel-ink,#0F172A)] focus:outline-none focus:ring-2 focus:ring-[var(--panel-accent)]/20"
                  />
                  <button
                    type="submit"
                    disabled={isSavingDisplayName}
                    data-testid="save-display-name-button"
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold text-white bg-[var(--panel-cta-bg,#0F172A)] hover:bg-[var(--panel-cta-hover,#1E293B)] disabled:opacity-50 cursor-pointer"
                  >
                    {isSavingDisplayName ? t('common.saving') : t('common.save')}
                  </button>
                  <button
                    type="button"
                    disabled={isSavingDisplayName}
                    onClick={() => {
                      setIsEditingDisplayName(false);
                      setDisplayNameDraft(account.displayName);
                      setDisplayNameError(null);
                    }}
                    className="px-2.5 py-1.5 rounded-xl text-xs font-semibold text-[var(--panel-ink-muted,#475569)] bg-slate-100 hover:bg-slate-200 cursor-pointer"
                  >
                    {t('common.cancel')}
                  </button>
                </div>
                {displayNameError && (
                  <p role="alert" data-testid="edit-display-name-error" className="text-xs font-medium text-rose-600">
                    {displayNameError}
                  </p>
                )}
              </form>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <h1
                  className="font-display text-3xl sm:text-4xl font-semibold text-[var(--panel-ink,#0F172A)] break-words [overflow-wrap:anywhere]"
                  style={{ textWrap: 'balance' }}
                >
                  {t('dashboard.helloHeading', { name: account.displayName })}
                </h1>
                <button
                  type="button"
                  onClick={() => {
                    setDisplayNameDraft(account.displayName);
                    setDisplayNameError(null);
                    setIsEditingDisplayName(true);
                  }}
                  data-testid="open-edit-display-name-button"
                  title={t('dashboard.editNameTitle')}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-[var(--panel-accent,#0284C7)] hover:bg-[var(--panel-accent-soft,#E0F2FE)] transition-colors cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t('dashboard.editNameBtn')}</span>
                </button>
              </div>
            )}
            <p className="text-sm text-[var(--panel-ink-muted,#475569)] max-w-2xl">
              {t('dashboard.heroSubtitle')}
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenMyTree}
            data-testid="dashboard-open-my-tree-button"
            className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-2xl text-xs sm:text-sm font-semibold text-[var(--panel-ink,#0F172A)] bg-[var(--panel-accent-soft,#E0F2FE)] hover:opacity-95 border border-[var(--panel-accent-border,#7DD3FC)] shadow-xs transition-all cursor-pointer shrink-0"
          >
            <TreePine className="w-4 h-4 text-[var(--panel-accent,#0284C7)]" aria-hidden="true" />
            <span>{t('dashboard.goToMyTreeBtn')}</span>
            <ArrowRight className="w-4 h-4 text-[var(--panel-accent,#0284C7)]" aria-hidden="true" />
          </button>
        </div>
      </FrostCard>

      {/* Main Two-Column Grid: Create Room & Join by Invite Code */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (7 cols): Create New Draw Room */}
        <FrostCard className="lg:col-span-7 p-6 sm:p-8 space-y-5">
          <div className="pb-4 border-b border-[var(--panel-divider,rgba(203,213,225,0.75))] flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[var(--panel-ink,#0F172A)] flex items-center gap-2">
                <Plus className="w-5 h-5 text-[var(--panel-accent,#0284C7)]" aria-hidden="true" />
                <span>{t('dashboard.createRoomTitle')}</span>
              </h2>
              <p className="mt-1 text-xs text-[var(--panel-ink-muted,#475569)]">
                {t('dashboard.createRoomSubtitle')}
              </p>
            </div>
          </div>

          {createError && (
            <div
              role="alert"
              data-testid="create-room-error"
              className="rounded-xl bg-rose-50 border border-rose-300 px-3.5 py-2.5 text-xs font-medium text-rose-900 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{createError}</span>
            </div>
          )}

          <form onSubmit={handleCreateSubmit} className="space-y-4" data-testid="create-draw-form">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="draw-title-input"
                  className="block text-xs font-semibold text-[var(--panel-ink-secondary,#334155)]"
                >
                  {t('dashboard.roomTitleLabel')}
                </label>
                <span
                  data-testid="draw-title-char-counter"
                  className="text-[11px] font-mono text-[var(--panel-ink-muted,#64748B)]"
                >
                  {title.length} / {FIELD_LIMITS.DRAW_TITLE_MAX}
                </span>
              </div>
              <input
                id="draw-title-input"
                data-testid="draw-title-input"
                type="text"
                required
                maxLength={80}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t('dashboard.roomTitlePlaceholder')}
                className="w-full rounded-xl bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] focus:border-[var(--panel-accent,#0284C7)] px-3.5 py-2.5 text-sm text-[var(--panel-ink,#0F172A)] focus:outline-none focus:ring-2 focus:ring-[var(--panel-accent)]/20"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="draw-budget-input"
                    className="block text-xs font-semibold text-[var(--panel-ink-secondary,#334155)]"
                  >
                    {t('dashboard.budgetLabel')}
                  </label>
                  <span
                    data-testid="draw-budget-char-counter"
                    className="text-[11px] font-mono text-[var(--panel-ink-muted,#64748B)]"
                  >
                    {budget.length} / {FIELD_LIMITS.DRAW_BUDGET_MAX}
                  </span>
                </div>
                <input
                  id="draw-budget-input"
                  data-testid="draw-budget-input"
                  type="text"
                  required
                  maxLength={40}
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  placeholder={t('dashboard.budgetPlaceholder')}
                  className="w-full rounded-xl bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] focus:border-[var(--panel-accent,#0284C7)] px-3.5 py-2.5 text-sm text-[var(--panel-ink,#0F172A)] focus:outline-none focus:ring-2 focus:ring-[var(--panel-accent)]/20"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="draw-date-input"
                  className="block text-xs font-semibold text-[var(--panel-ink-secondary,#334155)]"
                >
                  {t('dashboard.deliveryDateLabel')}
                </label>
                <input
                  id="draw-date-input"
                  data-testid="draw-date-input"
                  type="date"
                  required
                  maxLength={40}
                  value={deliveryDate}
                  onChange={(e) => setDeliveryDate(e.target.value)}
                  className="w-full rounded-xl bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] focus:border-[var(--panel-accent,#0284C7)] px-3.5 py-2.5 text-sm text-[var(--panel-ink,#0F172A)] focus:outline-none focus:ring-2 focus:ring-[var(--panel-accent)]/20"
                />
              </div>
            </div>

            {/* Creator Initial Participation & Gift Clue (participantIds == [uid] on create) */}
            <div className="rounded-2xl bg-[var(--panel-surface,rgba(255,255,255,0.82))] border border-[var(--panel-input-border,#CBD5E1)] p-4 space-y-2.5">
              <div className="space-y-0.5">
                <label
                  htmlFor="creator-clue-input"
                  className="block text-xs sm:text-sm font-semibold text-[var(--panel-ink,#0F172A)]"
                >
                  {t('dashboard.creatorClueLabel')}
                </label>
                <p className="text-[11px] text-[var(--panel-ink-muted,#64748B)]">
                  {t('dashboard.creatorClueHint')}
                </p>
              </div>
              <input
                id="creator-clue-input"
                data-testid="creator-clue-input"
                type="text"
                maxLength={300}
                value={creatorClue}
                onChange={(e) => setCreatorClue(e.target.value)}
                placeholder={t('dashboard.creatorCluePlaceholder')}
                className="w-full rounded-xl bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] focus:border-[var(--panel-accent,#0284C7)] px-3 py-2 text-xs sm:text-sm text-[var(--panel-ink,#0F172A)] focus:outline-none"
              />
              <div className="flex items-center justify-end">
                <span
                  data-testid="creator-clue-char-counter"
                  className="text-[11px] font-mono text-[var(--panel-ink-muted,#64748B)]"
                >
                  {creatorClue.length} / {FIELD_LIMITS.PARTICIPANT_CLUE_MAX}
                </span>
              </div>
            </div>

            {/* Prevent Mutual Pairs Toggle */}
            <div className="flex items-center justify-between gap-3 px-1">
              <div className="space-y-0.5">
                <label
                  htmlFor="prevent-mutual-switch"
                  className="text-xs font-semibold text-[var(--panel-ink-secondary,#334155)] cursor-pointer"
                >
                  {t('dashboard.preventMutualLabel')}
                </label>
                <p className="text-[11px] text-[var(--panel-ink-muted,#64748B)]">
                  {t('dashboard.preventMutualHint')}
                </p>
              </div>
              <button
                id="prevent-mutual-switch"
                type="button"
                role="switch"
                aria-checked={preventMutualPairs}
                data-testid="prevent-mutual-toggle"
                onClick={() => setPreventMutualPairs((prev) => !prev)}
                style={{
                  backgroundColor: preventMutualPairs
                    ? 'var(--panel-accent, #0284C7)'
                    : '#CBD5E1',
                }}
                className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200"
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition duration-200 ${
                    preventMutualPairs ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <button
              type="submit"
              disabled={isCreating}
              data-testid="create-draw-submit-button"
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-xl text-sm font-semibold text-white bg-[var(--panel-cta-bg,#0F172A)] hover:bg-[var(--panel-cta-hover,#1E293B)] disabled:opacity-65 shadow-sm transition-all cursor-pointer"
            >
              {isCreating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>{t('dashboard.creatingRoom')}</span>
                </>
              ) : (
                <>
                  <Gift className="w-4 h-4 text-[var(--panel-cta-icon,#7DD3FC)]" aria-hidden="true" />
                  <span>{t('dashboard.createRoomSubmit')}</span>
                </>
              )}
            </button>
          </form>
        </FrostCard>

        {/* RIGHT COLUMN (5 cols): Join by 6-Character Invite Code */}
        <FrostCard className="lg:col-span-5 p-6 sm:p-8 space-y-5">
          <div className="pb-4 border-b border-[var(--panel-divider,rgba(203,213,225,0.75))]">
            <h2 className="font-display text-2xl font-semibold text-[var(--panel-ink,#0F172A)] flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-[var(--panel-accent,#0284C7)]" aria-hidden="true" />
              <span>{t('dashboard.joinByCodeTitle')}</span>
            </h2>
            <p className="mt-1 text-xs text-[var(--panel-ink-muted,#475569)]">
              {t('dashboard.joinByCodeSubtitle')}
            </p>
          </div>

          {joinError && (
            <div
              role="alert"
              data-testid="join-room-error"
              className="rounded-xl bg-rose-50 border border-rose-300 px-3.5 py-2.5 text-xs font-medium text-rose-900 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{joinError}</span>
            </div>
          )}

          <form onSubmit={handleJoinSubmit} className="space-y-4" data-testid="join-draw-form">
            <div className="space-y-1.5">
              <label
                htmlFor="invite-code-input"
                className="block text-xs font-semibold text-[var(--panel-ink-secondary,#334155)]"
              >
                {t('dashboard.inviteCodeLabel')}
              </label>
              <input
                id="invite-code-input"
                data-testid="invite-code-input"
                type="text"
                required
                maxLength={20}
                value={inviteCodeInput}
                onChange={(e) => setInviteCodeInput(e.target.value.toUpperCase())}
                placeholder={t('dashboard.inviteCodePlaceholder')}
                className="w-full rounded-xl bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] focus:border-[var(--panel-accent,#0284C7)] px-3.5 py-2.5 text-base font-mono font-bold tracking-widest uppercase text-center text-[var(--panel-ink,#0F172A)] focus:outline-none focus:ring-2 focus:ring-[var(--panel-accent)]/20"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="join-clue-input"
                className="block text-xs font-semibold text-[var(--panel-ink-secondary,#334155)]"
              >
                {t('dashboard.joinClueLabel')}
              </label>
              <input
                id="join-clue-input"
                data-testid="join-clue-input"
                type="text"
                maxLength={300}
                value={joinClueInput}
                onChange={(e) => setJoinClueInput(e.target.value)}
                placeholder={t('dashboard.joinCluePlaceholder')}
                className="w-full rounded-xl bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] focus:border-[var(--panel-accent,#0284C7)] px-3.5 py-2.5 text-xs sm:text-sm text-[var(--panel-ink,#0F172A)] focus:outline-none focus:ring-2 focus:ring-[var(--panel-accent)]/20"
              />
              <div className="flex items-center justify-end">
                <span
                  data-testid="join-clue-char-counter"
                  className="text-[11px] font-mono text-[var(--panel-ink-muted,#64748B)]"
                >
                  {joinClueInput.length} / {FIELD_LIMITS.PARTICIPANT_CLUE_MAX}
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={isJoining}
              data-testid="join-draw-submit-button"
              style={{ backgroundColor: 'var(--panel-accent, #0284C7)' }}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-xl text-sm font-semibold text-white hover:opacity-95 disabled:opacity-65 shadow-sm transition-all cursor-pointer"
            >
              {isJoining ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>{t('dashboard.joiningRoom')}</span>
                </>
              ) : (
                <>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  <span>{t('dashboard.joinRoomSubmit')}</span>
                </>
              )}
            </button>
          </form>
        </FrostCard>
      </div>

      {/* My Draw Rooms List */}
      <FrostCard className="p-6 sm:p-8 space-y-5" data-testid="my-draws-section">
        <div className="pb-4 border-b border-[var(--panel-divider,rgba(203,213,225,0.75))] flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[var(--panel-ink,#0F172A)]">
              {t('dashboard.myRoomsTitle', { count: draws.length })}
            </h2>
            <p className="text-xs text-[var(--panel-ink-muted,#475569)]">
              {t('dashboard.myRoomsSubtitle')}
            </p>
          </div>
        </div>

        {(closeRoomError || drawsError) && (
          <div
            role="alert"
            data-testid="close-room-error"
            className="rounded-xl bg-rose-50 border border-rose-300 px-3.5 py-2.5 text-xs font-medium text-rose-900 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{closeRoomError || drawsError}</span>
          </div>
        )}

        {isLoadingDraws ? (
          <div className="py-10 text-center text-sm text-[var(--panel-ink-muted,#475569)] flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[var(--panel-accent,#0284C7)]" aria-hidden="true" />
            <span>{t('dashboard.loadingRooms')}</span>
          </div>
        ) : draws.length === 0 ? (
          <div
            data-testid="empty-draws-state"
            className="rounded-2xl bg-[var(--panel-surface,rgba(255,255,255,0.82))] border border-dashed border-[var(--panel-input-border,#CBD5E1)] p-8 text-center space-y-2"
          >
            <Gift className="w-7 h-7 text-[var(--panel-accent,#0284C7)] mx-auto" aria-hidden="true" />
            <p className="font-display text-xl font-semibold text-[var(--panel-ink,#0F172A)]">
              {t('dashboard.emptyRoomsTitle')}
            </p>
            <p className="text-xs text-[var(--panel-ink-muted,#475569)] max-w-md mx-auto">
              {t('dashboard.emptyRoomsDesc')}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4" data-testid="draw-rooms-list">
            {draws.map((room) => {
              const isCreator = room.creatorUid === account.uid;
              const isDrawn = room.status === 'drawn';
              const creatorName = room.creatorDisplayName || `@${room.creatorUsername}`;

              return (
                <article
                  key={room.id}
                  data-testid={`draw-room-card-${room.inviteCode}`}
                  className="rounded-2xl bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] hover:border-[var(--panel-accent-border,#7DD3FC)] p-5 flex flex-col justify-between gap-4 shadow-2xs transition-all"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-2 text-[11px] font-semibold text-[var(--panel-ink-muted,#64748B)] break-words [overflow-wrap:anywhere]">
                          <span className="font-mono text-[var(--panel-accent,#0284C7)]">
                            #{room.inviteCode}
                          </span>
                          <span>·</span>
                          <span>
                            {isCreator
                              ? t('dashboard.creatorYou')
                              : t('dashboard.creatorOtherRoom', {
                                  name: creatorName,
                                  suffix: getTurkishSuffix(
                                    room.creatorDisplayName || room.creatorUsername,
                                  ),
                                })}
                          </span>
                        </div>
                        <h3 className="font-display text-xl font-semibold text-[var(--panel-ink,#0F172A)] whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                          {room.title}
                        </h3>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold shrink-0 border ${
                          isDrawn
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-[var(--panel-accent-soft,#E0F2FE)] text-[var(--panel-accent,#0284C7)] border-[var(--panel-accent-border,#BAE6FD)]'
                        }`}
                      >
                        {isDrawn ? (
                          <>
                            <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                            <span>{t('dashboard.statusDrawn')}</span>
                          </>
                        ) : (
                          <>
                            <Clock className="w-3 h-3" aria-hidden="true" />
                            <span>{t('dashboard.statusOpen')}</span>
                          </>
                        )}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--panel-ink-secondary,#334155)] break-words [overflow-wrap:anywhere]">
                      <span className="inline-flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-[var(--panel-accent,#0284C7)] shrink-0" aria-hidden="true" />
                        <span>
                          {t('dashboard.participantCount', { count: room.participantUids.length })}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 break-words [overflow-wrap:anywhere]">
                        <Wallet className="w-3.5 h-3.5 text-[var(--panel-accent,#0284C7)] shrink-0" aria-hidden="true" />
                        <span>{room.budget}</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 tabular-nums break-words [overflow-wrap:anywhere]">
                        <Calendar className="w-3.5 h-3.5 text-[var(--panel-accent,#0284C7)] shrink-0" aria-hidden="true" />
                        <span>{room.deliveryDate}</span>
                      </span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[var(--panel-divider,rgba(203,213,225,0.6))] flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-[var(--panel-ink-muted,#64748B)]">
                      {t('dashboard.inviteCodePrefix')}{' '}
                      <strong className="font-mono text-[var(--panel-ink,#0F172A)]">
                        {room.inviteCode}
                      </strong>
                    </span>

                    <div className="flex items-center gap-2">
                      {isCreator && !isDrawn && (
                        <button
                          type="button"
                          onClick={() => handleRequestCloseRoom(room)}
                          disabled={isClosingRoom}
                          data-testid={`close-draw-room-${room.inviteCode}`}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-rose-600" aria-hidden="true" />
                          <span>{t('dashboard.closeDrawBtn')}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onOpenDrawRoom(room.id)}
                        data-testid={`open-draw-room-${room.inviteCode}`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white bg-[var(--panel-cta-bg,#0F172A)] hover:bg-[var(--panel-cta-hover,#1E293B)] transition-colors cursor-pointer"
                      >
                        <span>
                          {isDrawn ? t('dashboard.openMyEnvelopeBtn') : t('dashboard.goToLobbyBtn')}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-[var(--panel-cta-icon,#7DD3FC)]" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </FrostCard>

      {/* In-App Confirmation Modal for Closing an Unstarted Draw Room from Dashboard */}
      <Modal
        isOpen={Boolean(
          roomToClose && roomToClose.status === 'open' && roomToClose.creatorUid === account.uid,
        )}
        onClose={() => setRoomToClose(null)}
        closeDisabled={isClosingRoom}
        ariaLabelledBy="dashboard-confirm-close-draw-title"
        testId="dashboard-confirm-close-draw-modal"
        maxWidthClass="max-w-md"
      >
        {roomToClose && (
          <FrostCard className="w-full p-6 sm:p-7 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h2
                  id="dashboard-confirm-close-draw-title"
                  className="font-display text-2xl font-semibold text-[var(--panel-ink,#0F172A)]"
                >
                  {t('dashboard.confirmCloseTitle')}
                </h2>
                <p className="text-xs text-[var(--panel-ink-muted,#475569)]">
                  {t('dashboard.confirmCloseDesc')}
                </p>
              </div>
              <button
                type="button"
                disabled={isClosingRoom}
                onClick={() => setRoomToClose(null)}
                aria-label={t('dashboard.closeModalAria')}
                className="p-1.5 rounded-lg text-[var(--panel-ink-muted,#64748B)] hover:bg-[var(--panel-surface-soft,#F0F9FF)] cursor-pointer disabled:opacity-40"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="rounded-xl bg-rose-50/90 border border-rose-200 p-4 space-y-2 text-xs text-rose-950">
              <div className="flex items-center justify-between gap-2">
                <span>{t('dashboard.confirmRoomLabel')}</span>
                <strong className="truncate max-w-[220px]">{roomToClose.title}</strong>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>{t('dashboard.confirmCodeLabel')}</span>
                <strong className="font-mono">#{roomToClose.inviteCode}</strong>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>{t('dashboard.confirmParticipantsLabel')}</span>
                <strong>
                  {t('dashboard.personCount', { count: roomToClose.participantUids.length })}
                </strong>
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
              <button
                type="button"
                disabled={isClosingRoom}
                onClick={() => setRoomToClose(null)}
                data-testid="dashboard-cancel-close-draw-button"
                className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl text-xs font-semibold text-[var(--panel-ink,#0F172A)] bg-[var(--panel-surface-strong,#FFFFFF)] hover:bg-[var(--panel-surface-soft,#F0F9FF)] border border-[var(--panel-input-border,#CBD5E1)] cursor-pointer disabled:opacity-50"
              >
                {t('common.giveUp')}
              </button>
              <button
                type="button"
                disabled={isClosingRoom}
                onClick={handleConfirmCloseRoom}
                data-testid="dashboard-confirm-close-draw-button"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {isClosingRoom ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>{t('dashboard.closingDraw')}</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    <span>{t('dashboard.confirmCloseYes')}</span>
                  </>
                )}
              </button>
            </div>
          </FrostCard>
        )}
      </Modal>
    </div>
  );
}
