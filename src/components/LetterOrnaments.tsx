import { useTranslation } from 'react-i18next';
import { formatUnlockDate, getActiveLanguage } from '../lib/i18n';
import {
  DEFAULT_ORNAMENT_VISUAL_SIZE_PERCENT,
  TREE_UNLOCK_EPOCH_MS,
  type LetterOrnamentStyle,
} from '../lib/treeLock';

export interface LetterOrnamentMeta {
  id: LetterOrnamentStyle;
  title: string;
  subtitle: string;
  badgeColor: string;
}

export const LETTER_ORNAMENT_CATALOG: readonly LetterOrnamentMeta[] = [
  {
    id: 'wax-envelope',
    title: 'Balmumu Mühürlü Zarf',
    subtitle: 'Krem parşömen zarf, buz mavisi kurdele ve kırmızı/gümüş balmumu mühür',
    badgeColor: '#E11D48',
  },
  {
    id: 'frost-scroll',
    title: 'Buz Kurdeleli Parşömen',
    subtitle: 'Rulo yapılmış el yazısı kağıt, gümüş fiyonk ve minik buz kristali',
    badgeColor: '#0284C7',
  },
  {
    id: 'star-postcard',
    title: 'Yıldızlı Kış Kartpostalı',
    subtitle: 'Pullu nostaljik kartpostal ve tepesinde altın/gümüş yıldız askı',
    badgeColor: '#D97706',
  },
  {
    id: 'snowflake-locket',
    title: 'Kar Tanesi Mühürlü Mektup',
    subtitle: 'Altıgen kristal madalyon çerçeveli zarf ve kar kristali işlemeleri',
    badgeColor: '#0369A1',
  },
  {
    id: 'pine-tag',
    title: 'Çam Dalı & Kozalaklı Etiket',
    subtitle: 'Üzerinde minik çam dalı ve kırmızı kokina detayı olan el çizimi not',
    badgeColor: '#15803D',
  },
  {
    id: 'candle-letter',
    title: 'Işıltılı Fener Mektup',
    subtitle: 'Etrafında yumuşak sıcak krem ışık halesi olan altın kenarlı mektup',
    badgeColor: '#B45309',
  },
] as const;

export function getLetterOrnamentMeta(style: LetterOrnamentStyle): LetterOrnamentMeta {
  return (
    LETTER_ORNAMENT_CATALOG.find((item) => item.id === style) ?? LETTER_ORNAMENT_CATALOG[0]
  );
}

interface LetterOrnamentSvgProps {
  style: LetterOrnamentStyle;
  className?: string;
}

/**
 * Pure hand-drawn Nordic Frost SVG illustration for each of the 6 letter ornament designs.
 */
