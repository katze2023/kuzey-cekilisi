import { Suspense, lazy, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertCircle,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Calendar,
  Check,
  Copy,
  Gift,
  Link2,
  Loader2,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  TreePine,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { FrostCard } from './FrostCard';
import { Modal } from './Modal';

const RevealView = lazy(() =>
  import('./RevealView').then((m) => ({ default: m.RevealView })),
);
import {
  closeOpenDrawRoom,
  encodeExclusion,
  executeBlindDrawBatch,
  fetchMyDrawAssignment,
  getMinDrawParticipants,
  joinDrawByInviteCode,
  leaveDrawRoom,
  prepareActiveDrawInputs,
  subscribeToDrawRoomAndParticipants,
  updateDrawRulesConfig,
  updateMyDrawClue,
  validateAssignmentOwnership,
  type DrawAssignmentRecord,
  type DrawParticipantRecord,
  type DrawRoomRecord,
  type UserAccount,
} from '../lib/drawService';
import { FIELD_LIMITS } from '../lib/firebase';
import { translateError } from '../lib/i18n';
import { containsUnsafePayload, sanitizePlainText } from '../lib/sanitize';
import type { SceneDefinition } from '../lib/scenes';
import { getTurkishSuffix, resolveShareableOrigin } from '../lib/utils';

interface DrawRoomViewProps {
  account: UserAccount;
  drawId: string;
  scene: SceneDefinition;
  onBackToDashboard: () => void;
  onOpenTree: (target: { uid?: string; username: string; displayName?: string }) => void;
  onTriggerVortex: () => void;
}

export function DrawRoomView({
  account,
  drawId,
  scene,
  onBackToDashboard,
  onOpenTree,
  onTriggerVortex,
}: DrawRoomViewProps) {
  const { t } = useTranslation();
  const [room, setRoom] = useState<DrawRoomRecord | null>(null);
  const [participants, setParticipants] = useState<DrawParticipantRecord[]>([]);
  const [isLoadingRoom, setIsLoadingRoom] = useState(true);

  // Blind assignment document for current user (loaded ONLY when room.status === 'drawn' AND user participated)
  const [myAssignment, setMyAssignment] = useState<DrawAssignmentRecord | null>(null);
  const [isLoadingAssignment, setIsLoadingAssignment] = useState(false);
  const [assignmentError, setAssignmentError] = useState<string | null>(null);
  const [assignmentRetryNonce, setAssignmentRetryNonce] = useState(0);

  // Copy states
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Self clue / late join state
  const [myClueDraft, setMyClueDraft] = useState('');
  const [clueSaved, setClueSaved] = useState(false);
  const [isSavingClue, setIsSavingClue] = useState(false);
  const [isJoiningRoom, setIsJoiningRoom] = useState(false);
  const [isLeavingRoom, setIsLeavingRoom] = useState(false);

  // Creator exclusions & blind draw trigger state
  const [fromUid, setFromUid] = useState('');
  const [toUid, setToUid] = useState('');
  const [bidirectional, setBidirectional] = useState(true);
  const [isConfirmDrawOpen, setIsConfirmDrawOpen] = useState(false);
  const [isStartingDraw, setIsStartingDraw] = useState(false);
  const isStartingDrawRef = useRef(false);
  const [isConfirmCloseOpen, setIsConfirmCloseOpen] = useState(false);
  const [isClosingDraw, setIsClosingDraw] = useState(false);
  const isClosingDrawRef = useRef(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const accountRef = useRef(account);
  accountRef.current = account;
  const tRef = useRef(t);
  tRef.current = t;

  // Live subscription to draw room + participants (surfaces Firestore errors cleanly)
  useEffect(() => {
    setRoom(null);
    setParticipants([]);
    setMyAssignment(null);
    setAssignmentError(null);
    setIsLoadingAssignment(false);
    setIsLoadingRoom(true);
    setActionError(null);
    const unsub = subscribeToDrawRoomAndParticipants(
      accountRef.current,
      drawId,
      ({ room: nextRoom, participants: nextParticipants }) => {
        setRoom(nextRoom);
        setParticipants(nextParticipants);
        setIsLoadingRoom(false);
      },
      (serviceErr) => {
        setActionError(translateError(serviceErr, tRef.current));
        setIsLoadingRoom(false);
      },
    );
    return () => unsub();
  }, [account.uid, drawId]);

  const preparedDraw = useMemo(
    () => (room ? prepareActiveDrawInputs(room, participants) : null),
    [room, participants],
  );

  const activeParticipants = preparedDraw?.activeParticipants ?? [];
  const activeExclusions = preparedDraw?.activeExclusions ?? [];
  const activeExclusionRaws = preparedDraw?.activeExclusionRaws ?? [];
  const missingParticipantUids = preparedDraw?.missingUids ?? [];
  const staleExclusionsCount = preparedDraw?.staleExclusionsCount ?? 0;

  const isUserParticipant = Boolean(
    room && preparedDraw && preparedDraw.activeUids.includes(account.uid),
  );

  const myParticipant = useMemo(
    () => activeParticipants.find((p) => p.uid === account.uid) ?? null,
    [activeParticipants, account.uid],
  );

  useEffect(() => {
    if (myParticipant) {
      setMyClueDraft(myParticipant.clue);
    }
  }, [myParticipant?.clue]);

  // Close confirmation modals on Escape unless draw commit or close is in flight
  useEffect(() => {
    if (!isConfirmDrawOpen && !isConfirmCloseOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (isConfirmDrawOpen && !isStartingDrawRef.current) {
          setIsConfirmDrawOpen(false);
        }
        if (isConfirmCloseOpen && !isClosingDrawRef.current) {
          setIsConfirmCloseOpen(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isConfirmDrawOpen, isConfirmCloseOpen]);

  // When room transitions to 'drawn' AND current user IS a participant,
  // read ONLY the single document draws/{drawId}/assignments/{account.uid} via getDoc.
  // If the creator did not participate in the draw, NEVER attempt to read assignments.
  useEffect(() => {
    if (!room || room.status !== 'drawn') {
      setMyAssignment(null);
      setAssignmentError(null);
      setIsLoadingAssignment(false);
      return;
    }

    if (!isUserParticipant) {
      setMyAssignment(null);
      setAssignmentError(null);
      setIsLoadingAssignment(false);
      return;
    }

    let cancelled = false;
    setIsLoadingAssignment(true);
    setAssignmentError(null);

    fetchMyDrawAssignment(accountRef.current, room.id)
      .then((assignment) => {
        if (cancelled) return;
        const verifiedAssignment = validateAssignmentOwnership(assignment, {
          expectedDrawId: room.id,
          expectedViewerUid: accountRef.current.uid,
        })
          ? assignment
          : null;
        setMyAssignment(verifiedAssignment);
        setIsLoadingAssignment(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setMyAssignment(null);
        setAssignmentError(translateError(err, tRef.current));
        setIsLoadingAssignment(false);
      });

    return () => {
      cancelled = true;
    };
  }, [account.uid, room?.id, room?.status, isUserParticipant, assignmentRetryNonce]);

  const shareableJoinLink = useMemo(() => {
    if (!room || typeof window === 'undefined') return '';
    const origin = resolveShareableOrigin(window.location.origin);
    return `${origin}${window.location.pathname}?join=${encodeURIComponent(room.inviteCode)}`;
  }, [room]);

  const handleCopyCode = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.inviteCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Ignore clipboard error
    }
  };

  const handleCopyInviteLink = async () => {
    if (!shareableJoinLink) return;
    try {
      await navigator.clipboard.writeText(shareableJoinLink);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // Ignore clipboard error
    }
  };

  const handleJoinThisRoom = async (e: FormEvent) => {
    e.preventDefault();
    if (!room || isJoiningRoom) return;
    setActionError(null);
    if (containsUnsafePayload(myClueDraft)) {
      setActionError(t('errors.UNSAFE_TEXT'));
      return;
    }
    const rawClue = sanitizePlainText(myClueDraft, Number.POSITIVE_INFINITY, true);
    if (rawClue.length > FIELD_LIMITS.PARTICIPANT_CLUE_MAX) {
      setActionError(t('errors.CLUE_TOO_LONG', { max: FIELD_LIMITS.PARTICIPANT_CLUE_MAX }));
      return;
    }
    const cleanedClue = sanitizePlainText(rawClue, FIELD_LIMITS.PARTICIPANT_CLUE_MAX, true);
    setIsJoiningRoom(true);
    try {
      await joinDrawByInviteCode(account, {
        inviteCode: room.inviteCode,
        clue: cleanedClue,
      });
    } catch (err) {
      setActionError(translateError(err, t));
    } finally {
      setIsJoiningRoom(false);
    }
  };

  const handleSaveMyClue = async (e: FormEvent) => {
    e.preventDefault();
    if (!room || !myParticipant || isSavingClue) return;
    setActionError(null);
    if (containsUnsafePayload(myClueDraft)) {
      setActionError(t('errors.UNSAFE_TEXT'));
      return;
    }
    const rawClue = sanitizePlainText(myClueDraft, Number.POSITIVE_INFINITY, true);
    if (rawClue.length > FIELD_LIMITS.PARTICIPANT_CLUE_MAX) {
      setActionError(t('errors.CLUE_TOO_LONG', { max: FIELD_LIMITS.PARTICIPANT_CLUE_MAX }));
      return;
    }
    const cleanedClue = sanitizePlainText(rawClue, FIELD_LIMITS.PARTICIPANT_CLUE_MAX, true);
    setIsSavingClue(true);
    try {
      await updateMyDrawClue(account, room.id, cleanedClue);
      setMyClueDraft(cleanedClue);
      setClueSaved(true);
      window.setTimeout(() => setClueSaved(false), 2000);
    } catch (err) {
      setActionError(translateError(err, t));
    } finally {
      setIsSavingClue(false);
    }
  };

  const handleLeaveThisRoom = async () => {
    if (!room || !myParticipant || room.status !== 'open' || isLeavingRoom) return;
    setActionError(null);
    setIsLeavingRoom(true);
    try {
      await leaveDrawRoom(account, room.id);
      if (room.creatorUid !== account.uid) {
        onBackToDashboard();
      }
    } catch (err) {
      setActionError(translateError(err, t));
    } finally {
      setIsLeavingRoom(false);
    }
  };

  const handleAddExclusion = async (e: FormEvent) => {
    e.preventDefault();
    if (!room) return;
    setActionError(null);
    if (!fromUid || !toUid) {
      setActionError(t('errors.EXCLUSION_SELECT_BOTH'));
      return;
    }
    if (fromUid === toUid) {
      setActionError(t('errors.EXCLUSION_SELF'));
      return;
    }

    const encoded = encodeExclusion(fromUid, toUid, bidirectional);
    if (activeExclusionRaws.includes(encoded)) {
      return;
    }
    if (activeExclusionRaws.length >= FIELD_LIMITS.MAX_EXCLUSIONS) {
      setActionError(t('errors.EXCLUSION_LIMIT'));
      return;
    }

    try {
      await updateDrawRulesConfig(account, room.id, {
        exclusions: [...activeExclusionRaws, encoded],
        preventMutualPairs: room.preventMutualPairs,
      });
      setFromUid('');
      setToUid('');
    } catch (err) {
      setActionError(translateError(err, t));
    }
  };

  const handleRemoveExclusion = async (rawToRemove: string) => {
    if (!room) return;
    setActionError(null);
    try {
      await updateDrawRulesConfig(account, room.id, {
        exclusions: activeExclusionRaws.filter((item) => item !== rawToRemove),
        preventMutualPairs: room.preventMutualPairs,
      });
    } catch (err) {
      setActionError(translateError(err, t));
    }
  };

  const handleToggleMutualPairs = async () => {
    if (!room) return;
    setActionError(null);
    try {
      await updateDrawRulesConfig(account, room.id, {
        exclusions: activeExclusionRaws,
        preventMutualPairs: !room.preventMutualPairs,
      });
    } catch (err) {
      setActionError(translateError(err, t));
    }
  };

  const handleRequestStartBlindDraw = () => {
    if (!room || isStartingDrawRef.current || isStartingDraw || isClosingDrawRef.current) return;
    setActionError(null);
    setIsConfirmDrawOpen(true);
  };

  const handleConfirmStartBlindDraw = async () => {
    if (!room || isStartingDrawRef.current || isStartingDraw || isClosingDrawRef.current) return;
    isStartingDrawRef.current = true;
    setActionError(null);
    setIsStartingDraw(true);
    try {
      await executeBlindDrawBatch(account, room, activeParticipants);
      setIsConfirmDrawOpen(false);
      onTriggerVortex();
    } catch (err) {
      setIsConfirmDrawOpen(false);
      setActionError(translateError(err, t));
    } finally {
      isStartingDrawRef.current = false;
      setIsStartingDraw(false);
    }
  };

  const handleRequestCloseDrawRoom = () => {
    if (
      !room ||
      room.status !== 'open' ||
      room.creatorUid !== account.uid ||
      isStartingDrawRef.current ||
      isClosingDrawRef.current ||
      isClosingDraw
    ) {
      return;
    }
    setActionError(null);
    setIsConfirmCloseOpen(true);
  };

  const handleConfirmCloseDrawRoom = async () => {
    if (
      !room ||
      room.status !== 'open' ||
      room.creatorUid !== account.uid ||
      isClosingDrawRef.current ||
      isClosingDraw
    ) {
      return;
    }
    isClosingDrawRef.current = true;
    setActionError(null);
    setIsClosingDraw(true);
    try {
      await closeOpenDrawRoom(account, room);
      setIsConfirmCloseOpen(false);
      onBackToDashboard();
    } catch (err) {
      setIsConfirmCloseOpen(false);
      setActionError(translateError(err, t));
    } finally {
      isClosingDrawRef.current = false;
      setIsClosingDraw(false);
    }
  };

  if (isLoadingRoom) {
    return (
      <div className="w-full max-w-3xl mx-auto pt-28 pb-16 px-4">
        <FrostCard className="p-8 text-center space-y-3">
          <Loader2 className="w-6 h-6 animate-spin text-[var(--panel-accent,#0284C7)] mx-auto" aria-hidden="true" />
          <p className="font-display text-2xl font-semibold text-[var(--panel-ink,#0F172A)]">
            {t('draw.loadingRoom')}
          </p>
        </FrostCard>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="w-full max-w-2xl mx-auto pt-28 pb-16 px-4">
        <FrostCard className="p-8 text-center space-y-4">
          <p className="font-display text-2xl font-semibold text-[var(--panel-ink,#0F172A)]">
            {t('draw.roomNotFound')}
          </p>
          {actionError && (
            <div
              role="alert"
              data-testid="draw-room-error"
              className="rounded-xl bg-rose-50 border border-rose-300 px-4 py-3 text-xs font-medium text-rose-900 flex items-start justify-center gap-2 text-left"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{actionError}</span>
            </div>
          )}
          <button
            type="button"
            onClick={onBackToDashboard}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-[var(--panel-cta-bg,#0F172A)] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>{t('draw.backToDashboard')}</span>
          </button>
        </FrostCard>
      </div>
    );
  }

  const isCreator = room.creatorUid === account.uid;
  const participantMap = new Map(activeParticipants.map((p) => [p.uid, p]));
  const minParticipantsRequired = getMinDrawParticipants(room.preventMutualPairs);
  const isParticipantsSynced = missingParticipantUids.length === 0;
  const hasEnoughParticipants = activeParticipants.length >= minParticipantsRequired;
  const canStartDraw =
    isCreator &&
    room.status === 'open' &&
    isParticipantsSynced &&
    hasEnoughParticipants &&
    !isStartingDraw &&
    !isClosingDraw;

  const drawDisabledReason = !isParticipantsSynced
    ? t('draw.syncWaitReason')
    : !hasEnoughParticipants
      ? room.preventMutualPairs
        ? t('draw.min3Reason', { count: activeParticipants.length })
        : t('draw.min2Reason', { count: activeParticipants.length })
      : null;

  return (
    <div className="w-full max-w-4xl mx-auto pt-20 sm:pt-24 pb-14 sm:pb-16 px-3 sm:px-4 space-y-5 sm:space-y-6" data-testid="draw-room-view">
      {/* Top Room Header & Invite Card */}
      <FrostCard className="p-5 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 pb-4 border-b border-[var(--panel-divider,rgba(203,213,225,0.75))]">
          <button
            type="button"
            onClick={onBackToDashboard}
            data-testid="back-to-dashboard-button"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] sm:min-h-0 rounded-xl text-xs font-semibold text-[var(--panel-ink,#0F172A)] bg-[var(--panel-surface-strong,#FFFFFF)] hover:bg-[var(--panel-accent-soft,#E0F2FE)] border border-[var(--panel-input-border,#CBD5E1)] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[var(--panel-accent,#0284C7)]" aria-hidden="true" />
            <span>{t('draw.backToMyDraws')}</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <span
              data-testid="draw-room-status-badge"
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-semibold border ${
                room.status === 'drawn'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-[var(--panel-accent-soft,#E0F2FE)] text-[var(--panel-accent,#0284C7)] border-[var(--panel-accent-border,#7DD3FC)]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {room.status === 'drawn' ? t('draw.statusDrawnBadge') : t('draw.statusOpenBadge')}
              </span>
            </span>

            {room.status === 'open' && myParticipant && (
              <button
                type="button"
                onClick={handleLeaveThisRoom}
                disabled={isStartingDraw || isClosingDraw || isLeavingRoom}
                data-testid="leave-draw-room-button"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                {isLeavingRoom ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-700" aria-hidden="true" />
                ) : (
                  <LogOut className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                )}
                <span>{isCreator ? t('draw.leaveParticipationBtn') : t('draw.leaveRoomBtn')}</span>
              </button>
            )}

            {isCreator && room.status === 'open' && (
              <button
                type="button"
                onClick={handleRequestCloseDrawRoom}
                disabled={isStartingDraw || isClosingDraw || isLeavingRoom}
                data-testid="close-draw-room-button"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-600" aria-hidden="true" />
                <span>{t('draw.closeDrawBtn')}</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-5">
          <div className="space-y-2 min-w-0">
            <p className="text-xs font-semibold text-[var(--panel-ink-muted,#64748B)] break-words [overflow-wrap:anywhere]">
              {t('draw.hostLabel')}{' '}
              <strong className="text-[var(--panel-ink,#0F172A)]">{room.creatorDisplayName}</strong>{' '}
              <span className="font-mono">(@{room.creatorUsername})</span> ·{' '}
              <span>
                {t('draw.hostRoomSub', {
                  name: room.creatorDisplayName,
                  suffix: getTurkishSuffix(room.creatorDisplayName),
                })}
              </span>
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--panel-ink,#0F172A)] whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
              {room.title}
            </h1>
            <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-[var(--panel-ink-secondary,#334155)] break-words [overflow-wrap:anywhere]">
              <span className="inline-flex items-center gap-1.5 break-words [overflow-wrap:anywhere]">
                <Wallet className="w-4 h-4 text-[var(--panel-accent,#0284C7)] shrink-0" aria-hidden="true" />
                <span>
                  {t('draw.budgetLabel')} <strong>{room.budget}</strong>
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 tabular-nums break-words [overflow-wrap:anywhere]">
                <Calendar className="w-4 h-4 text-[var(--panel-accent,#0284C7)] shrink-0" aria-hidden="true" />
                <span>
                  {t('draw.deliveryLabel')} <strong>{room.deliveryDate}</strong>
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Users className="w-4 h-4 text-[var(--panel-accent,#0284C7)] shrink-0" aria-hidden="true" />
                <span>
                  <strong>
                    {t('draw.participantCountCapital', { count: activeParticipants.length })}
                  </strong>
                </span>
              </span>
            </div>
          </div>

          {/* 6-Character Invite Code & Deep-Link Share Box */}
          <div className="rounded-2xl bg-[var(--panel-surface,rgba(255,255,255,0.86))] border border-[var(--panel-accent-border,#7DD3FC)] p-4 flex flex-col sm:flex-row items-center gap-3 shrink-0">
            <div className="text-center sm:text-left">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--panel-ink-muted,#64748B)]">
                {t('draw.roomInviteCodeLabel')}
              </span>
              <span
                data-testid="room-invite-code"
                className="font-mono text-2xl font-bold tracking-widest text-[var(--panel-ink,#0F172A)]"
              >
                {room.inviteCode}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyCode}
                data-testid="copy-invite-code-button"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-[var(--panel-ink,#0F172A)] bg-[var(--panel-surface-strong,#FFFFFF)] hover:bg-[var(--panel-accent-soft,#E0F2FE)] border border-[var(--panel-input-border,#CBD5E1)] transition-colors cursor-pointer"
              >
                {copiedCode ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                    <span>{t('common.copied')}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[var(--panel-accent,#0284C7)]" aria-hidden="true" />
                    <span>{t('draw.copyCodeBtn')}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleCopyInviteLink}
                data-testid="copy-invite-link-button"
                style={{ backgroundColor: 'var(--panel-accent, #0284C7)' }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-white hover:opacity-95 transition-opacity cursor-pointer"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t('draw.linkCopied')}</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t('draw.inviteLinkBtn')}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {actionError && (
          <div
            role="alert"
            data-testid="draw-room-error"
            className="rounded-xl bg-rose-50 border border-rose-300 px-4 py-3 text-xs font-medium text-rose-900 flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{actionError}</span>
          </div>
        )}
      </FrostCard>

      {/* IF DRAWN: Blind Assignment 3D Crystal Sealed Envelope RevealView */}
      {room.status === 'drawn' && (
        <div data-testid="drawn-reveal-section">
          {!isUserParticipant ? (
            <FrostCard
              className="p-6 sm:p-8 text-center space-y-2.5"
              data-testid="creator-not-participating-card"
            >
              <Lock className="w-6 h-6 text-[var(--panel-accent,#0284C7)] mx-auto" aria-hidden="true" />
              <h2 className="font-display text-2xl font-semibold text-[var(--panel-ink,#0F172A)]">
                {t('draw.drawnNonParticipantTitle')}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--panel-ink-muted,#475569)] max-w-lg mx-auto">
                {t('draw.drawnNonParticipantDesc')}
              </p>
            </FrostCard>
          ) : isLoadingAssignment ? (
            <FrostCard className="p-8 text-center space-y-2">
              <Loader2 className="w-5 h-5 animate-spin text-[var(--panel-accent,#0284C7)] mx-auto" aria-hidden="true" />
              <p className="text-sm text-[var(--panel-ink-muted,#475569)]">
                {t('draw.loadingEnvelope')}
              </p>
            </FrostCard>
          ) : assignmentError ? (
            <FrostCard className="p-6 sm:p-8 text-center space-y-4" data-testid="assignment-error-card">
              <AlertCircle className="w-6 h-6 text-rose-600 mx-auto" aria-hidden="true" />
              <h2 className="font-display text-2xl font-semibold text-[var(--panel-ink,#0F172A)]">
                {t('draw.envelopeErrorTitle')}
              </h2>
              <p role="alert" className="text-xs sm:text-sm text-rose-800 max-w-lg mx-auto">
                {assignmentError}
              </p>
              <button
                type="button"
                onClick={() => setAssignmentRetryNonce((n) => n + 1)}
                data-testid="retry-assignment-button"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold text-white bg-[var(--panel-cta-bg,#0F172A)] hover:bg-[var(--panel-cta-hover,#1E293B)] cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t('draw.retryEnvelopeBtn')}</span>
              </button>
            </FrostCard>
          ) : myAssignment &&
            validateAssignmentOwnership(myAssignment, {
              expectedDrawId: room.id,
              expectedViewerUid: account.uid,
            }) ? (
            <Suspense
              fallback={
                <FrostCard className="p-8 text-center">
                  <Loader2 className="w-6 h-6 animate-spin text-[var(--panel-accent,#0284C7)] mx-auto" />
                </FrostCard>
              }
            >
              <RevealView
                assignment={myAssignment}
                scene={scene}
                embedded
                onBackToCreator={onBackToDashboard}
                onTriggerVortex={onTriggerVortex}
                onOpenReceiverTree={(target) => onOpenTree(target)}
              />
            </Suspense>
          ) : (
            <FrostCard className="p-6 sm:p-8 text-center space-y-3" data-testid="assignment-missing-card">
              <AlertCircle className="w-6 h-6 text-amber-600 mx-auto" aria-hidden="true" />
              <h2 className="font-display text-2xl font-semibold text-[var(--panel-ink,#0F172A)]">
                {t('draw.envelopeNotReadyTitle')}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--panel-ink-muted,#475569)] max-w-lg mx-auto">
                {t('draw.envelopeNotReadyDesc')}
              </p>
              <button
                type="button"
                onClick={() => setAssignmentRetryNonce((n) => n + 1)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold text-white bg-[var(--panel-cta-bg,#0F172A)] hover:bg-[var(--panel-cta-hover,#1E293B)] cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t('draw.checkAgainBtn')}</span>
              </button>
            </FrostCard>
          )}
        </div>
      )}

      {/* LIVE PARTICIPANTS LIST (with mandatory "🎄 Ağacına Mektup Bırak" / "🎄 Ağacıma Git" button on EVERY row) */}
      <FrostCard className="p-6 sm:p-8 space-y-5" data-testid="room-participants-card">
        <div className="pb-4 border-b border-[var(--panel-divider,rgba(203,213,225,0.75))] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[var(--panel-ink,#0F172A)] flex items-center gap-2">
              <Users className="w-5 h-5 text-[var(--panel-accent,#0284C7)]" aria-hidden="true" />
              <span>{t('draw.liveParticipantsTitle', { count: activeParticipants.length })}</span>
            </h2>
            <p className="text-xs text-[var(--panel-ink-muted,#475569)]">
              {t('draw.liveParticipantsDesc')}
            </p>
          </div>

          {room.status === 'open' && (
            <span className="text-xs font-semibold text-[var(--panel-accent,#0284C7)] bg-[var(--panel-accent-soft,#E0F2FE)] border border-[var(--panel-accent-border,#BAE6FD)] px-3 py-1 rounded-xl">
              {!isParticipantsSynced
                ? t('draw.syncingParticipants')
                : hasEnoughParticipants
                  ? t('draw.readyForDrawBadge', { min: minParticipantsRequired })
                  : t('draw.needMoreParticipants', {
                      count: minParticipantsRequired - activeParticipants.length,
                    })}
            </span>
          )}
        </div>

        {/* If room is open and current user hasn't joined as participant yet */}
        {room.status === 'open' && !myParticipant && (
          <form
            onSubmit={handleJoinThisRoom}
            data-testid="late-join-room-form"
            className="rounded-2xl bg-[var(--panel-surface-soft,#F0F9FF)] border border-[var(--panel-accent-border,#7DD3FC)] p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3"
          >
            <div className="flex-1 space-y-1">
              <p className="text-xs font-semibold text-[var(--panel-ink,#0F172A)]">
                {t('draw.notInDrawListYet')}
              </p>
              <input
                type="text"
                maxLength={300}
                value={myClueDraft}
                onChange={(e) => setMyClueDraft(e.target.value)}
                placeholder={t('draw.lateJoinCluePlaceholder')}
                className="w-full rounded-xl bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] px-3 py-2 text-xs text-[var(--panel-ink,#0F172A)]"
              />
              <div className="flex items-center justify-end">
                <span
                  data-testid="late-join-clue-char-counter"
                  className="text-[11px] font-mono text-[var(--panel-ink-muted,#64748B)]"
                >
                  {myClueDraft.length} / {FIELD_LIMITS.PARTICIPANT_CLUE_MAX}
                </span>
              </div>
            </div>
            <button
              type="submit"
              disabled={isJoiningRoom}
              data-testid="join-this-room-button"
              style={{ backgroundColor: 'var(--panel-accent, #0284C7)' }}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold text-white cursor-pointer shrink-0"
            >
              <UserPlus className="w-4 h-4" aria-hidden="true" />
              <span>{isJoiningRoom ? t('draw.joining') : t('draw.joinDrawTooBtn')}</span>
            </button>
          </form>
        )}

        {/* If room is open and current user IS a participant: quick clue editor */}
        {room.status === 'open' && myParticipant && (
          <form
            onSubmit={handleSaveMyClue}
            data-testid="update-my-clue-form"
            className="rounded-2xl bg-[var(--panel-surface,rgba(255,255,255,0.82))] border border-[var(--panel-input-border,#CBD5E1)] p-3.5 space-y-1.5"
          >
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <label
                htmlFor="my-clue-editor"
                className="text-xs font-semibold text-[var(--panel-ink-secondary,#334155)] shrink-0"
              >
                {t('draw.myClueLabel')}
              </label>
              <input
                id="my-clue-editor"
                data-testid="my-clue-input"
                type="text"
                maxLength={300}
                value={myClueDraft}
                onChange={(e) => setMyClueDraft(e.target.value)}
                placeholder={t('draw.myCluePlaceholder')}
                className="flex-1 rounded-xl bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] px-3 py-2 text-xs text-[var(--panel-ink,#0F172A)]"
              />
              <button
                type="submit"
                disabled={isSavingClue}
                data-testid="save-my-clue-button"
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-[var(--panel-ink,#0F172A)] bg-[var(--panel-surface-strong,#FFFFFF)] hover:bg-[var(--panel-accent-soft,#E0F2FE)] border border-[var(--panel-input-border,#CBD5E1)] transition-colors cursor-pointer shrink-0"
              >
                {clueSaved ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                    <span>{t('common.saved')}</span>
                  </>
                ) : (
                  <span>{t('draw.updateClueBtn')}</span>
                )}
              </button>
            </div>
            <div className="flex items-center justify-end pr-1">
              <span
                data-testid="my-clue-char-counter"
                className="text-[11px] font-mono text-[var(--panel-ink-muted,#64748B)]"
              >
                {myClueDraft.length} / {FIELD_LIMITS.PARTICIPANT_CLUE_MAX}
              </span>
            </div>
          </form>
        )}

        {/* Participant Rows */}
        <div className="space-y-2.5" data-testid="room-participants-list">
          {activeParticipants.map((p, idx) => {
            const isSelf = p.uid === account.uid;

            return (
              <div
                key={p.uid}
                data-testid={`participant-row-${p.username}`}
                className="rounded-2xl bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-2xs"
              >
                <div className="flex items-start sm:items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-[var(--panel-accent-soft,#E0F2FE)] border border-[var(--panel-accent-border,#BAE6FD)] text-xs font-mono font-bold text-[var(--panel-accent,#0284C7)] flex items-center justify-center shrink-0">
                    {String(idx + 1).padStart(2, '0')}
                  </span>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 break-words [overflow-wrap:anywhere]">
                      <span className="text-sm font-semibold text-[var(--panel-ink,#0F172A)] break-words [overflow-wrap:anywhere]">
                        {p.displayName}
                      </span>
                      <span className="font-mono text-xs text-[var(--panel-accent,#0284C7)] break-words [overflow-wrap:anywhere]">
                        @{p.username}
                      </span>
                      {isSelf && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[var(--panel-accent-soft,#E0F2FE)] text-[var(--panel-accent,#0284C7)]">
                          {t('common.youBadge')}
                        </span>
                      )}
                    </div>
                    {p.clue ? (
                      <p className="mt-0.5 text-xs text-[var(--panel-ink-muted,#475569)] whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                        <strong className="font-semibold text-[var(--panel-ink-secondary,#334155)]">
                          {t('draw.cluePrefix')}
                        </strong>{' '}
                        {p.clue}
                      </p>
                    ) : (
                      <p className="mt-0.5 text-[11px] text-[var(--panel-ink-muted,#64748B)] italic">
                        {t('draw.noClueAdded')}
                      </p>
                    )}
                  </div>
                </div>

                {/* Mandatory Personal Christmas Tree Integration Button */}
                <button
                  type="button"
                  data-testid={`participant-tree-button-${p.username}`}
                  onClick={() =>
                    onOpenTree({
                      uid: p.uid,
                      username: p.username,
                      displayName: p.displayName,
                    })
                  }
                  className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl text-xs font-semibold transition-all cursor-pointer shrink-0 ${
                    isSelf
                      ? 'bg-[var(--panel-surface-soft,#F0F9FF)] hover:bg-[var(--panel-accent-soft,#E0F2FE)] text-[var(--panel-ink,#0F172A)] border border-[var(--panel-accent-border,#7DD3FC)]'
                      : 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-xs'
                  }`}
                >
                  <TreePine className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {isSelf
                      ? t('draw.goToMyTreeShort')
                      : t('draw.leaveLetterOnUserTree', {
                          name: p.displayName,
                          suffix: getTurkishSuffix(p.displayName),
                        })}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </FrostCard>

      {/* CREATOR LOBBY CONTROLS: Exclusions & Blind Draw Trigger (visible ONLY when room.status === 'open' & isCreator) */}
      {room.status === 'open' && isCreator && (
        <FrostCard className="p-6 sm:p-8 space-y-6" data-testid="creator-lobby-controls">
          <div className="pb-4 border-b border-[var(--panel-divider,rgba(203,213,225,0.75))] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[var(--panel-ink,#0F172A)]">
                {t('draw.creatorControlsTitle')}
              </h2>
              <p className="text-xs text-[var(--panel-ink-muted,#475569)]">
                {t('draw.creatorControlsDesc', { min: minParticipantsRequired })}
              </p>
            </div>
          </div>

          {/* Mutual Pairs Toggle */}
          <div className="rounded-2xl bg-[var(--panel-surface,rgba(255,255,255,0.82))] border border-[var(--panel-input-border,#CBD5E1)] p-4 flex items-center justify-between gap-3">
            <div className="space-y-0.5">
              <span className="text-xs sm:text-sm font-semibold text-[var(--panel-ink,#0F172A)]">
                {t('draw.preventMutualTitle')}
              </span>
              <p className="text-[11px] text-[var(--panel-ink-muted,#64748B)]">
                {t('draw.preventMutualDesc')}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={room.preventMutualPairs}
              aria-label={t('draw.preventMutualTitle')}
              data-testid="room-mutual-pairs-toggle"
              onClick={handleToggleMutualPairs}
              disabled={isStartingDraw}
              style={{
                backgroundColor: room.preventMutualPairs
                  ? 'var(--panel-accent, #0284C7)'
                  : '#CBD5E1',
              }}
              className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 disabled:opacity-50"
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition duration-200 ${
                  room.preventMutualPairs ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Exclusion Rules Form */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--panel-ink-secondary,#334155)]">
              {t('draw.exclusionsTitle', { count: activeExclusions.length })}
            </h3>

            {staleExclusionsCount > 0 && (
              <p className="text-[11px] text-[var(--panel-ink-muted,#64748B)]">
                {t('draw.staleExclusionsNote', { count: staleExclusionsCount })}
              </p>
            )}

            {activeParticipants.length >= 2 && (
              <form
                onSubmit={handleAddExclusion}
                data-testid="add-exclusion-form"
                className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
              >
                <select
                  aria-label={t('draw.selectFirstPersonAria')}
                  data-testid="exclusion-from-select"
                  value={fromUid}
                  onChange={(e) => setFromUid(e.target.value)}
                  disabled={isStartingDraw}
                  className="sm:col-span-4 rounded-xl bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] px-3 py-2.5 text-xs sm:text-sm text-[var(--panel-ink,#0F172A)]"
                >
                  <option value="">{t('draw.selectFirstPersonPlaceholder')}</option>
                  {activeParticipants.map((p) => (
                    <option key={p.uid} value={p.uid}>
                      {p.displayName} (@{p.username})
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => setBidirectional((prev) => !prev)}
                  data-testid="exclusion-direction-toggle"
                  disabled={isStartingDraw}
                  className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-2.5 py-2.5 rounded-xl text-xs font-semibold text-[var(--panel-ink,#0F172A)] bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] cursor-pointer disabled:opacity-50"
                  title={
                    bidirectional
                      ? t('draw.bidirectionalTitle')
                      : t('draw.unidirectionalTitle')
                  }
                >
                  {bidirectional ? (
                    <>
                      <ArrowLeftRight className="w-3.5 h-3.5 text-[var(--panel-accent,#0284C7)]" aria-hidden="true" />
                      <span>{t('draw.bidirectionalBtn')}</span>
                    </>
                  ) : (
                    <>
                      <ArrowRight className="w-3.5 h-3.5 text-[var(--panel-accent,#0284C7)]" aria-hidden="true" />
                      <span>{t('draw.unidirectionalBtn')}</span>
                    </>
                  )}
                </button>

                <select
                  aria-label={t('draw.selectSecondPersonAria')}
                  data-testid="exclusion-to-select"
                  value={toUid}
                  onChange={(e) => setToUid(e.target.value)}
                  disabled={isStartingDraw}
                  className="sm:col-span-4 rounded-xl bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] px-3 py-2.5 text-xs sm:text-sm text-[var(--panel-ink,#0F172A)]"
                >
                  <option value="">{t('draw.selectSecondPersonPlaceholder')}</option>
                  {activeParticipants.map((p) => (
                    <option key={p.uid} value={p.uid}>
                      {p.displayName} (@{p.username})
                    </option>
                  ))}
                </select>

                <button
                  type="submit"
                  data-testid="add-exclusion-button"
                  disabled={isStartingDraw}
                  className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2.5 rounded-xl text-xs font-semibold text-white bg-[var(--panel-cta-bg,#0F172A)] hover:bg-[var(--panel-cta-hover,#1E293B)] cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t('draw.addRuleBtn')}</span>
                </button>
              </form>
            )}

            {activeExclusions.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1" data-testid="room-exclusion-chips">
                {activeExclusions.map((rule) => {
                  const fromP = participantMap.get(rule.fromUid);
                  const toP = participantMap.get(rule.toUid);
                  const fromLabel = fromP ? `${fromP.displayName} (@${fromP.username})` : rule.fromUid;
                  const toLabel = toP ? `${toP.displayName} (@${toP.username})` : rule.toUid;

                  return (
                    <span
                      key={rule.raw}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] text-[var(--panel-ink,#0F172A)]"
                    >
                      <span>{fromLabel}</span>
                      <span className="font-mono text-[var(--panel-accent,#0284C7)] font-bold">
                        {rule.bidirectional ? '↔' : '→'}
                      </span>
                      <span>{toLabel}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveExclusion(rule.raw)}
                        disabled={isStartingDraw}
                        aria-label={t('draw.removeExclusionAria', {
                          from: fromLabel,
                          to: toLabel,
                        })}
                        className="text-slate-400 hover:text-rose-600 cursor-pointer disabled:opacity-40"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {/* Blind Draw Launch Section */}
          <div className="pt-4 border-t border-[var(--panel-divider,rgba(203,213,225,0.75))] space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-start gap-2.5 text-xs text-[var(--panel-ink-muted,#475569)] max-w-lg">
                <ShieldCheck className="w-4 h-4 text-[var(--panel-accent,#0284C7)] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  <strong>{t('draw.blindDrawGuaranteeTitle')}</strong>{' '}
                  {t('draw.blindDrawGuaranteeDesc')}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={handleRequestCloseDrawRoom}
                  disabled={isStartingDraw || isClosingDraw}
                  data-testid="creator-close-draw-room-button"
                  className="inline-flex items-center justify-center gap-2 px-4 py-3.5 min-h-[48px] rounded-xl text-xs sm:text-sm font-semibold text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4 text-rose-600" aria-hidden="true" />
                  <span>{t('draw.closeDrawBtn')}</span>
                </button>

                <button
                  type="button"
                  onClick={handleRequestStartBlindDraw}
                  disabled={!canStartDraw}
                  data-testid="start-blind-draw-button"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[48px] rounded-xl text-sm font-semibold text-white bg-[var(--panel-cta-bg,#0F172A)] hover:bg-[var(--panel-cta-hover,#1E293B)] disabled:opacity-50 disabled:cursor-not-allowed shadow-md transition-all cursor-pointer shrink-0"
                >
                  {isStartingDraw ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>{t('draw.calculatingBlindDraw')}</span>
                    </>
                  ) : (
                    <>
                      <Gift className="w-4 h-4 text-[var(--panel-cta-icon,#7DD3FC)]" aria-hidden="true" />
                      <span>{t('draw.startDrawBtn', { count: activeParticipants.length })}</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {drawDisabledReason && (
              <p
                data-testid="draw-disabled-reason"
                className="text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5 flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
                <span>{drawDisabledReason}</span>
              </p>
            )}
          </div>
        </FrostCard>
      )}

      {/* In-App Confirmation Modal for Starting Blind Draw (never window.confirm) */}
      <Modal
        isOpen={isConfirmDrawOpen && room.status === 'open' && isCreator}
        onClose={() => setIsConfirmDrawOpen(false)}
        closeDisabled={isStartingDraw}
        ariaLabelledBy="confirm-blind-draw-title"
        testId="confirm-blind-draw-modal"
        maxWidthClass="max-w-md"
      >
        <FrostCard className="w-full p-6 sm:p-7 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h2
                  id="confirm-blind-draw-title"
                  className="font-display text-2xl font-semibold text-[var(--panel-ink,#0F172A)]"
                >
                  {t('draw.confirmStartTitle')}
                </h2>
                <p className="text-xs text-[var(--panel-ink-muted,#475569)]">
                  {t('draw.confirmStartDesc')}
                </p>
              </div>
              <button
                type="button"
                disabled={isStartingDraw}
                onClick={() => setIsConfirmDrawOpen(false)}
                aria-label={t('draw.closeConfirmAria')}
                className="p-1.5 rounded-lg text-[var(--panel-ink-muted,#64748B)] hover:bg-[var(--panel-surface-soft,#F0F9FF)] cursor-pointer disabled:opacity-40"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="rounded-xl bg-[var(--panel-surface-soft,#F0F9FF)] border border-[var(--panel-accent-border,#BAE6FD)] p-4 space-y-2 text-xs text-[var(--panel-ink-secondary,#334155)]">
              <div className="flex items-center justify-between gap-2">
                <span>{t('draw.activeParticipantsLabel')}</span>
                <strong className="text-[var(--panel-ink,#0F172A)]">
                  {t('dashboard.personCount', { count: activeParticipants.length })}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>{t('draw.mutualBanLabel')}</span>
                <strong className="text-[var(--panel-ink,#0F172A)]">
                  {room.preventMutualPairs ? t('draw.mutualBanOn') : t('draw.mutualBanOff')}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>{t('draw.activeExclusionsLabel')}</span>
                <strong className="text-[var(--panel-ink,#0F172A)]">
                  {t('draw.ruleCount', { count: activeExclusions.length })}
                </strong>
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
              <button
                type="button"
                disabled={isStartingDraw}
                onClick={() => setIsConfirmDrawOpen(false)}
                data-testid="cancel-blind-draw-button"
                className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl text-xs font-semibold text-[var(--panel-ink,#0F172A)] bg-[var(--panel-surface-strong,#FFFFFF)] hover:bg-[var(--panel-surface-soft,#F0F9FF)] border border-[var(--panel-input-border,#CBD5E1)] cursor-pointer disabled:opacity-50"
              >
                {t('common.giveUp')}
              </button>
              <button
                type="button"
                disabled={isStartingDraw || !canStartDraw}
                onClick={handleConfirmStartBlindDraw}
                data-testid="confirm-blind-draw-button"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold text-white bg-[var(--panel-cta-bg,#0F172A)] hover:bg-[var(--panel-cta-hover,#1E293B)] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {isStartingDraw ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>{t('draw.lockingMatches')}</span>
                  </>
                ) : (
                  <>
                    <Gift className="w-4 h-4 text-[var(--panel-cta-icon,#7DD3FC)]" aria-hidden="true" />
                    <span>{t('draw.confirmStartYes')}</span>
                  </>
                )}
              </button>
            </div>
        </FrostCard>
      </Modal>

      {/* In-App Confirmation Modal for Closing/Canceling an Unstarted Draw Room */}
      <Modal
        isOpen={isConfirmCloseOpen && room.status === 'open' && isCreator}
        onClose={() => setIsConfirmCloseOpen(false)}
        closeDisabled={isClosingDraw}
        ariaLabelledBy="confirm-close-draw-title"
        testId="confirm-close-draw-modal"
        maxWidthClass="max-w-md"
      >
        <FrostCard className="w-full p-6 sm:p-7 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h2
                  id="confirm-close-draw-title"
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
                disabled={isClosingDraw}
                onClick={() => setIsConfirmCloseOpen(false)}
                aria-label={t('dashboard.closeModalAria')}
                className="p-1.5 rounded-lg text-[var(--panel-ink-muted,#64748B)] hover:bg-[var(--panel-surface-soft,#F0F9FF)] cursor-pointer disabled:opacity-40"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="rounded-xl bg-rose-50/90 border border-rose-200 p-4 space-y-2 text-xs text-rose-950">
              <div className="flex items-center justify-between gap-2">
                <span>{t('dashboard.confirmRoomLabel')}</span>
                <strong className="truncate max-w-[220px]">{room.title}</strong>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>{t('dashboard.confirmCodeLabel')}</span>
                <strong className="font-mono">#{room.inviteCode}</strong>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>{t('dashboard.confirmParticipantsLabel')}</span>
                <strong>{t('dashboard.personCount', { count: activeParticipants.length })}</strong>
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
              <button
                type="button"
                disabled={isClosingDraw}
                onClick={() => setIsConfirmCloseOpen(false)}
                data-testid="cancel-close-draw-button"
                className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl text-xs font-semibold text-[var(--panel-ink,#0F172A)] bg-[var(--panel-surface-strong,#FFFFFF)] hover:bg-[var(--panel-surface-soft,#F0F9FF)] border border-[var(--panel-input-border,#CBD5E1)] cursor-pointer disabled:opacity-50"
              >
                {t('common.giveUp')}
              </button>
              <button
                type="button"
                disabled={isClosingDraw}
                onClick={handleConfirmCloseDrawRoom}
                data-testid="confirm-close-draw-button"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {isClosingDraw ? (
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
      </Modal>
    </div>
  );
}
