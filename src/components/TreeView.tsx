import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudSnow,
  Copy,
  Edit3,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  Send,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  TreePine,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { FrostCard } from './FrostCard';
import {
  LETTER_ORNAMENT_CATALOG,
  LetterOrnamentSvg,
  TreeHangingOrnament,
} from './LetterOrnaments';
import { TreeCountdownBanner, TreeCountdownInline } from './TreeCountdownBanner';
import type { SnowDensity } from './SnowCanvas';
import { DEFAULT_VOLUME, winterAudio } from '../lib/audioEngine';
import {
  DEFAULT_TREE_SETTINGS,
  deleteLetterFromTreeBatch,
  fetchMySentLetterOnTree,
  fetchTreeByUsernameOrUid,
  getReadLetterIds,
  hangLetterOnTreeBatch,
  hasSenderLeftLetterOnTree,
  isValidTreeSnowDensity,
  markLetterAsRead,
  subscribeToTreeOrnaments,
  subscribeToUnlockedLetterSecrets,
  updateLetterOnTreeBatch,
  updateTreeGreeting,
  updateTreeSettings,
  type TreeLetterSecretRecord,
  type TreeOrnamentRecord,
  type TreeRecord,
  type TreeSnowDensity,
  type UserAccount,
} from '../lib/drawService';
import { DEFAULT_TREE_GREETING, FIELD_LIMITS } from '../lib/firebase';
import {
  formatEditDeadlineDate,
  formatUnlockDate,
  getActiveLanguage,
  getLocaleForLanguage,
  translateError,
} from '../lib/i18n';
import { containsUnsafePayload, sanitizePlainText } from '../lib/sanitize';
import {
  LETTER_EDIT_DEADLINE_MS,
  TREE_SLOTS_PER_PAGE,
  TREE_UNLOCK_EPOCH_MS,
  computeDeterministicOrnamentLayout,
  paginateTreeOrnaments,
  useLetterEditWindow,
  useTreeUnlockStatus,
  type LetterOrnamentStyle,
} from '../lib/treeLock';
import { getTurkishSuffix, resolveShareableOrigin } from '../lib/utils';
import { Modal } from './Modal';

interface TreeViewProps {
  account: UserAccount;
  target: {
    uid?: string;
    username: string;
    displayName?: string;
  };
  snowDensity?: SnowDensity;
  onChangeSnowDensity?: (nextDensity: SnowDensity) => void;
  onBackToDraws: () => void;
}

const SNOW_DENSITY_IDS: readonly TreeSnowDensity[] = ['off', 'normal', 'intense'];

const TREE_CANDLES = [
  { x: 185, y: 112, delay: '0.1s', dur: '1.9s' },
  { x: 255, y: 114, delay: '0.8s', dur: '2.3s' },
  { x: 148, y: 186, delay: '0.4s', dur: '2.1s' },
  { x: 220, y: 176, delay: '1.2s', dur: '1.8s' },
  { x: 292, y: 188, delay: '0.6s', dur: '2.4s' },
  { x: 118, y: 266, delay: '1.5s', dur: '2.0s' },
  { x: 192, y: 256, delay: '0.3s', dur: '2.5s' },
  { x: 252, y: 258, delay: '0.9s', dur: '1.85s' },
  { x: 322, y: 268, delay: '1.1s', dur: '2.25s' },
  { x: 96, y: 350, delay: '0.2s', dur: '2.15s' },
  { x: 170, y: 344, delay: '1.4s', dur: '1.95s' },
  { x: 274, y: 344, delay: '0.7s', dur: '2.35s' },
  { x: 344, y: 350, delay: '1.0s', dur: '2.05s' },
] as const;

const TREE_PINECONES = [
  { x: 172, y: 135, rot: -10, scale: 0.85 },
  { x: 268, y: 136, rot: 12, scale: 0.85 },
  { x: 136, y: 202, rot: -14, scale: 0.92 },
  { x: 220, y: 205, rot: 4, scale: 0.9 },
  { x: 304, y: 202, rot: 14, scale: 0.92 },
  { x: 112, y: 275, rot: -12, scale: 0.98 },
  { x: 278, y: 276, rot: 10, scale: 0.98 },
  { x: 88, y: 348, rot: -15, scale: 1.04 },
  { x: 220, y: 352, rot: -4, scale: 1.02 },
  { x: 352, y: 348, rot: 15, scale: 1.04 },
  { x: 138, y: 420, rot: -8, scale: 1.08 },
  { x: 302, y: 420, rot: 11, scale: 1.08 },
] as const;

const TREE_HOLLY_CLUSTERS = [
  { x: 220, y: 133 },
  { x: 178, y: 199 },
  { x: 262, y: 199 },
  { x: 158, y: 272 },
  { x: 220, y: 271 },
  { x: 326, y: 274 },
  { x: 134, y: 345 },
  { x: 306, y: 345 },
  { x: 82, y: 416 },
  { x: 186, y: 418 },
  { x: 254, y: 418 },
  { x: 358, y: 416 },
] as const;

