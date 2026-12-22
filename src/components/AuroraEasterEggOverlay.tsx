import { Sparkles, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getEasterEggWish } from '../lib/shakeEasterEgg';

interface AuroraEasterEggOverlayProps {
  active: boolean;
  activationCount: number;
  onDismiss: () => void;
}

/**
 * Secret Nordic Frost Easter Egg:
 * Triggered when "Küreyi Salla" is clicked 10 times consecutively.
 * Renders undulating Northern Lights (Aurora Borealis), shooting wishes,
 * a golden Santa sleigh flyby across the sky, and a warm keepsake fortune card.
 */
export function AuroraEasterEggOverlay({
  active,
  activationCount,
  onDismiss,
}: AuroraEasterEggOverlayProps) {
  const { t } = useTranslation();

  if (!active) return null;

  const wishIndex = Math.max(0, activationCount - 1) % 6;
  const wishText = t(`common.easterEgg.wishes.${wishIndex}`, {
    defaultValue: getEasterEggWish(activationCount),
  });

  return (
    <div
      data-testid="aurora-easter-egg"
      role="region"
      aria-label={t('common.easterEgg.regionAria')}
      className="fixed inset-0 z-35 pointer-events-none overflow-hidden"
    >
      {/* 1. Undulating Northern Lights (Aurora Borealis) Silk Curtains */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[58vh] overflow-hidden animate-aurora-fade-in"
      >
        <div
          className="animate-aurora-wave-a absolute -top-16 -left-[15%] w-[130%] h-[46vh] blur-3xl opacity-75"
          style={{
            background:
              'linear-gradient(108deg, rgba(16,185,129,0) 6%, rgba(52,211,153,0.52) 26%, rgba(56,189,248,0.48) 52%, rgba(168,85,247,0.42) 76%, rgba(254,240,138,0) 94%)',
          }}
        />
        <div
          className="animate-aurora-wave-b absolute -top-10 -right-[12%] w-[125%] h-[38vh] blur-2xl opacity-65"
          style={{
            background:
              'linear-gradient(252deg, rgba(254,240,138,0) 8%, rgba(253,224,71,0.34) 28%, rgba(45,212,191,0.5) 54%, rgba(99,102,241,0.38) 78%, rgba(56,189,248,0) 95%)',
          }}
        />
        <div
          className="animate-aurora-shimmer absolute inset-x-0 top-0 h-[34vh] opacity-50"
          style={{
            background:
              'radial-gradient(ellipse 75% 60% at 50% 8%, rgba(254,249,195,0.42) 0%, rgba(52,211,153,0.18) 45%, rgba(15,23,42,0) 80%)',
          }}
        />
      </div>

      {/* 2. Shooting Golden Wishes */}
      <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
        <span
          className="animate-shooting-star-a absolute top-[12%] left-[12%] w-28 h-[2px] rounded-full"
          style={{
            background:
              'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(254,240,138,0.85) 75%, #FFFFFF 100%)',
            boxShadow: '0 0 12px rgba(254,240,138,0.9)',
          }}
        />
        <span
          className="animate-shooting-star-b absolute top-[20%] left-[44%] w-24 h-[2px] rounded-full"
          style={{
            background:
              'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(167,243,208,0.85) 75%, #FFFFFF 100%)',
            boxShadow: '0 0 12px rgba(110,231,183,0.9)',
          }}
        />
      </div>

      {/* 3. Golden Celestial Santa Sleigh & Reindeer Flyby */}
      <div
        aria-hidden="true"
        key={`sleigh-${activationCount}`}
        className="animate-easter-sleigh-flyby absolute top-[14%] sm:top-[16%] left-0 w-44 sm:w-56 drop-shadow-[0_0_16px_rgba(254,240,138,0.85)]"
      >
        <svg viewBox="0 0 260 72" fill="none" className="w-full h-auto">
          <defs>
            <linearGradient id="easter-gold-trail" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#FEF08A" stopOpacity="0" />
              <stop offset="55%" stopColor="#FDE047" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.95" />
            </linearGradient>
            <linearGradient id="easter-sleigh-body" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FDE68A" />
              <stop offset="100%" stopColor="#D97706" />
            </linearGradient>
          </defs>

          {/* Stardust comet trail */}
          <path
            d="M4 44 Q42 36 86 42"
            stroke="url(#easter-gold-trail)"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <circle cx="24" cy="36" r="2.2" fill="#FEF08A" opacity="0.85" />
          <circle cx="48" cy="48" r="1.8" fill="#FFFFFF" opacity="0.9" />
          <circle cx="66" cy="33" r="2.6" fill="#A7F3D0" opacity="0.85" />

          {/* Sleigh runners & golden carriage */}
          <path
            d="M84 54 Q108 58 134 52 Q142 50 144 44"
            stroke="#FEF3C7"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path
            d="M90 36 L132 36 Q137 46 126 50 L96 50 Q86 46 90 36 Z"
            fill="url(#easter-sleigh-body)"
            stroke="#78350F"
            strokeWidth="1.5"
          />
          {/* Gift sack & Santa silhouette */}
          <circle cx="101" cy="32" r="7.5" fill="#DC2626" stroke="#7F1D1D" strokeWidth="1.2" />
          <circle cx="116" cy="27" r="5.5" fill="#FEF3C7" stroke="#78350F" strokeWidth="1.2" />
          <path d="M111 24 Q116 14 123 23 Z" fill="#DC2626" />
          <circle cx="123" cy="22" r="2" fill="#FFFFFF" />

          {/* Golden reins */}
          <path
            d="M126 35 Q154 39 180 33 M126 37 Q178 44 218 33"
            stroke="#FEF08A"
            strokeWidth="1.3"
            opacity="0.85"
          />

          {/* Reindeer 1 (rear) */}
          <g transform="translate(164, 24)">
            <ellipse cx="14" cy="14" rx="10" ry="5.5" fill="#FDE68A" stroke="#78350F" strokeWidth="1.2" />
            <circle cx="25" cy="9" r="3.6" fill="#FDE68A" stroke="#78350F" strokeWidth="1.2" />
            <path d="M25 5 L28 0 M26 4 L23 1" stroke="#FEF3C7" strokeWidth="1.3" strokeLinecap="round" />
            <path d="M8 18 L5 26 M19 18 L24 25" stroke="#78350F" strokeWidth="1.4" strokeLinecap="round" />
          </g>

          {/* Reindeer 2 (lead — glowing Rudolph nose) */}
          <g transform="translate(204, 18)">
            <ellipse cx="14" cy="14" rx="10.5" ry="5.5" fill="#FEF3C7" stroke="#78350F" strokeWidth="1.2" />
            <circle cx="26" cy="9" r="3.8" fill="#FEF3C7" stroke="#78350F" strokeWidth="1.2" />
            <path d="M26 5 L29 -1 M27 4 L23 0" stroke="#FDE047" strokeWidth="1.4" strokeLinecap="round" />
            <path d="M8 18 L4 26 M20 18 L26 24" stroke="#78350F" strokeWidth="1.4" strokeLinecap="round" />
            <circle cx="30" cy="9" r="2.2" fill="#FB7185" />
            <circle cx="30" cy="9" r="4.8" fill="#FB7185" opacity="0.35" />
          </g>
        </svg>
      </div>

      {/* 4. Floating Secret Keepsake Card (Bottom-Center) */}
      <div className="fixed bottom-5 sm:bottom-7 inset-x-4 flex justify-center pointer-events-none">
        <div
          role="status"
          aria-live="polite"
          data-testid="aurora-easter-egg-card"
          className="pointer-events-auto animate-micro-pop relative w-full max-w-md rounded-2xl bg-slate-950/88 backdrop-blur-xl border border-amber-200/55 shadow-[0_20px_54px_rgba(15,23,42,0.52),0_0_28px_rgba(52,211,153,0.28)] px-5 py-4 text-left text-white"
        >
          <div className="flex items-start gap-3">
            <div
              aria-hidden="true"
              className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-300/30 via-sky-300/25 to-amber-300/35 border border-amber-200/50 flex items-center justify-center shrink-0 mt-0.5"
            >
              <Sparkles className="w-5 h-5 text-amber-200" />
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold tracking-wider uppercase text-emerald-300">
                  {t('common.easterEgg.badge')}
                </p>
                <button
                  type="button"
                  onClick={onDismiss}
                  data-testid="aurora-easter-egg-close"
                  aria-label={t('common.easterEgg.closeAria')}
                  className="inline-flex items-center justify-center w-6 h-6 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-semibold text-amber-100 leading-tight">
                {t('common.easterEgg.title')}
              </h2>
              <p className="text-xs sm:text-sm text-slate-100/90 leading-relaxed">
                {wishText}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
