import { Suspense, lazy, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  Calendar,
  EyeOff,
  LockOpen,
  Sparkles,
  TreePine,
  Wallet,
} from 'lucide-react';
import { FrostCard } from './FrostCard';
import { winterAudio } from '../lib/audioEngine';
import type { DrawAssignmentRecord } from '../lib/drawService';
import type { InvitationMotif, SceneDefinition } from '../lib/scenes';
import { getTurkishSuffix } from '../lib/utils';

const GiftAdvisorPanel = lazy(() => import('./GiftAdvisorPanel'));

interface RevealViewProps {
  assignment: DrawAssignmentRecord;
  embedded?: boolean;
  scene: SceneDefinition;
  onBackToCreator: () => void;
  onTriggerVortex: () => void;
  onOpenReceiverTree?: (target: {
    uid?: string;
    username: string;
    displayName?: string;
  }) => void;
}

type EnvelopePhase = 'sealed' | 'opening' | 'revealed';

interface ConfettiPiece {
  id: number;
  tx: string;
  ty: string;
  rot: string;
  size: number;
  color: string;
  delay: number;
  shape: 'diamond' | 'star' | 'dot';
}

function buildConfettiPieces(colors: readonly string[]): ConfettiPiece[] {
  const palette = colors.length > 0 ? colors : ['#FFFFFF', '#BAE6FD', '#FEF3C7'];
  const pieces: ConfettiPiece[] = [];
  const total = 34;
  for (let i = 0; i < total; i++) {
    const angle = ((Math.PI * 2) / total) * i + ((i % 3) - 1) * 0.12;
    const distance = 90 + (i % 5) * 38;
    const tx = Math.cos(angle) * distance;
    const ty = Math.sin(angle) * distance - 55;
    const rot = (i % 2 === 0 ? 1 : -1) * (120 + (i % 6) * 45);
    const shape: ConfettiPiece['shape'] =
      i % 3 === 0 ? 'star' : i % 3 === 1 ? 'diamond' : 'dot';

    pieces.push({
      id: i,
      tx: `${tx.toFixed(0)}px`,
      ty: `${ty.toFixed(0)}px`,
      rot: `${rot}deg`,
      size: shape === 'dot' ? 6 : 10 + (i % 4) * 2,
      color: palette[i % palette.length],
      delay: (i % 6) * 28,
      shape,
    });
  }
  return pieces;
}