export function TreeView({
  account,
  target,
  snowDensity = 'normal',
  onChangeSnowDensity,
  onBackToDraws,
}: TreeViewProps) {
  const { t, i18n } = useTranslation();
  const activeLang = getActiveLanguage();
  const formattedUnlockDate = useMemo(
    () => formatUnlockDate(TREE_UNLOCK_EPOCH_MS, activeLang),
    [activeLang, i18n.language],
  );
  const formattedEditDeadline = useMemo(
    () => formatEditDeadlineDate(LETTER_EDIT_DEADLINE_MS, activeLang),
    [activeLang, i18n.language],
  );

  const [tree, setTree] = useState<TreeRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [treeNotFound, setTreeNotFound] = useState(false);
  const [treeLoadError, setTreeLoadError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Greeting inline edit state (owner only)
  const [isEditingGreeting, setIsEditingGreeting] = useState(false);
  const [greetingDraft, setGreetingDraft] = useState('');
  const [isSavingGreeting, setIsSavingGreeting] = useState(false);
  const [greetingError, setGreetingError] = useState<string | null>(null);

  // Persistent Tree Atmosphere Settings state (owner only)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingSnowDensity, setSettingSnowDensity] = useState<TreeSnowDensity>(
    isValidTreeSnowDensity(snowDensity) ? snowDensity : DEFAULT_TREE_SETTINGS.snowDensity,
  );
  const [settingMusicVolume, setSettingMusicVolume] = useState<number>(() =>
    winterAudio.getSnapshot().volume,
  );
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [settingsSavedNotice, setSettingsSavedNotice] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  // Real-time ornaments (strictly { id, style, createdAtMs })
  const [ornaments, setOrnaments] = useState<TreeOrnamentRecord[]>([]);
  const [branchPage, setBranchPage] = useState(0);
  const [newlyAddedLetterId, setNewlyAddedLetterId] = useState<string | null>(null);

  // Time-lock unlock status (zero-interval: transitions once at 31 Dec 2026 17:00 UTC)
  const isClockUnlocked = useTreeUnlockStatus();
  const [serverLockMessage, setServerLockMessage] = useState<string | null>(null);
  const isUnlocked = isClockUnlocked && !serverLockMessage;

  // Sender edit/delete deadline window (1 hour before unlock: 31 Dec 2026 16:00 UTC / 19:00 TSİ)
  const editWindow = useLetterEditWindow();
  const isLetterEditable = editWindow.isEditable;

  // Unlocked secret letters (queried ONLY when isClockUnlocked && isOwnTree)
  const [letterSecretsById, setLetterSecretsById] = useState<
    Record<string, TreeLetterSecretRecord>
  >({});
  const [readLetterIds, setReadLetterIds] = useState<Set<string>>(() => new Set());

  // Visitor "Bu Ağaca Mektup As" modal state
  const [isComposeOpen, setIsComposeOpen] = useState(false);
  const [selectedStyle, setSelectedStyle] = useState<LetterOrnamentStyle>('wax-envelope');
  const [letterMessage, setLetterMessage] = useState('');
  const [isSubmittingLetter, setIsSubmittingLetter] = useState(false);
  const [composeError, setComposeError] = useState<string | null>(null);

  // Visitor's own previously sent letter on this tree + edit/delete modal states
  const [mySentLetter, setMySentLetter] = useState<TreeLetterSecretRecord | null>(null);
  const [isEditLetterOpen, setIsEditLetterOpen] = useState(false);
  const [editSelectedStyle, setEditSelectedStyle] = useState<LetterOrnamentStyle>('wax-envelope');
  const [editLetterMessage, setEditLetterMessage] = useState('');
  const [isUpdatingLetter, setIsUpdatingLetter] = useState(false);
  const [editLetterError, setEditLetterError] = useState<string | null>(null);

  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [isDeletingLetter, setIsDeletingLetter] = useState(false);
  const [deleteLetterError, setDeleteLetterError] = useState<string | null>(null);

  // Clicked ornament modal state (Locked modal before 31 Dec 20:00, or Unlocked 3D Letter Reader after)
  const [activeLetterId, setActiveLetterId] = useState<string | null>(null);

  const isOwnTree =
    (Boolean(target.uid) && target.uid === account.uid) ||
    target.username.toLowerCase() === account.username.toLowerCase();

  // Stable refs keep Firestore effects from re-subscribing or re-reading on language/callback updates
  const accountRef = useRef(account);
  accountRef.current = account;
  const tRef = useRef(t);
  tRef.current = t;
  const onChangeSnowDensityRef = useRef(onChangeSnowDensity);
  onChangeSnowDensityRef.current = onChangeSnowDensity;
  const formattedUnlockDateRef = useRef(formattedUnlockDate);
  formattedUnlockDateRef.current = formattedUnlockDate;
  const targetDisplayNameRef = useRef(target.displayName);
  targetDisplayNameRef.current = target.displayName;

  useEffect(() => {
    let active = true;
    setTree(null);
    setOrnaments([]);
    setIsLoading(true);
    setTreeNotFound(false);
    setTreeLoadError(null);
    const currentAccount = accountRef.current;
    fetchTreeByUsernameOrUid(currentAccount, {
      uid: target.uid,
      username: target.username,
    })
      .then((found) => {
        if (!active) return;
        if (found) {
          setTree(found);
          setGreetingDraft(found.greeting);
          const resolvedSnow: TreeSnowDensity = isValidTreeSnowDensity(found.snowDensity)
            ? found.snowDensity
            : DEFAULT_TREE_SETTINGS.snowDensity;
          const resolvedVolume =
            typeof found.musicVolume === 'number' && Number.isFinite(found.musicVolume)
              ? found.musicVolume
              : DEFAULT_VOLUME;
          setSettingSnowDensity(resolvedSnow);
          setSettingMusicVolume(resolvedVolume);
          if (isValidTreeSnowDensity(found.snowDensity)) {
            onChangeSnowDensityRef.current?.(found.snowDensity);
          }
          if (typeof found.musicVolume === 'number' && Number.isFinite(found.musicVolume)) {
            winterAudio.setVolume(found.musicVolume);
          }
        } else if (isOwnTree) {
          const ownTree: TreeRecord = {
            ownerId: currentAccount.uid,
            ownerUsername: currentAccount.username,
            ownerDisplayName: currentAccount.displayName,
            greeting: DEFAULT_TREE_GREETING,
            snowDensity: DEFAULT_TREE_SETTINGS.snowDensity,
            musicVolume: DEFAULT_TREE_SETTINGS.musicVolume,
          };
          setTree(ownTree);
          setGreetingDraft(ownTree.greeting);
        } else {
          setTree(null);
          setTreeNotFound(true);
        }
      })
      .catch((err) => {
        if (!active) return;
        setTree(null);
        setTreeLoadError(translateError(err, tRef.current));
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [account.uid, isOwnTree, target.uid, target.username]);

  const ownerUid = tree?.ownerId || '';
  const ownerUsername = tree?.ownerUsername || target.username;
  const ownerDisplayName =
    tree?.ownerDisplayName || target.displayName || `@${ownerUsername}`;
  const greeting = tree?.greeting || DEFAULT_TREE_GREETING;
  const displayGreeting =
    greeting === DEFAULT_TREE_GREETING ? t('tree.defaultGreeting') : greeting;

  // Load read letter IDs from localStorage only for the tree owner
  useEffect(() => {
    if (!ownerUid || !isOwnTree) {
      setReadLetterIds(new Set());
      return;
    }
    setReadLetterIds(getReadLetterIds(ownerUid));
  }, [ownerUid, isOwnTree]);

  // 1. Subscribe ONLY to trees/{ownerUid}/ornaments (safe before and after lock)
  useEffect(() => {
    if (!ownerUid) return;
    return subscribeToTreeOrnaments(
      accountRef.current,
      ownerUid,
      (list) => {
        setOrnaments(list);
      },
      (err) => {
        setTreeLoadError(translateError(err, tRef.current));
      },
    );
  }, [account.uid, ownerUid]);

  // 2. Subscribe to trees/{ownerUid}/letterSecrets ONLY when isClockUnlocked === true && isOwnTree === true
  useEffect(() => {
    if (!ownerUid || !isOwnTree || !isClockUnlocked) {
      setLetterSecretsById({});
      setServerLockMessage(null);
      return;
    }
    return subscribeToUnlockedLetterSecrets(
      accountRef.current,
      ownerUid,
      isClockUnlocked,
      (secretsMap) => {
        setServerLockMessage(null);
        setLetterSecretsById(secretsMap);
      },
      () => {
        setServerLockMessage(
          tRef.current('tree.lockedModalDefaultNotice', {
            unlockDate: formattedUnlockDateRef.current,
          }),
        );
        setLetterSecretsById({});
      },
    );
  }, [account.uid, ownerUid, isOwnTree, isClockUnlocked]);

  const paginated = useMemo(
    () => paginateTreeOrnaments(ornaments, branchPage, TREE_SLOTS_PER_PAGE),
    [ornaments, branchPage],
  );

  const deterministicLayout = useMemo(
    () => computeDeterministicOrnamentLayout(paginated.pageItems),
    [paginated.pageItems],
  );

  const shareableTreeLink = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const origin = resolveShareableOrigin(window.location.origin);
    return `${origin}${window.location.pathname}?tree=${encodeURIComponent(ownerUsername)}`;
  }, [ownerUsername]);

  const whatsAppShareHref = useMemo(() => {
    const text = t('tree.whatsappShareText', {
      unlockDate: formattedUnlockDate,
      url: shareableTreeLink,
    });
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }, [shareableTreeLink, t, formattedUnlockDate]);

  const handleCopyTreeLink = async () => {
    if (!shareableTreeLink) return;
    try {
      await navigator.clipboard.writeText(shareableTreeLink);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleSaveGreeting = async (e: FormEvent) => {
    e.preventDefault();
    if (!ownerUid || !isOwnTree) return;
    setGreetingError(null);
    if (containsUnsafePayload(greetingDraft)) {
      setGreetingError(t('errors.UNSAFE_TEXT'));
      return;
    }
    const rawGreeting = sanitizePlainText(greetingDraft, Number.POSITIVE_INFINITY, true);
    if (!rawGreeting) {
      setGreetingError(t('errors.TREE_GREETING_EMPTY'));
      return;
    }
    if (rawGreeting.length > FIELD_LIMITS.TREE_GREETING_MAX) {
      setGreetingError(
        t('errors.TREE_GREETING_TOO_LONG', { max: FIELD_LIMITS.TREE_GREETING_MAX }),
      );
      return;
    }
    const cleanedGreeting = sanitizePlainText(rawGreeting, FIELD_LIMITS.TREE_GREETING_MAX, true);
    setIsSavingGreeting(true);
    try {
      const updated = await updateTreeGreeting(account, ownerUid, cleanedGreeting);
      setTree((prev) => (prev ? { ...prev, greeting: updated } : prev));
      setGreetingDraft(updated);
      setIsEditingGreeting(false);
    } catch (err) {
      setGreetingError(translateError(err, t));
    } finally {
      setIsSavingGreeting(false);
    }
  };

  const handleSelectSnowSetting = (nextDensity: TreeSnowDensity) => {
    setSettingSnowDensity(nextDensity);
    setSettingsSavedNotice(false);
    setSettingsError(null);
    onChangeSnowDensity?.(nextDensity);
  };

  const handleChangeVolumeSetting = (nextVolumePercent: number) => {
    const clampedRatio = Math.min(1, Math.max(0, nextVolumePercent / 100));
    setSettingMusicVolume(clampedRatio);
    setSettingsSavedNotice(false);
    setSettingsError(null);
    winterAudio.setVolume(clampedRatio);
  };

  const handleSaveTreeSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!ownerUid || !isOwnTree || isSavingSettings) return;
    setSettingsError(null);
    setSettingsSavedNotice(false);
    setIsSavingSettings(true);
    try {
      const saved = await updateTreeSettings(account, ownerUid, {
        snowDensity: settingSnowDensity,
        musicVolume: settingMusicVolume,
      });
      setTree((prev) =>
        prev
          ? {
              ...prev,
              snowDensity: saved.snowDensity,
              musicVolume: saved.musicVolume,
            }
          : prev,
      );
      onChangeSnowDensity?.(saved.snowDensity);
      winterAudio.setVolume(saved.musicVolume);
      setSettingsSavedNotice(true);
      window.setTimeout(() => setSettingsSavedNotice(false), 3200);
    } catch (err) {
      setSettingsError(translateError(err, t));
    } finally {
      setIsSavingSettings(false);
    }
  };

  const hasAlreadySentLetter = useMemo(() => {
    if (isOwnTree || !ownerUid || !account.uid) return false;
    return hasSenderLeftLetterOnTree(ownerUid, account.uid, ornaments);
  }, [isOwnTree, ownerUid, account.uid, ornaments]);

  // Fetch the visitor's own sent letter on this tree so they can preview it
  useEffect(() => {
    if (isOwnTree || !ownerUid || !account.uid || !hasAlreadySentLetter) {
      if (!hasAlreadySentLetter) {
        setMySentLetter(null);
      }
      return;
    }
    let active = true;
    fetchMySentLetterOnTree(accountRef.current, ownerUid)
      .then((found) => {
        if (!active) return;
        if (found) {
          setMySentLetter(found);
        }
      })
      .catch(() => {
        // Ignore passive fetch error; user can retry when opening edit modal
      });
    return () => {
      active = false;
    };
  }, [account.uid, isOwnTree, ownerUid, hasAlreadySentLetter]);

  const handleHangLetterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isOwnTree) {
      setComposeError(t('errors.CANNOT_LETTER_OWN_TREE'));
      return;
    }
    if (hasAlreadySentLetter) {
      setComposeError(t('errors.ALREADY_SENT_LETTER'));
      return;
    }
    if (containsUnsafePayload(letterMessage)) {
      setComposeError(t('errors.UNSAFE_TEXT'));
      return;
    }
    const rawMessage = sanitizePlainText(letterMessage, Number.POSITIVE_INFINITY, true);
    if (rawMessage.length < FIELD_LIMITS.TREE_LETTER_MIN) {
      setComposeError(t('errors.LETTER_MESSAGE_EMPTY'));
      return;
    }
    if (rawMessage.length > FIELD_LIMITS.TREE_LETTER_MAX) {
      setComposeError(
        t('errors.LETTER_MESSAGE_TOO_LONG', { max: FIELD_LIMITS.TREE_LETTER_MAX }),
      );
      return;
    }
    const cleanedMessage = sanitizePlainText(rawMessage, FIELD_LIMITS.TREE_LETTER_MAX, true);
    setComposeError(null);
    setIsSubmittingLetter(true);
    try {
      const created = await hangLetterOnTreeBatch(account, {
        ownerUid,
        style: selectedStyle,
        message: cleanedMessage,
      });

      setMySentLetter({
        id: account.uid,
        senderId: account.uid,
        senderDisplayName: account.displayName,
        senderUsername: account.username,
        message: cleanedMessage,
        style: selectedStyle,
        createdAtMs: created.createdAtMs,
      });

      // Jump to the branch page containing the new ornament
      const nextTotal = ornaments.length + 1;
      const targetPage = Math.max(0, Math.ceil(nextTotal / TREE_SLOTS_PER_PAGE) - 1);
      setBranchPage(targetPage);
      setNewlyAddedLetterId(created.id);
      window.setTimeout(() => {
        setNewlyAddedLetterId((curr) => (curr === created.id ? null : curr));
      }, 4500);

      // Play crystal chime
      winterAudio.playEnvelopeReveal();

      setLetterMessage('');
      setIsComposeOpen(false);
    } catch (err) {
      setComposeError(translateError(err, t));
    } finally {
      setIsSubmittingLetter(false);
    }
  };

  // Automatically close edit/delete modals if LETTER_EDIT_DEADLINE_MS passes while the page is open
  useEffect(() => {
    if (!isLetterEditable) {
      setIsEditLetterOpen(false);
      setIsDeleteConfirmOpen(false);
    }
  }, [isLetterEditable]);

  // Close topmost open TreeView modal/panel with Escape when no write is in flight
  useEffect(() => {
    if (!isSettingsOpen) return;
    const hasPortalModalOpen =
      isDeleteConfirmOpen || isEditLetterOpen || isComposeOpen || activeLetterId !== null;
    if (hasPortalModalOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSavingSettings) {
        setIsSettingsOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isDeleteConfirmOpen,
    isEditLetterOpen,
    isComposeOpen,
    activeLetterId,
    isSettingsOpen,
    isSavingSettings,
  ]);

  const myOwnOrnament = useMemo(
    () => (isOwnTree ? null : ornaments.find((o) => o.id === account.uid) ?? null),
    [isOwnTree, ornaments, account.uid],
  );

  const handleOpenEditLetterModal = async () => {
    if (isOwnTree || !ownerUid || !hasAlreadySentLetter || !isLetterEditable) return;
    setEditLetterError(null);
    let currentRecord = mySentLetter;
    if (!currentRecord) {
      try {
        currentRecord = await fetchMySentLetterOnTree(account, ownerUid);
        if (currentRecord) {
          setMySentLetter(currentRecord);
        }
      } catch (err) {
        setEditLetterError(translateError(err, t));
      }
    }
    const currentStyle =
      currentRecord?.style ?? myOwnOrnament?.style ?? ('wax-envelope' as LetterOrnamentStyle);
    setEditSelectedStyle(currentStyle);
    setEditLetterMessage(currentRecord?.message ?? '');
    setIsEditLetterOpen(true);
  };

  const handleUpdateLetterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isOwnTree || !ownerUid) return;
    if (!isLetterEditable || Date.now() >= LETTER_EDIT_DEADLINE_MS) {
      setEditLetterError(t('errors.LETTER_EDIT_LOCKED'));
      return;
    }
    if (containsUnsafePayload(editLetterMessage)) {
      setEditLetterError(t('errors.UNSAFE_TEXT'));
      return;
    }
    const rawMessage = sanitizePlainText(editLetterMessage, Number.POSITIVE_INFINITY, true);
    if (rawMessage.length < FIELD_LIMITS.TREE_LETTER_MIN) {
      setEditLetterError(t('errors.LETTER_MESSAGE_EMPTY'));
      return;
    }
    if (rawMessage.length > FIELD_LIMITS.TREE_LETTER_MAX) {
      setEditLetterError(
        t('errors.LETTER_MESSAGE_TOO_LONG', { max: FIELD_LIMITS.TREE_LETTER_MAX }),
      );
      return;
    }
    const cleanedMessage = sanitizePlainText(rawMessage, FIELD_LIMITS.TREE_LETTER_MAX, true);
    const previousStyle = mySentLetter?.style ?? myOwnOrnament?.style;

    setEditLetterError(null);
    setIsUpdatingLetter(true);
    try {
      const updated = await updateLetterOnTreeBatch(account, ownerUid, {
        message: cleanedMessage,
        style: editSelectedStyle,
        previousStyle,
      });
      setMySentLetter(updated);
      if (previousStyle !== editSelectedStyle) {
        setOrnaments((prev) =>
          prev.map((o) => (o.id === account.uid ? { ...o, style: editSelectedStyle } : o)),
        );
      }
      setIsEditLetterOpen(false);
    } catch (err) {
      setEditLetterError(translateError(err, t));
    } finally {
      setIsUpdatingLetter(false);
    }
  };

  const handleOpenDeleteLetterModal = () => {
    if (isOwnTree || !ownerUid || !hasAlreadySentLetter || !isLetterEditable) return;
    setDeleteLetterError(null);
    setIsDeleteConfirmOpen(true);
  };

  const handleConfirmDeleteLetter = async () => {
    if (isOwnTree || !ownerUid) return;
    if (!isLetterEditable || Date.now() >= LETTER_EDIT_DEADLINE_MS) {
      setDeleteLetterError(t('errors.LETTER_EDIT_LOCKED'));
      return;
    }
    setDeleteLetterError(null);
    setIsDeletingLetter(true);
    try {
      await deleteLetterFromTreeBatch(account, ownerUid);
      setMySentLetter(null);
      setOrnaments((prev) => prev.filter((o) => o.id !== account.uid));
      setActiveLetterId(null);
      setIsDeleteConfirmOpen(false);
    } catch (err) {
      setDeleteLetterError(translateError(err, t));
    } finally {
      setIsDeletingLetter(false);
    }
  };

  const handleOrnamentClick = (letterId: string) => {
    setActiveLetterId(letterId);
    if (isUnlocked && isOwnTree && ownerUid) {
      winterAudio.playEnvelopeReveal();
      const updatedSet = markLetterAsRead(ownerUid, letterId);
      setReadLetterIds(new Set(updatedSet));
    }
  };

  const handleReadAllSequentially = () => {
    if (!isUnlocked || !isOwnTree || ornaments.length === 0) return;
    const firstUnread = ornaments.find((o) => !readLetterIds.has(o.id)) ?? ornaments[0];
    handleOrnamentClick(firstUnread.id);
  };

  const activeOrnamentIndex = useMemo(
    () => (activeLetterId ? ornaments.findIndex((o) => o.id === activeLetterId) : -1),
    [activeLetterId, ornaments],
  );
  const activeOrnament = activeOrnamentIndex >= 0 ? ornaments[activeOrnamentIndex] : null;
  const activeSecret = activeLetterId ? letterSecretsById[activeLetterId] ?? null : null;

  const handleNavigateActiveLetter = (delta: number) => {
    if (ornaments.length === 0 || activeOrnamentIndex < 0) return;
    const nextIdx = (activeOrnamentIndex + delta + ornaments.length) % ornaments.length;
    const nextOrnament = ornaments[nextIdx];
    if (nextOrnament) {
      handleOrnamentClick(nextOrnament.id);
    }
  };

  const activeOrnamentTitle = activeOrnament
    ? t(`tree.ornaments.${activeOrnament.style}.title`)
    : '';

  const localeCode = getLocaleForLanguage(activeLang);

  if (!isLoading && (treeNotFound || (!tree && treeLoadError))) {
    return (
      <div className="w-full max-w-2xl mx-auto pt-28 pb-16 px-4" data-testid="tree-not-found-view">
        <FrostCard className="p-6 sm:p-8 text-center space-y-4">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600">
            <AlertCircle className="w-6 h-6" aria-hidden="true" />
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--panel-ink,#0F172A)] break-words">
            {treeNotFound ? t('errors.TREE_NOT_FOUND') : t('errors.ERROR_BOUNDARY_TITLE')}
          </h1>
          {treeLoadError && (
            <div
              role="alert"
              data-testid="tree-load-error"
              className="rounded-xl bg-rose-50 border border-rose-300 px-4 py-3 text-xs font-medium text-rose-900 flex items-start justify-center gap-2 text-left"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{treeLoadError}</span>
            </div>
          )}
          <div className="pt-1">
            <button
              type="button"
              onClick={onBackToDraws}
              data-testid="tree-not-found-back-button"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold text-white bg-[var(--panel-cta-bg,#0F172A)] hover:bg-[var(--panel-cta-hover,#1E293B)] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t('tree.backToDrawsBtn')}</span>
            </button>
          </div>
        </FrostCard>
      </div>
    );
  }

  return (
    <div className="w-full max-w-4xl mx-auto pt-20 sm:pt-24 pb-14 sm:pb-16 px-3 sm:px-4" data-testid="tree-view">
      <FrostCard className="p-4 sm:p-8 space-y-5 sm:space-y-6">
        {/* Top Action & Navigation Row */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 pb-4 border-b border-[var(--panel-divider,rgba(203,213,225,0.75))]">
          <button
            type="button"
            onClick={onBackToDraws}
            data-testid="tree-back-to-draws-button"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] sm:min-h-0 rounded-xl text-xs font-semibold text-[var(--panel-ink,#0F172A)] bg-[var(--panel-surface-strong,#FFFFFF)] hover:bg-[var(--panel-accent-soft,#E0F2FE)] border border-[var(--panel-input-border,#CBD5E1)] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[var(--panel-accent,#0284C7)]" aria-hidden="true" />
            <span>{t('tree.backToDrawsBtn')}</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {/* Total Hanging Letters Badge */}
            <div
              data-testid="tree-letter-count-badge"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50/90 border border-amber-300/80 text-xs font-semibold text-amber-950 shadow-xs"
            >
              <span>{t('tree.lettersHungCount', { count: ornaments.length })}</span>
            </div>

            {isOwnTree ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setSettingsError(null);
                    setIsSettingsOpen((prev) => !prev);
                  }}
                  aria-expanded={isSettingsOpen}
                  data-testid="toggle-tree-settings-button"
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                    isSettingsOpen
                      ? 'bg-[var(--panel-cta-bg,#0F172A)] text-white border-[var(--panel-cta-bg,#0F172A)]'
                      : 'text-[var(--panel-ink,#0F172A)] bg-[var(--panel-surface-strong,#FFFFFF)] hover:bg-[var(--panel-accent-soft,#E0F2FE)] border-[var(--panel-input-border,#CBD5E1)]'
                  }`}
                >
                  <SlidersHorizontal
                    className={`w-3.5 h-3.5 ${
                      isSettingsOpen ? 'text-sky-300' : 'text-[var(--panel-accent,#0284C7)]'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{t('tree.treeSettingsBtn')}</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyTreeLink}
                  data-testid="copy-tree-link-button"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-[var(--panel-ink,#0F172A)] bg-[var(--panel-accent-soft,#E0F2FE)] hover:opacity-90 border border-[var(--panel-accent-border,#7DD3FC)] transition-colors cursor-pointer"
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                      <span>{t('tree.treeLinkCopied')}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[var(--panel-accent,#0284C7)]" aria-hidden="true" />
                      <span>{t('tree.copyTreeLinkBtn')}</span>
                    </>
                  )}
                </button>

                <a
                  href={whatsAppShareHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="whatsapp-share-tree-button"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 shadow-xs transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t('tree.whatsappShareBtn')}</span>
                </a>
              </>
            ) : hasAlreadySentLetter ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveLetterId(account.uid)}
                  data-testid="already-sent-letter-badge"
                  title={t('tree.alreadySentTitle')}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 shadow-2xs transition-colors cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  <span>{t('tree.alreadySentBadge')}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setComposeError(null);
                  setSelectedStyle('wax-envelope');
                  setLetterMessage('');
                  setIsComposeOpen(true);
                }}
                data-testid="open-hang-letter-modal-button"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-500 shadow-sm transition-all cursor-pointer"
              >
                <Mail className="w-4 h-4" aria-hidden="true" />
                <span>
                  {t('tree.hangLetterCta', {
                    name: ownerDisplayName,
                    suffix: getTurkishSuffix(ownerDisplayName),
                  })}
                </span>
              </button>
            )}
          </div>
        </div>

        {treeLoadError && (
          <div
            role="alert"
            data-testid="tree-load-error"
            className="rounded-2xl bg-rose-50 border border-rose-300 px-4 py-3 text-xs font-medium text-rose-900 flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
            <span>{treeLoadError}</span>
          </div>
        )}

        {serverLockMessage && (
          <div
            role="status"
            data-testid="tree-server-lock-notice"
            className="rounded-2xl bg-amber-50 border border-amber-300 px-4 py-3 text-xs font-semibold text-amber-950 flex items-center gap-2"
          >
            <Lock className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
            <span>{serverLockMessage}</span>
          </div>
        )}

        {isLoading ? (
          <div className="py-14 text-center space-y-3">
            <Loader2 className="w-6 h-6 animate-spin text-[var(--panel-accent,#0284C7)] mx-auto" aria-hidden="true" />
            <p className="font-display text-2xl font-semibold text-[var(--panel-ink,#0F172A)]">
              {t('tree.loadingTree')}
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Owner Heading, @username & Editable Welcome Greeting */}
            <div className="text-center space-y-2.5">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--panel-accent-soft,#E0F2FE)] border border-[var(--panel-accent-border,#BAE6FD)] text-xs font-mono font-semibold text-[var(--panel-accent,#0284C7)] break-words [overflow-wrap:anywhere]">
                <TreePine className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span data-testid="tree-owner-username">@{ownerUsername}</span>
              </div>

              <h1
                data-testid="tree-owner-heading"
                className="font-display text-3xl sm:text-4xl font-semibold text-[var(--panel-ink,#0F172A)] break-words [overflow-wrap:anywhere]"
              >
                {t('tree.ownerTreeHeading', {
                  name: ownerDisplayName,
                  suffix: getTurkishSuffix(ownerDisplayName),
                })}
              </h1>

              {isOwnTree && isEditingGreeting ? (
                <form
                  onSubmit={handleSaveGreeting}
                  className="max-w-lg mx-auto pt-1 space-y-1.5"
                >
                  <div className="flex flex-col sm:flex-row items-center gap-2">
                    <input
                      type="text"
                      value={greetingDraft}
                      onChange={(e) => setGreetingDraft(e.target.value)}
                      maxLength={200}
                      data-testid="tree-greeting-input"
                      className="w-full px-3.5 py-2 rounded-xl text-sm bg-white border border-[var(--panel-input-border,#CBD5E1)] text-[var(--panel-ink,#0F172A)] focus:outline-none focus:ring-2 focus:ring-[var(--panel-accent,#0284C7)]"
                      placeholder={t('tree.greetingInputPlaceholder')}
                    />
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="submit"
                        disabled={isSavingGreeting}
                        data-testid="save-tree-greeting-button"
                        className="px-3.5 py-2 rounded-xl text-xs font-semibold text-white bg-[var(--panel-primary-btn-bg,#0F172A)] hover:opacity-90 cursor-pointer"
                      >
                        {isSavingGreeting ? t('common.saving') : t('common.save')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsEditingGreeting(false);
                          setGreetingDraft(greeting);
                        }}
                        className="px-3 py-2 rounded-xl text-xs font-semibold text-[var(--panel-ink-muted,#475569)] bg-slate-100 hover:bg-slate-200 cursor-pointer"
                      >
                        {t('common.cancel')}
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-end pr-1">
                    <span
                      data-testid="tree-greeting-char-counter"
                      className="text-[11px] font-mono text-[var(--panel-ink-muted,#64748B)]"
                    >
                      {greetingDraft.length} / {FIELD_LIMITS.TREE_GREETING_MAX}
                    </span>
                  </div>
                </form>
              ) : (
                <div className="flex flex-wrap items-center justify-center gap-2 max-w-xl mx-auto">
                  <p
                    data-testid="tree-greeting-text"
                    className="font-display italic text-lg sm:text-xl text-[var(--panel-ink-secondary,#334155)] whitespace-pre-wrap break-words [overflow-wrap:anywhere]"
                  >
                    “{displayGreeting}”
                  </p>
                  {isOwnTree && (
                    <button
                      type="button"
                      onClick={() => {
                        setGreetingDraft(greeting);
                        setIsEditingGreeting(true);
                      }}
                      data-testid="edit-tree-greeting-button"
                      title={t('tree.editGreetingTitle')}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-[var(--panel-accent,#0284C7)] hover:bg-[var(--panel-accent-soft,#E0F2FE)] transition-colors cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t('common.edit')}</span>
                    </button>
                  )}
                </div>
              )}

              {greetingError && (
                <p
                  role="alert"
                  data-testid="tree-greeting-error"
                  className="text-xs text-rose-600 font-medium"
                >
                  {greetingError}
                </p>
              )}
            </div>

            {/* Persistent Tree Atmosphere Settings Panel (Snow Density & Music Box Volume) */}
            {isOwnTree && isSettingsOpen && (
              <form
                onSubmit={handleSaveTreeSettings}
                data-testid="tree-settings-panel"
                className="rounded-2xl bg-[var(--panel-surface,rgba(255,255,255,0.9))] border border-[var(--panel-accent-border,#7DD3FC)] p-5 space-y-5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--panel-divider,rgba(203,213,225,0.75))]">
                  <div className="space-y-1">
                    <h2 className="font-display text-xl sm:text-2xl font-semibold text-[var(--panel-ink,#0F172A)] flex items-center gap-2">
                      <SlidersHorizontal
                        className="w-5 h-5 text-[var(--panel-accent,#0284C7)]"
                        aria-hidden="true"
                      />
                      <span>{t('tree.settingsTitle')}</span>
                    </h2>
                    <p className="text-xs text-[var(--panel-ink-muted,#475569)]">
                      {t('tree.settingsDesc')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsSettingsOpen(false)}
                    data-testid="close-tree-settings-button"
                    aria-label={t('tree.closeSettingsAria')}
                    className="p-1.5 rounded-lg text-[var(--panel-ink-muted,#64748B)] hover:bg-[var(--panel-surface-soft,#F0F9FF)] cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {/* 1. Background Snow Density */}
                  <div className="space-y-2.5">
                    <label className="text-xs font-semibold uppercase tracking-wider text-[var(--panel-ink-secondary,#334155)] flex items-center gap-1.5">
                      <CloudSnow
                        className="w-4 h-4 text-[var(--panel-accent,#0284C7)]"
                        aria-hidden="true"
                      />
                      <span>{t('tree.bgSnowDensityLabel')}</span>
                    </label>
                    <div
                      role="group"
                      aria-label={t('tree.bgSnowDensityAria')}
                      className="grid grid-cols-3 gap-2"
                    >
                      {SNOW_DENSITY_IDS.map((optId) => {
                        const isSelected = settingSnowDensity === optId;
                        return (
                          <button
                            key={optId}
                            type="button"
                            aria-pressed={isSelected}
                            data-testid={`tree-setting-snow-${optId}`}
                            onClick={() => handleSelectSnowSetting(optId)}
                            className={`flex flex-col items-center text-center p-3 rounded-xl border text-xs transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-[var(--panel-accent-soft,#E0F2FE)] border-[var(--panel-accent,#0284C7)] text-[var(--panel-ink,#0F172A)] ring-2 ring-[var(--panel-accent,#0284C7)]/25 font-semibold'
                                : 'bg-[var(--panel-surface-strong,#FFFFFF)] border-[var(--panel-input-border,#CBD5E1)] text-[var(--panel-ink-secondary,#334155)] hover:bg-[var(--panel-surface-soft,#F0F9FF)]'
                            }`}
                          >
                            <span>{t(`tree.snowOptions.${optId}.label`)}</span>
                            <span className="mt-0.5 text-[10px] font-normal text-[var(--panel-ink-muted,#64748B)] line-clamp-2">
                              {t(`tree.snowOptions.${optId}.description`)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 2. Music Box Volume Level */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="tree-setting-volume-slider"
                        className="text-xs font-semibold uppercase tracking-wider text-[var(--panel-ink-secondary,#334155)] flex items-center gap-1.5"
                      >
                        {settingMusicVolume <= 0.001 ? (
                          <VolumeX
                            className="w-4 h-4 text-[var(--panel-ink-muted,#64748B)]"
                            aria-hidden="true"
                          />
                        ) : (
                          <Volume2
                            className="w-4 h-4 text-[var(--panel-accent,#0284C7)]"
                            aria-hidden="true"
                          />
                        )}
                        <span>{t('tree.musicVolumeLabel')}</span>
                      </label>
                      <span
                        data-testid="tree-setting-volume-value"
                        className="font-mono text-xs font-bold text-[var(--panel-accent,#0284C7)] bg-[var(--panel-accent-soft,#E0F2FE)] px-2.5 py-0.5 rounded-lg border border-[var(--panel-accent-border,#BAE6FD)]"
                      >
                        %{Math.round(settingMusicVolume * 100)}
                      </span>
                    </div>

                    <div className="rounded-xl bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] p-3.5 space-y-2.5">
                      <input
                        id="tree-setting-volume-slider"
                        data-testid="tree-setting-volume-slider"
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={Math.round(settingMusicVolume * 100)}
                        onChange={(e) => handleChangeVolumeSetting(Number(e.target.value))}
                        className="w-full accent-[var(--panel-accent,#0284C7)] cursor-pointer"
                      />
                      <div className="flex items-center justify-between text-[11px] text-[var(--panel-ink-muted,#64748B)]">
                        <button
                          type="button"
                          onClick={() => handleChangeVolumeSetting(0)}
                          data-testid="tree-setting-volume-mute"
                          className="hover:text-[var(--panel-ink,#0F172A)] font-medium cursor-pointer"
                        >
                          {t('tree.volumeMutePreset')}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleChangeVolumeSetting(35)}
                          data-testid="tree-setting-volume-default"
                          className="hover:text-[var(--panel-ink,#0F172A)] font-medium cursor-pointer"
                        >
                          {t('tree.volumeDefaultPreset')}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleChangeVolumeSetting(100)}
                          data-testid="tree-setting-volume-max"
                          className="hover:text-[var(--panel-ink,#0F172A)] font-medium cursor-pointer"
                        >
                          {t('tree.volumeMaxPreset')}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {settingsError && (
                  <div
                    role="alert"
                    data-testid="tree-settings-error"
                    className="rounded-xl bg-rose-50 border border-rose-300 px-3.5 py-2.5 text-xs font-medium text-rose-900 flex items-center gap-2"
                  >
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
                    <span>{settingsError}</span>
                  </div>
                )}

                {settingsSavedNotice && (
                  <div
                    role="status"
                    data-testid="tree-settings-saved-banner"
                    className="rounded-xl bg-emerald-50 border border-emerald-300 px-3.5 py-2.5 text-xs font-semibold text-emerald-900 flex items-center gap-2"
                  >
                    <Check className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                    <span>{t('tree.settingsSavedBanner')}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-[var(--panel-divider,rgba(203,213,225,0.6))]">
                  <button
                    type="button"
                    onClick={() => setIsSettingsOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-[var(--panel-ink-secondary,#334155)] bg-slate-100 hover:bg-slate-200 cursor-pointer"
                  >
                    {t('common.close')}
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingSettings}
                    data-testid="save-tree-settings-button"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold text-white bg-[var(--panel-cta-bg,#0F172A)] hover:bg-[var(--panel-cta-hover,#1E293B)] disabled:opacity-60 shadow-xs transition-all cursor-pointer"
                  >
                    {isSavingSettings ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        <span>{t('common.saving')}</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
                        <span>{t('tree.saveSettingsBtn')}</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}

            {/* Isolated Live New Year Time-Lock Countdown Strip */}
            <TreeCountdownBanner
              isUnlocked={isUnlocked}
              isOwnTree={isOwnTree}
              ownerDisplayName={ownerDisplayName}
              formattedUnlockDate={formattedUnlockDate}
              ornamentCount={ornaments.length}
              onReadAllSequentially={handleReadAllSequentially}
            />

            {/* Sender's Own Sent Letter Card (For Visitors who left a letter on this tree) */}
            {!isOwnTree && hasAlreadySentLetter && (
              <div
                data-testid="my-sent-letter-card"
                className="rounded-2xl bg-amber-50/85 border border-amber-200/90 p-4 sm:p-5 space-y-3 shadow-xs"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-white border border-amber-200 flex items-center justify-center shrink-0 shadow-2xs">
                      <LetterOrnamentSvg
                        style={
                          mySentLetter?.style ??
                          myOwnOrnament?.style ??
                          ('wax-envelope' as LetterOrnamentStyle)
                        }
                        className="w-9 h-9"
                      />
                    </div>
                    <div>
                      <h3 className="text-sm sm:text-base font-semibold text-slate-900">
                        {t('tree.mySentLetterCardTitle')}
                      </h3>
                      {isLetterEditable ? (
                        <p
                          data-testid="my-sent-letter-deadline-notice"
                          className="text-xs text-amber-900/90 flex items-center gap-1.5 mt-0.5"
                        >
                          <Clock className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
                          <span>
                            {t('tree.editableUntilNotice', {
                              deadlineDate: formattedEditDeadline,
                            })}
                          </span>
                        </p>
                      ) : (
                        <p
                          data-testid="letter-edit-deadline-passed-notice"
                          className="text-xs font-medium text-slate-600 flex items-center gap-1.5 mt-0.5"
                        >
                          <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                          <span>{t('tree.editDeadlinePassedNotice')}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {isLetterEditable && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleOpenEditLetterModal()}
                        data-testid="edit-my-letter-button"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-800 bg-white hover:bg-sky-50 border border-slate-300 shadow-2xs transition-colors cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-sky-600" aria-hidden="true" />
                        <span>{t('tree.editLetterBtn')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleOpenDeleteLetterModal}
                        data-testid="delete-my-letter-button"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-rose-700 bg-white hover:bg-rose-50 border border-rose-200 shadow-2xs transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-rose-600" aria-hidden="true" />
                        <span>{t('tree.deleteLetterBtn')}</span>
                      </button>
                    </div>
                  )}
                </div>

                {mySentLetter && (
                  <div className="rounded-xl bg-white/90 border border-amber-200/80 p-3.5 space-y-1">
                    <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-amber-900">
                      {t('tree.mySentLetterPreviewLabel')}
                    </div>
                    <p
                      data-testid="my-sent-letter-card-message"
                      className="text-xs sm:text-sm text-slate-800 whitespace-pre-wrap break-words [overflow-wrap:anywhere]"
                    >
                      {mySentLetter.message}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Interactive Hand-Illustrated Nordic Pine Christmas Tree Stage */}
            <div className="relative mx-auto max-w-2xl rounded-3xl bg-gradient-to-b from-sky-950/90 via-slate-900/92 to-slate-950/95 border border-sky-200/40 p-4 sm:p-6 shadow-xl overflow-hidden">
              {/* Soft winter night starlight backdrop */}
              <div
                aria-hidden="true"
                className="absolute inset-0 pointer-events-none opacity-45"
                style={{
                  backgroundImage:
                    'radial-gradient(circle at 50% 14%, rgba(253, 224, 71, 0.28), transparent 46%), radial-gradient(circle at 20% 30%, rgba(186, 230, 253, 0.18), transparent 40%), radial-gradient(circle at 80% 35%, rgba(186, 230, 253, 0.18), transparent 40%)',
                }}
              />

              {/* Tree Container with Deterministic In-Tree Branch Slots & Aspect Ratio Lock */}
              <div
                data-testid="interactive-pine-tree-stage"
                className="relative mx-auto w-full max-w-[460px] aspect-[440/500] [container-type:inline-size] select-none"
              >
                <svg
                  viewBox="0 0 440 500"
                  className="block w-full h-full drop-shadow-[0_14px_28px_rgba(2,6,23,0.65)]"
                  aria-label={t('tree.ownerTreeHeading', {
                    name: ownerDisplayName,
                    suffix: getTurkishSuffix(ownerDisplayName),
                  })}
                >
                  <defs>
                    <radialGradient id="starHaloGrad" cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
                      <stop offset="28%" stopColor="#FEF08A" stopOpacity="0.88" />
                      <stop offset="62%" stopColor="#F59E0B" stopOpacity="0.34" />
                      <stop offset="100%" stopColor="#D97706" stopOpacity="0" />
                    </radialGradient>

                    {/* Realistic Warm Blackbody Candlelight Gradients */}
                    <radialGradient id="candleAmbientGlow" cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor="#FDE047" stopOpacity="0.52" />
                      <stop offset="35%" stopColor="#FB923C" stopOpacity="0.28" />
                      <stop offset="70%" stopColor="#EA580C" stopOpacity="0.1" />
                      <stop offset="100%" stopColor="#EA580C" stopOpacity="0" />
                    </radialGradient>
                    <radialGradient id="candleInnerAura" cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
                      <stop offset="35%" stopColor="#FEF08A" stopOpacity="0.78" />
                      <stop offset="72%" stopColor="#F59E0B" stopOpacity="0.32" />
                      <stop offset="100%" stopColor="#D97706" stopOpacity="0" />
                    </radialGradient>
                    <radialGradient id="candleBranchReflection" cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor="#FDE047" stopOpacity="0.58" />
                      <stop offset="55%" stopColor="#F59E0B" stopOpacity="0.24" />
                      <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
                    </radialGradient>
                    <linearGradient id="candleFlameOuter" x1="0%" y1="100%" x2="0%" y2="0%">
                      <stop offset="0%" stopColor="#EA580C" />
                      <stop offset="45%" stopColor="#F59E0B" />
                      <stop offset="100%" stopColor="#FDE047" />
                    </linearGradient>
                    <linearGradient id="candleFlameInner" x1="0%" y1="100%" x2="0%" y2="0%">
                      <stop offset="0%" stopColor="#FACC15" />
                      <stop offset="55%" stopColor="#FEF08A" />
                      <stop offset="100%" stopColor="#FFFFFF" />
                    </linearGradient>
                    <linearGradient id="beeswaxBody" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#FEF3C7" />
                      <stop offset="45%" stopColor="#FFFBEB" />
                      <stop offset="100%" stopColor="#FDE68A" />
                    </linearGradient>

                    {/* Deep Nordic Pine Foliage Gradients */}
                    <linearGradient id="pineTier1" x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="#22C55E" />
                      <stop offset="35%" stopColor="#15803D" />
                      <stop offset="100%" stopColor="#166534" />
                    </linearGradient>
                    <linearGradient id="pineTier2" x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="#16A34A" />
                      <stop offset="45%" stopColor="#166534" />
                      <stop offset="100%" stopColor="#14532D" />
                    </linearGradient>
                    <linearGradient id="pineTier3" x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="#15803D" />
                      <stop offset="55%" stopColor="#14532D" />
                      <stop offset="100%" stopColor="#052E16" />
                    </linearGradient>
                    <linearGradient id="pineShadowGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="#052E16" />
                      <stop offset="100%" stopColor="#022C22" />
                    </linearGradient>
                    <linearGradient id="snowCapGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="#FFFFFF" />
                      <stop offset="70%" stopColor="#F0F9FF" />
                      <stop offset="100%" stopColor="#BAE6FD" />
                    </linearGradient>
                    <linearGradient id="trunkBarkGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#451A03" />
                      <stop offset="38%" stopColor="#78350F" />
                      <stop offset="70%" stopColor="#92400E" />
                      <stop offset="100%" stopColor="#451A03" />
                    </linearGradient>
                  </defs>

                  {/* Soft Twinkling Background Winter Stars */}
                  <g opacity="0.65" fill="#E0F2FE">
                    <circle cx="54" cy="64" r="1.4" />
                    <circle cx="96" cy="36" r="1.1" />
                    <circle cx="142" cy="58" r="1.6" fill="#FEF08A" />
                    <circle cx="302" cy="52" r="1.5" fill="#FEF08A" />
                    <circle cx="352" cy="38" r="1.2" />
                    <circle cx="388" cy="70" r="1.5" />
                    <circle cx="48" cy="148" r="1.2" />
                    <circle cx="394" cy="156" r="1.3" />
                    <circle cx="38" cy="242" r="1.1" />
                    <circle cx="404" cy="236" r="1.2" />
                  </g>

                  {/* Layered Snow Mound & Warm Candlelight Ground Reflection */}
                  <ellipse cx="220" cy="466" rx="188" ry="25" fill="#BAE6FD" opacity="0.55" />
                  <ellipse cx="220" cy="467" rx="172" ry="21" fill="#E0F2FE" opacity="0.94" />
                  <ellipse cx="220" cy="470" rx="146" ry="14" fill="#FFFFFF" />
                  <ellipse cx="220" cy="465" rx="115" ry="10" fill="url(#candleBranchReflection)" opacity="0.55" />

                  {/* Carved Pine Trunk with Root Flares & Bark Grain */}
                  <path
                    d="M196 402 H244 L256 463 C262 468, 240 472, 220 471 C200 472, 178 468, 184 463 Z"
                    fill="url(#trunkBarkGrad)"
                    stroke="#270E02"
                    strokeWidth="2.2"
                  />
                  <path
                    d="M206 410 C205 428, 203 446, 198 463 M218 408 V466 M231 411 C232 429, 235 446, 240 463"
                    stroke="#9A3412"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    fill="none"
                    opacity="0.85"
                  />
                  {/* Snow Pile at Trunk Base & Little Nordic Holiday Gift Parcels */}
                  <path
                    d="M178 463 Q200 455, 220 461 Q240 455, 262 463 Q240 470, 220 469 Q200 470, 178 463 Z"
                    fill="#FFFFFF"
                    stroke="#BAE6FD"
                    strokeWidth="1.2"
                  />
                  {/* Left Little Gift Parcel Under Tree */}
                  <g transform="translate(152, 444) rotate(-5)">
                    <rect x="0" y="0" width="26" height="20" rx="2.5" fill="#991B1B" stroke="#450A0A" strokeWidth="1.2" />
                    <path d="M13 0 V20 M0 10 H26" stroke="#FDE047" strokeWidth="2.4" />
                    <path d="M13 0 C9 -5, 6 -2, 11 0 C16 -2, 17 -5, 13 0 Z" fill="#FDE047" />
                    <path d="M1 1 Q13 -2, 25 1" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" fill="none" />
                  </g>
                  {/* Right Little Gift Parcel Under Tree */}
                  <g transform="translate(264, 446) rotate(6)">
                    <rect x="0" y="0" width="24" height="18" rx="2.5" fill="#0369A1" stroke="#082F49" strokeWidth="1.2" />
                    <path d="M12 0 V18 M0 9 H24" stroke="#E0F2FE" strokeWidth="2.2" />
                    <path d="M1 1 Q12 -2, 23 1" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" fill="none" />
                  </g>

                  {/* TIER 5 (Wide Bottom Boughs) */}
                  <path
                    d="M220 284 L44 420 Q80 434, 116 418 Q150 436, 184 420 Q220 438, 256 420 Q290 436, 324 418 Q360 434, 396 420 Z"
                    fill="url(#pineShadowGrad)"
                  />
                  <path
                    d="M220 276 L50 414 Q84 429, 118 411 Q152 429, 186 412 Q220 430, 254 412 Q288 429, 322 411 Q356 429, 390 414 Z"
                    fill="url(#pineTier3)"
                    stroke="#052E16"
                    strokeWidth="2.2"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M150 356 L104 396 M168 364 L142 398 M204 366 L192 404 M236 366 L248 404 M272 364 L298 398 M290 356 L336 396"
                    stroke="#052E16"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    opacity="0.55"
                  />
                  <path
                    d="M126 376 L92 404 M164 382 L148 406 M220 374 V408 M276 382 L292 406 M314 376 L348 404"
                    stroke="#22C55E"
                    strokeWidth="1.3"
                    strokeLinecap="round"
                    opacity="0.38"
                  />
                  <path
                    d="M52 413 Q84 401, 116 413 Q148 403, 184 413 M256 413 Q292 403, 324 413 Q356 401, 388 413"
                    stroke="url(#snowCapGrad)"
                    strokeWidth="6.2"
                    strokeLinecap="round"
                    fill="none"
                  />
                  <path
                    d="M78 412 V420 M112 414 V423 M158 412 V419 M282 412 V419 M328 414 V423 M362 412 V420"
                    stroke="#E0F2FE"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    opacity="0.85"
                  />

                  {/* TIER 4 (Lower-Mid Boughs) */}
                  <path
                    d="M220 218 L66 348 Q102 362, 138 346 Q178 362, 220 347 Q262 362, 302 346 Q338 362, 374 348 Z"
                    fill="url(#pineShadowGrad)"
                  />
                  <path
                    d="M220 210 L72 342 Q108 357, 144 339 Q182 356, 220 340 Q258 356, 296 339 Q332 357, 368 342 Z"
                    fill="url(#pineTier2)"
                    stroke="#052E16"
                    strokeWidth="2.1"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M164 286 L120 324 M192 292 L168 328 M220 290 V330 M248 292 L272 328 M276 286 L320 324"
                    stroke="#052E16"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    opacity="0.5"
                  />
                  <path
                    d="M142 304 L108 332 M186 308 L170 332 M254 308 L270 332 M298 304 L332 332"
                    stroke="#4ADE80"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                    opacity="0.35"
                  />
                  <path
                    d="M74 341 Q108 330, 144 341 Q178 333, 212 341 M228 341 Q262 333, 296 341 Q332 330, 366 341"
                    stroke="url(#snowCapGrad)"
                    strokeWidth="5.6"
                    strokeLinecap="round"
                    fill="none"
                  />
                  <path
                    d="M98 340 V348 M138 341 V349 M302 341 V349 M342 340 V348"
                    stroke="#E0F2FE"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    opacity="0.85"
                  />

                  {/* TIER 3 (Heart Middle Boughs) */}
                  <path
                    d="M220 156 L92 274 Q128 288, 162 272 Q191 286, 220 272 Q249 286, 278 272 Q312 288, 348 274 Z"
                    fill="url(#pineShadowGrad)"
                  />
                  <path
                    d="M220 148 L96 268 Q132 283, 168 266 Q194 280, 220 266 Q246 280, 272 266 Q308 283, 344 268 Z"
                    fill="url(#pineTier2)"
                    stroke="#14532D"
                    strokeWidth="2.1"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M178 214 L138 250 M202 218 L184 252 M220 214 V254 M238 218 L256 252 M262 214 L302 250"
                    stroke="#052E16"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                    opacity="0.48"
                  />
                  <path
                    d="M158 232 L126 258 M200 234 L188 256 M240 234 L252 256 M282 232 L314 258"
                    stroke="#4ADE80"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                    opacity="0.36"
                  />
                  <path
                    d="M98 267 Q134 256, 168 267 Q194 259, 218 267 M222 267 Q246 259, 272 267 Q306 256, 342 267"
                    stroke="url(#snowCapGrad)"
                    strokeWidth="5.2"
                    strokeLinecap="round"
                    fill="none"
                  />
                  <path
                    d="M122 266 V274 M164 267 V274 M276 267 V274 M318 266 V274"
                    stroke="#E0F2FE"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    opacity="0.85"
                  />

                  {/* TIER 2 (Upper-Mid Boughs) */}
                  <path
                    d="M220 102 L118 202 Q152 214, 186 200 Q220 212, 254 200 Q288 214, 322 202 Z"
                    fill="url(#pineShadowGrad)"
                  />
                  <path
                    d="M220 96 L122 196 Q156 209, 188 194 Q220 207, 252 194 Q284 209, 318 196 Z"
                    fill="url(#pineTier1)"
                    stroke="#14532D"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M192 150 L158 180 M220 148 V184 M248 150 L282 180"
                    stroke="#052E16"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                    opacity="0.45"
                  />
                  <path
                    d="M176 164 L148 186 M264 164 L292 186"
                    stroke="#86EFAC"
                    strokeWidth="1.15"
                    strokeLinecap="round"
                    opacity="0.38"
                  />
                  <path
                    d="M124 195 Q158 185, 190 195 Q220 187, 250 195 Q282 185, 316 195"
                    stroke="url(#snowCapGrad)"
                    strokeWidth="4.8"
                    strokeLinecap="round"
                    fill="none"
                  />

                  {/* TIER 1 (Upper Crown) */}
                  <path
                    d="M220 54 L148 137 Q184 148, 220 135 Q256 148, 292 137 Z"
                    fill="url(#pineShadowGrad)"
                  />
                  <path
                    d="M220 48 L150 132 Q185 143, 220 130 Q255 143, 290 132 Z"
                    fill="url(#pineTier1)"
                    stroke="#14532D"
                    strokeWidth="1.9"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M204 92 L178 118 M220 88 V120 M236 92 L262 118"
                    stroke="#86EFAC"
                    strokeWidth="1.1"
                    strokeLinecap="round"
                    opacity="0.4"
                  />
                  <path
                    d="M153 131 Q186 121, 220 131 Q254 121, 287 131"
                    stroke="url(#snowCapGrad)"
                    strokeWidth="4.4"
                    strokeLinecap="round"
                    fill="none"
                  />

                  {/* DECORATIVE GARLANDS */}
                  <path
                    d="M162 124 Q220 152, 278 124 M134 188 Q220 226, 306 188 M108 258 Q220 304, 332 258 M84 334 Q220 386, 356 334"
                    stroke="#BAE6FD"
                    strokeWidth="1.6"
                    strokeDasharray="3 5"
                    strokeLinecap="round"
                    fill="none"
                    opacity="0.78"
                  />
                  <path
                    d="M156 130 Q220 162, 284 130 M126 196 Q220 238, 314 196 M98 266 Q220 318, 342 266 M72 344 Q220 402, 368 344"
                    stroke="#FDE68A"
                    strokeWidth="1.4"
                    strokeDasharray="1.5 6"
                    strokeLinecap="round"
                    fill="none"
                    opacity="0.82"
                  />

                  {/* HAND-DRAWN PINECONES & HOLLY BERRIES */}
                  {TREE_PINECONES.map((pc, idx) => (
                    <g
                      key={`pinecone-${idx}`}
                      transform={`translate(${pc.x}, ${pc.y}) rotate(${pc.rot}) scale(${pc.scale})`}
                    >
                      <ellipse cx="0" cy="4" rx="4.2" ry="5.8" fill="#78350F" stroke="#451A03" strokeWidth="0.9" />
                      <path
                        d="M-3 2 Q0 4, 3 2 M-3.5 5 Q0 7, 3.5 5 M-2.5 8 Q0 9.5, 2.5 8"
                        stroke="#B45309"
                        strokeWidth="0.85"
                        fill="none"
                      />
                      <path
                        d="M-2.8 -0.5 Q0 -2, 2.8 -0.5"
                        stroke="#F0F9FF"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        fill="none"
                      />
                    </g>
                  ))}

                  {TREE_HOLLY_CLUSTERS.map((h, idx) => (
                    <g key={`holly-${idx}`} transform={`translate(${h.x}, ${h.y})`}>
                      <path
                        d="M0 0 C-4 -3, -7 -1, -5 2 C-3 3, -1 2, 0 0 Z M0 0 C4 -3, 7 -1, 5 2 C3 3, 1 2, 0 0 Z"
                        fill="#15803D"
                        stroke="#052E16"
                        strokeWidth="0.6"
                      />
                      <circle cx="-1.6" cy="1.2" r="1.7" fill="#DC2626" />
                      <circle cx="1.6" cy="1.2" r="1.7" fill="#EF4444" />
                      <circle cx="0" cy="-0.8" r="1.8" fill="#F87171" />
                      <circle cx="-0.5" cy="-1.2" r="0.5" fill="#FFFFFF" opacity="0.85" />
                    </g>
                  ))}

                  {/* REALISTIC MULTI-LAYERED FLICKERING BRANCH CANDLES */}
                  {TREE_CANDLES.map((c, idx) => (
                    <g
                      key={`candle-${idx}`}
                      transform={`translate(${c.x}, ${c.y})`}
                      style={
                        {
                          '--candle-dur': c.dur,
                        } as React.CSSProperties
                      }
                    >
                      <ellipse
                        cx="0"
                        cy="8"
                        rx="16"
                        ry="5.5"
                        fill="url(#candleBranchReflection)"
                        className="animate-candle-halo"
                        style={{ animationDelay: c.delay }}
                      />
                      <circle
                        cx="0"
                        cy="-11"
                        r="28"
                        fill="url(#candleAmbientGlow)"
                        className="animate-candle-halo"
                        style={{ animationDelay: c.delay }}
                      />
                      <circle
                        cx="0"
                        cy="-10"
                        r="13.5"
                        fill="url(#candleInnerAura)"
                        className="animate-candle-halo"
                        style={{ animationDelay: c.delay }}
                      />
                      <ellipse
                        cx="0"
                        cy="5.2"
                        rx="5.2"
                        ry="1.7"
                        fill="#B45309"
                        stroke="#78350F"
                        strokeWidth="0.7"
                      />
                      <path
                        d="M-4.2 4.8 Q0 6.6, 4.2 4.8"
                        stroke="#FDE047"
                        strokeWidth="0.8"
                        fill="none"
                        opacity="0.85"
                      />
                      <rect
                        x="-2.4"
                        y="-4.5"
                        width="4.8"
                        height="9.8"
                        rx="1.2"
                        fill="url(#beeswaxBody)"
                        stroke="#D97706"
                        strokeWidth="0.75"
                      />
                      <path
                        d="M-2.2 -4.2 Q-1 -3.1, 0 -4.1 Q1.2 -3.2, 2.2 -4.2 M-1.4 -4 V-0.8"
                        stroke="#FFFFFF"
                        strokeWidth="0.9"
                        strokeLinecap="round"
                        fill="none"
                        opacity="0.9"
                      />
                      <line
                        x1="0"
                        y1="-4.5"
                        x2="0"
                        y2="-6.4"
                        stroke="#1E293B"
                        strokeWidth="0.85"
                        strokeLinecap="round"
                      />
                      <circle cx="0" cy="-6.3" r="0.65" fill="#F97316" />
                      <g
                        className="animate-candle-flicker"
                        style={{ animationDelay: c.delay }}
                      >
                        <ellipse
                          cx="0"
                          cy="-6.7"
                          rx="1.8"
                          ry="1.1"
                          fill="#60A5FA"
                          opacity="0.65"
                        />
                        <path
                          d="M0 -16.2 C3.1 -12.4, 2.9 -8.1, 0 -6.2 C-2.9 -8.1, -3.1 -12.4, 0 -16.2 Z"
                          fill="url(#candleFlameOuter)"
                        />
                        <path
                          d="M0 -14.4 C1.9 -11.6, 1.8 -8.4, 0 -6.7 C-1.8 -8.4, -1.9 -11.6, 0 -14.4 Z"
                          fill="url(#candleFlameInner)"
                        />
                        <ellipse
                          cx="0"
                          cy="-8.9"
                          rx="0.95"
                          ry="2.1"
                          fill="#FFFFFF"
                          className="animate-candle-core"
                          style={{ animationDelay: c.delay }}
                        />
                      </g>
                    </g>
                  ))}

                  {/* RADIANT NORDIC BETHLEHEM TOP STAR WITH FILIGREE RAYS */}
                  <circle
                    cx="220"
                    cy="42"
                    r="42"
                    fill="url(#starHaloGrad)"
                    className="animate-candle-halo"
                  />
                  <path
                    d="M220 4 V80 M182 42 H258 M196 18 L244 66 M244 18 L196 66"
                    stroke="#FEF08A"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                    opacity="0.75"
                  />
                  <path
                    d="M220 12 L227 31 L248 33 L232 46 L237 66 L220 55 L203 66 L208 46 L192 33 L213 31 Z"
                    fill="#FDE047"
                    stroke="#D97706"
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M220 23 L224 37 L238 42 L224 47 L220 60 L216 47 L202 42 L216 37 Z"
                    fill="#FEF9C3"
                  />
                  <circle cx="220" cy="42" r="4.5" fill="#FFFFFF" />
                </svg>

                {/* Deterministic In-Tree Branch Coordinate Slots with Live Ornaments */}
                {deterministicLayout.placed.map(({ item: ornament, slot, visualSizePercent }) => (
                  <TreeHangingOrnament
                    key={ornament.id}
                    letterId={ornament.id}
                    style={ornament.style}
                    slotIndex={slot.index}
                    xPercent={slot.xPercent}
                    yPercent={slot.yPercent}
                    visualSizePercent={visualSizePercent}
                    swayDelaySec={slot.swayDelaySec}
                    swayDurationSec={slot.swayDurationSec}
                    isLocked={!isUnlocked}
                    isRead={isOwnTree && readLetterIds.has(ornament.id)}
                    isVisitor={!isOwnTree}
                    isNewlyAdded={newlyAddedLetterId === ornament.id}
                    onClick={handleOrnamentClick}
                  />
                ))}
              </div>

              {/* Empty State when 0 letters are on the tree */}
              {ornaments.length === 0 && (
                <div
                  data-testid="tree-empty-state"
                  className="mt-2 mx-auto max-w-md rounded-2xl bg-white/10 backdrop-blur-md border border-sky-200/30 px-5 py-4 text-center space-y-2.5"
                >
                  <p className="font-display italic text-lg text-sky-100">
                    {isOwnTree
                      ? t('tree.emptyTreeOwnerQuote')
                      : t('tree.emptyTreeVisitorQuote', {
                          name: ownerDisplayName,
                          suffix: getTurkishSuffix(ownerDisplayName),
                        })}
                  </p>
                  {!isOwnTree ? (
                    <button
                      type="button"
                      onClick={() => setIsComposeOpen(true)}
                      data-testid="empty-state-hang-letter-button"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-slate-950 bg-amber-300 hover:bg-amber-200 transition-colors cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t('tree.hangFirstLetterBtn')}</span>
                    </button>
                  ) : (
                    <p className="text-xs text-sky-200/80">
                      {t('tree.emptyTreeOwnerHint')}
                    </p>
                  )}
                </div>
              )}

              {/* Branch Pagination when user has >24 letters */}
              {paginated.totalPages > 1 && (
                <div
                  data-testid="tree-branch-pagination"
                  className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/12 backdrop-blur-md border border-sky-200/30 px-4 py-2.5 text-xs text-sky-100"
                >
                  <span className="font-semibold">
                    {t('tree.branchPaginationLabel', {
                      current: paginated.currentPage + 1,
                      total: paginated.totalPages,
                    })}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={paginated.currentPage === 0}
                      onClick={() => setBranchPage((p) => Math.max(0, p - 1))}
                      data-testid="tree-prev-page-button"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t('tree.prevBranchesBtn')}</span>
                    </button>
                    <button
                      type="button"
                      disabled={paginated.currentPage >= paginated.totalPages - 1}
                      onClick={() =>
                        setBranchPage((p) => Math.min(paginated.totalPages - 1, p + 1))
                      }
                      data-testid="tree-next-page-button"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-40 cursor-pointer"
                    >
                      <span>{t('tree.nextBranchesBtn')}</span>
                      <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </FrostCard>

      {/* =====================================================================
          MODAL 1: Leave a Letter Modal (For Visitors, !isOwnTree)
         ===================================================================== */}
      <Modal
        isOpen={isComposeOpen && !isOwnTree}
        onClose={() => setIsComposeOpen(false)}
        closeDisabled={isSubmittingLetter}
        ariaLabelledBy="compose-letter-title"
        testId="compose-letter-modal"
        maxWidthClass="max-w-2xl"
        backdropClassName="bg-slate-950/60 backdrop-blur-sm"
      >
        <div className="relative w-full rounded-3xl bg-white/95 border border-sky-200 shadow-2xl p-6 sm:p-8 space-y-6">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-sky-700">
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {t('tree.composeModalKicker', {
                      name: ownerDisplayName,
                      suffix: getTurkishSuffix(ownerDisplayName),
                      username: ownerUsername,
                    })}
                  </span>
                </span>
                <h2
                  id="compose-letter-title"
                  className="font-display text-2xl sm:text-3xl font-semibold text-slate-900"
                >
                  {t('tree.composeModalTitle', {
                    name: ownerDisplayName,
                    suffix: getTurkishSuffix(ownerDisplayName),
                  })}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsComposeOpen(false)}
                data-testid="close-compose-letter-modal"
                className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                aria-label={t('common.close')}
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleHangLetterSubmit} className="space-y-6">
              {/* Step 1: Select 1 of 6 Hand-Drawn SVG Letter Ornament Figures */}
              <div className="space-y-3">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                  {t('tree.step1ChooseOrnament')}
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {LETTER_ORNAMENT_CATALOG.map((item) => {
                    const isSelected = selectedStyle === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedStyle(item.id)}
                        data-testid={`select-ornament-style-${item.id}`}
                        className={`flex flex-col items-center text-center p-3 rounded-2xl border transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-sky-50 border-sky-500 ring-2 ring-sky-400/50 shadow-sm'
                            : 'bg-white border-slate-200 hover:border-sky-300 hover:bg-slate-50/70'
                        }`}
                      >
                        <LetterOrnamentSvg style={item.id} className="w-14 h-14 mb-1.5" />
                        <span className="text-xs font-semibold text-slate-900">
                          {t(`tree.ornaments.${item.id}.title`)}
                        </span>
                        <span className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">
                          {t(`tree.ornaments.${item.id}.subtitle`)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Write Holiday Message (max 1000 chars, live counter below textarea) */}
              <div className="space-y-2">
                <label
                  htmlFor="tree-letter-message-textarea"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-700"
                >
                  {t('tree.step2WriteMessage')}
                </label>
                <textarea
                  id="tree-letter-message-textarea"
                  rows={5}
                  maxLength={1000}
                  value={letterMessage}
                  onChange={(e) => setLetterMessage(e.target.value)}
                  data-testid="tree-letter-message-input"
                  placeholder={t('tree.messagePlaceholder', {
                    name: ownerDisplayName,
                    unlockDate: formattedUnlockDate,
                  })}
                  className="w-full rounded-2xl border border-slate-300 bg-amber-50/40 p-4 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
                <div className="flex items-start justify-between gap-3">
                  <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-sky-600 shrink-0" aria-hidden="true" />
                    <span>
                      {t('tree.composePrivacyHint', { unlockDate: formattedUnlockDate })}
                    </span>
                  </p>
                  <span
                    data-testid="letter-char-counter"
                    className="text-xs font-mono text-slate-500 shrink-0"
                  >
                    {letterMessage.length} / {FIELD_LIMITS.TREE_LETTER_MAX}
                  </span>
                </div>
              </div>

              {composeError && (
                <div
                  data-testid="compose-letter-error"
                  className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700"
                >
                  {composeError}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsComposeOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                >
                  {t('common.giveUp')}
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingLetter}
                  data-testid="submit-hang-letter-button"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 shadow-sm cursor-pointer"
                >
                  {isSubmittingLetter ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>{t('tree.hangingOnTree')}</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" aria-hidden="true" />
                      <span>{t('tree.hangLetterSubmitBtn')}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
        </div>
      </Modal>

      {/* =====================================================================
          MODAL 2: Clicked Letter Ornament Modal (Time-Locked vs Unlocked Reader)
         ===================================================================== */}
      <Modal
        isOpen={Boolean(activeOrnament)}
        onClose={() => setActiveLetterId(null)}
        ariaLabel={activeOrnamentTitle || t('tree.lockedModalHeading')}
        testId="tree-letter-inspect-modal"
        maxWidthClass={isOwnTree && isUnlocked ? 'max-w-lg' : 'max-w-md'}
        backdropClassName="bg-slate-950/65 backdrop-blur-sm"
      >
        {activeOrnament &&
          (!isOwnTree ? (
            /* VISITOR STATE: Polite message when a visitor clicks a letter on someone else's tree */
            <div
              data-testid="visitor-private-letter-modal-content"
              className="relative w-full rounded-3xl bg-white/95 border border-sky-200 shadow-2xl p-6 sm:p-8 text-center space-y-5"
            >
              <button
                type="button"
                onClick={() => setActiveLetterId(null)}
                data-testid="close-letter-inspect-modal"
                className="absolute top-4 right-4 p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                aria-label={t('common.close')}
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>

              <div className="mx-auto w-20 h-20 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center shadow-inner animate-ornament-sway">
                <LetterOrnamentSvg style={activeOrnament.style} className="w-14 h-14" />
              </div>

              <div className="space-y-2.5">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900">
                  <Lock className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                  <span>{activeOrnamentTitle}</span>
                </span>

                <h3 className="font-display text-2xl font-semibold text-slate-900">
                  {activeOrnament.id === account.uid
                    ? t('tree.visitorModalMyLetterTitle')
                    : t('tree.visitorModalPrivateTitle')}
                </h3>
                <p
                  data-testid="visitor-private-letter-notice"
                  className="text-sm text-slate-600 leading-relaxed"
                >
                  <Trans
                    i18nKey="tree.visitorModalPrivateDesc"
                    values={{
                      name: ownerDisplayName,
                      suffix: getTurkishSuffix(ownerDisplayName),
                    }}
                    components={{ 1: <span className="font-semibold text-slate-900" /> }}
                  />
                </p>
              </div>

              {activeOrnament.id === account.uid && mySentLetter && (
                <div className="text-left rounded-2xl bg-amber-50/70 border border-amber-200/90 p-3.5 space-y-2">
                  <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-amber-900">
                    {t('tree.mySentLetterPreviewLabel')}
                  </div>
                  <p
                    data-testid="my-sent-letter-preview-message"
                    className="text-xs sm:text-sm text-slate-800 whitespace-pre-wrap break-words [overflow-wrap:anywhere]"
                  >
                    {mySentLetter.message}
                  </p>
                </div>
              )}

              {activeOrnament.id === account.uid && (
                <div className="rounded-2xl bg-slate-50 border border-slate-200/90 p-3.5 space-y-2.5 text-left">
                  {isLetterEditable ? (
                    <>
                      <p
                        data-testid="modal-letter-edit-deadline-notice"
                        className="text-xs text-slate-700 flex items-center gap-1.5"
                      >
                        <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
                        <span>
                          {t('tree.editableUntilNotice', {
                            deadlineDate: formattedEditDeadline,
                          })}
                        </span>
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveLetterId(null);
                            void handleOpenEditLetterModal();
                          }}
                          data-testid="modal-edit-my-letter-button"
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-800 bg-white hover:bg-sky-50 border border-slate-300 shadow-2xs transition-colors cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-sky-600" aria-hidden="true" />
                          <span>{t('tree.editLetterBtn')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveLetterId(null);
                            handleOpenDeleteLetterModal();
                          }}
                          data-testid="modal-delete-my-letter-button"
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-rose-700 bg-white hover:bg-rose-50 border border-rose-200 shadow-2xs transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-rose-600" aria-hidden="true" />
                          <span>{t('tree.deleteLetterBtn')}</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <p
                      data-testid="modal-letter-edit-deadline-passed"
                      className="text-xs font-medium text-slate-600 flex items-center gap-1.5"
                    >
                      <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                      <span>{t('tree.editDeadlinePassedNotice')}</span>
                    </p>
                  )}
                </div>
              )}

              {hasAlreadySentLetter ? (
                <>
                  <div
                    data-testid="visitor-already-sent-letter-notice"
                    className="rounded-2xl bg-emerald-50/90 border border-emerald-200 p-3.5 text-xs text-emerald-950 leading-relaxed"
                  >
                    {activeOrnament.id === account.uid ? (
                      <Trans
                        i18nKey="tree.visitorSentByYouNotice"
                        values={{ name: ownerDisplayName }}
                        components={{ 1: <span className="font-semibold" /> }}
                      />
                    ) : (
                      <Trans
                        i18nKey="tree.visitorAlreadySentOtherNotice"
                        values={{
                          name: ownerDisplayName,
                          suffix: getTurkishSuffix(ownerDisplayName),
                        }}
                        components={{ 1: <span className="font-semibold" /> }}
                      />
                    )}
                  </div>

                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setActiveLetterId(null)}
                      className="w-full py-2.5 px-5 rounded-xl text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      {t('tree.understoodThanksBtn')}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="rounded-2xl bg-sky-50/80 border border-sky-200/80 p-3.5 text-xs text-sky-900 leading-relaxed">
                    <Trans
                      i18nKey="tree.visitorCanHangPrompt"
                      values={{ name: ownerDisplayName }}
                      components={{ 1: <span className="font-semibold" /> }}
                    />
                  </div>

                  <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveLetterId(null);
                        setComposeError(null);
                        setSelectedStyle('wax-envelope');
                        setLetterMessage('');
                        setIsComposeOpen(true);
                      }}
                      data-testid="visitor-modal-hang-letter-button"
                      className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 shadow-xs transition-colors cursor-pointer"
                    >
                      {t('tree.hangLetterOnThisTreeBtn')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveLetterId(null)}
                      className="w-full sm:w-auto px-5 py-2.5 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer shrink-0"
                    >
                      {t('tree.understoodThanksBtn')}
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : !isUnlocked ? (
            /* LOCKED STATE (For Tree Owner before 31 Dec 2026 20:00) */
            <div
              data-testid="locked-letter-modal-content"
              className="relative w-full max-w-md rounded-3xl bg-white/95 border border-sky-200 shadow-2xl p-6 sm:p-8 text-center space-y-5"
            >
              <button
                type="button"
                onClick={() => setActiveLetterId(null)}
                data-testid="close-letter-inspect-modal"
                className="absolute top-4 right-4 p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                aria-label={t('common.close')}
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>

              <div className="mx-auto w-20 h-20 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center shadow-inner animate-ornament-sway">
                <LetterOrnamentSvg style={activeOrnament.style} className="w-14 h-14" />
              </div>

              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900">
                  <Lock className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                  <span>{activeOrnamentTitle}</span>
                </span>

                <h3 className="font-display text-2xl font-semibold text-slate-900">
                  {t('tree.lockedModalHeading')}
                </h3>
                <p
                  data-testid="locked-letter-notice"
                  className="text-sm text-slate-600 leading-relaxed"
                >
                  {serverLockMessage ||
                    t('tree.lockedModalDefaultNotice', { unlockDate: formattedUnlockDate })}
                </p>
              </div>

              <div className="rounded-2xl bg-sky-50/80 border border-sky-200/80 p-3.5 flex items-center justify-center gap-2 text-xs font-mono font-semibold text-sky-900">
                <Clock className="w-4 h-4 text-sky-600" aria-hidden="true" />
                <TreeCountdownInline />
              </div>

              <button
                type="button"
                onClick={() => setActiveLetterId(null)}
                className="w-full py-2.5 rounded-xl text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 cursor-pointer"
              >
                {t('common.ok')}
              </button>
            </div>
          ) : (
            /* UNLOCKED 3D LETTER CARD (For Tree Owner on/after 31 Dec 2026 20:00) */
            <div
              data-testid="unlocked-letter-modal-content"
              className="relative w-full max-w-lg rounded-3xl bg-gradient-to-b from-amber-50 via-white to-sky-50 border-2 border-amber-300/80 shadow-2xl p-6 sm:p-8 space-y-5"
            >
              <button
                type="button"
                onClick={() => setActiveLetterId(null)}
                data-testid="close-letter-inspect-modal"
                className="absolute top-4 right-4 p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                aria-label={t('common.close')}
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>

              <div className="flex items-center gap-3.5">
                <div className="w-16 h-16 rounded-2xl bg-white border border-amber-200 shadow-sm flex items-center justify-center shrink-0">
                  <LetterOrnamentSvg style={activeOrnament.style} className="w-12 h-12" />
                </div>
                <div className="min-w-0">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-amber-800 font-semibold">
                    {t('tree.unlockedLetterCounter', {
                      title: activeOrnamentTitle,
                      current: activeOrnamentIndex + 1,
                      total: ornaments.length,
                    })}
                  </span>
                  <h3
                    data-testid="unlocked-letter-sender"
                    className="font-display text-2xl font-semibold text-slate-900 break-words [overflow-wrap:anywhere]"
                  >
                    {activeSecret
                      ? t('tree.unlockedSenderHeading', {
                          name: activeSecret.senderDisplayName,
                          suffix: getTurkishSuffix(activeSecret.senderDisplayName),
                          username: activeSecret.senderUsername,
                        })
                      : t('tree.unlockedDefaultHeading')}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {new Date(
                      activeSecret?.createdAtMs ?? activeOrnament.createdAtMs,
                    ).toLocaleDateString(localeCode, {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })}
                  </p>
                </div>
              </div>

              <div
                data-testid="unlocked-letter-message"
                className="rounded-2xl bg-white/95 border border-amber-200/90 p-5 shadow-inner font-display text-xl leading-relaxed text-slate-800 whitespace-pre-wrap break-words [overflow-wrap:anywhere]"
              >
                {activeSecret?.message || t('tree.unlockedDefaultMessage')}
              </div>

              <div className="flex items-center justify-between gap-3 pt-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleNavigateActiveLetter(-1)}
                    data-testid="prev-unlocked-letter-button"
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                    <span>{t('tree.prevBtn')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavigateActiveLetter(1)}
                    data-testid="next-unlocked-letter-button"
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 cursor-pointer"
                  >
                    <span>{t('tree.nextLetterBtn')}</span>
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveLetterId(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 cursor-pointer"
                >
                  {t('common.close')}
                </button>
              </div>
            </div>
          ))}
      </Modal>

      {/* =====================================================================
          MODAL 3: Edit Sent Letter Modal (For Sender Before LETTER_EDIT_DEADLINE_MS)
         ===================================================================== */}
      <Modal
        isOpen={isEditLetterOpen && !isOwnTree && isLetterEditable}
        onClose={() => setIsEditLetterOpen(false)}
        closeDisabled={isUpdatingLetter}
        ariaLabelledBy="edit-letter-title"
        testId="edit-letter-modal"
        maxWidthClass="max-w-2xl"
        backdropClassName="bg-slate-950/60 backdrop-blur-sm"
      >
        <div className="relative w-full rounded-3xl bg-white/95 border border-sky-200 shadow-2xl p-6 sm:p-8 space-y-6">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-sky-700">
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {t('tree.editModalKicker', {
                      name: ownerDisplayName,
                      suffix: getTurkishSuffix(ownerDisplayName),
                      username: ownerUsername,
                    })}
                  </span>
                </span>
                <h2
                  id="edit-letter-title"
                  className="font-display text-2xl sm:text-3xl font-semibold text-slate-900"
                >
                  {t('tree.editModalTitle')}
                </h2>
                <p className="text-xs text-amber-800 flex items-center gap-1.5 mt-1">
                  <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
                  <span>
                    {t('tree.editableUntilNotice', {
                      deadlineDate: formattedEditDeadline,
                    })}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsEditLetterOpen(false)}
                data-testid="close-edit-letter-modal"
                className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                aria-label={t('common.close')}
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleUpdateLetterSubmit} className="space-y-6">
              {/* Step 1: Select 1 of 6 Hand-Drawn SVG Letter Ornament Figures */}
              <div className="space-y-3">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                  {t('tree.step1ChooseOrnament')}
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {LETTER_ORNAMENT_CATALOG.map((item) => {
                    const isSelected = editSelectedStyle === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setEditSelectedStyle(item.id)}
                        data-testid={`edit-select-ornament-style-${item.id}`}
                        className={`flex flex-col items-center text-center p-3 rounded-2xl border transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-sky-50 border-sky-500 ring-2 ring-sky-400/50 shadow-sm'
                            : 'bg-white border-slate-200 hover:border-sky-300 hover:bg-slate-50/70'
                        }`}
                      >
                        <LetterOrnamentSvg style={item.id} className="w-14 h-14 mb-1.5" />
                        <span className="text-xs font-semibold text-slate-900">
                          {t(`tree.ornaments.${item.id}.title`)}
                        </span>
                        <span className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">
                          {t(`tree.ornaments.${item.id}.subtitle`)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Edit Holiday Message (max 1000 chars, live counter) */}
              <div className="space-y-2">
                <label
                  htmlFor="edit-tree-letter-message-textarea"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-700"
                >
                  {t('tree.step2WriteMessage')}
                </label>
                <textarea
                  id="edit-tree-letter-message-textarea"
                  rows={5}
                  maxLength={1000}
                  value={editLetterMessage}
                  onChange={(e) => setEditLetterMessage(e.target.value)}
                  data-testid="edit-tree-letter-message-input"
                  placeholder={t('tree.messagePlaceholder', {
                    name: ownerDisplayName,
                    unlockDate: formattedUnlockDate,
                  })}
                  className="w-full rounded-2xl border border-slate-300 bg-amber-50/40 p-4 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
                <div className="flex items-start justify-between gap-3">
                  <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-sky-600 shrink-0" aria-hidden="true" />
                    <span>
                      {t('tree.composePrivacyHint', { unlockDate: formattedUnlockDate })}
                    </span>
                  </p>
                  <span
                    data-testid="edit-letter-char-counter"
                    className="text-xs font-mono text-slate-500 shrink-0"
                  >
                    {editLetterMessage.length} / {FIELD_LIMITS.TREE_LETTER_MAX}
                  </span>
                </div>
              </div>

              {editLetterError && (
                <div
                  data-testid="edit-letter-error"
                  className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700"
                >
                  {editLetterError}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsEditLetterOpen(false)}
                  data-testid="cancel-edit-letter-button"
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={isUpdatingLetter}
                  data-testid="submit-edit-letter-button"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white bg-sky-600 hover:bg-sky-500 disabled:opacity-50 shadow-sm cursor-pointer"
                >
                  {isUpdatingLetter ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>{t('tree.updatingLetter')}</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" aria-hidden="true" />
                      <span>{t('tree.updateLetterSubmitBtn')}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
        </div>
      </Modal>

      {/* =====================================================================
          MODAL 4: Delete Sent Letter Confirmation Modal (Before LETTER_EDIT_DEADLINE_MS)
         ===================================================================== */}
      <Modal
        isOpen={isDeleteConfirmOpen && !isOwnTree && isLetterEditable}
        onClose={() => setIsDeleteConfirmOpen(false)}
        closeDisabled={isDeletingLetter}
        ariaLabelledBy="delete-letter-confirm-title"
        testId="delete-letter-confirm-modal"
        maxWidthClass="max-w-md"
        backdropClassName="bg-slate-950/60 backdrop-blur-sm"
      >
        <div className="relative w-full rounded-3xl bg-white/95 border border-rose-200 shadow-2xl p-6 sm:p-8 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0 text-rose-600">
                  <Trash2 className="w-5 h-5" aria-hidden="true" />
                </div>
                <h2
                  id="delete-letter-confirm-title"
                  className="font-display text-2xl font-semibold text-slate-900"
                >
                  {t('tree.confirmDeleteTitle')}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsDeleteConfirmOpen(false)}
                data-testid="close-delete-letter-confirm-modal"
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                aria-label={t('common.close')}
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed">
              {t('tree.confirmDeleteDesc')}
            </p>

            {deleteLetterError && (
              <div
                data-testid="delete-letter-error"
                className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700"
              >
                {deleteLetterError}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={() => setIsDeleteConfirmOpen(false)}
                data-testid="cancel-delete-letter-button"
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={isDeletingLetter}
                onClick={() => void handleConfirmDeleteLetter()}
                data-testid="confirm-delete-letter-button"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 disabled:opacity-50 shadow-sm cursor-pointer"
              >
                {isDeletingLetter ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>{t('common.deleting')}</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    <span>{t('tree.confirmDeleteYes')}</span>
                  </>
                )}
              </button>
            </div>
        </div>
      </Modal>
    </div>
  );
}
