import { memo, type CSSProperties } from 'react';
import {
  DEPTH_Z_INDEX,
  getActorsByDepth,
  getFigureCssMotion,
  getSceneCast,
  type FigureActor,
  type FigureDepth,
  type FigurePalette,
} from '../lib/livingFigures';
import type { SceneId } from '../lib/scenes';

interface SceneFigureLayerProps {
  sceneId: SceneId;
  depth: FigureDepth;
  isCheering: boolean;
}

interface FigureSvgProps {
  actor: FigureActor;
  palette: FigurePalette;
}

const DEPTH_OPACITY_CLASS: Record<FigureDepth, string> = {
  far: 'opacity-85',
  mid: 'opacity-95',
  near: 'opacity-100',
};

function getColors(actor: FigureActor, palette: FigurePalette) {
  return {
    primary: actor.variantPrimary ?? palette.primary,
    accent: actor.variantAccent ?? palette.accent,
    secondary: palette.secondary,
    trim: palette.trim,
    skin: palette.skin,
    ink: palette.ink,
    wood: palette.wood,
    woodDark: palette.woodDark,
    glow: palette.glow,
    shadow: palette.shadow,
  };
}

function FigureArtwork({ actor, palette }: FigureSvgProps) {
  const c = getColors(actor, palette);

  switch (actor.kind) {
    case 'santa-sleigh':
      return (
        <svg
          width="142"
          height="54"
          viewBox="-64 -34 142 54"
          fill="none"
          aria-hidden="true"
          className="overflow-visible"
        >
          {/* Golden sleigh runners */}
          <path
            d="M -46 8 Q -18 11 4 7 Q 13 5 15 -2"
            stroke={c.accent}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path d="M -34 8 L -34 1 M -6 7 L -6 0" stroke={c.accent} strokeWidth="2" />

          {/* Sleigh hull */}
          <path
            d="M -44 1 L -40 -12 Q -31 -14 -24 -7 L -6 -6 Q 6 -6 10 -15 L 13 -12 Q 12 1 0 3 L -40 4 Z"
            fill={c.primary}
            stroke={c.ink}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          {/* Decorative trim stripe */}
          <path d="M -38 -2 L 4 -2" stroke={c.accent} strokeWidth="1.5" strokeLinecap="round" />

          {/* Gift sack */}
          <ellipse cx="-29" cy="-12" rx="9" ry="7.5" fill={c.wood} stroke={c.ink} strokeWidth="1.2" />
          <rect x="-35" y="-21" width="6.5" height="6.5" rx="1" fill={c.secondary} stroke={c.ink} strokeWidth="1" />
          <rect x="-27" y="-22" width="6.5" height="6.5" rx="1" fill={c.accent} stroke={c.ink} strokeWidth="1" />

          {/* Santa seated */}
          <ellipse cx="-11" cy="-13" rx="6.5" ry="7.5" fill={c.primary} stroke={c.ink} strokeWidth="1.2" />
          <circle cx="-10" cy="-22" r="4.5" fill={c.skin} stroke={c.ink} strokeWidth="1.1" />
          <path d="M -14 -20 Q -10 -12 -5 -18 Z" fill={c.trim} />
          <path d="M -15 -24 Q -11 -33 -3 -26 Z" fill={c.primary} stroke={c.ink} strokeWidth="1" />
          <circle cx="-3" cy="-26" r="2.2" fill={c.trim} />

          {/* Reins */}
          <path d="M -4 -14 Q 14 -6 29 -12 M -4 -14 Q 26 -7 54 -13" stroke={c.accent} strokeWidth="1" />

          {/* Two galloping reindeer */}
          {[
            { rx: 32, ry: -2, legCls: 'figure-limb-a' },
            { rx: 56, ry: -4, legCls: 'figure-limb-b' },
          ].map((deer, idx) => (
            <g key={idx} transform={`translate(${deer.rx}, ${deer.ry})`}>
              <ellipse cx="0" cy="-4" rx="8.5" ry="4.6" fill={c.wood} stroke={c.ink} strokeWidth="1.1" />
              {/* Legs */}
              <g className={deer.legCls}>
                <line x1="-5" y1="0" x2="-8" y2="10" stroke={c.woodDark} strokeWidth="1.8" strokeLinecap="round" />
                <line x1="4" y1="0" x2="8" y2="9" stroke={c.woodDark} strokeWidth="1.8" strokeLinecap="round" />
              </g>
              {/* Neck & head */}
              <path d="M 6 -6 L 10 -12 L 15 -11" stroke={c.wood} strokeWidth="3.4" strokeLinecap="round" />
              <circle cx="14" cy="-12" r="3" fill={c.wood} stroke={c.ink} strokeWidth="1" />
              {idx === 1 && <circle cx="17" cy="-11.5" r="1.5" fill="#EF4444" />}
              {/* Antlers */}
              <path d="M 12 -14 L 10 -21 M 11 -18 L 7 -19 M 13 -15 L 15 -20" stroke={c.ink} strokeWidth="1" strokeLinecap="round" />
            </g>
          ))}
        </svg>
      );

    case 'santa-walker':
      return (
        <svg
          width="54"
          height="74"
          viewBox="-27 -68 54 74"
          fill="none"
          aria-hidden="true"
          className="overflow-visible"
        >
          <ellipse cx="0" cy="1" rx="14" ry="4" fill={c.shadow} />
          {/* Gift sack over back */}
          <ellipse cx="-11" cy="-28" rx="9" ry="12" fill={c.wood} stroke={c.ink} strokeWidth="1.4" />
          <path d="M -15 -38 L -8 -38" stroke={c.accent} strokeWidth="2.2" strokeLinecap="round" />

          {/* Stepping boots */}
          <g className="figure-limb-a">
            <rect x="-7" y="-12" width="5.5" height="12" rx="2.2" fill={c.ink} />
          </g>
          <g className="figure-limb-b">
            <rect x="2" y="-12" width="5.5" height="12" rx="2.2" fill={c.ink} />
          </g>

          {/* Warm coat */}
          <path
            d="M -12 -10 L -10 -34 Q 0 -38 10 -34 L 12 -10 Z"
            fill={c.primary}
            stroke={c.ink}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <rect x="-13" y="-13" width="26" height="4.5" rx="2.2" fill={c.trim} />
          <rect x="-11" y="-24" width="22" height="3.5" fill={c.ink} />
          <rect x="-3" y="-25" width="6" height="5.5" rx="1" fill={c.accent} />

          {/* Head & beard */}
          <circle cx="0" cy="-42" r="7" fill={c.skin} stroke={c.ink} strokeWidth="1.3" />
          <path d="M -7 -40 Q 0 -27 7 -40 Z" fill={c.trim} />
          <circle cx="3" cy="-43.5" r="1.1" fill={c.ink} />

          {/* Santa hat */}
          <path d="M -8 -47 Q -2 -62 10 -50 Z" fill={c.primary} stroke={c.ink} strokeWidth="1.3" />
          <rect x="-9" y="-49" width="18" height="3.6" rx="1.8" fill={c.trim} />
          <circle cx="11" cy="-49" r="3" fill={c.trim} />

          {/* Warm lantern */}
          <g transform="translate(15, -24)">
            <circle cx="0" cy="0" r="11" fill={c.glow} opacity="0.28" />
            <rect x="-3.2" y="-4.5" width="6.4" height="8.5" rx="1.2" fill={c.glow} stroke={c.ink} strokeWidth="1.2" />
            <path d="M -3 -4.5 Q 0 -8 3 -4.5" stroke={c.ink} strokeWidth="1.1" />
          </g>
        </svg>
      );

    case 'elf':
      return (
        <svg
          width="46"
          height="62"
          viewBox="-23 -56 46 62"
          fill="none"
          aria-hidden="true"
          className="overflow-visible"
        >
          <ellipse cx="0" cy="1" rx="11" ry="3.2" fill={c.shadow} />
          {/* Striped elf legs & curled shoes */}
          <g className="figure-limb-a">
            <rect x="-6.5" y="-12" width="4.2" height="10" rx="1.5" fill={c.trim} stroke={c.ink} strokeWidth="1" />
            <path d="M -8 -2 L 0 -2 Q 3 -2 3 -5" stroke={c.primary} strokeWidth="3.2" strokeLinecap="round" />
          </g>
          <g className="figure-limb-b">
            <rect x="2.2" y="-12" width="4.2" height="10" rx="1.5" fill={c.trim} stroke={c.ink} strokeWidth="1" />
            <path d="M 1 -2 L 8 -2 Q 11 -2 11 -5" stroke={c.primary} strokeWidth="3.2" strokeLinecap="round" />
          </g>

          {/* Tunic */}
          <path
            d="M -10 -11 L -7 -29 L 7 -29 L 10 -11 L 5 -14 L 0 -10 L -5 -14 Z"
            fill={c.primary}
            stroke={c.ink}
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <rect x="-8.5" y="-21" width="17" height="3" fill={c.ink} />
          <rect x="-2.2" y="-21.5" width="4.4" height="4" rx="0.8" fill={c.accent} />

          {/* Head */}
          <circle cx="0" cy="-35.5" r="6" fill={c.skin} stroke={c.ink} strokeWidth="1.2" />
          <circle cx="2.6" cy="-36.5" r="1" fill={c.ink} />
          {/* Pointed elf hat */}
          <path d="M -7 -40 L 1 -53 L 9 -39 Z" fill={c.primary} stroke={c.ink} strokeWidth="1.2" strokeLinejoin="round" />
          <rect x="-8" y="-41.5" width="16" height="3" rx="1.5" fill={c.trim} />
          <circle cx="2" cy="-53" r="2.2" fill={c.accent} />

          {/* Wrapped gift box held forward */}
          <g transform="translate(10, -23)">
            <rect x="-4.5" y="-4.5" width="9" height="9" rx="1.2" fill={c.accent} stroke={c.ink} strokeWidth="1.1" />
            <line x1="0" y1="-4.5" x2="0" y2="4.5" stroke={c.primary} strokeWidth="1.4" />
            <line x1="-4.5" y1="0" x2="4.5" y2="0" stroke={c.primary} strokeWidth="1.4" />
          </g>
        </svg>
      );

    case 'wooden-soldier':
      return (
        <svg
          width="52"
          height="78"
          viewBox="-26 -72 52 78"
          fill="none"
          aria-hidden="true"
          className="overflow-visible"
        >
          <ellipse cx="0" cy="2" rx="13" ry="3.6" fill={c.shadow} />
          {/* Turned wooden plinth */}
          <rect x="-10" y="-4" width="20" height="4.5" rx="2" fill={c.wood} stroke={c.ink} strokeWidth="1.2" />

          {/* Dancing / marching nutcracker boots */}
          <g className="figure-limb-a">
            <rect x="-7" y="-20" width="5.2" height="16" rx="1.5" fill={c.secondary} stroke={c.ink} strokeWidth="1.1" />
            <rect x="-7.5" y="-11" width="6" height="7" rx="1.5" fill={c.ink} />
          </g>
          <g className="figure-limb-b">
            <rect x="1.8" y="-20" width="5.2" height="16" rx="1.5" fill={c.secondary} stroke={c.ink} strokeWidth="1.1" />
            <rect x="1.4" y="-11" width="6" height="7" rx="1.5" fill={c.ink} />
          </g>

          {/* Ceremonial tunic */}
          <rect x="-9.5" y="-42" width="19" height="23" rx="2.5" fill={c.primary} stroke={c.ink} strokeWidth="1.3" />
          {/* Golden cross-straps & buttons */}
          <path d="M -8 -41 L 8 -24 M 8 -41 L -8 -24" stroke={c.trim} strokeWidth="2.1" />
          <rect x="-9.5" y="-26" width="19" height="3.2" fill={c.ink} />
          <rect x="-2.6" y="-26.6" width="5.2" height="4.4" rx="0.8" fill={c.accent} />
          {/* Epaulettes */}
          <circle cx="-10.5" cy="-40" r="3" fill={c.accent} stroke={c.ink} strokeWidth="1" />
          <circle cx="10.5" cy="-40" r="3" fill={c.accent} stroke={c.ink} strokeWidth="1" />

          {/* Swinging wooden arms + miniature brass trumpet/sabre */}
          <g className="figure-limb-b">
            <rect x="-13.5" y="-39" width="4.2" height="15" rx="2" fill={c.primary} stroke={c.ink} strokeWidth="1.1" />
          </g>
          <g className="figure-limb-a">
            <rect x="9.3" y="-39" width="4.2" height="15" rx="2" fill={c.primary} stroke={c.ink} strokeWidth="1.1" />
            <line x1="12" y1="-26" x2="17" y2="-48" stroke={c.accent} strokeWidth="2" strokeLinecap="round" />
            <circle cx="17.2" cy="-49" r="2.2" fill={c.accent} />
          </g>

          {/* Painted wooden nutcracker face */}
          <rect x="-6.5" y="-54" width="13" height="12" rx="3" fill={c.skin} stroke={c.ink} strokeWidth="1.2" />
          <circle cx="-2.4" cy="-49.5" r="1.1" fill={c.ink} />
          <circle cx="2.4" cy="-49.5" r="1.1" fill={c.ink} />
          <path d="M -4 -46 Q 0 -47.5 4 -46" stroke={c.ink} strokeWidth="1.5" strokeLinecap="round" />
          <path d="M -3.2 -44 L 0 -38 L 3.2 -44 Z" fill={c.trim} />

          {/* Tall shako hat */}
          <rect x="-7.5" y="-68" width="15" height="14.5" rx="2" fill={c.ink} stroke={c.ink} strokeWidth="1.1" />
          <rect x="-9" y="-55" width="18" height="2.6" rx="1" fill={c.woodDark} />
          <circle cx="0" cy="-61" r="2.8" fill={c.accent} />
          <line x1="0" y1="-68" x2="0" y2="-72" stroke={c.accent} strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'wooden-ballerina':
      return (
        <svg
          width="58"
          height="76"
          viewBox="-29 -70 58 76"
          fill="none"
          aria-hidden="true"
          className="overflow-visible"
        >
          {/* Soft warm glow halo so carved ballerina reads clearly against dark candlelit pine */}
          <ellipse cx="0" cy="-34" rx="22" ry="26" fill={c.glow} opacity="0.14" />

          {/* Music-box wooden plinth (stays anchored steady beneath spinning dancer) */}
          <ellipse cx="0" cy="2" rx="15" ry="4" fill={c.shadow} />
          <rect x="-13" y="-5.5" width="26" height="6" rx="2.8" fill={c.wood} stroke={c.ink} strokeWidth="1.2" />
          <rect x="-9.5" y="-8" width="19" height="3.2" rx="1.5" fill={c.accent} stroke={c.ink} strokeWidth="1" />

          {/* Spinning dancer group */}
          <g className="figure-body-ballerina-twirl" style={{ transformBox: 'fill-box', transformOrigin: '50% 100%' }}>
            {/* En-pointe wooden legs */}
            <line x1="-1.5" y1="-22" x2="-1.5" y2="-8" stroke={c.skin} strokeWidth="2.8" strokeLinecap="round" />
            <line x1="2" y1="-22" x2="9" y2="-13" stroke={c.skin} strokeWidth="2.6" strokeLinecap="round" />
            <circle cx="-1.5" cy="-8.5" r="2" fill={c.accent} />
            <circle cx="9.2" cy="-12.8" r="1.9" fill={c.accent} />

            {/* Flared scalloped wooden tutu */}
            <path
              d="M -19 -22 Q 0 -31 19 -22 Q 9 -17 0 -19.5 Q -9 -17 -19 -22 Z"
              fill={c.primary}
              stroke={c.ink}
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            <path d="M -14 -22 Q 0 -25.5 14 -22" stroke={c.accent} strokeWidth="1.5" />

            {/* Fitted bodice */}
            <path d="M -5.5 -26 L -4.2 -42 L 4.2 -42 L 5.5 -26 Z" fill={c.accent} stroke={c.ink} strokeWidth="1.2" />

            {/* Graceful raised arms framing head */}
            <path
              d="M -4.2 -40 Q -15 -50 -7.5 -60 M 4.2 -40 Q 15 -50 7.5 -60"
              stroke={c.skin}
              strokeWidth="2.6"
              strokeLinecap="round"
            />

            {/* Head, bun & tiny gold crown */}
            <circle cx="0" cy="-48" r="5.8" fill={c.skin} stroke={c.ink} strokeWidth="1.2" />
            <circle cx="0" cy="-54.8" r="3.4" fill={c.woodDark} />
            <path d="M -3.8 -53 L 0 -58.5 L 3.8 -53 Z" fill={c.accent} />
          </g>
        </svg>
      );

    case 'rocking-horse':
      return (
        <svg
          width="68"
          height="58"
          viewBox="-34 -50 68 58"
          fill="none"
          aria-hidden="true"
          className="overflow-visible"
        >
          <ellipse cx="0" cy="4" rx="22" ry="3.8" fill={c.shadow} />
          {/* Curved wooden rocker runner */}
          <path
            d="M -28 -3 Q 0 11 28 -3"
            stroke={c.woodDark}
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <path d="M -26 -3 Q 0 9 26 -3" stroke={c.accent} strokeWidth="1.2" strokeLinecap="round" />

          {/* Carved legs */}
          <line x1="-14" y1="-19" x2="-19" y2="-1" stroke={c.primary} strokeWidth="4.2" strokeLinecap="round" />
          <line x1="12" y1="-19" x2="18" y2="-1" stroke={c.primary} strokeWidth="4.2" strokeLinecap="round" />

          {/* Horse torso */}
          <ellipse cx="-1" cy="-22" rx="17" ry="8.5" fill={c.primary} stroke={c.ink} strokeWidth="1.4" />
          {/* Painted saddle */}
          <path d="M -9 -29 Q -1 -21 7 -29 Z" fill={c.accent} stroke={c.ink} strokeWidth="1.2" />

          {/* Sweeping wooden tail */}
          <path d="M -17 -24 Q -28 -25 -26 -12" stroke={c.woodDark} strokeWidth="4.2" strokeLinecap="round" />

          {/* Neck, head & mane */}
          <path
            d="M 11 -25 L 18 -40 L 27 -35 L 23 -28 L 16 -30"
            fill={c.primary}
            stroke={c.ink}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path d="M 10 -27 Q 13 -36 17 -41" stroke={c.woodDark} strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="21" cy="-35.5" r="1.2" fill={c.ink} />
        </svg>
      );

    case 'deer':
      return (
        <svg
          width="66"
          height="68"
          viewBox="-33 -62 66 68"
          fill="none"
          aria-hidden="true"
          className="overflow-visible"
        >
          <ellipse cx="0" cy="2" rx="17" ry="4" fill={c.shadow} />
          {/* Slender trotting legs */}
          <g className="figure-limb-a">
            <line x1="-11" y1="-19" x2="-14" y2="0" stroke={c.ink} strokeWidth="2.4" strokeLinecap="round" />
            <line x1="10" y1="-19" x2="14" y2="0" stroke={c.ink} strokeWidth="2.4" strokeLinecap="round" />
          </g>
          <g className="figure-limb-b">
            <line x1="-7" y1="-19" x2="-4" y2="0" stroke={c.woodDark} strokeWidth="2.4" strokeLinecap="round" />
            <line x1="6" y1="-19" x2="3" y2="0" stroke={c.woodDark} strokeWidth="2.4" strokeLinecap="round" />
          </g>

          {/* Stag body */}
          <ellipse cx="-1" cy="-24" rx="16" ry="8" fill={c.primary} stroke={c.ink} strokeWidth="1.4" />
          <circle cx="-17" cy="-26" r="3" fill={c.trim} />

          {/* Neck & proud head */}
          <path d="M 10 -28 L 17 -43 L 24 -41" stroke={c.primary} strokeWidth="6" strokeLinecap="round" />
          <ellipse cx="21" cy="-42" rx="6" ry="4" fill={c.primary} stroke={c.ink} strokeWidth="1.3" />
          <circle cx="23.5" cy="-42.5" r="1.1" fill={c.ink} />

          {/* Branching antlers */}
          <path
            d="M 18 -46 L 14 -58 M 16 -53 L 10 -55 M 20 -46 L 23 -58 M 22 -53 L 27 -55"
            stroke={c.accent}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'arctic-fox':
      return (
        <svg
          width="54"
          height="42"
          viewBox="-27 -36 54 42"
          fill="none"
          aria-hidden="true"
          className="overflow-visible"
        >
          <ellipse cx="0" cy="2" rx="14" ry="3.2" fill={c.shadow} />
          {/* Fluffy curved tail */}
          <g className="figure-tail-swish">
            <path
              d="M -11 -13 Q -25 -22 -21 -8 Q -17 -4 -10 -10 Z"
              fill={c.primary}
              stroke={c.ink}
              strokeWidth="1.3"
            />
          </g>
          {/* Hopping paws */}
          <g className="figure-limb-a">
            <line x1="-8" y1="-9" x2="-10" y2="1" stroke={c.ink} strokeWidth="2.4" strokeLinecap="round" />
            <line x1="7" y1="-9" x2="10" y2="1" stroke={c.ink} strokeWidth="2.4" strokeLinecap="round" />
          </g>
          {/* Body & pointed head */}
          <ellipse cx="-1" cy="-13" rx="11.5" ry="6.2" fill={c.primary} stroke={c.ink} strokeWidth="1.3" />
          <path d="M 8 -16 L 14 -24 L 21 -16 L 12 -12 Z" fill={c.primary} stroke={c.ink} strokeWidth="1.3" strokeLinejoin="round" />
          <polygon points="10,-21 12,-28 15,-22" fill={c.accent} stroke={c.ink} strokeWidth="1" />
          <circle cx="20.5" cy="-16" r="1.4" fill={c.ink} />
          <circle cx="15" cy="-17.5" r="1" fill={c.ink} />
        </svg>
      );

    case 'fireside-cat':
      return (
        <svg
          width="48"
          height="42"
          viewBox="-24 -36 48 42"
          fill="none"
          aria-hidden="true"
          className="overflow-visible"
        >
          <ellipse cx="0" cy="2" rx="14" ry="3.6" fill={c.shadow} />
          {/* Gently swishing tail */}
          <g className="figure-tail-swish">
            <path
              d="M 10 -6 Q 22 -14 17 -24"
              stroke={c.primary}
              strokeWidth="4.2"
              strokeLinecap="round"
            />
          </g>
          {/* Curled cozy body */}
          <ellipse cx="0" cy="-10" rx="12" ry="9" fill={c.primary} stroke={c.ink} strokeWidth="1.4" />
          {/* Warm tabby stripes */}
          <path d="M -5 -15 Q 0 -13 5 -15 M -6 -10 Q 0 -8 6 -10" stroke={c.woodDark} strokeWidth="1.4" strokeLinecap="round" />
          {/* Head & triangular ears */}
          <circle cx="-6" cy="-22" r="6.8" fill={c.primary} stroke={c.ink} strokeWidth="1.3" />
          <polygon points="-12,-26 -10,-34 -5,-28" fill={c.primary} stroke={c.ink} strokeWidth="1.2" />
          <polygon points="-4,-28 0,-34 1,-26" fill={c.primary} stroke={c.ink} strokeWidth="1.2" />
          {/* Happy closed sleeping eyes & bow */}
          <path d="M -9.5 -22 Q -8 -20.5 -6.5 -22 M -4.5 -22 Q -3 -20.5 -1.5 -22" stroke={c.ink} strokeWidth="1.2" strokeLinecap="round" />
          <path d="M -11 -16 L -1 -16" stroke={c.accent} strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );

    case 'winter-bird':
      return (
        <svg
          width="36"
          height="28"
          viewBox="-18 -16 36 28"
          fill="none"
          aria-hidden="true"
          className="overflow-visible"
        >
          {/* Tail feathers */}
          <path d="M -7 1 L -15 -3 L -14 3 Z" fill={c.ink} />
          {/* Plump songbird body */}
          <ellipse cx="0" cy="0" rx="8.5" ry="5.5" fill={c.primary} stroke={c.ink} strokeWidth="1.2" />
          <ellipse cx="2" cy="1.6" rx="5.2" ry="3.2" fill={c.accent} />
          {/* Beak & eye */}
          <polygon points="8,-1 13,0.5 8,2" fill={c.glow} stroke={c.ink} strokeWidth="0.9" />
          <circle cx="5" cy="-1.5" r="1.1" fill={c.ink} />
          {/* Flapping wing */}
          <g className="figure-wing-flap">
            <path d="M -3 -1 Q 2 -14 8 -5 Q 3 -1 -3 -1 Z" fill={c.primary} stroke={c.ink} strokeWidth="1.1" />
          </g>
        </svg>
      );

    case 'winter-dog':
      return (
        <svg
          width="50"
          height="42"
          viewBox="-25 -36 50 42"
          fill="none"
          aria-hidden="true"
          className="overflow-visible"
        >
          <ellipse cx="0" cy="2" rx="13" ry="3.2" fill={c.shadow} />
          {/* Wagging tail */}
          <g className="figure-tail-swish">
            <path d="M -11 -15 Q -19 -23 -15 -26" stroke={c.primary} strokeWidth="3.5" strokeLinecap="round" />
          </g>
          {/* Legs */}
          <g className="figure-limb-a">
            <line x1="-8" y1="-10" x2="-10" y2="1" stroke={c.primary} strokeWidth="3" strokeLinecap="round" />
            <line x1="7" y1="-10" x2="10" y2="1" stroke={c.primary} strokeWidth="3" strokeLinecap="round" />
          </g>
          {/* Body & head */}
          <ellipse cx="-1" cy="-14" rx="11.5" ry="6.5" fill={c.primary} stroke={c.ink} strokeWidth="1.3" />
          <circle cx="11" cy="-21" r="6" fill={c.primary} stroke={c.ink} strokeWidth="1.3" />
          <ellipse cx="8" cy="-19" rx="2.6" ry="4.5" fill={c.woodDark} />
          <circle cx="16.5" cy="-21" r="1.5" fill={c.ink} />
          <circle cx="13" cy="-22.5" r="1" fill={c.ink} />
          {/* Festive scarf */}
          <path d="M 5 -16 L 13 -16 L 16 -10" stroke={c.accent} strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      );

    case 'ice-skater':
      return (
        <svg
          width="52"
          height="72"
          viewBox="-26 -66 52 72"
          fill="none"
          aria-hidden="true"
          className="overflow-visible"
        >
          {/* Soft contact shadow on ice */}
          <ellipse cx="0" cy="2" rx="14" ry="3.2" fill={c.shadow} />

          {/* Gliding skate blades & legs */}
          <line x1="-2" y1="-22" x2="-3" y2="-3" stroke={c.ink} strokeWidth="2.6" strokeLinecap="round" />
          <path d="M -9 0 L 4 0 Q 7 0 8 -2" stroke={c.trim} strokeWidth="2" strokeLinecap="round" />

          <g className="figure-limb-a">
            <line x1="2" y1="-22" x2="-13" y2="-11" stroke={c.ink} strokeWidth="2.4" strokeLinecap="round" />
            <path d="M -18 -9 L -10 -12" stroke={c.trim} strokeWidth="1.8" strokeLinecap="round" />
          </g>

          {/* Flared winter skating coat */}
          <path
            d="M -12 -19 L -6 -41 L 6 -41 L 12 -19 Q 0 -15 -12 -19 Z"
            fill={c.primary}
            stroke={c.ink}
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <path d="M -12 -19 Q 0 -16 12 -19" stroke={c.trim} strokeWidth="2.4" strokeLinecap="round" />

          {/* Fluttering scarf & poised arms */}
          <path d="M -4 -39 Q -16 -38 -20 -31" stroke={c.accent} strokeWidth="3.2" strokeLinecap="round" />
          <path d="M 4 -38 L 15 -34 M -4 -38 L -14 -32" stroke={c.primary} strokeWidth="2.6" strokeLinecap="round" />

          {/* Head & pom-pom beanie */}
          <circle cx="1" cy="-47.5" r="5.6" fill={c.skin} stroke={c.ink} strokeWidth="1.2" />
          <path d="M -5 -50 Q 1 -59 7 -50 Z" fill={c.accent} stroke={c.ink} strokeWidth="1.1" />
          <circle cx="1" cy="-57" r="2.2" fill={c.trim} />
        </svg>
      );

    case 'skater-couple':
      return (
        <svg
          width="74"
          height="74"
          viewBox="-37 -68 74 74"
          fill="none"
          aria-hidden="true"
          className="overflow-visible"
        >
          <ellipse cx="0" cy="2" rx="22" ry="4" fill={c.shadow} />

          {/* Left partner (tall winter coat) */}
          <g transform="translate(-11, 0)">
            <line x1="-2" y1="-22" x2="-4" y2="-2" stroke={c.ink} strokeWidth="2.6" strokeLinecap="round" />
            <line x1="3" y1="-22" x2="6" y2="-4" stroke={c.ink} strokeWidth="2.4" strokeLinecap="round" />
            <path d="M -9 0 L 2 0 M 1 -2 L 10 -2" stroke={c.trim} strokeWidth="1.8" strokeLinecap="round" />
            <path
              d="M -9 -19 L -7 -44 L 7 -44 L 9 -19 Z"
              fill={c.secondary}
              stroke={c.ink}
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            <path d="M -6 -42 Q -14 -40 -17 -35" stroke={c.accent} strokeWidth="2.8" strokeLinecap="round" />
            <circle cx="0" cy="-50.5" r="5.5" fill={c.skin} stroke={c.ink} strokeWidth="1.2" />
            <path d="M -6 -53 Q 0 -61 6 -53 Z" fill={c.ink} />
          </g>

          {/* Right partner (festive crimson coat) */}
          <g transform="translate(11, 2)">
            <line x1="-2" y1="-20" x2="-3" y2="-2" stroke={c.ink} strokeWidth="2.4" strokeLinecap="round" />
            <g className="figure-limb-a">
              <line x1="2" y1="-20" x2="11" y2="-10" stroke={c.ink} strokeWidth="2.2" strokeLinecap="round" />
            </g>
            <path d="M -8 0 L 3 0" stroke={c.trim} strokeWidth="1.8" strokeLinecap="round" />
            <path
              d="M -11 -18 L -5 -40 L 5 -40 L 11 -18 Q 0 -14 -11 -18 Z"
              fill={c.primary}
              stroke={c.ink}
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            <path d="M -11 -18 Q 0 -15 11 -18" stroke={c.trim} strokeWidth="2.2" />
            <circle cx="0" cy="-46.5" r="5.3" fill={c.skin} stroke={c.ink} strokeWidth="1.2" />
            <path d="M -5 -49 Q 0 -57 6 -49 Z" fill={c.accent} stroke={c.ink} strokeWidth="1" />
            <circle cx="0.5" cy="-55.5" r="2" fill={c.trim} />
          </g>

          {/* Joined skating hands */}
          <path d="M -5 -36 Q 0 -32 6 -35" stroke={c.trim} strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );

    case 'festive-stroller':
      return (
        <svg
          width="52"
          height="74"
          viewBox="-26 -68 52 74"
          fill="none"
          aria-hidden="true"
          className="overflow-visible"
        >
          <ellipse cx="0" cy="2" rx="13" ry="3.5" fill={c.shadow} />
          {/* Stepping winter boots */}
          <g className="figure-limb-a">
            <rect x="-6.5" y="-14" width="4.8" height="14" rx="2" fill={c.ink} />
          </g>
          <g className="figure-limb-b">
            <rect x="2" y="-14" width="4.8" height="14" rx="2" fill={c.ink} />
          </g>

          {/* Long tailored winter overcoat */}
          <path
            d="M -11 -13 L -7 -41 L 7 -41 L 11 -13 Z"
            fill={c.primary}
            stroke={c.ink}
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <path d="M -11 -13 L 11 -13" stroke={c.trim} strokeWidth="2.6" strokeLinecap="round" />
          {/* Warm scarf */}
          <path d="M -7 -40 L 7 -40 L 10 -31" stroke={c.accent} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />

          {/* Head & winter beret/hat */}
          <circle cx="0" cy="-48" r="6" fill={c.skin} stroke={c.ink} strokeWidth="1.2" />
          <path d="M -7 -50 Q 0 -60 8 -50 Z" fill={c.secondary} stroke={c.ink} strokeWidth="1.2" />
          <circle cx="1" cy="-57.5" r="2.2" fill={c.trim} />

          {/* Glowing handheld lantern */}
          <g transform="translate(15, -26)">
            <circle cx="0" cy="0" r="11" fill={c.glow} opacity="0.3" />
            <line x1="-8" y1="-5" x2="0" y2="-6" stroke={c.primary} strokeWidth="2.4" strokeLinecap="round" />
            <rect x="-3" y="-5" width="6" height="8" rx="1.2" fill={c.glow} stroke={c.ink} strokeWidth="1.1" />
          </g>
        </svg>
      );
  }
}

export const SceneFigureLayer = memo(function SceneFigureLayer({
  sceneId,
  depth,
  isCheering,
}: SceneFigureLayerProps) {
  const cast = getSceneCast(sceneId);
  const actors = getActorsByDepth(sceneId, depth);
  const zIndex = DEPTH_Z_INDEX[depth];
  const depthOpacity = DEPTH_OPACITY_CLASS[depth];

  return (
    <div
      data-testid={`figure-layer-${depth}`}
      data-depth={depth}
      data-scene={sceneId}
      aria-hidden="true"
      style={{ zIndex }}
      className={`fixed inset-0 pointer-events-none overflow-hidden ${depthOpacity}`}
    >
      {actors.map((actor) => {
        const motion = getFigureCssMotion(actor);
        const isAerial = actor.motion === 'glide-sky' || actor.motion === 'flutter-sky';
        const showIceReflection = Boolean(actor.hasIceReflection && cast.palette.iceReflection > 0);

        const trackVars = {
          '--travel-vw': `${motion.travelVw}vw`,
          '--travel-vh': `${motion.travelVh}vh`,
          '--track-dur': `${motion.trackDurationSec}s`,
          '--track-delay': `${motion.trackDelaySec}s`,
          '--body-dur': `${motion.bodyDurationSec}s`,
          '--body-delay': `${motion.bodyDelaySec}s`,
        } as CSSProperties;

        return (
          <div
            key={actor.id}
            data-testid={`figure-${actor.id}`}
            data-figure-kind={actor.kind}
            data-figure-depth={actor.depth}
            style={{
              left: `${(actor.anchorX * 100).toFixed(2)}%`,
              top: `${(actor.anchorY * 100).toFixed(2)}%`,
            }}
            className="absolute will-change-transform"
          >
            {/* Anchor offset & responsive scale */}
            <div
              style={{
                transform: isAerial
                  ? `translate3d(-50%, -50%, 0) scale(${actor.scale})`
                  : `translate3d(-50%, -100%, 0) scale(${actor.scale})`,
              }}
              className="origin-bottom"
            >
              <div className="scale-[0.72] sm:scale-[0.88] lg:scale-100 origin-bottom">
                {/* 1. Spatial CSS Track Motion */}
                <div
                  style={trackVars}
                  className={`${motion.trackClass} will-change-transform`}
                >
                  {/* 2. Shake-Triggered Joyful Cheer Hop */}
                  <div className={isCheering ? 'figure-cheer-active' : ''}>
                    {/* 3. Synchronized Directional Facing Flip */}
                    <div
                      style={trackVars}
                      className={`${motion.facingClass} will-change-transform`}
                    >
                      {/* 4. Character Body Dance / Skate / Walk / Twirl / Rock */}
                      <div
                        style={trackVars}
                        className={`${
                          actor.kind === 'wooden-ballerina' ? '' : motion.bodyClass
                        } relative will-change-transform`}
                      >
                        <FigureArtwork actor={actor} palette={cast.palette} />
                      </div>

                      {/* Subtle translucent inverted ice reflection beneath rink skaters */}
                      {showIceReflection && (
                        <div
                          style={{
                            opacity: cast.palette.iceReflection,
                            transform: 'scaleY(-0.46) translateY(8px)',
                          }}
                          className="origin-top pointer-events-none -mt-2"
                        >
                          <FigureArtwork actor={actor} palette={cast.palette} />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
});