function CardThemeFiligree({
  motif,
  stroke,
  dot,
  className,
}: {
  motif: InvitationMotif;
  stroke: string;
  dot: string;
  className: string;
}) {
  if (motif === 'workshop-star') {
    return (
      <svg
        viewBox="0 0 48 48"
        fill="none"
        aria-hidden="true"
        className={`w-10 h-10 pointer-events-none select-none ${className}`}
      >
        <g stroke={stroke} strokeWidth="1.25" strokeLinecap="round" opacity="0.88">
          <path d="M7 7 L34 7 M7 7 L7 34" />
          <path d="M12 12 L26 12 M12 12 L12 26" opacity="0.65" />
          <path d="M16 16 L24 24 M20 12 L20 22 M12 20 L22 20" />
        </g>
        <path
          d="M11 6 L12.3 9.7 L16 11 L12.3 12.3 L11 16 L9.7 12.3 L6 11 L9.7 9.7 Z"
          fill={dot}
          opacity="0.85"
        />
      </svg>
    );
  }

  if (motif === 'twilight-ornament') {
    return (
      <svg
        viewBox="0 0 48 48"
        fill="none"
        aria-hidden="true"
        className={`w-10 h-10 pointer-events-none select-none ${className}`}
      >
        <g stroke={stroke} strokeWidth="1.25" strokeLinecap="round" opacity="0.82">
          <path d="M8 8 C 18 8, 28 10, 35 15" />
          <path d="M8 8 C 8 18, 10 28, 15 35" />
          <circle cx="15" cy="15" r="5.5" />
          <path d="M15 9.5 V20.5 M9.5 15 H20.5" opacity="0.65" />
        </g>
        <circle cx="15" cy="15" r="2.1" fill={dot} />
        <circle cx="27" cy="11" r="1.4" fill={dot} opacity="0.7" />
        <circle cx="11" cy="27" r="1.4" fill={dot} opacity="0.7" />
      </svg>
    );
  }

  if (motif === 'hearth-wreath') {
    return (
      <svg
        viewBox="0 0 48 48"
        fill="none"
        aria-hidden="true"
        className={`w-10 h-10 pointer-events-none select-none ${className}`}
      >
        <g stroke={stroke} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" opacity="0.86">
          <path d="M8 8 Q 20 8 33 14" />
          <path d="M8 8 Q 8 20 14 33" />
          <path d="M15 10 Q 21 5 26 9 Q 21 13 15 10 Z" fill={stroke} fillOpacity="0.18" />
          <path d="M10 15 Q 5 21 9 26 Q 13 21 10 15 Z" fill={stroke} fillOpacity="0.18" />
          <path d="M15 15 Q 23 15 24 24 Q 15 23 15 15 Z" fill={stroke} fillOpacity="0.22" />
        </g>
        <circle cx="11" cy="11" r="2.2" fill={dot} />
        <circle cx="15.5" cy="10.5" r="1.4" fill="#B91C1C" opacity="0.82" />
        <circle cx="10.5" cy="15.5" r="1.4" fill="#B91C1C" opacity="0.82" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className={`w-9 h-9 pointer-events-none select-none ${className}`}
    >
      <g stroke={stroke} strokeWidth="1.2" strokeLinecap="round" opacity="0.85">
        <path d="M8 8 L32 8 M8 8 L8 32 M8 8 L24 24" />
        <path d="M18 8 L22 12 M8 18 L12 22 M18 18 L24 18 M18 18 L18 24" />
      </g>
      <circle cx="8" cy="8" r="2" fill={dot} opacity="0.78" />
    </svg>
  );
}

function EnvelopeWaxSealEmblem({
  motif,
  iconColor,
  gemFill,
}: {
  motif: InvitationMotif;
  iconColor: string;
  gemFill: string;
}) {
  if (motif === 'workshop-star') {
    return (
      <svg
        viewBox="0 0 32 32"
        className="w-8 h-8"
        fill="none"
        stroke={iconColor}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path
          d="M16 4 L18.6 12.2 L27 12.6 L20.4 17.8 L22.8 26 L16 21.2 L9.2 26 L11.6 17.8 L5 12.6 L13.4 12.2 Z"
          fill={gemFill}
          fillOpacity="0.22"
        />
        <circle cx="16" cy="15.5" r="2.2" fill={gemFill} stroke={iconColor} strokeWidth="1.1" />
      </svg>
    );
  }

  if (motif === 'twilight-ornament') {
    return (
      <svg
        viewBox="0 0 32 32"
        className="w-8 h-8"
        fill="none"
        stroke={iconColor}
        strokeWidth="1.55"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M14 6.5 H18 M16 4.5 V8" />
        <circle cx="16" cy="17.5" r="8.5" fill={gemFill} fillOpacity="0.16" />
        <path d="M8.5 16.5 Q 16 21 23.5 16.5" />
        <path
          d="M16 12.5 L17.3 15.5 L20.5 16.5 L17.3 17.5 L16 20.5 L14.7 17.5 L11.5 16.5 L14.7 15.5 Z"
          fill={gemFill}
          stroke="none"
        />
      </svg>
    );
  }

  if (motif === 'hearth-wreath') {
    return (
      <svg
        viewBox="0 0 32 32"
        className="w-8 h-8"
        fill="none"
        stroke={iconColor}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="16" cy="16" r="9" strokeDasharray="3 2.5" />
        <path
          d="M16 7 L19.5 13.5 H12.5 Z M16 11.5 L21 19.5 H11 Z M16 19.5 V24"
          fill={gemFill}
          fillOpacity="0.24"
        />
        <circle cx="16" cy="7.5" r="1.8" fill={gemFill} stroke="none" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 32 32"
      className="w-8 h-8"
      fill="none"
      stroke={iconColor}
      strokeWidth="1.6"
      strokeLinecap="round"
    >
      <path d="M16 4v24M4 16h24M7.5 7.5l17 17M24.5 7.5l-17 17" />
      <path d="M13.5 6.5L16 9l2.5-2.5M13.5 25.5L16 23l2.5 2.5M6.5 13.5L9 16l-2.5 2.5M25.5 13.5L23 16l2.5 2.5" />
      <circle cx="16" cy="16" r="2.2" fill={gemFill} stroke={iconColor} strokeWidth="1.2" />
    </svg>
  );
}

export function RevealView({
  assignment,
  embedded = false,
  scene,
  onBackToCreator,
  onTriggerVortex,
  onOpenReceiverTree,
}: RevealViewProps) {
  const { t } = useTranslation();
  const inv = scene.invitation;
  const localizedThemeLabel = t(`common.scenes.${scene.id}.themeLabel`);
  const localizedSceneName = t(`common.scenes.${scene.id}.name`);

  const [phase, setPhase] = useState<EnvelopePhase>('sealed');
  const [showConfetti, setShowConfetti] = useState(false);

  const openTimerRef = useRef<number | null>(null);
  const confettiTimerRef = useRef<number | null>(null);
  const confettiPieces = useMemo(
    () => buildConfettiPieces(inv.confettiColors),
    [inv.confettiColors],
  );

  const assignmentIdentityKey = `${assignment.drawId}:${assignment.giverUid}:${assignment.receiverUid}`;
  const lastLoadedAssignmentKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const isSameAssignment =
      lastLoadedAssignmentKeyRef.current !== null &&
      lastLoadedAssignmentKeyRef.current === assignmentIdentityKey;
    lastLoadedAssignmentKeyRef.current = assignmentIdentityKey;

    if (!isSameAssignment) {
      if (openTimerRef.current) window.clearTimeout(openTimerRef.current);
      if (confettiTimerRef.current) window.clearTimeout(confettiTimerRef.current);
      setPhase('sealed');
      setShowConfetti(false);
    }

    return () => {
      if (openTimerRef.current) window.clearTimeout(openTimerRef.current);
      if (confettiTimerRef.current) window.clearTimeout(confettiTimerRef.current);
    };
  }, [assignmentIdentityKey]);

  const handleBreakSeal = () => {
    if (phase !== 'sealed') return;
    setPhase('opening');
    setShowConfetti(true);
    winterAudio.playEnvelopeReveal();
    onTriggerVortex();

    openTimerRef.current = window.setTimeout(() => {
      setPhase('revealed');
    }, 820);

    confettiTimerRef.current = window.setTimeout(() => {
      setShowConfetti(false);
    }, 1500);
  };

  const handleReSeal = () => {
    if (openTimerRef.current) window.clearTimeout(openTimerRef.current);
    setPhase('sealed');
    setShowConfetti(false);
  };

  const wrapperClass = embedded
    ? 'w-full'
    : 'w-full max-w-2xl mx-auto pt-24 pb-16 px-4';

  return (
    <div className={wrapperClass} data-invitation-theme={inv.motif} data-testid="reveal-view">
      <FrostCard className="p-6 sm:p-10">
        <div className="relative">
          {showConfetti && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-44 z-30 -translate-x-1/2 -translate-y-1/2"
            >
              {confettiPieces.map((piece) => {
                const style: CSSProperties = {
                  '--tx': piece.tx,
                  '--ty': piece.ty,
                  '--rot': piece.rot,
                  animationDelay: `${piece.delay}ms`,
                } as CSSProperties;

                return (
                  <span
                    key={piece.id}
                    style={style}
                    className="animate-confetti-burst absolute left-0 top-0 block"
                  >
                    {piece.shape === 'star' ? (
                      <svg
                        width={piece.size}
                        height={piece.size}
                        viewBox="0 0 16 16"
                        fill={piece.color}
                      >
                        <path d="M8 0 L9.8 6.2 L16 8 L9.8 9.8 L8 16 L6.2 9.8 L0 8 L6.2 6.2 Z" />
                      </svg>
                    ) : piece.shape === 'diamond' ? (
                      <span
                        style={{
                          width: piece.size * 0.75,
                          height: piece.size * 0.75,
                          backgroundColor: piece.color,
                        }}
                        className="block rotate-45 rounded-[2px] shadow-xs"
                      />
                    ) : (
                      <span
                        style={{
                          width: piece.size,
                          height: piece.size,
                          backgroundColor: piece.color,
                        }}
                        className="block rounded-full"
                      />
                    )}
                  </span>
                );
              })}
            </div>
          )}

          {/* Header Greeting */}
          <div className="text-center pb-6 border-b border-[var(--panel-divider,rgba(203,213,225,0.75))]">
            <p className="text-xs font-medium text-[var(--panel-ink-muted,#475569)]">
              {assignment.eventTitle} · {localizedThemeLabel} · {t('draw.reveal.modeBlind')}
            </p>
            <h2
              className="mt-2 font-display text-3xl sm:text-4xl font-semibold text-[var(--panel-ink,#0F172A)]"
              style={{ textWrap: 'balance' }}
            >
              {t('draw.reveal.helloGiver', { name: assignment.giverDisplayName })}
            </h2>
            <p className="mt-2 text-sm text-[var(--panel-ink-muted,#475569)]">
              {phase === 'revealed'
                ? t('draw.reveal.subtitleRevealed')
                : t('draw.reveal.subtitleSealed')}
            </p>
          </div>

            {/* STAGE A: Sealed / Opening 3D Layered Envelope */}
            {phase !== 'revealed' ? (
              <div className="py-8 sm:py-10 flex flex-col items-center">
                <button
                  type="button"
                  onClick={handleBreakSeal}
                  disabled={phase === 'opening'}
                  aria-label={t('draw.reveal.openSealedEnvelopeAria')}
                  data-testid="sealed-envelope-button"
                  data-envelope-motif={inv.motif}
                  className="group relative w-full max-w-[330px] h-[225px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--panel-accent)] rounded-2xl"
                >
                  <div className="relative w-full h-full">
                    <div
                      style={{
                        background: inv.envelopeBack,
                        borderColor: inv.envelopeBorder,
                      }}
                      className="absolute inset-0 rounded-2xl border shadow-[0_20px_42px_rgba(15,23,42,0.16)] transition-all duration-500"
                    />

                    <div
                      style={{
                        backgroundColor: inv.innerCardBg,
                        borderColor: inv.envelopeLine,
                      }}
                      className={`absolute inset-x-4 top-5 bottom-4 rounded-xl border shadow-md flex flex-col items-center justify-center px-4 text-center transition-transform duration-700 ease-out ${
                        phase === 'opening'
                          ? '-translate-y-24 scale-[1.03]'
                          : 'translate-y-2 group-hover:-translate-y-1'
                      }`}
                    >
                      <div
                        style={{ borderColor: inv.innerCardBorder }}
                        className="w-full h-full my-2 rounded-lg border flex flex-col items-center justify-center p-3"
                      >
                        <Sparkles
                          style={{ color: inv.kickerColor }}
                          className="w-4 h-4"
                          aria-hidden="true"
                        />
                        <p
                          style={{ color: inv.receiverColor }}
                          className="mt-1.5 font-display text-lg font-semibold"
                        >
                          {phase === 'opening'
                            ? t('draw.reveal.envelopeOpening')
                            : localizedThemeLabel}
                        </p>
                        <p className="text-[11px] text-[var(--panel-ink-muted,#64748B)]">
                          {assignment.eventTitle}
                        </p>
                      </div>
                    </div>

                    <div
                      aria-hidden="true"
                      className="absolute inset-0 rounded-2xl overflow-hidden pointer-events-none z-10"
                    >
                      <div
                        className="absolute inset-0 transition-all duration-500"
                        style={{
                          background: inv.envelopeWingLeft,
                          clipPath: 'polygon(0 0, 52% 54%, 0 100%)',
                        }}
                      />
                      <div
                        className="absolute inset-0 transition-all duration-500"
                        style={{
                          background: inv.envelopeWingRight,
                          clipPath: 'polygon(100% 0, 48% 54%, 100% 100%)',
                        }}
                      />
                      <div
                        className="absolute inset-0 border-t transition-all duration-500"
                        style={{
                          background: inv.envelopePocket,
                          borderColor: inv.envelopeLine,
                          clipPath: 'polygon(0 100%, 50% 46%, 100% 100%)',
                        }}
                      />
                      <svg
                        viewBox="0 0 330 225"
                        className="absolute inset-0 w-full h-full"
                        fill="none"
                      >
                        <path
                          d="M0 225 L165 104 L330 225"
                          stroke={inv.envelopeLine}
                          strokeWidth="1.25"
                        />
                        <path
                          d="M0 0 L165 120 L330 0"
                          stroke={inv.envelopeBorder}
                          strokeWidth="1"
                          opacity="0.45"
                        />
                      </svg>
                    </div>

                    <div
                      aria-hidden="true"
                      className="envelope-perspective absolute inset-x-0 top-0 h-[126px] pointer-events-none z-20"
                    >
                      <div
                        className="w-full h-full origin-top transition-transform duration-700 ease-out"
                        style={{
                          transform:
                            phase === 'opening' ? 'rotateX(-176deg)' : 'rotateX(0deg)',
                        }}
                      >
                        <div
                          className="w-full h-full shadow-[0_6px_14px_rgba(15,23,42,0.08)] transition-all duration-500"
                          style={{
                            background: inv.envelopeFlap,
                            clipPath: 'polygon(0 0, 100% 0, 50% 100%)',
                          }}
                        />
                        <svg
                          viewBox="0 0 330 126"
                          className="absolute inset-0 w-full h-full pointer-events-none"
                          fill="none"
                        >
                          <path
                            d="M1 1 L165 124 L329 1"
                            stroke={inv.envelopeFlapStroke}
                            strokeWidth="1.6"
                          />
                        </svg>
                      </div>
                    </div>

                    <div
                      aria-hidden="true"
                      style={{
                        background: inv.sealGradient,
                        borderColor: inv.sealBorder,
                        boxShadow: inv.sealShadow,
                      }}
                      className={`absolute left-1/2 top-[53%] z-30 w-16 h-16 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 flex items-center justify-center transition-all duration-300 group-hover:scale-105 ${
                        phase === 'opening' ? 'animate-seal-break' : ''
                      }`}
                    >
                      <EnvelopeWaxSealEmblem
                        motif={inv.motif}
                        iconColor={inv.sealIconColor}
                        gemFill={inv.sealGemFill}
                      />
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleBreakSeal}
                  disabled={phase === 'opening'}
                  data-testid="break-seal-cta-button"
                  className="mt-8 inline-flex items-center gap-2 px-7 py-3.5 min-h-[48px] rounded-xl text-sm font-semibold text-white bg-[var(--panel-cta-bg,#0F172A)] hover:bg-[var(--panel-cta-hover,#1E293B)] disabled:opacity-70 shadow-md transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--panel-accent)] focus-visible:ring-offset-2"
                >
                  <LockOpen className="w-4 h-4 text-[var(--panel-cta-icon,#7DD3FC)]" aria-hidden="true" />
                  <span>
                    {phase === 'opening'
                      ? t('draw.reveal.breakingSeal')
                      : t('draw.reveal.breakSealBtn')}
                  </span>
                </button>
              </div>
            ) : (
              /* STAGE B: Opened Scene-Themed Luxury Invitation Card */
              <div className="py-7 space-y-6" data-testid="revealed-match-panel">
                <div
                  data-testid="invitation-card"
                  data-invitation-motif={inv.motif}
                  style={{
                    background: inv.cardOuterBg,
                    borderColor: inv.cardOuterBorder,
                    boxShadow: inv.cardOuterShadow,
                  }}
                  className="relative rounded-2xl border p-2.5 transition-all duration-500"
                >
                  <div
                    style={{ borderColor: inv.cardInnerBorder }}
                    className="relative rounded-xl border px-5 sm:px-8 py-8 text-center transition-colors duration-500"
                  >
                    <CardThemeFiligree
                      motif={inv.motif}
                      stroke={inv.filigreeStroke}
                      dot={inv.filigreeDot}
                      className="absolute top-2 left-2"
                    />
                    <CardThemeFiligree
                      motif={inv.motif}
                      stroke={inv.filigreeStroke}
                      dot={inv.filigreeDot}
                      className="absolute top-2 right-2 -scale-x-100"
                    />
                    <CardThemeFiligree
                      motif={inv.motif}
                      stroke={inv.filigreeStroke}
                      dot={inv.filigreeDot}
                      className="absolute bottom-2 left-2 -scale-y-100"
                    />
                    <CardThemeFiligree
                      motif={inv.motif}
                      stroke={inv.filigreeStroke}
                      dot={inv.filigreeDot}
                      className="absolute bottom-2 right-2 -scale-x-100 -scale-y-100"
                    />

                    <p
                      style={{ color: inv.kickerColor }}
                      className="text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors duration-300"
                    >
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t('draw.reveal.youAreGiftingTo')}</span>
                    </p>

                    <p
                      style={{ color: inv.receiverColor }}
                      className="mt-3 font-display text-4xl sm:text-5xl font-bold tracking-tight transition-colors duration-300 break-words [overflow-wrap:anywhere]"
                      data-testid="revealed-receiver-name"
                    >
                      {assignment.receiverDisplayName}
                    </p>

                    {assignment.receiverUsername && (
                      <p
                        data-testid="revealed-receiver-username"
                        style={{ color: inv.kickerColor }}
                        className="mt-1 font-mono text-sm font-semibold break-words [overflow-wrap:anywhere]"
                      >
                        @{assignment.receiverUsername}
                      </p>
                    )}

                    <p className="mt-2 text-[11px] font-medium text-[var(--panel-ink-muted,#64748B)]">
                      {localizedThemeLabel} · {localizedSceneName}
                    </p>

                    {assignment.receiverClue ? (
                      <div
                        data-testid="receiver-clue-box"
                        style={{
                          backgroundColor: inv.clueBg,
                          borderColor: inv.clueBorder,
                        }}
                        className="mt-6 mx-auto max-w-md rounded-xl border px-4 py-3.5 transition-colors duration-300 break-words [overflow-wrap:anywhere]"
                      >
                        <p className="text-sm text-[var(--panel-ink-secondary,#1E293B)] leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                          <span
                            style={{ color: inv.kickerColor }}
                            className="font-semibold"
                          >
                            {t('draw.reveal.clueLabel')}{' '}
                          </span>
                          <span
                            style={{ color: inv.receiverColor }}
                            className="font-display italic text-lg whitespace-pre-wrap break-words [overflow-wrap:anywhere]"
                          >
                            {assignment.receiverClue}
                          </span>
                        </p>
                      </div>
                    ) : (
                      <p className="mt-4 text-xs text-[var(--panel-ink-muted,#64748B)] italic">
                        {t('draw.reveal.noClueSpecified')}
                      </p>
                    )}

                    {/* Prominent Shortcut to the Receiver's Personal Christmas Tree */}
                    {onOpenReceiverTree &&
                      (assignment.receiverUsername || assignment.receiverUid) && (
                        <div className="mt-6 pt-4 border-t border-[var(--panel-divider,rgba(203,213,225,0.6))] flex justify-center">
                          <button
                            type="button"
                            data-testid="reveal-open-receiver-tree-button"
                            onClick={() =>
                              onOpenReceiverTree({
                                uid: assignment.receiverUid,
                                username: assignment.receiverUsername ?? '',
                                displayName: assignment.receiverDisplayName,
                              })
                            }
                            className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 shadow-sm transition-all cursor-pointer break-words [overflow-wrap:anywhere]"
                          >
                            <TreePine className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span>
                              {t('draw.reveal.leaveLetterOnReceiverTree', {
                                name: assignment.receiverDisplayName,
                                suffix: getTurkishSuffix(assignment.receiverDisplayName),
                              })}
                              {assignment.receiverUsername
                                ? ` (@${assignment.receiverUsername})`
                                : ''}
                            </span>
                          </button>
                        </div>
                      )}
                  </div>
                </div>

                {/* Budget & Delivery Date Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[var(--panel-divider,rgba(203,213,225,0.75))] border-y border-[var(--panel-divider,rgba(203,213,225,0.75))] py-4">
                  <div className="pb-3 sm:pb-0 sm:pr-5 flex items-center gap-3">
                    <Wallet className="w-4 h-4 text-[var(--panel-accent,#0284C7)] shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-xs text-[var(--panel-ink-muted,#64748B)]">
                        {t('draw.reveal.giftBudgetLabel')}
                      </p>
                      <p className="text-sm font-semibold text-[var(--panel-ink,#0F172A)] break-words [overflow-wrap:anywhere]">
                        {assignment.budget}
                      </p>
                    </div>
                  </div>

                  <div className="pt-3 sm:pt-0 sm:pl-5 flex items-center gap-3">
                    <Calendar className="w-4 h-4 text-[var(--panel-accent,#0284C7)] shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-xs text-[var(--panel-ink-muted,#64748B)]">
                        {t('draw.reveal.deliveryDateLabel')}
                      </p>
                      <p className="text-sm font-semibold text-[var(--panel-ink,#0F172A)] tabular-nums break-words [overflow-wrap:anywhere]">
                        {assignment.deliveryDate}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Privacy-Preserving Optional Gift Idea Advisor (Lazy-Loaded) */}
                <Suspense fallback={null}>
                  <GiftAdvisorPanel
                    assignmentKey={assignmentIdentityKey}
                    drawId={assignment.drawId}
                    budget={assignment.budget}
                    receiverClue={assignment.receiverClue}
                  />
                </Suspense>

                {/* Secondary Actions */}
                <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={handleReSeal}
                    data-testid="reseal-envelope-button"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold text-[var(--panel-ink-secondary,#1E293B)] bg-[var(--panel-surface-strong,#FFFFFF)] hover:bg-[var(--panel-surface-soft,#F0F9FF)] border border-[var(--panel-input-border,#CBD5E1)] transition-colors cursor-pointer"
                  >
                    <EyeOff className="w-3.5 h-3.5 text-[var(--panel-ink-muted,#475569)]" aria-hidden="true" />
                    <span>{t('draw.reveal.hideResultAgainBtn')}</span>
                  </button>

                  {!embedded && (
                    <button
                      type="button"
                      onClick={onBackToCreator}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-xl text-xs font-semibold text-[var(--panel-accent,#0284C7)] hover:opacity-80 transition-colors cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t('draw.backToDashboard')}</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Sealed Footer Info */}
            {phase !== 'revealed' && (
              <div className="pt-4 border-t border-[var(--panel-divider,rgba(203,213,225,0.6))] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--panel-ink-muted,#475569)]">
                <span>
                  {t('draw.budgetLabel')}{' '}
                  <strong className="text-[var(--panel-ink,#0F172A)]">{assignment.budget}</strong> ·{' '}
                  {t('draw.deliveryLabel')}{' '}
                  <strong className="text-[var(--panel-ink,#0F172A)] tabular-nums">
                    {assignment.deliveryDate}
                  </strong>
                </span>
                {!embedded && (
                  <button
                    type="button"
                    onClick={onBackToCreator}
                    className="font-semibold text-[var(--panel-accent,#0284C7)] hover:underline cursor-pointer"
                  >
                    {t('draw.backToDashboard')}
                  </button>
                )}
              </div>
            )}
        </div>
      </FrostCard>
    </div>
  );
}