export function LetterOrnamentSvg({ style, className = 'w-12 h-12' }: LetterOrnamentSvgProps) {
  switch (style) {
    case 'wax-envelope':
      return (
        <svg
          viewBox="0 0 64 64"
          className={className}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          {/* Silver hanging thread & eyelet */}
          <path d="M32 2 V14" stroke="#E2E8F0" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="32" cy="14" r="2.3" fill="#F8FAFC" stroke="#64748B" strokeWidth="1.2" />
          {/* Ice-blue ribbon bow */}
          <path
            d="M32 14 C25 9, 21 15, 29 17 M32 14 C39 9, 43 15, 35 17"
            stroke="#38BDF8"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          {/* Cream parchment envelope body */}
          <rect
            x="10"
            y="18"
            width="44"
            height="32"
            rx="4.5"
            fill="#FFFBEB"
            stroke="#94A3B8"
            strokeWidth="1.8"
          />
          {/* Inner vintage border */}
          <rect
            x="13"
            y="21"
            width="38"
            height="26"
            rx="2.5"
            stroke="#CBD5E1"
            strokeWidth="0.9"
            strokeDasharray="2 2"
          />
          {/* Ice-blue ribbon cross */}
          <path d="M32 18 V50 M10 34 H54" stroke="#7DD3FC" strokeWidth="2.2" />
          {/* Envelope top flap */}
          <path
            d="M11 19 L32 36 L53 19"
            fill="#FEF3C7"
            stroke="#94A3B8"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          {/* Crimson & silver wax seal */}
          <circle cx="32" cy="35" r="6.5" fill="#E11D48" stroke="#F8FAFC" strokeWidth="1.5" />
          <circle cx="32" cy="35" r="4.3" stroke="#FDA4AF" strokeWidth="0.8" />
          {/* Tiny snowflake stamp inside seal */}
          <path
            d="M32 32 V38 M29 35 H35 M30 33 L34 37 M34 33 L30 37"
            stroke="#FFF1F2"
            strokeWidth="1.1"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'frost-scroll':
      return (
        <svg
          viewBox="0 0 64 64"
          className={className}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          {/* Hanging cord */}
          <path
            d="M32 2 L22 18 M32 2 L42 18"
            stroke="#E2E8F0"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <circle cx="32" cy="3.5" r="2" fill="#BAE6FD" stroke="#0284C7" strokeWidth="1" />
          {/* Rolled parchment cylinder */}
          <rect
            x="12"
            y="22"
            width="40"
            height="22"
            rx="6"
            fill="#F8FAFC"
            stroke="#64748B"
            strokeWidth="1.7"
          />
          {/* Left & right scroll spirals */}
          <ellipse cx="14" cy="33" rx="3.5" ry="10.5" fill="#E2E8F0" stroke="#475569" strokeWidth="1.5" />
          <ellipse cx="50" cy="33" rx="3.5" ry="10.5" fill="#FFFBEB" stroke="#475569" strokeWidth="1.5" />
          <path
            d="M14 29 C15.8 29, 15.8 37, 14 37"
            stroke="#64748B"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          {/* Handwritten script lines */}
          <path
            d="M20 28 H28 M20 33 H44 M20 38 H41"
            stroke="#94A3B8"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          {/* Silver & ice-blue central sash and bow */}
          <rect x="29" y="21" width="6" height="24" rx="1.5" fill="#38BDF8" stroke="#0284C7" strokeWidth="1.2" />
          <path
            d="M32 21 C24 13, 21 21, 29 22 M32 21 C40 13, 43 21, 35 22"
            fill="#E0F2FE"
            stroke="#0284C7"
            strokeWidth="1.5"
          />
          <path
            d="M30 45 L26 55 M34 45 L38 55"
            stroke="#38BDF8"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          {/* Mini ice crystal charm */}
          <circle cx="32" cy="33" r="4.5" fill="#FFFFFF" stroke="#0284C7" strokeWidth="1.2" />
          <path
            d="M32 30 V36 M29 33 H35"
            stroke="#0284C7"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'star-postcard':
      return (
        <svg
          viewBox="0 0 64 64"
          className={className}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          {/* Hanging thread */}
          <path d="M32 1 V8" stroke="#FDE68A" strokeWidth="1.5" strokeLinecap="round" />
          {/* Golden/silver top star hanger */}
          <path
            d="M32 6 L34.2 11.2 L39.8 11.7 L35.5 15.3 L36.8 20.8 L32 17.8 L27.2 20.8 L28.5 15.3 L24.2 11.7 L29.8 11.2 Z"
            fill="#FBBF24"
            stroke="#B45309"
            strokeWidth="1.3"
          />
          {/* Nostalgic winter postcard */}
          <rect
            x="9"
            y="21"
            width="46"
            height="31"
            rx="3.5"
            fill="#FFFBEB"
            stroke="#64748B"
            strokeWidth="1.7"
          />
          {/* Air-mail striped border accent */}
          <path
            d="M12 24 H52 M12 49 H52"
            stroke="#38BDF8"
            strokeWidth="1.4"
            strokeDasharray="4 3"
          />
          {/* Center postcard divider */}
          <path d="M33 27 V46" stroke="#CBD5E1" strokeWidth="1.2" />
          {/* Postage stamp on right */}
          <rect
            x="43"
            y="27"
            width="8"
            height="10"
            rx="1"
            fill="#E0F2FE"
            stroke="#0284C7"
            strokeWidth="1.1"
            strokeDasharray="1.5 1"
          />
          {/* Tiny pine inside stamp */}
          <path d="M47 29 L44.5 35 H49.5 Z" fill="#0284C7" />
          {/* Postmark wavy cancellation lines */}
          <path
            d="M36 31 Q38 29, 40 31 T44 31 M36 34 Q38 32, 40 34 T44 34"
            stroke="#94A3B8"
            strokeWidth="0.9"
            fill="none"
          />
          {/* Left side miniature winter sketch & script */}
          <path
            d="M15 31 H28 M15 36 H29 M15 41 H25"
            stroke="#64748B"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
          <circle cx="38" cy="42" r="2.2" fill="#F59E0B" />
        </svg>
      );

    case 'snowflake-locket':
      return (
        <svg
          viewBox="0 0 64 64"
          className={className}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          {/* Silver chain */}
          <path d="M32 2 V11" stroke="#E2E8F0" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="32" cy="11" r="2.2" fill="#E0F2FE" stroke="#0369A1" strokeWidth="1.2" />
          {/* Hexagonal crystal medallion frame */}
          <polygon
            points="32,13 50,23 50,45 32,55 14,45 14,23"
            fill="#E0F2FE"
            stroke="#0284C7"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <polygon
            points="32,16.5 46.5,25 46.5,43 32,51.5 17.5,43 17.5,25"
            fill="#F8FAFC"
            stroke="#7DD3FC"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          {/* Tucked inner mini letter */}
          <rect
            x="20"
            y="25"
            width="24"
            height="18"
            rx="2.5"
            fill="#FFFFFF"
            stroke="#0284C7"
            strokeWidth="1.4"
          />
          <path d="M20.5 26 L32 35 L43.5 26" stroke="#38BDF8" strokeWidth="1.3" />
          {/* Detailed snowflake emblem in center */}
          <circle cx="32" cy="34" r="5.5" fill="#0284C7" stroke="#FFFFFF" strokeWidth="1.2" />
          <path
            d="M32 29.8 V38.2 M27.8 34 H36.2 M29 31 L35 37 M35 31 L29 37"
            stroke="#FFFFFF"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'pine-tag':
      return (
        <svg
          viewBox="0 0 64 64"
          className={className}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          {/* Twine string */}
          <path d="M32 2 V14" stroke="#FDE68A" strokeWidth="1.6" strokeLinecap="round" />
          {/* Gift note tag with angled shoulders */}
          <path
            d="M23 13 H41 L48 22 V52 C48 54, 46.5 55.5, 44.5 55.5 H19.5 C17.5 55.5, 16 54, 16 52 V22 Z"
            fill="#FFFBEB"
            stroke="#78350F"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* Brass grommet ring */}
          <circle cx="32" cy="18" r="2.8" fill="#FEF3C7" stroke="#B45309" strokeWidth="1.5" />
          {/* Botanical pine sprig */}
          <path
            d="M22 30 Q32 25, 42 31 M25 27 L21 25 M29 26 L26 23 M35 26 L38 23 M39 28 L43 26"
            stroke="#15803D"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          {/* Small brown pinecone */}
          <ellipse cx="27" cy="31" rx="3" ry="4" fill="#92400E" stroke="#451A03" strokeWidth="1" />
          {/* Bright red kokina berries */}
          <circle cx="33" cy="29.5" r="2.4" fill="#E11D48" stroke="#FFFFFF" strokeWidth="0.7" />
          <circle cx="37" cy="31.5" r="2.2" fill="#BE123C" stroke="#FFFFFF" strokeWidth="0.7" />
          <circle cx="34.5" cy="33" r="2.1" fill="#F43F5E" stroke="#FFFFFF" strokeWidth="0.7" />
          {/* Handwritten wish lines */}
          <path
            d="M22 41 H42 M22 45.5 H39 M25 50 H36"
            stroke="#78350F"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'candle-letter':
      return (
        <svg
          viewBox="0 0 64 64"
          className={className}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          {/* Warm cream halo glow */}
          <circle cx="32" cy="35" r="25" fill="#FEF3C7" fillOpacity="0.45" />
          <circle cx="32" cy="35" r="19" fill="#FDE68A" fillOpacity="0.35" />
          {/* Golden lantern ring hanger */}
          <path d="M32 2 V10" stroke="#FBBF24" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="32" cy="12" r="3" fill="none" stroke="#D97706" strokeWidth="1.6" />
          {/* Lantern top cap */}
          <path
            d="M22 18 L32 14 L42 18 Z"
            fill="#F59E0B"
            stroke="#92400E"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          {/* Gold-bordered glowing letter card */}
          <rect
            x="13"
            y="18"
            width="38"
            height="34"
            rx="4.5"
            fill="#FFFBEB"
            stroke="#D97706"
            strokeWidth="2"
          />
          <rect
            x="16"
            y="21"
            width="32"
            height="28"
            rx="2.5"
            stroke="#F59E0B"
            strokeWidth="1"
          />
          {/* Envelope fold & warm candle flame emblem */}
          <path d="M14 19.5 L32 33 L50 19.5" stroke="#D97706" strokeWidth="1.4" />
          {/* Candle stick & glowing flame */}
          <rect x="29.5" y="38" width="5" height="8" rx="1" fill="#FEF3C7" stroke="#B45309" strokeWidth="1.1" />
          <path
            d="M32 28 C34.8 31.5, 34.8 35.8, 32 37.2 C29.2 35.8, 29.2 31.5, 32 28 Z"
            fill="#F59E0B"
            stroke="#FEF08A"
            strokeWidth="1"
          />
          <circle cx="32" cy="34" r="1.4" fill="#FFFFFF" />
        </svg>
      );
  }
}

interface TreeHangingOrnamentProps {
  letterId: string;
  style: LetterOrnamentStyle;
  slotIndex: number;
  xPercent: number;
  yPercent: number;
  visualSizePercent?: number;
  swayDelaySec: number;
  swayDurationSec: number;
  isLocked: boolean;
  isRead: boolean;
  isVisitor?: boolean;
  isNewlyAdded?: boolean;
  onClick: (letterId: string) => void;
}

/**
 * Interactive hanging letter ornament positioned on a specific pine branch slot.
 * - Outer button maintains a >=44x44px touch target centered precisely at (xPercent%, yPercent%).
 * - Inner ornament visual scales proportionally to the tree width via container query units (cqw)
 *   and carries the gentle sway rotation without double-translating.
 */
export function TreeHangingOrnament({
  letterId,
  style,
  slotIndex,
  xPercent,
  yPercent,
  visualSizePercent = DEFAULT_ORNAMENT_VISUAL_SIZE_PERCENT,
  swayDelaySec,
  swayDurationSec,
  isLocked,
  isRead,
  isVisitor = false,
  isNewlyAdded = false,
  onClick,
}: TreeHangingOrnamentProps) {
  const { t } = useTranslation();
  const meta = getLetterOrnamentMeta(style);
  const localizedTitle = t(`tree.ornaments.${style}.title`, {
    defaultValue: meta.title,
  });
  const unlockDateFormatted = formatUnlockDate(TREE_UNLOCK_EPOCH_MS, getActiveLanguage());

  return (
    <button
      type="button"
      onClick={() => onClick(letterId)}
      data-testid={`tree-ornament-${slotIndex}`}
      data-letter-id={letterId}
      data-ornament-style={style}
      data-x-percent={xPercent}
      data-y-percent={yPercent}
      style={{
        left: `${xPercent}%`,
        top: `${yPercent}%`,
      }}
      title={
        isVisitor
          ? t('tree.ornamentTooltipVisitor', { title: localizedTitle })
          : isLocked
            ? t('tree.ornamentTooltipLocked', {
                title: localizedTitle,
                unlockDate: unlockDateFormatted,
              })
            : t('tree.ornamentTooltipUnlocked', { title: localizedTitle })
      }
      aria-label={t('tree.ornamentAria', {
        title: localizedTitle,
        slot: slotIndex + 1,
      })}
      className="group absolute -translate-x-1/2 -translate-y-1/2 z-20 inline-flex items-center justify-center min-w-[44px] min-h-[44px] p-0 bg-transparent border-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 rounded-full"
    >
      <div
        data-testid={`tree-ornament-visual-${slotIndex}`}
        style={{
          width: `clamp(14px, ${visualSizePercent}cqw, 44px)`,
          height: `clamp(14px, ${visualSizePercent}cqw, 44px)`,
          animationDelay: `${swayDelaySec}s`,
          animationDuration: `${swayDurationSec}s`,
        }}
        className="relative flex items-center justify-center animate-ornament-sway"
      >
        {/* Newly hung sparkle halo */}
        {isNewlyAdded && (
          <span
            aria-hidden="true"
            className="absolute -inset-2 rounded-full bg-amber-300/50 animate-ping pointer-events-none"
          />
        )}

        {/* Soft ambient glow on hover */}
        <span
          aria-hidden="true"
          className="absolute -inset-1.5 rounded-full bg-sky-200/0 group-hover:bg-amber-200/45 group-hover:blur-md transition-all duration-300 pointer-events-none"
        />

        <div className="relative w-full h-full transition-transform duration-300 ease-out group-hover:scale-125 group-active:scale-95 drop-shadow-[0_4px_8px_rgba(15,23,42,0.38)] group-hover:drop-shadow-[0_0_14px_rgba(253,224,71,0.9)]">
          <LetterOrnamentSvg style={style} className="w-full h-full" />

          {/* Read / Unread status indicator badge (only visible to tree owner) */}
          {!isVisitor && !isLocked && isRead && (
            <span
              data-testid={`tree-ornament-read-badge-${slotIndex}`}
              title={t('tree.readBadgeTitle')}
              className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-400 text-slate-950 border border-white shadow flex items-center justify-center text-[10px] font-bold"
            >
              ★
            </span>
          )}
        </div>
      </div>
    </button>
  );
}
