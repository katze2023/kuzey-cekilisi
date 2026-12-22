import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { BookOpen, Lock, Sparkles } from 'lucide-react';
import { useNewYearCountdown } from '../lib/treeLock';
import { getTurkishSuffix } from '../lib/utils';

interface TreeCountdownBannerProps {
  isUnlocked: boolean;
  isOwnTree: boolean;
  ownerDisplayName: string;
  formattedUnlockDate: string;
  ornamentCount: number;
  onReadAllSequentially: () => void;
}

/**
 * Isolated 1-second live countdown banner so ONLY this lightweight strip
 * re-renders every second instead of the entire 2,600-line TreeView & SVG tree.
 */
export const TreeCountdownBanner = memo(function TreeCountdownBanner({
  isUnlocked,
  isOwnTree,
  ownerDisplayName,
  formattedUnlockDate,
  ornamentCount,
  onReadAllSequentially,
}: TreeCountdownBannerProps) {
  const { t } = useTranslation();
  const countdown = useNewYearCountdown();
  const effectiveUnlocked = isUnlocked && countdown.isUnlocked;

  return (
    <div
      data-testid="tree-countdown-banner"
      className="rounded-2xl bg-[var(--panel-surface-soft,#F0F9FF)] border border-[var(--panel-accent-border,#BAE6FD)] p-4 flex flex-col sm:flex-row items-center justify-between gap-4"
    >
      <div className="flex items-center gap-3 text-center sm:text-left">
        <div className="w-10 h-10 rounded-xl bg-white/90 border border-[var(--panel-accent-border,#BAE6FD)] flex items-center justify-center shrink-0 text-[var(--panel-accent,#0284C7)] shadow-2xs">
          {effectiveUnlocked ? (
            <Sparkles className="w-5 h-5 text-amber-500" aria-hidden="true" />
          ) : (
            <Lock className="w-5 h-5" aria-hidden="true" />
          )}
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--panel-accent,#0284C7)]">
            {effectiveUnlocked ? t('tree.unlockedBannerTitle') : t('tree.lockedBannerTitle')}
          </p>
          <p className="text-xs text-[var(--panel-ink-muted,#475569)]">
            {effectiveUnlocked
              ? isOwnTree
                ? t('tree.unlockedOwnerDesc')
                : t('tree.unlockedVisitorDesc', {
                    name: ownerDisplayName,
                    suffix: getTurkishSuffix(ownerDisplayName),
                  })
              : isOwnTree
                ? t('tree.lockedOwnerDesc', { unlockDate: formattedUnlockDate })
                : t('tree.lockedVisitorDesc', {
                    name: ownerDisplayName,
                    suffix: getTurkishSuffix(ownerDisplayName),
                    unlockDate: formattedUnlockDate,
                  })}
          </p>
        </div>
      </div>

      {!effectiveUnlocked ? (
        <div
          data-testid="tree-countdown-values"
          className="flex items-center gap-2 font-mono text-xs"
        >
          <div className="px-2.5 py-1.5 rounded-xl bg-white border border-[var(--panel-input-border,#CBD5E1)] text-center min-w-[54px]">
            <div className="text-sm font-bold text-[var(--panel-ink,#0F172A)]">
              {String(countdown.days).padStart(2, '0')}
            </div>
            <div className="text-[10px] text-[var(--panel-ink-muted,#475569)]">
              {t('tree.daysLabel')}
            </div>
          </div>
          <div className="px-2.5 py-1.5 rounded-xl bg-white border border-[var(--panel-input-border,#CBD5E1)] text-center min-w-[54px]">
            <div className="text-sm font-bold text-[var(--panel-ink,#0F172A)]">
              {String(countdown.hours).padStart(2, '0')}
            </div>
            <div className="text-[10px] text-[var(--panel-ink-muted,#475569)]">
              {t('tree.hoursLabel')}
            </div>
          </div>
          <div className="px-2.5 py-1.5 rounded-xl bg-white border border-[var(--panel-input-border,#CBD5E1)] text-center min-w-[54px]">
            <div className="text-sm font-bold text-[var(--panel-ink,#0F172A)]">
              {String(countdown.minutes).padStart(2, '0')}
            </div>
            <div className="text-[10px] text-[var(--panel-ink-muted,#475569)]">
              {t('tree.minutesLabel')}
            </div>
          </div>
          <div className="px-2.5 py-1.5 rounded-xl bg-white border border-[var(--panel-input-border,#CBD5E1)] text-center min-w-[54px]">
            <div className="text-sm font-bold text-[var(--panel-accent,#0284C7)]">
              {String(countdown.seconds).padStart(2, '0')}
            </div>
            <div className="text-[10px] text-[var(--panel-ink-muted,#475569)]">
              {t('tree.secondsLabel')}
            </div>
          </div>
        </div>
      ) : (
        isOwnTree &&
        ornamentCount > 0 && (
          <button
            type="button"
            onClick={onReadAllSequentially}
            data-testid="read-all-letters-button"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 shadow-xs transition-colors cursor-pointer"
          >
            <BookOpen className="w-4 h-4" aria-hidden="true" />
            <span>{t('tree.readAllLettersBtn')}</span>
          </button>
        )
      )}
    </div>
  );
});

/**
 * Isolated inline countdown text used inside the locked letter modal.
 */
export const TreeCountdownInline = memo(function TreeCountdownInline() {
  const { t } = useTranslation();
  const countdown = useNewYearCountdown();

  return (
    <span>
      {t('tree.remainingTimeLine', {
        days: countdown.days,
        hours: String(countdown.hours).padStart(2, '0'),
        minutes: String(countdown.minutes).padStart(2, '0'),
        seconds: String(countdown.seconds).padStart(2, '0'),
      })}
    </span>
  );
});
