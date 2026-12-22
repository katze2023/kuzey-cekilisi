import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { useTranslation } from 'react-i18next';
import { AuthView } from './components/AuthView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FirebaseSetupCard } from './components/FirebaseSetupCard';
import { FrostBar, type ActiveNavTab } from './components/FrostBar';
import { FrostCard } from './components/FrostCard';
import type { SnowDensity } from './components/SnowCanvas';
import { SnowGlobeStage } from './components/SnowGlobeStage';
import { winterAudio } from './lib/audioEngine';

const DashboardView = lazy(() =>
  import('./components/DashboardView').then((m) => ({ default: m.DashboardView })),
);
const DrawRoomView = lazy(() =>
  import('./components/DrawRoomView').then((m) => ({ default: m.DrawRoomView })),
);
const TreeView = lazy(() =>
  import('./components/TreeView').then((m) => ({ default: m.TreeView })),
);
const AccountSettingsModal = lazy(() =>
  import('./components/AccountSettingsModal').then((m) => ({ default: m.AccountSettingsModal })),
);
const AuroraEasterEggOverlay = lazy(() =>
  import('./components/AuroraEasterEggOverlay').then((m) => ({
    default: m.AuroraEasterEggOverlay,
  })),
);
import {
  joinDrawByInviteCode,
  signOutAccount,
  subscribeToAuthAccount,
  type UserAccount,
} from './lib/drawService';
import {
  clearPendingInviteCodeAndUrl,
  isFirebaseConfigured,
  missingFirebaseEnvKeys,
  parseUrlRoutingParams,
  readPendingInviteCode,
  savePendingInviteCode,
} from './lib/firebase';
import { translateError } from './lib/i18n';
import {
  getSceneById,
  getSceneCssVariables,
  pickInitialSceneId,
  saveSceneId,
  type SceneId,
} from './lib/scenes';
import {
  EASTER_EGG_DURATION_MS,
  advanceShakeStreak,
  createInitialShakeStreakState,
  type ShakeStreakState,
} from './lib/shakeEasterEgg';

const DENSITY_ORDER: SnowDensity[] = ['normal', 'intense', 'off'];

type AppRoute =
  | { view: 'dashboard' }
  | { view: 'draw-room'; drawId: string }
  | { view: 'tree'; target: { uid?: string; username: string; displayName?: string } };

