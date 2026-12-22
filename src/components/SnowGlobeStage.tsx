import { Suspense, lazy, memo, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { STAGE_LAYER_Z_INDEX } from '../lib/livingFigures';
import type { SceneDefinition, SceneId } from '../lib/scenes';
import { AURORA_GLITTER_COLORS } from '../lib/shakeEasterEgg';
import { SceneFigureLayer } from './SceneFigureLayers';
import { SnowCanvas, type SnowDensity } from './SnowCanvas';

const ScenicModeDock = lazy(() => import('./ScenicModeDock'));

interface SnowGlobeStageProps {
  scene: SceneDefinition;
  density: SnowDensity;
  shakeCount: number;
  isAuroraActive?: boolean;
  onSelectScene?: (sceneId: SceneId) => void;
  showSceneDock?: boolean;
}

/**
 * High-contrast hand-illustrated SVG Swiss Alps & fairytale castle fallback
 * automatically shown if /winter-scene.png is missing or fails to load.
 */
function AlpineFallbackBackdrop() {
  return (
    <svg
      viewBox="0 0 1600 900"
      preserveAspectRatio="xMidYMin slice"
      className="w-full h-full object-cover"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="nordic-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#7DD3FC" />
          <stop offset="38%" stopColor="#BAE6FD" />
          <stop offset="72%" stopColor="#E0F2FE" />
          <stop offset="100%" stopColor="#F8FAFC" />
        </linearGradient>
        <linearGradient id="peak-shadow" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#94A3B8" />
          <stop offset="100%" stopColor="#CBD5E1" />
        </linearGradient>
        <linearGradient id="valley-snow" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#E2E8F0" />
        </linearGradient>
      </defs>

      {/* Luminous ice-blue winter sky */}
      <rect width="1600" height="900" fill="url(#nordic-sky)" />

      {/* Distant majestic Alpine peaks */}
      <path
        d="M-40 620 L210 290 L380 440 L610 215 L840 430 L1075 180 L1320 410 L1520 265 L1660 440 L1660 900 L-40 900 Z"
        fill="#FFFFFF"
        stroke="#1E293B"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {/* Mountain ridge ink shading */}
      <path
        d="M610 215 L655 340 L740 410 L840 430 L610 215 Z M1075 180 L1140 315 L1230 390 L1320 410 L1075 180 Z M210 290 L255 390 L380 440 L210 290 Z"
        fill="url(#peak-shadow)"
        opacity="0.58"
      />

      {/* Midground snowy ridge on the upper-left supporting the Alpine castle */}
      <path
        d="M-40 530 Q180 400 420 420 Q620 445 780 620 L-40 690 Z"
        fill="#F8FAFC"
        stroke="#1E293B"
        strokeWidth="2.4"
      />
      <path
        d="M360 420 Q500 460 660 595 L430 615 Q340 510 360 420 Z"
        fill="#CBD5E1"
        opacity="0.6"
      />

      {/* Upper-left Storybook Alpine Castle Silhouette */}
      <g transform="translate(220, 155)" stroke="#1E293B" strokeWidth="2.2" strokeLinejoin="round">
        {/* Main stone keep */}
        <rect x="64" y="130" width="128" height="128" fill="#F8FAFC" />
        <polygon points="56,130 128,62 200,130" fill="#E2E8F0" />
        {/* Tall central spire */}
        <rect x="112" y="45" width="32" height="90" fill="#FFFFFF" />
        <polygon points="106,45 128,-22 150,45" fill="#334155" />
        {/* Left turret */}
        <rect x="30" y="108" width="36" height="150" fill="#FFFFFF" />
        <polygon points="24,108 48,54 72,108" fill="#1E293B" />
        {/* Right bastion tower */}
        <rect x="190" y="118" width="44" height="140" fill="#F8FAFC" />
        <polygon points="184,118 212,68 240,118" fill="#334155" />
        {/* Outer curved wall */}
        <path d="M18 258 L256 258 L256 226 L18 226 Z" fill="#E2E8F0" />
        {/* Warm cream (#FEF3C7) glowing castle windows */}
        <rect x="43" y="138" width="9" height="16" rx="4" fill="#FEF3C7" stroke="#1E293B" strokeWidth="1.2" />
        <rect x="43" y="174" width="9" height="16" rx="4" fill="#FEF3C7" stroke="#1E293B" strokeWidth="1.2" />
        <rect x="92" y="158" width="11" height="18" rx="5" fill="#FEF3C7" stroke="#1E293B" strokeWidth="1.2" />
        <rect x="123" y="158" width="11" height="18" rx="5" fill="#FEF3C7" stroke="#1E293B" strokeWidth="1.2" />
        <rect x="154" y="158" width="11" height="18" rx="5" fill="#FEF3C7" stroke="#1E293B" strokeWidth="1.2" />
        <rect x="206" y="150" width="10" height="18" rx="5" fill="#FEF3C7" stroke="#1E293B" strokeWidth="1.2" />
        <rect x="123" y="84" width="10" height="16" rx="5" fill="#FEF3C7" stroke="#1E293B" strokeWidth="1.2" />
      </g>

      {/* Rolling snowy foreground slopes */}
      <path
        d="M-40 650 Q380 570 820 675 T1660 610 L1660 920 L-40 920 Z"
        fill="url(#valley-snow)"
        stroke="#1E293B"
        strokeWidth="2"
      />

      {/* Frosted pine silhouettes on left & right foreground */}
      <g fill="#FFFFFF" stroke="#1E293B" strokeWidth="2" strokeLinejoin="round">
        <polygon points="85,565 40,715 130,715" />
        <polygon points="150,610 112,745 188,745" />
        <polygon points="1450,560 1405,725 1495,725" />
        <polygon points="1535,525 1485,710 1585,710" />
      </g>
    </svg>
  );
}

/**
 * Delicate hand-etched SVG frost crystal filigree placed in each corner of the snow globe frame.
 */
function FrostCornerMotif({
  className,
  strokeColor,
}: {
  className: string;
  strokeColor: string;
}) {
  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      aria-hidden="true"
      className={`w-24 h-24 sm:w-32 sm:h-32 pointer-events-none select-none ${className}`}
    >
      <g stroke={strokeColor} strokeWidth="1.25" strokeLinecap="round">
        {/* Main crystalline rays */}
        <path d="M12 12 L78 12 M12 12 L12 78 M12 12 L62 62" />
        {/* Delicate ice branches */}
        <path d="M36 12 L46 22 M54 12 L62 20 M12 36 L22 46 M12 54 L20 62" />
        <path d="M32 32 L46 32 M32 32 L32 46 M48 48 L60 48 M48 48 L48 60" />
        {/* Miniature corner star */}
        <path d="M24 24 L24 17 M24 24 L31 24 M24 24 L24 31 M24 24 L17 24" stroke="#FEF3C7" />
      </g>
      <circle cx="12" cy="12" r="2.5" fill="#FFFFFF" opacity="0.85" />
      <circle cx="62" cy="62" r="1.8" fill={strokeColor} opacity="0.75" />
    </svg>
  );
}

