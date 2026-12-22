import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  Bookmark,
  Check,
  Copy,
  Gift,
  Loader2,
  Package,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Tag,
} from 'lucide-react';
import {
  GIFT_STYLE_CATEGORIES,
  fetchGiftIdeas,
  type GiftAdviceSource,
  type GiftIdea,
  type GiftStyleCategoryId,
} from '../lib/giftAdvisor';
import { translateError } from '../lib/i18n';
import { containsUnsafePayload, sanitizePlainText } from '../lib/sanitize';

interface GiftAdvisorPanelProps {
  assignmentKey: string;
  drawId: string;
  budget: string;
  receiverClue: string;
}

export default function GiftAdvisorPanel({
  assignmentKey,
  drawId,
  budget,
  receiverClue,
}: GiftAdvisorPanelProps) {
  const { t } = useTranslation();

  const [giftStatus, setGiftStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [giftIdeas, setGiftIdeas] = useState<GiftIdea[]>([]);
  const [giftSource, setGiftSource] = useState<GiftAdviceSource | null>(null);
  const [giftError, setGiftError] = useState<string | null>(null);
  const [selectedStyleCategory, setSelectedStyleCategory] =
    useState<GiftStyleCategoryId>('all');
  const [customGiftHint, setCustomGiftHint] = useState<string>('');
  const [variationIndex, setVariationIndex] = useState<number>(0);
  const [seenGiftTitles, setSeenGiftTitles] = useState<string[]>([]);
  const [savedGiftIdeas, setSavedGiftIdeas] = useState<GiftIdea[]>([]);
  const [copiedIdeaTitle, setCopiedIdeaTitle] = useState<string | null>(null);

  const inFlightRef = useRef(false);

  useEffect(() => {
    setGiftStatus('idle');
    setGiftIdeas([]);
    setGiftSource(null);
    setGiftError(null);
    setVariationIndex(0);
    setSeenGiftTitles([]);
    inFlightRef.current = false;
  }, [assignmentKey]);

  const requestGiftIdeas = async (options?: {
    nextCategory?: GiftStyleCategoryId;
    nextVariation?: number;
    resetExclusion?: boolean;
  }) => {
    if (inFlightRef.current || giftStatus === 'loading') return;
    if (containsUnsafePayload(customGiftHint)) {
      setGiftError(t('errors.UNSAFE_TEXT'));
      setGiftStatus('error');
      return;
    }
    const cleanedCustomHint = sanitizePlainText(customGiftHint, 140, false);
    const activeCategory = options?.nextCategory ?? selectedStyleCategory;
    const nextVar =
      options?.nextVariation ?? (giftStatus === 'ready' ? variationIndex + 1 : 0);
    const excludeList = options?.resetExclusion ? [] : seenGiftTitles.slice(-8);

    inFlightRef.current = true;
    setGiftStatus('loading');
    setGiftError(null);

    try {
      const result = await fetchGiftIdeas({
        drawId,
        budget,
        receiverClue,
        styleCategory: activeCategory,
        customHint: cleanedCustomHint,
        variationIndex: nextVar,
        excludeTitles: excludeList,
      });

      if (result.ok) {
        setGiftIdeas(result.ideas);
        setGiftSource(result.source);
        setVariationIndex(nextVar);
        setSeenGiftTitles((prev) => {
          const merged = [
            ...(options?.resetExclusion ? [] : prev),
            ...result.ideas.map((i) => i.title),
          ];
          return Array.from(new Set(merged)).slice(-16);
        });
        setGiftStatus('ready');
      } else {
        setGiftError(
          translateError(
            result.code ? { code: result.code } : new Error(result.error),
            t,
            'GIFT_IDEAS_FAILED',
          ),
        );
        setGiftStatus('error');
      }
    } finally {
      inFlightRef.current = false;
    }
  };

  const handleSuggestGifts = async () => {
    await requestGiftIdeas();
  };

  const handleSelectStyleCategory = async (categoryId: GiftStyleCategoryId) => {
    if (inFlightRef.current || giftStatus === 'loading') return;
    setSelectedStyleCategory(categoryId);
    if (giftStatus === 'ready') {
      await requestGiftIdeas({
        nextCategory: categoryId,
        nextVariation: 0,
        resetExclusion: true,
      });
    }
  };

  const handleToggleSaveIdea = (idea: GiftIdea) => {
    setSavedGiftIdeas((prev) => {
      const exists = prev.some((item) => item.title === idea.title);
      if (exists) {
        return prev.filter((item) => item.title !== idea.title);
      }
      return [...prev, idea];
    });
  };

  const handleCopyGiftIdea = async (idea: GiftIdea) => {
    const summary = [
      `🎁 ${idea.title}${idea.priceEstimate ? ` (${idea.priceEstimate})` : ''}`,
      idea.reason,
      idea.wrappingTip ? `${t('draw.reveal.presentationTipLabel')} ${idea.wrappingTip}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard.writeText(summary);
      setCopiedIdeaTitle(idea.title);
      window.setTimeout(() => {
        setCopiedIdeaTitle((curr) => (curr === idea.title ? null : curr));
      }, 2000);
    } catch {
      // Ignore clipboard permission failure
    }
  };

  return (
    <section
      aria-labelledby="gift-advisor-heading"
      data-testid="gift-advisor-section"
      className="rounded-2xl bg-[var(--panel-surface,rgba(255,255,255,0.86))] border border-[var(--panel-input-border,#CBD5E1)] p-4 sm:p-6 space-y-4 transition-colors duration-300"
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3
              id="gift-advisor-heading"
              className="font-display text-xl sm:text-2xl font-semibold text-[var(--panel-ink,#0F172A)] flex items-center gap-2"
            >
              <Gift className="w-5 h-5 text-[var(--panel-accent,#0284C7)] shrink-0" aria-hidden="true" />
              <span>{t('draw.reveal.advisorTitle')}</span>
            </h3>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-semibold bg-[var(--panel-accent-soft,#E0F2FE)] text-[var(--panel-accent,#0284C7)] border border-[var(--panel-accent-border,#BAE6FD)]">
              <Sparkles className="w-3 h-3" aria-hidden="true" />
              <span>{t('draw.reveal.advisorBadge')}</span>
            </span>
          </div>
          <p className="text-xs text-[var(--panel-ink-muted,#475569)] flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--panel-accent,#0284C7)] shrink-0" aria-hidden="true" />
            <span>
              {t('draw.reveal.advisorPrivacyNote', { budget })}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={handleSuggestGifts}
          disabled={giftStatus === 'loading'}
          data-testid="suggest-gifts-button"
          style={{ backgroundColor: 'var(--panel-accent, #0284C7)' }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold text-white hover:opacity-90 disabled:opacity-65 shadow-xs transition-all cursor-pointer shrink-0"
        >
          {giftStatus === 'loading' ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>{t('draw.reveal.preparingIdeas')}</span>
            </>
          ) : giftStatus === 'ready' ? (
            <>
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t('draw.reveal.suggestNewIdeasBtn')}</span>
            </>
          ) : (
            <span>{t('draw.reveal.generateIdeasBtn')}</span>
          )}
        </button>
      </div>

      {/* Interactive Style Category Filter Pills */}
      <div className="space-y-2 pt-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--panel-ink-secondary,#334155)]">
            {t('draw.reveal.chooseGiftStyle')}
          </span>
          {selectedStyleCategory !== 'all' && (
            <button
              type="button"
              disabled={giftStatus === 'loading'}
              onClick={() => handleSelectStyleCategory('all')}
              className="text-[11px] font-semibold text-[var(--panel-accent,#0284C7)] hover:underline cursor-pointer disabled:opacity-50"
            >
              {t('draw.reveal.resetFilter')}
            </button>
          )}
        </div>
        <div
          className="flex flex-wrap gap-1.5"
          role="group"
          aria-label={t('draw.reveal.styleCategoriesAria')}
          data-testid="gift-style-category-list"
        >
          {GIFT_STYLE_CATEGORIES.map((cat) => {
            const isSelected = selectedStyleCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                disabled={giftStatus === 'loading'}
                data-testid={`gift-category-${cat.id}`}
                aria-pressed={isSelected}
                onClick={() => handleSelectStyleCategory(cat.id)}
                style={
                  isSelected
                    ? {
                        backgroundColor: 'var(--panel-accent, #0284C7)',
                        borderColor: 'var(--panel-accent, #0284C7)',
                      }
                    : undefined
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer disabled:opacity-50 ${
                  isSelected
                    ? 'text-white shadow-2xs'
                    : 'bg-[var(--panel-surface-strong,#FFFFFF)] hover:bg-[var(--panel-accent-soft,#E0F2FE)] text-[var(--panel-ink,#0F172A)] border-[var(--panel-input-border,#CBD5E1)]'
                }`}
              >
                <span aria-hidden="true">{cat.emoji}</span>
                <span>{t(`draw.styleCategories.${cat.id}`)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Optional Extra Refinement Input */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <div className="relative flex-1">
          <input
            type="text"
            maxLength={140}
            value={customGiftHint}
            onChange={(e) => setCustomGiftHint(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                requestGiftIdeas({ nextVariation: 0, resetExclusion: true });
              }
            }}
            data-testid="gift-custom-hint-input"
            placeholder={t('draw.reveal.customHintPlaceholder')}
            className="w-full rounded-xl bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] focus:border-[var(--panel-accent,#0284C7)] px-3.5 py-2 text-xs text-[var(--panel-ink,#0F172A)] placeholder:text-[var(--panel-ink-muted,#64748B)]/80 focus:outline-none focus:ring-2 focus:ring-[var(--panel-accent)]/20"
          />
        </div>
        {customGiftHint.trim().length > 0 && (
          <button
            type="button"
            disabled={giftStatus === 'loading'}
            onClick={() =>
              requestGiftIdeas({ nextVariation: 0, resetExclusion: true })
            }
            data-testid="apply-custom-gift-hint-button"
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-[var(--panel-ink,#0F172A)] bg-[var(--panel-accent-soft,#E0F2FE)] hover:opacity-90 border border-[var(--panel-accent-border,#7DD3FC)] transition-colors cursor-pointer shrink-0 disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5 text-[var(--panel-accent,#0284C7)]" aria-hidden="true" />
            <span>{t('draw.reveal.refreshByHintBtn')}</span>
          </button>
        )}
      </div>

      {giftStatus === 'error' && giftError && (
        <div
          role="alert"
          className="rounded-xl bg-[var(--panel-surface-soft,#F0F9FF)] border border-[var(--panel-accent-border,#7DD3FC)] px-3.5 py-3 text-xs text-[var(--panel-ink,#0F172A)] flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 text-[var(--panel-accent,#0284C7)] shrink-0 mt-0.5" aria-hidden="true" />
          <span>{giftError}</span>
        </div>
      )}

      {giftStatus === 'ready' && giftIdeas.length > 0 && (
        <div className="space-y-3 pt-1" data-testid="gift-ideas-list">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {giftIdeas.map((idea, index) => {
              const isSaved = savedGiftIdeas.some(
                (item) => item.title === idea.title,
              );
              const isCopied = copiedIdeaTitle === idea.title;

              return (
                <article
                  key={`${idea.title}-${index}`}
                  data-testid={`gift-idea-card-${index}`}
                  className="rounded-2xl bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] p-4 flex flex-col justify-between gap-3 shadow-[0_4px_14px_rgba(15,23,42,0.04)] transition-all hover:border-[var(--panel-accent-border,#7DD3FC)]"
                >
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[11px] font-bold text-[var(--panel-accent,#0284C7)] bg-[var(--panel-accent-soft,#E0F2FE)] px-2 py-0.5 rounded-md">
                          0{index + 1}
                        </span>
                        {idea.category && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--panel-ink-secondary,#334155)] bg-slate-100 px-2 py-0.5 rounded-md">
                            <Tag className="w-3 h-3 text-[var(--panel-accent,#0284C7)]" aria-hidden="true" />
                            <span>{idea.category}</span>
                          </span>
                        )}
                      </div>

                      {idea.priceEstimate && (
                        <span className="font-mono text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                          {idea.priceEstimate}
                        </span>
                      )}
                    </div>

                    <div className="space-y-1">
                      <h4 className="text-sm sm:text-base font-semibold text-[var(--panel-ink,#0F172A)] leading-snug">
                        {idea.title}
                      </h4>
                      <p className="text-xs text-[var(--panel-ink-muted,#475569)] leading-relaxed">
                        {idea.reason}
                      </p>
                    </div>

                    {idea.wrappingTip && (
                      <div className="rounded-xl bg-[var(--panel-surface-soft,#F0F9FF)]/90 border border-[var(--panel-accent-border,#BAE6FD)]/70 px-3 py-2 text-[11px] text-[var(--panel-ink-secondary,#334155)] flex items-start gap-2">
                        <Package className="w-3.5 h-3.5 text-[var(--panel-accent,#0284C7)] shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                          <strong className="font-semibold text-[var(--panel-ink,#0F172A)]">
                            {t('draw.reveal.presentationTipLabel')}
                          </strong>{' '}
                          {idea.wrappingTip}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-[var(--panel-divider,rgba(203,213,225,0.5))] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyGiftIdea(idea)}
                      data-testid={`copy-gift-idea-${index}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-[var(--panel-ink-secondary,#334155)] hover:bg-[var(--panel-surface-soft,#F0F9FF)] transition-colors cursor-pointer"
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                          <span className="text-emerald-700">{t('common.copied')}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-[var(--panel-accent,#0284C7)]" aria-hidden="true" />
                          <span>{t('draw.reveal.copyIdeaBtn')}</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleSaveIdea(idea)}
                      data-testid={`save-gift-idea-${index}`}
                      aria-pressed={isSaved}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                        isSaved
                          ? 'bg-amber-50 text-amber-900 border border-amber-300'
                          : 'text-[var(--panel-ink-secondary,#334155)] hover:bg-[var(--panel-surface-soft,#F0F9FF)]'
                      }`}
                    >
                      <Bookmark
                        className={`w-3.5 h-3.5 ${
                          isSaved
                            ? 'fill-amber-400 text-amber-600'
                            : 'text-[var(--panel-ink-muted,#64748B)]'
                        }`}
                        aria-hidden="true"
                      />
                      <span>
                        {isSaved
                          ? t('draw.reveal.inMyListBtn')
                          : t('draw.reveal.addToMyListBtn')}
                      </span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--panel-ink-muted,#64748B)]">
            <span>{t('draw.reveal.bookmarkTip')}</span>
            <span>
              {giftSource === 'gemini'
                ? t('draw.reveal.sourceGemini')
                : t('draw.reveal.sourceBuiltin')}
            </span>
          </div>
        </div>
      )}

      {savedGiftIdeas.length > 0 && (
        <div
          data-testid="saved-gift-ideas-panel"
          className="rounded-2xl bg-amber-50/75 border border-amber-200/90 p-3.5 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-amber-950 flex items-center gap-1.5">
              <Bookmark className="w-3.5 h-3.5 fill-amber-400 text-amber-600" aria-hidden="true" />
              <span>
                {t('draw.reveal.savedIdeasTitle', { count: savedGiftIdeas.length })}
              </span>
            </span>
            <button
              type="button"
              onClick={() => setSavedGiftIdeas([])}
              className="text-[11px] font-semibold text-amber-800 hover:underline cursor-pointer"
            >
              {t('draw.reveal.clearListBtn')}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {savedGiftIdeas.map((saved) => (
              <span
                key={saved.title}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-amber-200 text-xs font-medium text-slate-900 shadow-2xs"
              >
                <span>{saved.title}</span>
                {saved.priceEstimate && (
                  <span className="font-mono text-[10px] text-emerald-700">
                    ({saved.priceEstimate})
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => handleToggleSaveIdea(saved)}
                  aria-label={t('draw.reveal.removeFromSavedAria', {
                    title: saved.title,
                  })}
                  className="text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
