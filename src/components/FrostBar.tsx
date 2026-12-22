import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import {
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  Gift,
  Globe,
  LogOut,
  Settings,
  Snowflake,
  Sparkles,
  TreePine,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { UserAccount } from '../lib/drawService';
import {
  LANGUAGE_META,
  SUPPORTED_LANGUAGES,
  getActiveLanguage,
  setAppLanguage,
  type SupportedLanguage,
} from '../lib/i18n';
import type { SceneDefinition, SceneId } from '../lib/scenes';
import { MusicBoxControl } from './MusicBoxControl';
import { SceneSwitcher } from './SceneSwitcher';
import type { SnowDensity } from './SnowCanvas';

export type ActiveNavTab = 'draws' | 'tree';

interface FrostBarProps {
  activeScene: SceneDefinition;
  density: SnowDensity;
  isScenicMode: boolean;
  account: UserAccount | null;
  activeTab: ActiveNavTab;
  onSelectTab: (tab: ActiveNavTab) => void;
  onOpenAccountSettings: () => void;
  onSignOut: () => void;
  onSelectScene: (sceneId: SceneId) => void;
  onShakeGlobe: () => void;
  onToggleScenicMode: () => void;
  onCycleDensity: () => void;
  onBrandClick: () => void;
}

interface LanguageSelectorDropdownProps {
  activeLang: SupportedLanguage;
  label: string;
  variant?: 'bar' | 'scenic';
  testIdPrefix?: string;
}

function LanguageSelectorDropdown({
  activeLang,
  label,
  variant = 'bar',
  testIdPrefix = '',
}: LanguageSelectorDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const currentMeta = LANGUAGE_META[activeLang] || LANGUAGE_META.tr;

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const focusOptionAtIndex = (index: number) => {
    const count = SUPPORTED_LANGUAGES.length;
    const normalizedIndex = ((index % count) + count) % count;
    window.requestAnimationFrame(() => {
      optionRefs.current[normalizedIndex]?.focus();
    });
  };

  const handleTriggerKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    const activeIndex = Math.max(0, SUPPORTED_LANGUAGES.indexOf(activeLang));
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setIsOpen(true);
      focusOptionAtIndex(isOpen ? activeIndex + 1 : activeIndex);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setIsOpen(true);
      focusOptionAtIndex(isOpen ? activeIndex - 1 : activeIndex);
    }
  };

  const handleOptionKeyDown = (
    event: ReactKeyboardEvent<HTMLButtonElement>,
    index: number,
    lng: SupportedLanguage,
  ) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      focusOptionAtIndex(index + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      focusOptionAtIndex(index - 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      focusOptionAtIndex(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      focusOptionAtIndex(SUPPORTED_LANGUAGES.length - 1);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      void setAppLanguage(lng);
      setIsOpen(false);
      triggerRef.current?.focus();
    }
  };

  const switcherTestId = testIdPrefix ? `${testIdPrefix}-lang-switcher` : 'lang-switcher';
  const menuTestId = testIdPrefix ? `${testIdPrefix}-lang-menu` : 'lang-menu';

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        data-testid={switcherTestId}
        onClick={() => setIsOpen((prev) => !prev)}
        onKeyDown={handleTriggerKeyDown}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`${label}: ${currentMeta.nativeName} (${currentMeta.code})`}
        title={`${label}: ${currentMeta.nativeName} (${currentMeta.code})`}
        style={
          variant === 'scenic'
            ? {
                backgroundColor: 'var(--panel-surface-strong, rgba(255,255,255,0.95))',
                borderColor: 'var(--panel-bar-border, rgba(255,255,255,0.95))',
              }
            : undefined
        }
        className={
          variant === 'scenic'
            ? 'inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[44px] rounded-2xl text-xs sm:text-sm font-semibold text-[var(--panel-ink,#0F172A)] border shadow-[0_12px_28px_rgba(15,23,42,0.18)] transition-all cursor-pointer whitespace-nowrap'
            : 'inline-flex items-center justify-center gap-1 px-2 sm:px-2.5 py-1.5 min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] rounded-xl text-xs font-semibold text-[var(--panel-ink,#0F172A)] bg-[var(--panel-surface,rgba(255,255,255,0.82))] hover:bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] hover:border-[var(--panel-accent-border,#7DD3FC)] shadow-xs transition-all cursor-pointer whitespace-nowrap'
        }
      >
        <Globe
          className="w-3.5 h-3.5 text-[var(--panel-accent,#0284C7)] shrink-0"
          aria-hidden="true"
        />
        <span className="font-mono text-[11px] font-bold uppercase tracking-wider">
          {currentMeta.code}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[var(--panel-ink-secondary,#334155)] shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label={label}
          data-testid={menuTestId}
          style={{
            backgroundColor: 'var(--panel-surface-strong, rgba(255, 255, 255, 0.98))',
            borderColor: 'var(--panel-bar-border, rgba(203, 213, 225, 0.92))',
          }}
          className="absolute right-0 top-full mt-2 w-48 max-w-[calc(100vw-1.5rem)] max-h-[min(22rem,calc(100dvh-7.5rem))] overflow-y-auto overscroll-contain rounded-2xl border shadow-[0_18px_40px_rgba(15,23,42,0.2)] p-1.5 z-50 space-y-0.5"
        >
          {SUPPORTED_LANGUAGES.map((lng, idx) => {
            const meta = LANGUAGE_META[lng];
            const isSelected = activeLang === lng;
            const optionTestId = testIdPrefix
              ? `${testIdPrefix}-lang-btn-${lng}`
              : `lang-btn-${lng}`;
            return (
              <button
                key={lng}
                ref={(el) => {
                  optionRefs.current[idx] = el;
                }}
                type="button"
                role="option"
                aria-selected={isSelected}
                data-testid={optionTestId}
                onClick={() => {
                  void setAppLanguage(lng);
                  setIsOpen(false);
                }}
                onKeyDown={(e) => handleOptionKeyDown(e, idx, lng)}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2.5 sm:py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer text-left ${
                  isSelected
                    ? 'bg-[var(--panel-cta-bg,#0F172A)] text-white font-semibold shadow-2xs'
                    : 'text-[var(--panel-ink,#0F172A)] hover:bg-[var(--panel-surface-soft,#F0F9FF)]'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className={`inline-flex items-center justify-center px-1.5 py-0.5 rounded-md font-mono text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                      isSelected
                        ? 'bg-white/20 text-white'
                        : 'bg-[var(--panel-accent-soft,#E0F2FE)] text-[var(--panel-accent,#0284C7)]'
                    }`}
                  >
                    {meta.code}
                  </span>
                  <span className="truncate">{meta.nativeName}</span>
                </span>
                {isSelected && (
                  <Check className="w-3.5 h-3.5 text-sky-300 shrink-0" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function FrostBar({
  activeScene,
  density,
  isScenicMode,
  account,
  activeTab,
  onSelectTab,
  onOpenAccountSettings,
  onSignOut,
  onSelectScene,
  onShakeGlobe,
  onToggleScenicMode,
  onCycleDensity,
  onBrandClick,
}: FrostBarProps) {
  const { t, i18n } = useTranslation();
  const activeLang: SupportedLanguage =
    getActiveLanguage() || (i18n.language as SupportedLanguage) || 'tr';
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isUserMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isUserMenuOpen]);

  const densityLabels: Record<SnowDensity, string> = {
    normal: t('common.snowNormalLabel'),
    intense: t('common.snowIntenseLabel'),
    off: t('common.snowOffLabel'),
  };

  return (
    <>
      {/* Main Floating Frost Bar (bg-white/75 backdrop-blur-xl with adaptive scene variables) */}
      <header
        style={{
          top: 'max(0.75rem, env(safe-area-inset-top))',
          paddingLeft: 'max(0.625rem, env(safe-area-inset-left))',
          paddingRight: 'max(0.625rem, env(safe-area-inset-right))',
        }}
        className={`fixed inset-x-0 sm:px-6 z-30 flex justify-center transition-all duration-300 ${
          isScenicMode
            ? 'opacity-0 -translate-y-3 pointer-events-none'
            : 'opacity-100 translate-y-0 pointer-events-none'
        }`}
      >
        <div
          data-testid="frost-bar-panel"
          style={{
            backgroundColor: 'var(--panel-bar-bg, rgba(255, 255, 255, 0.78))',
            borderColor: 'var(--panel-bar-border, rgba(255, 255, 255, 0.88))',
          }}
          className="relative pointer-events-auto w-full max-w-6xl rounded-2xl bg-white/75 backdrop-blur-xl border shadow-[0_12px_36px_rgba(15,23,42,0.12)] px-2 sm:px-3.5 py-1.5 sm:py-2 flex flex-wrap items-center gap-x-1.5 sm:gap-x-2 gap-y-1.5 sm:gap-y-2 transition-[background-color,border-color] duration-500 overflow-visible"
        >
          {/* Mobile Row 1 wrapper (dissolves on sm+ via sm:contents so xl desktop ordering is preserved) */}
          <div className="order-1 w-full flex items-center justify-between gap-1.5 sm:contents">
            {/* Brand Logo */}
            <button
              type="button"
              onClick={onBrandClick}
              data-testid="brand-logo-button"
              className="sm:order-1 flex items-center gap-1.5 sm:gap-2 text-left group min-w-0 shrink rounded-xl py-0.5 sm:py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--panel-accent)] cursor-pointer"
            >
              <span
                aria-hidden="true"
                style={{
                  background:
                    'linear-gradient(to bottom, #FFFFFF, var(--panel-accent-soft, #E0F2FE))',
                  borderColor: 'var(--panel-accent-border, #BAE6FD)',
                  color: 'var(--panel-accent, #0284C7)',
                }}
                className="w-7 h-7 sm:w-8 sm:h-8 rounded-full border shadow-sm flex items-center justify-center group-hover:scale-105 transition-all duration-300 shrink-0"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="w-4 h-4 sm:w-4.5 sm:h-4.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="12" cy="10.5" r="7.5" />
                  <path d="M12 6.5v8M8.5 10.5h7M9.6 8.1l4.8 4.8M14.4 8.1l-4.8 4.8" />
                  <path d="M7.5 19.5h9a1 1 0 0 1 1 1v.5h-11v-.5a1 1 0 0 1 1-1Z" />
                </svg>
              </span>
              <span className="font-display text-[15px] sm:text-lg xl:text-xl font-semibold tracking-tight text-[var(--panel-ink,#0F172A)] transition-colors duration-300 truncate max-w-[140px] sm:max-w-none">
                {t('common.brandName')}
              </span>
            </button>

            <div className="flex items-center gap-1 sm:contents shrink-0">
              {/* Language Dropdown */}
              <div className="sm:order-2 sm:ml-auto xl:order-3 xl:ml-0 shrink-0">
                <LanguageSelectorDropdown
                  activeLang={activeLang}
                  label={t('common.languageLabel')}
                  variant="bar"
                />
              </div>

              {/* Authenticated User Badge & Sign Out */}
              {account && (
                <div
                  ref={userMenuRef}
                  className="sm:order-2 xl:order-5 relative flex items-center gap-1 pl-1 border-l border-[var(--panel-divider,rgba(203,213,225,0.75))] min-w-0 shrink-0"
                >
                  <button
                    type="button"
                    onClick={() => setIsUserMenuOpen((prev) => !prev)}
                    data-testid="frostbar-username-badge"
                    aria-expanded={isUserMenuOpen}
                    aria-haspopup="menu"
                    title={`${account.displayName} (@${account.username})`}
                    className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 min-h-[40px] sm:min-h-[44px] max-w-[98px] sm:max-w-[160px] rounded-xl text-xs font-mono font-semibold text-[var(--panel-accent,#0284C7)] bg-[var(--panel-accent-soft,#E0F2FE)] border border-[var(--panel-accent-border,#BAE6FD)] hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
                  >
                    <span className="truncate">@{account.username}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                        isUserMenuOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {isUserMenuOpen && (
                    <div
                      role="menu"
                      aria-label={t('account.menuButtonAria', { username: account.username })}
                      data-testid="frostbar-user-menu"
                      style={{
                        backgroundColor: 'var(--panel-surface-strong, rgba(255, 255, 255, 0.97))',
                        borderColor: 'var(--panel-bar-border, rgba(203, 213, 225, 0.9))',
                      }}
                      className="absolute right-0 top-full mt-2 w-60 max-w-[calc(100vw-1.5rem)] max-h-[min(22rem,calc(100dvh-7.5rem))] overflow-y-auto overscroll-contain rounded-2xl border shadow-[0_18px_40px_rgba(15,23,42,0.18)] p-1.5 z-50 space-y-1"
                    >
                      <div className="px-3 py-2 border-b border-[var(--panel-divider,rgba(203,213,225,0.75))]">
                        <p className="text-xs font-semibold text-[var(--panel-ink,#0F172A)] truncate">
                          {account.displayName}
                        </p>
                        <p className="text-[11px] font-mono text-[var(--panel-accent,#0284C7)] truncate">
                          @{account.username}
                        </p>
                      </div>

                      <button
                        type="button"
                        role="menuitem"
                        data-testid="frostbar-open-account-settings"
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          onOpenAccountSettings();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 sm:py-2 rounded-xl text-xs font-semibold text-[var(--panel-ink,#0F172A)] hover:bg-[var(--panel-surface-soft,#F0F9FF)] transition-colors cursor-pointer text-left"
                      >
                        <Settings className="w-3.5 h-3.5 text-[var(--panel-accent,#0284C7)] shrink-0" aria-hidden="true" />
                        <span>{t('account.menuAccountSettings')}</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        data-testid="frostbar-open-my-tree"
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          onSelectTab('tree');
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 sm:py-2 rounded-xl text-xs font-semibold text-[var(--panel-ink,#0F172A)] hover:bg-[var(--panel-surface-soft,#F0F9FF)] transition-colors cursor-pointer text-left"
                      >
                        <TreePine className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                        <span>{t('account.menuMyTree')}</span>
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={onSignOut}
                    data-testid="frostbar-signout-button"
                    aria-label={t('common.signOut')}
                    title={t('common.signOut')}
                    className="inline-flex items-center justify-center gap-1 px-2 sm:px-2.5 py-1.5 min-h-[40px] min-w-[38px] sm:min-h-[44px] sm:min-w-[44px] rounded-xl text-xs font-semibold text-rose-700 bg-[var(--panel-surface,rgba(255,255,255,0.82))] hover:bg-rose-50 border border-[var(--panel-input-border,#CBD5E1)] hover:border-rose-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="hidden sm:inline">{t('common.signOut')}</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Navigation Tabs: Full-width 2-col thumb switcher on mobile, inline on sm+/xl */}
          {account && (
            <nav
              aria-label={t('common.mainNavigation')}
              className="order-2 w-full sm:order-2 sm:w-auto xl:order-1 grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--panel-surface,rgba(255,255,255,0.82))] border border-[var(--panel-input-border,#CBD5E1)] min-w-0 max-w-full"
            >
              <button
                type="button"
                data-testid="nav-tab-draws"
                onClick={() => onSelectTab('draws')}
                aria-current={activeTab === 'draws' ? 'page' : undefined}
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'draws'
                    ? 'bg-[var(--panel-cta-bg,#0F172A)] text-white shadow-2xs'
                    : 'text-[var(--panel-ink-secondary,#334155)] hover:bg-[var(--panel-surface-soft,#F0F9FF)]'
                }`}
              >
                <Gift className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{t('common.navDraws')}</span>
              </button>

              <button
                type="button"
                data-testid="nav-tab-tree"
                onClick={() => onSelectTab('tree')}
                aria-current={activeTab === 'tree' ? 'page' : undefined}
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'tree'
                    ? 'bg-[var(--panel-cta-bg,#0F172A)] text-white shadow-2xs'
                    : 'text-[var(--panel-ink-secondary,#334155)] hover:bg-[var(--panel-surface-soft,#F0F9FF)]'
                }`}
              >
                <TreePine className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{t('common.navMyTree')}</span>
              </button>
            </nav>
          )}

          {/* Compact Winter Music Box Control */}
          <MusicBoxControl className="order-3 flex-1 min-w-0 sm:min-w-[190px] xl:order-2 xl:flex-none xl:w-auto xl:mx-auto justify-around min-[430px]:justify-start" />

          {/* Scene, Shake, Snow Density & Scenic Mode Cluster */}
          <div className="order-4 xl:order-4 flex items-center justify-end gap-1 sm:gap-1.5 shrink-0">
            <SceneSwitcher activeScene={activeScene} onSelectScene={onSelectScene} />

            <button
              type="button"
              onClick={onShakeGlobe}
              data-testid="frostbar-shake-button"
              className="inline-flex items-center justify-center gap-1.5 px-2 sm:px-2.5 py-1.5 min-h-[40px] min-w-[38px] sm:min-h-[44px] sm:min-w-[44px] rounded-xl text-xs font-medium text-[var(--panel-ink,#0F172A)] bg-[var(--panel-surface,rgba(255,255,255,0.82))] hover:bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] hover:border-[var(--panel-accent-border,#7DD3FC)] shadow-xs transition-all cursor-pointer whitespace-nowrap shrink-0"
              aria-label={t('common.shakeGlobeAria')}
              title={t('common.shakeGlobe')}
            >
              <Sparkles className="w-4 h-4 text-[var(--panel-accent,#0284C7)] transition-colors shrink-0" aria-hidden="true" />
              <span className="hidden 2xl:inline">{t('common.shakeGlobe')}</span>
            </button>

            <button
              type="button"
              onClick={onCycleDensity}
              className="inline-flex items-center justify-center gap-1 px-2 py-1.5 min-h-[40px] min-w-[38px] sm:min-h-[44px] sm:min-w-[44px] rounded-xl text-xs font-medium text-[var(--panel-ink-secondary,#334155)] bg-[var(--panel-surface,rgba(255,255,255,0.82))] hover:bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] transition-all cursor-pointer whitespace-nowrap shrink-0"
              aria-label={t('common.snowDensityAria', { label: densityLabels[density] })}
              title={densityLabels[density]}
            >
              <Snowflake
                className={`w-4 h-4 transition-colors shrink-0 ${
                  density === 'off' ? 'text-[#94A3B8]' : 'text-[var(--panel-accent,#0284C7)]'
                }`}
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={onToggleScenicMode}
              aria-pressed={isScenicMode}
              aria-label={t('common.scenicView')}
              title={t('common.scenicView')}
              className="inline-flex items-center justify-center gap-1.5 px-2 sm:px-2.5 py-1.5 min-h-[40px] min-w-[38px] sm:min-h-[44px] sm:min-w-[44px] rounded-xl text-xs font-medium text-white bg-[var(--panel-cta-bg,#0F172A)] hover:bg-[var(--panel-cta-hover,#1E293B)] transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Eye className="w-4 h-4 text-[var(--panel-cta-icon,#7DD3FC)] shrink-0" aria-hidden="true" />
              <span className="hidden 2xl:inline">{t('common.scenicView')}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Scenic Mode Top-Right Actions (safe-area aware with >=44px mobile touch targets) */}
      {isScenicMode && (
        <div
          style={{
            top: 'max(0.75rem, env(safe-area-inset-top))',
            right: 'max(0.75rem, env(safe-area-inset-right))',
          }}
          className="fixed sm:top-5 sm:right-6 z-40 flex items-center gap-2"
        >
          <LanguageSelectorDropdown
            activeLang={activeLang}
            label={t('common.languageLabel')}
            variant="scenic"
            testIdPrefix="scenic"
          />

          <button
            type="button"
            data-testid="scenic-shake-globe"
            onClick={onShakeGlobe}
            aria-label={t('common.shakeGlobeAria')}
            title={t('common.shakeGlobe')}
            style={{
              backgroundColor: 'var(--panel-surface-strong, rgba(255,255,255,0.95))',
              borderColor: 'var(--panel-bar-border, rgba(255,255,255,0.95))',
            }}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[44px] min-w-[44px] rounded-2xl text-xs sm:text-sm font-medium text-[var(--panel-ink,#0F172A)] border shadow-[0_12px_28px_rgba(15,23,42,0.18)] transition-all cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4 text-[var(--panel-accent,#0284C7)]" aria-hidden="true" />
            <span className="hidden sm:inline">{t('common.shakeGlobe')}</span>
          </button>

          <button
            type="button"
            onClick={onToggleScenicMode}
            style={{
              backgroundColor: 'var(--panel-surface-strong, rgba(255,255,255,0.95))',
              borderColor: 'var(--panel-bar-border, rgba(255,255,255,0.95))',
            }}
            className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3.5 sm:px-4 py-2 min-h-[44px] rounded-2xl text-xs sm:text-sm font-medium text-[var(--panel-ink,#0F172A)] border shadow-[0_12px_28px_rgba(15,23,42,0.18)] transition-all cursor-pointer whitespace-nowrap"
          >
            <EyeOff className="w-4 h-4 text-[var(--panel-accent,#0284C7)]" aria-hidden="true" />
            <span>{t('common.returnToUi')}</span>
          </button>
        </div>
      )}
    </>
  );
}