export const SnowGlobeStage = memo(function SnowGlobeStage({
  scene,
  density,
  shakeCount,
  isAuroraActive = false,
  onSelectScene,
  showSceneDock = false,
}: SnowGlobeStageProps) {
  const { t } = useTranslation();
  const [imageStage, setImageStage] = useState<'webp' | 'fallback' | 'svg'>('webp');
  const [outgoingScene, setOutgoingScene] = useState<SceneDefinition | null>(null);
  const [isEntering, setIsEntering] = useState(false);
  const [isShaking, setIsShaking] = useState(false);
  const [isCheering, setIsCheering] = useState(false);

  const prevSceneRef = useRef<SceneDefinition>(scene);
  const parallaxRef = useRef<HTMLDivElement | null>(null);
  const targetOffsetRef = useRef({ x: 0, y: 0 });
  const currentOffsetRef = useRef({ x: 0, y: 0 });

  // Smooth cross-fade when the user switches between winter scenes
  useEffect(() => {
    setImageStage('webp');

    if (prevSceneRef.current.id !== scene.id) {
      setOutgoingScene(prevSceneRef.current);
      setIsEntering(true);
      prevSceneRef.current = scene;

      const raf = window.requestAnimationFrame(() => {
        setIsEntering(false);
      });
      const clearTimer = window.setTimeout(() => {
        setOutgoingScene(null);
      }, 520);

      return () => {
        window.cancelAnimationFrame(raf);
        window.clearTimeout(clearTimer);
      };
    }
  }, [scene]);

  // Trigger 500ms smooth physical shake + 1.15s figure cheer hop when shakeCount increments
  useEffect(() => {
    if (shakeCount === 0) return;
    setIsShaking(true);
    setIsCheering(true);
    const shakeTimer = window.setTimeout(() => {
      setIsShaking(false);
    }, 520);
    const cheerTimer = window.setTimeout(() => {
      setIsCheering(false);
    }, 1150);
    return () => {
      window.clearTimeout(shakeTimer);
      window.clearTimeout(cheerTimer);
    };
  }, [shakeCount]);

  // Smooth lerped 2D mouse parallax (max ±12px) on fine-pointer desktop devices only; pauses when tab is hidden
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
    if (prefersReducedMotion || isCoarsePointer) return;

    const MAX_SHIFT = 12;
    let rafId = 0;
    let running = false;

    const step = () => {
      if (document.visibilityState === 'hidden') {
        running = false;
        return;
      }
      const cur = currentOffsetRef.current;
      const tgt = targetOffsetRef.current;
      cur.x += (tgt.x - cur.x) * 0.08;
      cur.y += (tgt.y - cur.y) * 0.08;

      if (parallaxRef.current) {
        parallaxRef.current.style.transform = `translate3d(${cur.x.toFixed(2)}px, ${cur.y.toFixed(2)}px, 0) scale(1.04)`;
      }

      if (Math.abs(tgt.x - cur.x) > 0.05 || Math.abs(tgt.y - cur.y) > 0.05) {
        rafId = window.requestAnimationFrame(step);
      } else {
        running = false;
      }
    };

    const ensureLoop = () => {
      if (!running && document.visibilityState !== 'hidden') {
        running = true;
        rafId = window.requestAnimationFrame(step);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const nx = (e.clientX / window.innerWidth - 0.5) * 2; // -1..1
      const ny = (e.clientY / window.innerHeight - 0.5) * 2; // -1..1
      targetOffsetRef.current.x = -nx * MAX_SHIFT;
      targetOffsetRef.current.y = -ny * (MAX_SHIFT * 0.75);
      ensureLoop();
    };

    const onPointerLeave = () => {
      targetOffsetRef.current.x = 0;
      targetOffsetRef.current.y = 0;
      ensureLoop();
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        window.cancelAnimationFrame(rafId);
        running = false;
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('mouseleave', onPointerLeave);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('mouseleave', onPointerLeave);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  const sceneAlt = t(`common.scenes.${scene.id}.alt`, { defaultValue: scene.alt });

  return (
    <>
      <div
        data-testid="snow-globe-stage"
        data-scene={scene.id}
        style={{ backgroundColor: scene.atmosphere.bgColor }}
        className={`fixed inset-0 z-0 overflow-hidden transition-colors duration-700 ${
          isShaking ? 'animate-globe-shake' : ''
        }`}
      >
        {/* 1. Parallax Cross-Fade Backdrop Layer (z-index: 1) */}
        <div
          ref={parallaxRef}
          className="absolute inset-0 will-change-transform"
          style={{
            zIndex: STAGE_LAYER_Z_INDEX.backdrop,
            transform: 'translate3d(0px, 0px, 0px) scale(1.04)',
          }}
        >
          {outgoingScene && (
            <img
              key={`outgoing-${outgoingScene.id}`}
              src={outgoingScene.imageSrc}
              srcSet={`${outgoingScene.mobileImageSrc} 800w, ${outgoingScene.imageSrc} 1600w`}
              sizes="100vw"
              alt=""
              aria-hidden="true"
              decoding="async"
              referrerPolicy="no-referrer"
              className={`absolute inset-0 w-full h-full object-cover ${outgoingScene.objectPosition} select-none`}
            />
          )}

          {imageStage !== 'svg' ? (
            <img
              key={`${scene.id}-${imageStage}`}
              data-testid="scene-backdrop-image"
              src={imageStage === 'webp' ? scene.imageSrc : scene.fallbackImageSrc}
              srcSet={
                imageStage === 'webp'
                  ? `${scene.mobileImageSrc} 800w, ${scene.imageSrc} 1600w`
                  : undefined
              }
              sizes="100vw"
              alt={sceneAlt}
              fetchPriority="high"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() =>
                setImageStage((prev) => (prev === 'webp' ? 'fallback' : 'svg'))
              }
              className={`relative w-full h-full object-cover ${scene.objectPosition} select-none transition-opacity duration-500 ease-out ${
                isEntering ? 'opacity-0' : 'opacity-100'
              }`}
            />
          ) : (
            <AlpineFallbackBackdrop />
          )}
        </div>

        {/* 2. Far Depth Plane 2D Figures (z-index: 3, behind mist) */}
        <SceneFigureLayer sceneId={scene.id} depth="far" isCheering={isCheering} />

        {/* 3. Atmospheric Drifting Mist / Candlelight Glow Layer (z-index: 4) */}
        <div
          data-testid="stage-mist-layer"
          aria-hidden="true"
          style={{ zIndex: STAGE_LAYER_Z_INDEX.mist }}
          className="fixed inset-0 pointer-events-none overflow-hidden"
        >
          <div
            className="animate-mist-primary absolute -left-[12%] top-[28%] w-[75vw] h-[42vh] rounded-full"
            style={{
              background: scene.atmosphere.mistPrimary,
            }}
          />
          <div
            className="animate-mist-secondary absolute -right-[10%] top-[44%] w-[68vw] h-[38vh] rounded-full"
            style={{
              background: scene.atmosphere.mistSecondary,
            }}
          />
        </div>

        {/* 4. Midground Depth Plane 2D Figures (z-index: 6, in front of mist & behind snowfall) */}
        <SceneFigureLayer sceneId={scene.id} depth="mid" isCheering={isCheering} />

        {/* 5. Layered 60 FPS Snowfall & Glitter Canvas (z-index: 10) */}
        <SnowCanvas
          density={isAuroraActive ? 'intense' : density}
          vortexTrigger={shakeCount}
          glitterColors={isAuroraActive ? AURORA_GLITTER_COLORS : scene.atmosphere.glitterColors}
          opacityScale={isAuroraActive ? 1 : scene.atmosphere.snowOpacityScale}
        />

        {/* 6. Near Foreground Depth Plane 2D Figures (z-index: 12, in front of snowfall & behind glass dome) */}
        <SceneFigureLayer sceneId={scene.id} depth="near" isCheering={isCheering} />

        {/* 7. Snow Globe Curved Glass Reflections, Frosted Vignette & Corner Ice Crystals (z-index: 20) */}
        <div
          data-testid="stage-glass-layer"
          aria-hidden="true"
          style={{ zIndex: STAGE_LAYER_Z_INDEX.glassOverlay }}
          className="fixed inset-0 pointer-events-none overflow-hidden"
        >
          {/* Subtle frosted crystalline perimeter vignette */}
          <div
            className="absolute inset-0 transition-all duration-500"
            style={{
              background: scene.atmosphere.vignette,
            }}
          />

          {/* Inner curved glass rim highlight */}
          <div
            className="absolute inset-2 sm:inset-3 rounded-[28px] sm:rounded-[38px] border transition-all duration-500"
            style={{
              borderColor: scene.atmosphere.rimBorder,
              boxShadow: scene.atmosphere.rimShadow,
            }}
          />

          {/* Curved glass specular arc (top-left dome reflection) */}
          <svg
            viewBox="0 0 1440 900"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full"
          >
            <defs>
              <linearGradient id="glass-arc-top" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.58" />
                <stop offset="45%" stopColor="#E0F2FE" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="glass-arc-bottom" x1="1" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.42" />
                <stop offset="60%" stopColor="#BAE6FD" stopOpacity="0.12" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d="M 48 250 C 56 96, 150 42, 420 34"
              stroke="url(#glass-arc-top)"
              strokeWidth="7"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d="M 68 188 C 76 105, 134 64, 290 54"
              stroke="rgba(255,255,255,0.48)"
              strokeWidth="2.5"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d="M 1392 660 C 1384 806, 1292 858, 1040 866"
              stroke="url(#glass-arc-bottom)"
              strokeWidth="6"
              strokeLinecap="round"
              fill="none"
            />
          </svg>

          {/* Four corner delicate ice crystal motifs */}
          <FrostCornerMotif
            strokeColor={scene.atmosphere.cornerStroke}
            className="absolute top-2 left-2 sm:top-3 sm:left-3 opacity-80"
          />
          <FrostCornerMotif
            strokeColor={scene.atmosphere.cornerStroke}
            className="absolute top-2 right-2 sm:top-3 sm:right-3 -scale-x-100 opacity-75"
          />
          <FrostCornerMotif
            strokeColor={scene.atmosphere.cornerStroke}
            className="absolute bottom-2 left-2 sm:bottom-3 sm:left-3 -scale-y-100 opacity-70"
          />
          <FrostCornerMotif
            strokeColor={scene.atmosphere.cornerStroke}
            className="absolute bottom-2 right-2 sm:bottom-3 sm:right-3 -scale-x-100 -scale-y-100 opacity-75"
          />
        </div>
      </div>

      {/* Integrated Frosted Stage Scene Selector Dock (lazy-loaded only in Scenic Mode) */}
      {showSceneDock && onSelectScene && (
        <Suspense fallback={null}>
          <ScenicModeDock scene={scene} onSelectScene={onSelectScene} />
        </Suspense>
      )}
    </>
  );
});