export default function App() {
  const { t } = useTranslation();
  const [sceneId, setSceneId] = useState<SceneId>(() => pickInitialSceneId());
  const [density, setDensity] = useState<SnowDensity>('normal');
  const [isScenicMode, setIsScenicMode] = useState(false);
  const [shakeCount, setShakeCount] = useState(0);
  const [isAuroraActive, setIsAuroraActive] = useState(false);
  const [auroraActivationCount, setAuroraActivationCount] = useState(0);

  // Auth, Account Settings Modal & Routing State
  const [account, setAccount] = useState<UserAccount | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [route, setRoute] = useState<AppRoute>({ view: 'dashboard' });
  const [isAccountSettingsOpen, setIsAccountSettingsOpen] = useState<boolean>(false);
  const [accountDeletedNotice, setAccountDeletedNotice] = useState<boolean>(false);

  // Deep-link query params (?join=KOD or ?tree=kullaniciadi)
  const initialParams = useMemo(() => parseUrlRoutingParams(window.location.search), []);
  const [pendingJoinCode, setPendingJoinCode] = useState<string | null>(() =>
    readPendingInviteCode(window.location.search),
  );
  const [isJoiningPendingInvite, setIsJoiningPendingInvite] = useState<boolean>(false);
  const [pendingJoinError, setPendingJoinError] = useState<string | null>(null);
  const joiningInFlightRef = useRef<boolean>(false);
  const [pendingTreeUsername, setPendingTreeUsername] = useState<string | null>(
    initialParams.treeUsername,
  );

  const prevAccountUidRef = useRef<string | null>(null);
  const lastMotionShakeRef = useRef<number>(0);
  const shakeStreakRef = useRef<ShakeStreakState>(createInitialShakeStreakState());
  const auroraTimerRef = useRef<number | null>(null);

  // Persist pendingJoinCode in sessionStorage / localStorage whenever user is unauthenticated
  useEffect(() => {
    if (pendingJoinCode && (!authReady || !account)) {
      savePendingInviteCode(pendingJoinCode);
    }
  }, [pendingJoinCode, authReady, account]);

  // Subscribe to Firebase / Mirror Auth state
  useEffect(() => {
    const unsub = subscribeToAuthAccount((nextAccount, ready) => {
      const prevUid = prevAccountUidRef.current;
      const nextUid = nextAccount?.uid ?? null;
      if (prevUid !== nextUid) {
        prevAccountUidRef.current = nextUid;
        if (prevUid !== null) {
          // Account signed out or switched on the same device: reset all transient UI state
          setIsAccountSettingsOpen(false);
          setPendingJoinError(null);
          setRoute({ view: 'dashboard' });
        }
      }
      setAccount(nextAccount);
      setAuthReady(ready);
      if (nextAccount) {
        setAccountDeletedNotice(false);
      } else {
        setIsAccountSettingsOpen(false);
      }
    });
    return () => unsub();
  }, []);

  // Automatically process ?join=KOD or ?tree=kullaniciadi ONLY AFTER authReady && account
  useEffect(() => {
    if (!authReady || !account) return;

    const codeToJoin = pendingJoinCode || readPendingInviteCode();
    if (codeToJoin) {
      if (joiningInFlightRef.current) return;
      joiningInFlightRef.current = true;
      setIsJoiningPendingInvite(true);
      setPendingJoinError(null);
      setPendingJoinCode(null);

      joinDrawByInviteCode(account, { inviteCode: codeToJoin })
        .then((joinedDrawId) => {
          clearPendingInviteCodeAndUrl();
          setRoute({ view: 'draw-room', drawId: joinedDrawId });
        })
        .catch((err) => {
          clearPendingInviteCodeAndUrl();
          setPendingJoinError(translateError(err, t));
          setRoute({ view: 'dashboard' });
        })
        .finally(() => {
          joiningInFlightRef.current = false;
          setIsJoiningPendingInvite(false);
        });
      return;
    }

    if (pendingTreeUsername) {
      const targetUser = pendingTreeUsername;
      setPendingTreeUsername(null);
      if (window.location.search.includes('tree=')) {
        window.history.replaceState(null, '', window.location.pathname);
      }
      setRoute({
        view: 'tree',
        target: { username: targetUser },
      });
    }
  }, [authReady, account, pendingJoinCode, pendingTreeUsername, t]);

  // Strip any legacy sealed-envelope URL hashes (#s=, #f=, #g=) so shared links never display another user's result
  useEffect(() => {
    const stripLegacyTicketHash = () => {
      if (/^#[sfg]=/i.test(window.location.hash)) {
        window.history.replaceState(
          null,
          '',
          `${window.location.pathname}${window.location.search}`,
        );
      }
    };
    stripLegacyTicketHash();
    window.addEventListener('hashchange', stripLegacyTicketHash);
    return () => window.removeEventListener('hashchange', stripLegacyTicketHash);
  }, []);

  // Pause CSS animations cleanly while the browser tab is hidden
  useEffect(() => {
    const syncVisibilityAttr = () => {
      document.documentElement.dataset.tabHidden =
        document.visibilityState === 'hidden' ? 'true' : 'false';
    };
    syncVisibilityAttr();
    document.addEventListener('visibilitychange', syncVisibilityAttr);
    return () => {
      document.removeEventListener('visibilitychange', syncVisibilityAttr);
      delete document.documentElement.dataset.tabHidden;
    };
  }, []);

  const dismissAuroraEasterEgg = useCallback(() => {
    setIsAuroraActive(false);
    if (auroraTimerRef.current !== null) {
      window.clearTimeout(auroraTimerRef.current);
      auroraTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      if (auroraTimerRef.current !== null) {
        window.clearTimeout(auroraTimerRef.current);
      }
    };
  }, []);

  const triggerShakeGlobe = useCallback((withChime = true) => {
    setDensity((prev) => (prev === 'off' ? 'normal' : prev));
    setShakeCount((prev) => prev + 1);
    if (withChime) {
      winterAudio.playShakeChime();
    }
  }, []);

  // Button handler for "Küreyi Salla": tracks 10 consecutive presses to trigger Aurora Easter Egg
  const handleShakeButtonClick = useCallback(() => {
    const result = advanceShakeStreak(shakeStreakRef.current, Date.now());
    shakeStreakRef.current = result.nextState;

    if (result.triggered) {
      setDensity((prev) => (prev === 'off' ? 'intense' : prev));
      setShakeCount((prev) => prev + 1);
      setAuroraActivationCount(result.nextState.activationCount);
      setIsAuroraActive(true);
      winterAudio.playAuroraEasterEggFanfare();

      if (auroraTimerRef.current !== null) {
        window.clearTimeout(auroraTimerRef.current);
      }
      auroraTimerRef.current = window.setTimeout(() => {
        setIsAuroraActive(false);
        auroraTimerRef.current = null;
      }, EASTER_EGG_DURATION_MS);
      return;
    }

    triggerShakeGlobe(true);
  }, [triggerShakeGlobe]);

  // Mobile device shake detection (accelerometer)
  useEffect(() => {
    const onDeviceMotion = (event: DeviceMotionEvent) => {
      const acc = event.accelerationIncludingGravity ?? event.acceleration;
      if (!acc) return;
      const magnitude = Math.hypot(acc.x ?? 0, acc.y ?? 0, acc.z ?? 0);
      const now = Date.now();
      if (magnitude > 22 && now - lastMotionShakeRef.current > 1500) {
        lastMotionShakeRef.current = now;
        triggerShakeGlobe();
      }
    };

    window.addEventListener('devicemotion', onDeviceMotion);
    return () => window.removeEventListener('devicemotion', onDeviceMotion);
  }, [triggerShakeGlobe]);

  // Escape key exits Aurora Easter Egg or Scenic Mode
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (isAuroraActive) {
          dismissAuroraEasterEgg();
        } else if (isScenicMode) {
          setIsScenicMode(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isAuroraActive, isScenicMode, dismissAuroraEasterEgg]);

  const handleCycleDensity = useCallback(() => {
    setDensity((prev) => {
      const nextIndex = (DENSITY_ORDER.indexOf(prev) + 1) % DENSITY_ORDER.length;
      return DENSITY_ORDER[nextIndex];
    });
  }, []);

  const handleSelectScene = useCallback((nextId: SceneId) => {
    setSceneId(nextId);
    saveSceneId(nextId);
  }, []);

  const handleClearHash = useCallback(() => {
    if (window.location.hash) {
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${window.location.search}`,
      );
    }
  }, []);

  const handleSelectTab = useCallback(
    (tab: ActiveNavTab) => {
      handleClearHash();
      if (tab === 'draws') {
        setRoute({ view: 'dashboard' });
      } else if (account) {
        setRoute({
          view: 'tree',
          target: {
            uid: account.uid,
            username: account.username,
            displayName: account.displayName,
          },
        });
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [account, handleClearHash],
  );

  const handleBrandClick = useCallback(() => {
    handleClearHash();
    setRoute({ view: 'dashboard' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [handleClearHash]);

  const handleSignOut = useCallback(async () => {
    setIsAccountSettingsOpen(false);
    setPendingJoinError(null);
    setPendingJoinCode(null);
    setPendingTreeUsername(null);
    await signOutAccount();
    prevAccountUidRef.current = null;
    setAccount(null);
    setRoute({ view: 'dashboard' });
  }, []);

  const handleAccountUpdated = useCallback((updatedAccount: UserAccount) => {
    setAccount(updatedAccount);
    setRoute((prevRoute) => {
      if (prevRoute.view === 'tree' && prevRoute.target.uid === updatedAccount.uid) {
        return {
          view: 'tree',
          target: {
            uid: updatedAccount.uid,
            username: updatedAccount.username,
            displayName: updatedAccount.displayName,
          },
        };
      }
      return prevRoute;
    });
  }, []);

  const handleAccountDeleted = useCallback(() => {
    setIsAccountSettingsOpen(false);
    setPendingJoinError(null);
    setPendingJoinCode(null);
    setPendingTreeUsername(null);
    prevAccountUidRef.current = null;
    setAccount(null);
    setAccountDeletedNotice(true);
    setRoute({ view: 'dashboard' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const activeScene = getSceneById(sceneId);
  const sceneThemeStyle = useMemo(
    () => getSceneCssVariables(activeScene) as CSSProperties,
    [activeScene],
  );
  const activeTab: ActiveNavTab = route.view === 'tree' ? 'tree' : 'draws';

  return (
    <div
      className="relative min-h-screen w-full"
      data-scenic={isScenicMode ? 'true' : 'false'}
      data-scene-theme={activeScene.id}
      style={sceneThemeStyle}
    >
      {/* Fixed Full-Screen Snow Globe Stage with Cross-Fade & Scenic Scene Selector */}
      <SnowGlobeStage
        scene={activeScene}
        density={density}
        shakeCount={shakeCount}
        isAuroraActive={isAuroraActive}
        onSelectScene={handleSelectScene}
        showSceneDock={isScenicMode}
      />

      {/* Secret 10x Shake Easter Egg: Aurora Borealis & Golden Sleigh (lazy-loaded on trigger) */}
      {isAuroraActive && (
        <Suspense fallback={null}>
          <AuroraEasterEggOverlay
            active={isAuroraActive}
            activationCount={auroraActivationCount}
            onDismiss={dismissAuroraEasterEgg}
          />
        </Suspense>
      )}

      {/* Floating Frost Control Bar & Navigation */}
      <FrostBar
        activeScene={activeScene}
        density={density}
        isScenicMode={isScenicMode}
        account={account}
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onOpenAccountSettings={() => setIsAccountSettingsOpen(true)}
        onSignOut={handleSignOut}
        onSelectScene={handleSelectScene}
        onShakeGlobe={handleShakeButtonClick}
        onToggleScenicMode={() => setIsScenicMode((prev) => !prev)}
        onCycleDensity={handleCycleDensity}
        onBrandClick={handleBrandClick}
      />

      {/* Account Settings & Account Closure Modal (lazy-loaded on open) */}
      {account && isAccountSettingsOpen && (
        <Suspense fallback={null}>
          <AccountSettingsModal
            key={account.uid}
            isOpen={isAccountSettingsOpen}
            account={account}
            onClose={() => setIsAccountSettingsOpen(false)}
            onAccountUpdated={handleAccountUpdated}
            onAccountDeleted={handleAccountDeleted}
          />
        </Suspense>
      )}

      {/* Main Content Layer — smoothly fades out during "Manzarayı İzle" (Scenic Mode) */}
      <main
        aria-hidden={isScenicMode}
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        className={`relative z-20 min-h-screen ${
          account
            ? 'pt-[calc(7.25rem+env(safe-area-inset-top))] sm:pt-[calc(4.5rem+env(safe-area-inset-top))] xl:pt-[env(safe-area-inset-top)]'
            : 'pt-[calc(4.5rem+env(safe-area-inset-top))] sm:pt-[calc(3.75rem+env(safe-area-inset-top))] xl:pt-[env(safe-area-inset-top)]'
        } transition-all duration-500 ease-out ${
          isScenicMode
            ? 'opacity-0 scale-95 pointer-events-none select-none'
            : 'opacity-100'
        }`}
      >
        <ErrorBoundary>
          {!isFirebaseConfigured ? (
            <FirebaseSetupCard missingKeys={missingFirebaseEnvKeys} />
          ) : !authReady ? (
            <div className="w-full max-w-md mx-auto pt-28 pb-16 px-4">
              <FrostCard className="p-8 text-center">
                <p className="font-display text-2xl font-semibold text-[var(--panel-ink,#0F172A)]">
                  {t('common.loadingGlobe')}
                </p>
              </FrostCard>
            </div>
          ) : !account ? (
            <AuthView
              pendingJoinCode={pendingJoinCode}
              pendingTreeUsername={pendingTreeUsername}
              accountDeletedNotice={accountDeletedNotice}
              onDismissAccountDeletedNotice={() => setAccountDeletedNotice(false)}
              onAuthenticated={(nextAccount) => {
                setAccountDeletedNotice(false);
                setAccount(nextAccount);
              }}
            />
          ) : isJoiningPendingInvite ? (
            <div className="w-full max-w-md mx-auto pt-28 pb-16 px-4">
              <FrostCard className="p-8 text-center">
                <p className="font-display text-2xl font-semibold text-[var(--panel-ink,#0F172A)]">
                  {t('dashboard.joiningRoom')}
                </p>
              </FrostCard>
            </div>
          ) : (
            <Suspense
              fallback={
                <div className="w-full max-w-md mx-auto pt-28 pb-16 px-4">
                  <FrostCard className="p-8 text-center">
                    <p className="font-display text-2xl font-semibold text-[var(--panel-ink,#0F172A)]">
                      {t('common.loadingGlobe')}
                    </p>
                  </FrostCard>
                </div>
              }
            >
              {route.view === 'tree' ? (
                <TreeView
                  key={`${account.uid}:${route.target.uid || route.target.username}`}
                  account={account}
                  target={route.target}
                  snowDensity={density}
                  onChangeSnowDensity={setDensity}
                  onBackToDraws={() => setRoute({ view: 'dashboard' })}
                />
              ) : route.view === 'draw-room' ? (
                <DrawRoomView
                  key={`${account.uid}:${route.drawId}`}
                  account={account}
                  drawId={route.drawId}
                  scene={activeScene}
                  onBackToDashboard={() => setRoute({ view: 'dashboard' })}
                  onOpenTree={(target) => setRoute({ view: 'tree', target })}
                  onTriggerVortex={() => triggerShakeGlobe(false)}
                />
              ) : (
                <DashboardView
                  key={account.uid}
                  account={account}
                  initialJoinError={pendingJoinError}
                  onAccountUpdated={handleAccountUpdated}
                  onOpenDrawRoom={(drawId) => setRoute({ view: 'draw-room', drawId })}
                  onOpenMyTree={() =>
                    setRoute({
                      view: 'tree',
                      target: {
                        uid: account.uid,
                        username: account.username,
                        displayName: account.displayName,
                      },
                    })
                  }
                />
              )}
            </Suspense>
          )}
        </ErrorBoundary>
      </main>
    </div>
  );
}
