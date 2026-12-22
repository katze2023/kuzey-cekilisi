import { useId, type ReactNode } from 'react';

interface FrostCardProps {
  children: ReactNode;
  className?: string;
}

/**
 * Scene-adaptive frosted glass container with an organic snow-cap SVG accumulation
 * whose surface tone, border, shadow, and snow highlight shift smoothly with the backdrop.
 */
export function FrostCard({ children, className = '' }: FrostCardProps) {
  const uid = useId().replace(/:/g, '');
  const fillId = `snow-cap-fill-${uid}`;
  const rimId = `snow-cap-rim-${uid}`;

  return (
    <div
      data-testid="frost-card"
      style={{
        backgroundColor: 'var(--panel-bg, rgba(255, 255, 255, 0.78))',
        borderColor: 'var(--panel-border, rgba(255, 255, 255, 0.92))',
        boxShadow: 'var(--panel-shadow, 0 20px 50px rgba(15, 23, 42, 0.12))',
      }}
      className={`relative rounded-[28px] backdrop-blur-xl border transition-[background-color,border-color,box-shadow] duration-500 ${className}`}
    >
      {/* Organic snow cap overlay along the top rim, tinted to match active scene light */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute -top-[13px] left-3 right-3 sm:left-5 sm:right-5 z-20 overflow-visible"
      >
        <svg
          viewBox="0 0 640 44"
          preserveAspectRatio="none"
          style={{
            filter: 'drop-shadow(0 5px 8px var(--snow-cap-shadow, rgba(56, 189, 248, 0.22)))',
          }}
          className="w-full h-[34px] sm:h-[38px]"
        >
          <defs>
            <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" style={{ stopColor: 'var(--snow-cap-top, #FFFFFF)' }} />
              <stop offset="72%" style={{ stopColor: 'var(--snow-cap-mid, #F8FAFC)' }} />
              <stop offset="100%" style={{ stopColor: 'var(--snow-cap-bottom, #E0F2FE)' }} />
            </linearGradient>
            <linearGradient id={rimId} x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                style={{ stopColor: 'var(--snow-cap-rim-top, #BAE6FD)' }}
                stopOpacity="0.62"
              />
              <stop
                offset="100%"
                style={{ stopColor: 'var(--snow-cap-rim-bottom, #7DD3FC)' }}
                stopOpacity="0.18"
              />
            </linearGradient>
          </defs>

          {/* Soft tinted underside shadow beneath the snow drift */}
          <path
            d="M 8 18
               C 44 5, 86 2, 134 10
               C 178 17, 212 6, 266 5
               C 322 4, 360 15, 412 12
               C 468 9, 512 2, 566 8
               C 598 11, 618 14, 632 20
               C 626 27, 608 26, 594 31
               C 578 37, 562 24, 540 25
               C 514 26, 496 36, 470 30
               C 446 24, 424 22, 396 27
               C 372 31, 354 39, 326 29
               C 296 19, 264 25, 238 33
               C 214 40, 194 25, 164 24
               C 132 23, 110 35, 84 28
               C 60 22, 36 28, 18 24
               C 12 23, 8 21, 8 18 Z"
            fill={`url(#${rimId})`}
            transform="translate(0, 3)"
          />

          {/* Main snowdrift cap */}
          <path
            d="M 8 17
               C 44 4, 86 1, 134 9
               C 178 16, 212 5, 266 4
               C 322 3, 360 14, 412 11
               C 468 8, 512 1, 566 7
               C 598 10, 618 13, 632 19
               C 626 25, 608 24, 594 29
               C 578 34, 562 22, 540 23
               C 514 24, 496 33, 470 28
               C 446 22, 424 20, 396 25
               C 372 29, 354 36, 326 27
               C 296 17, 264 23, 238 31
               C 214 37, 194 23, 164 22
               C 132 21, 110 33, 84 26
               C 60 20, 36 26, 18 22
               C 12 21, 8 19, 8 17 Z"
            fill={`url(#${fillId})`}
            stroke="rgba(255,255,255,0.92)"
            strokeWidth="1"
          />

          {/* Subtle crystalline shimmer star specks on the snow crest */}
          <g fill="#FFFFFF" opacity="0.95">
            <path d="M 104 9 L 105.4 12.2 L 108.6 13.5 L 105.4 14.8 L 104 18 L 102.6 14.8 L 99.4 13.5 L 102.6 12.2 Z" />
            <path d="M 278 7 L 279.1 9.6 L 281.7 10.7 L 279.1 11.8 L 278 14.4 L 276.9 11.8 L 274.3 10.7 L 276.9 9.6 Z" />
            <path d="M 526 7.5 L 527.3 10.5 L 530.3 11.8 L 527.3 13.1 L 526 16.1 L 524.7 13.1 L 521.7 11.8 L 524.7 10.5 Z" />
          </g>
        </svg>
      </div>

      {/* Card body content */}
      <div className="relative z-10">{children}</div>
    </div>
  );
}
