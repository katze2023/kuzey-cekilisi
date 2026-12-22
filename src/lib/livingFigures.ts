/**
 * Color-Matched 2D Layered Living Figures Cast, Depth Planes & Kinematics
 *
 * Pure simulation & layout metadata (zero DOM dependencies) for CSS-animated
 * 2D storybook figures harmonized to each selectable winter scene across
 * 3 explicit depth layers inside SnowGlobeStage:
 * - far  (z-index 3) : behind atmospheric mist (z-4)
 * - mid  (z-index 6) : in front of mist, behind SnowCanvas (z-10)
 * - near (z-index 12): in front of SnowCanvas, behind glass dome rim (z-20)
 */

import type { SceneId } from './scenes';

export type FigureDepth = 'far' | 'mid' | 'near';

export const STAGE_LAYER_Z_INDEX = {
  backdrop: 1,
  farFigures: 3,
  mist: 4,
  midFigures: 6,
  snowCanvas: 10,
  nearFigures: 12,
  glassOverlay: 20,
} as const;

export const DEPTH_Z_INDEX: Record<FigureDepth, number> = {
  far: STAGE_LAYER_Z_INDEX.farFigures,
  mid: STAGE_LAYER_Z_INDEX.midFigures,
  near: STAGE_LAYER_Z_INDEX.nearFigures,
};

export type FigureKind =
  | 'santa-sleigh'
  | 'santa-walker'
  | 'elf'
  | 'wooden-soldier'
  | 'wooden-ballerina'
  | 'rocking-horse'
  | 'deer'
  | 'arctic-fox'
  | 'fireside-cat'
  | 'winter-bird'
  | 'winter-dog'
  | 'ice-skater'
  | 'skater-couple'
  | 'festive-stroller';

export type MotionKind =
  | 'glide-sky'
  | 'flutter-sky'
  | 'skate-rink'
  | 'patrol-ground'
  | 'hop-ground'
  | 'twirl-spot'
  | 'rock-spot'
  | 'sit-cozy';

export interface FigurePalette {
  ink: string;
  primary: string;
  secondary: string;
  accent: string;
  trim: string;
  skin: string;
  wood: string;
  woodDark: string;
  glow: string;
  shadow: string;
  iceReflection: number;
}

export interface FigureActor {
  id: string;
  kind: FigureKind;
  motion: MotionKind;
  /** Depth layer determining z-index interleaving with mist & snow */
  depth: FigureDepth;
  /** Normalized anchor X (0..1 of viewport width) */
  anchorX: number;
  /** Normalized anchor Y (0..1 of viewport height) */
  anchorY: number;
  /** Normalized horizontal travel radius / span */
  rangeX: number;
  /** Normalized vertical amplitude or ellipse radius */
  rangeY: number;
  /** Visual scale multiplier */
  scale: number;
  /** Angular / cycle speed (negative reverses loop direction) */
  speed: number;
  /** Initial phase offset */
  phase: number;
  /** Render translucent upside-down mirror reflection beneath feet */
  hasIceReflection?: boolean;
  /** Optional individual coat/dress color override staying within scene harmony */
  variantPrimary?: string;
  /** Optional individual scarf/accent color override staying within scene harmony */
  variantAccent?: string;
}

export interface SceneCast {
  sceneId: SceneId;
  palette: FigurePalette;
  actors: readonly FigureActor[];
}

export interface FigurePose {
  x: number;
  y: number;
  facing: 1 | -1;
  scale: number;
  bobY: number;
  tiltRad: number;
  limbPhase: number;
  spinScaleX: number;
  alpha: number;
}

export interface FigureCssMotion {
  trackClass: string;
  facingClass: string;
  bodyClass: string;
  trackDurationSec: number;
  trackDelaySec: number;
  bodyDurationSec: number;
  bodyDelaySec: number;
  travelVw: number;
  travelVh: number;
  reverseDirection: boolean;
}

export const SCENE_CASTS: Record<SceneId, SceneCast> = {
  'alpine-castle': {
    sceneId: 'alpine-castle',
    palette: {
      ink: '#1E293B',
      primary: '#0284C7',
      secondary: '#334155',
      accent: '#7DD3FC',
      trim: '#F8FAFC',
      skin: '#FDE8D7',
      wood: '#94A3B8',
      woodDark: '#475569',
      glow: '#FEF3C7',
      shadow: 'rgba(15, 23, 42, 0.16)',
      iceReflection: 0,
    },
    actors: [
      {
        id: 'alpine-santa-sleigh',
        kind: 'santa-sleigh',
        motion: 'glide-sky',
        depth: 'far',
        anchorX: 0.5,
        anchorY: 0.15,
        rangeX: 0.62,
        rangeY: 0.024,
        scale: 0.92,
        speed: 0.036,
        phase: 0.18,
        variantPrimary: '#0369A1',
        variantAccent: '#FEF3C7',
      },
      {
        id: 'alpine-bird-1',
        kind: 'winter-bird',
        motion: 'flutter-sky',
        depth: 'far',
        anchorX: 0.24,
        anchorY: 0.26,
        rangeX: 0.14,
        rangeY: 0.03,
        scale: 0.86,
        speed: 0.42,
        phase: 0.4,
        variantPrimary: '#38BDF8',
        variantAccent: '#F8FAFC',
      },
      {
        id: 'alpine-bird-2',
        kind: 'winter-bird',
        motion: 'flutter-sky',
        depth: 'far',
        anchorX: 0.78,
        anchorY: 0.31,
        rangeX: 0.12,
        rangeY: 0.026,
        scale: 0.78,
        speed: -0.36,
        phase: 2.3,
        variantPrimary: '#64748B',
        variantAccent: '#E0F2FE',
      },
      {
        id: 'alpine-deer',
        kind: 'deer',
        motion: 'patrol-ground',
        depth: 'mid',
        anchorX: 0.39,
        anchorY: 0.87,
        rangeX: 0.07,
        rangeY: 0.008,
        scale: 1.04,
        speed: 0.24,
        phase: 0.7,
        variantPrimary: '#CBD5E1',
        variantAccent: '#64748B',
      },
      {
        id: 'alpine-fox',
        kind: 'arctic-fox',
        motion: 'hop-ground',
        depth: 'mid',
        anchorX: 0.75,
        anchorY: 0.86,
        rangeX: 0.08,
        rangeY: 0.01,
        scale: 0.96,
        speed: -0.31,
        phase: 1.8,
        variantPrimary: '#F8FAFC',
        variantAccent: '#94A3B8',
      },
      {
        id: 'alpine-soldier',
        kind: 'wooden-soldier',
        motion: 'patrol-ground',
        depth: 'mid',
        anchorX: 0.54,
        anchorY: 0.91,
        rangeX: 0.07,
        rangeY: 0.005,
        scale: 0.94,
        speed: 0.29,
        phase: 1.2,
        variantPrimary: '#0369A1',
        variantAccent: '#7DD3FC',
      },
      {
        id: 'alpine-stroller',
        kind: 'festive-stroller',
        motion: 'patrol-ground',
        depth: 'near',
        anchorX: 0.12,
        anchorY: 0.93,
        rangeX: 0.07,
        rangeY: 0.006,
        scale: 1.04,
        speed: 0.22,
        phase: 4.2,
        variantPrimary: '#1E3A5F',
        variantAccent: '#7DD3FC',
      },
      {
        id: 'alpine-elf',
        kind: 'elf',
        motion: 'hop-ground',
        depth: 'near',
        anchorX: 0.88,
        anchorY: 0.93,
        rangeX: 0.07,
        rangeY: 0.007,
        scale: 1.02,
        speed: -0.3,
        phase: 3.1,
        variantPrimary: '#0284C7',
        variantAccent: '#FEF3C7',
      },
    ],
  },

  'fireside-tree': {
    sceneId: 'fireside-tree',
    palette: {
      ink: 'rgba(41, 21, 10, 0.78)',
      primary: '#991B1B',
      secondary: '#14532D',
      accent: '#F59E0B',
      trim: '#FEF3C7',
      skin: '#F3CFA9',
      wood: '#92400E',
      woodDark: '#451A03',
      glow: '#FDE68A',
      shadow: 'rgba(20, 10, 4, 0.38)',
      iceReflection: 0,
    },
    actors: [
      {
        id: 'fireside-sleigh',
        kind: 'santa-sleigh',
        motion: 'glide-sky',
        depth: 'far',
        anchorX: 0.5,
        anchorY: 0.14,
        rangeX: 0.62,
        rangeY: 0.02,
        scale: 0.76,
        speed: 0.03,
        phase: 0.26,
        variantPrimary: '#991B1B',
        variantAccent: '#FDE68A',
      },
      {
        id: 'fireside-bird',
        kind: 'winter-bird',
        motion: 'flutter-sky',
        depth: 'far',
        anchorX: 0.76,
        anchorY: 0.29,
        rangeX: 0.09,
        rangeY: 0.024,
        scale: 0.84,
        speed: -0.38,
        phase: 1.1,
        variantPrimary: '#D97706',
        variantAccent: '#FEF3C7',
      },
      {
        id: 'fireside-santa-walker',
        kind: 'santa-walker',
        motion: 'patrol-ground',
        depth: 'mid',
        anchorX: 0.23,
        anchorY: 0.89,
        rangeX: 0.07,
        rangeY: 0.005,
        scale: 1.12,
        speed: 0.2,
        phase: 4.5,
        variantPrimary: '#991B1B',
        variantAccent: '#FEF3C7',
      },
      {
        id: 'fireside-rocking-horse',
        kind: 'rocking-horse',
        motion: 'rock-spot',
        depth: 'mid',
        anchorX: 0.72,
        anchorY: 0.90,
        rangeX: 0,
        rangeY: 0,
        scale: 1.16,
        speed: 1.65,
        phase: 0.8,
        variantPrimary: '#A16207',
        variantAccent: '#991B1B',
      },
      {
        id: 'fireside-cat',
        kind: 'fireside-cat',
        motion: 'sit-cozy',
        depth: 'mid',
        anchorX: 0.84,
        anchorY: 0.91,
        rangeX: 0,
        rangeY: 0,
        scale: 1.12,
        speed: 1.15,
        phase: 0.2,
        variantPrimary: '#B45309',
        variantAccent: '#FDE68A',
      },
      {
        id: 'fireside-ballerina',
        kind: 'wooden-ballerina',
        motion: 'twirl-spot',
        depth: 'near',
        anchorX: 0.12,
        anchorY: 0.94,
        rangeX: 0,
        rangeY: 0,
        scale: 1.24,
        speed: 1.45,
        phase: 0.3,
        variantPrimary: '#FEF3C7',
        variantAccent: '#D97706',
      },
      {
        id: 'fireside-soldier',
        kind: 'wooden-soldier',
        motion: 'patrol-ground',
        depth: 'near',
        anchorX: 0.38,
        anchorY: 0.95,
        rangeX: 0.11,
        rangeY: 0.005,
        scale: 1.18,
        speed: 0.32,
        phase: 0.9,
        variantPrimary: '#991B1B',
        variantAccent: '#F59E0B',
      },
      {
        id: 'fireside-elf',
        kind: 'elf',
        motion: 'hop-ground',
        depth: 'near',
        anchorX: 0.59,
        anchorY: 0.95,
        rangeX: 0.09,
        rangeY: 0.006,
        scale: 1.12,
        speed: -0.34,
        phase: 2.1,
        variantPrimary: '#166534',
        variantAccent: '#FBBF24',
      },
    ],
  },

  'nutcracker-workshop': {
    sceneId: 'nutcracker-workshop',
    palette: {
      ink: 'rgba(36, 18, 8, 0.78)',
      primary: '#9F1239',
      secondary: '#166534',
      accent: '#D97706',
      trim: '#FEF3C7',
      skin: '#F4D1AE',
      wood: '#854D0E',
      woodDark: '#422006',
      glow: '#FDE68A',
      shadow: 'rgba(18, 9, 4, 0.42)',
      iceReflection: 0,
    },
    actors: [
      {
        id: 'workshop-santa-sleigh',
        kind: 'santa-sleigh',
        motion: 'glide-sky',
        depth: 'far',
        anchorX: 0.5,
        anchorY: 0.14,
        rangeX: 0.62,
        rangeY: 0.022,
        scale: 0.82,
        speed: 0.032,
        phase: 0.35,
        variantPrimary: '#9F1239',
        variantAccent: '#FDE68A',
      },
      {
        id: 'workshop-bird',
        kind: 'winter-bird',
        motion: 'flutter-sky',
        depth: 'far',
        anchorX: 0.82,
        anchorY: 0.25,
        rangeX: 0.1,
        rangeY: 0.026,
        scale: 0.88,
        speed: -0.44,
        phase: 1.2,
        variantPrimary: '#B91C1C',
        variantAccent: '#FEF3C7',
      },
      {
        id: 'workshop-santa-walker',
        kind: 'santa-walker',
        motion: 'patrol-ground',
        depth: 'mid',
        anchorX: 0.72,
        anchorY: 0.89,
        rangeX: 0.05,
        rangeY: 0.004,
        scale: 1.04,
        speed: -0.22,
        phase: 2.6,
        variantPrimary: '#9F1239',
        variantAccent: '#FEF3C7',
      },
      {
        id: 'workshop-rocking-horse',
        kind: 'rocking-horse',
        motion: 'rock-spot',
        depth: 'mid',
        anchorX: 0.84,
        anchorY: 0.91,
        rangeX: 0,
        rangeY: 0,
        scale: 1.22,
        speed: 1.75,
        phase: 1.4,
        variantPrimary: '#92400E',
        variantAccent: '#166534',
      },
      {
        id: 'workshop-ballerina',
        kind: 'wooden-ballerina',
        motion: 'twirl-spot',
        depth: 'near',
        anchorX: 0.14,
        anchorY: 0.94,
        rangeX: 0,
        rangeY: 0,
        scale: 1.26,
        speed: 1.5,
        phase: 0.1,
        variantPrimary: '#FEF3C7',
        variantAccent: '#9F1239',
      },
      {
        id: 'workshop-soldier',
        kind: 'wooden-soldier',
        motion: 'patrol-ground',
        depth: 'near',
        anchorX: 0.51,
        anchorY: 0.96,
        rangeX: 0.11,
        rangeY: 0.005,
        scale: 1.18,
        speed: 0.28,
        phase: 1.3,
        variantPrimary: '#9F1239',
        variantAccent: '#F59E0B',
      },
      {
        id: 'workshop-elf',
        kind: 'elf',
        motion: 'hop-ground',
        depth: 'near',
        anchorX: 0.25,
        anchorY: 0.95,
        rangeX: 0.06,
        rangeY: 0.006,
        scale: 1.12,
        speed: 0.35,
        phase: 3.4,
        variantPrimary: '#166534',
        variantAccent: '#FBBF24',
      },
    ],
  },

  'ice-rink-square': {
    sceneId: 'ice-rink-square',
    palette: {
      ink: 'rgba(30, 41, 59, 0.56)',
      primary: '#881337',
      secondary: '#1E3A5F',
      accent: '#D97706',
      trim: '#F5E6C8',
      skin: '#E8C5A5',
      wood: '#78350F',
      woodDark: '#451A03',
      glow: '#FEF3C7',
      shadow: 'rgba(15, 23, 42, 0.20)',
      iceReflection: 0.32,
    },
    actors: [
      {
        id: 'rink-santa-sleigh',
        kind: 'santa-sleigh',
        motion: 'glide-sky',
        depth: 'far',
        anchorX: 0.5,
        anchorY: 0.15,
        rangeX: 0.62,
        rangeY: 0.024,
        scale: 0.84,
        speed: 0.038,
        phase: 0.52,
        variantPrimary: '#881337',
        variantAccent: '#FDE68A',
      },
      {
        id: 'rink-bird',
        kind: 'winter-bird',
        motion: 'flutter-sky',
        depth: 'far',
        anchorX: 0.69,
        anchorY: 0.25,
        rangeX: 0.13,
        rangeY: 0.025,
        scale: 0.76,
        speed: 0.38,
        phase: 0.9,
        variantPrimary: '#475569',
        variantAccent: '#FEF3C7',
      },
      {
        id: 'rink-skater-far',
        kind: 'ice-skater',
        motion: 'skate-rink',
        depth: 'far',
        anchorX: 0.48,
        anchorY: 0.73,
        rangeX: 0.16,
        rangeY: 0.032,
        scale: 0.76,
        speed: -0.34,
        phase: 2.1,
        hasIceReflection: true,
        variantPrimary: '#1E3A5F',
        variantAccent: '#F59E0B',
      },
      {
        id: 'rink-couple',
        kind: 'skater-couple',
        motion: 'skate-rink',
        depth: 'mid',
        anchorX: 0.52,
        anchorY: 0.81,
        rangeX: 0.19,
        rangeY: 0.048,
        scale: 1.0,
        speed: 0.28,
        phase: 0.4,
        hasIceReflection: true,
        variantPrimary: '#881337',
        variantAccent: '#FEF3C7',
      },
      {
        id: 'rink-skater-mid',
        kind: 'ice-skater',
        motion: 'skate-rink',
        depth: 'mid',
        anchorX: 0.41,
        anchorY: 0.83,
        rangeX: 0.15,
        rangeY: 0.038,
        scale: 0.92,
        speed: -0.3,
        phase: 4.8,
        hasIceReflection: true,
        variantPrimary: '#B45309',
        variantAccent: '#E0F2FE',
      },
      {
        id: 'rink-elf-skater',
        kind: 'elf',
        motion: 'skate-rink',
        depth: 'mid',
        anchorX: 0.30,
        anchorY: 0.79,
        rangeX: 0.1,
        rangeY: 0.026,
        scale: 0.88,
        speed: 0.36,
        phase: 1.5,
        hasIceReflection: true,
        variantPrimary: '#2D5A3D',
        variantAccent: '#F5E6C8',
      },
      {
        id: 'rink-skater-near',
        kind: 'ice-skater',
        motion: 'skate-rink',
        depth: 'near',
        anchorX: 0.56,
        anchorY: 0.90,
        rangeX: 0.2,
        rangeY: 0.04,
        scale: 1.06,
        speed: 0.34,
        phase: 3.7,
        hasIceReflection: true,
        variantPrimary: '#2D5A3D',
        variantAccent: '#E9D5A1',
      },
      {
        id: 'rink-stroller',
        kind: 'festive-stroller',
        motion: 'patrol-ground',
        depth: 'near',
        anchorX: 0.87,
        anchorY: 0.91,
        rangeX: 0.06,
        rangeY: 0.006,
        scale: 0.98,
        speed: -0.22,
        phase: 1.7,
        variantPrimary: '#7F1D1D',
        variantAccent: '#FDE68A',
      },
      {
        id: 'rink-dog',
        kind: 'winter-dog',
        motion: 'hop-ground',
        depth: 'near',
        anchorX: 0.14,
        anchorY: 0.92,
        rangeX: 0.07,
        rangeY: 0.007,
        scale: 0.98,
        speed: 0.4,
        phase: 2.8,
        variantPrimary: '#92400E',
        variantAccent: '#9F1239',
      },
    ],
  },
};

export function getSceneCast(sceneId: SceneId): SceneCast {
  return SCENE_CASTS[sceneId] ?? SCENE_CASTS['alpine-castle'];
}

export function getActorsByDepth(sceneId: SceneId, depth: FigureDepth): readonly FigureActor[] {
  return getSceneCast(sceneId).actors.filter((actor) => actor.depth === depth);
}

/**
 * Pure deterministic mapping from a FigureActor to its GPU-composited CSS
 * animation classes, cycle durations, negative phase delays, and travel spans.
 */
export function getFigureCssMotion(actor: FigureActor): FigureCssMotion {
  const absSpeed = Math.max(0.02, Math.abs(actor.speed));
  const reverseDirection = actor.speed < 0;
  const travelVw = Number((actor.rangeX * 100).toFixed(2));
  const travelVh = Number((actor.rangeY * 100).toFixed(2));

  let trackClass = 'figure-track-static';
  let facingClass = '';
  let bodyClass = 'figure-body-walk';
  let trackDurationSec = 18;
  let bodyDurationSec = 1.6;

  switch (actor.motion) {
    case 'glide-sky': {
      trackClass = 'figure-track-sky-glide';
      bodyClass = 'figure-body-bird-bob';
      trackDurationSec = Math.max(18, Math.min(38, Number((1 / absSpeed).toFixed(2))));
      bodyDurationSec = 2.8;
      break;
    }
    case 'flutter-sky': {
      trackClass = reverseDirection ? 'figure-track-flutter-rev' : 'figure-track-flutter';
      facingClass = reverseDirection ? 'figure-face-patrol-rev' : 'figure-face-patrol';
      bodyClass = 'figure-body-bird-bob';
      trackDurationSec = Math.max(9, Math.min(20, Number(((Math.PI * 2) / absSpeed).toFixed(2))));
      bodyDurationSec = 1.1;
      break;
    }
    case 'skate-rink': {
      trackClass = reverseDirection ? 'figure-track-skate-ccw' : 'figure-track-skate-cw';
      facingClass = reverseDirection ? 'figure-face-skate-ccw' : 'figure-face-skate-cw';
      bodyClass = 'figure-body-skate-glide';
      trackDurationSec = Math.max(12, Math.min(26, Number(((Math.PI * 2) / absSpeed).toFixed(2))));
      bodyDurationSec = 2.2;
      break;
    }
    case 'patrol-ground': {
      trackClass = reverseDirection ? 'figure-track-patrol-rev' : 'figure-track-patrol';
      facingClass = reverseDirection ? 'figure-face-patrol-rev' : 'figure-face-patrol';
      bodyClass =
        actor.kind === 'wooden-soldier' ? 'figure-body-soldier-dance' : 'figure-body-walk';
      trackDurationSec = Math.max(14, Math.min(32, Number(((Math.PI * 2) / absSpeed).toFixed(2))));
      bodyDurationSec = actor.kind === 'wooden-soldier' ? 1.15 : 1.5;
      break;
    }
    case 'hop-ground': {
      trackClass = reverseDirection ? 'figure-track-patrol-rev' : 'figure-track-patrol';
      facingClass = reverseDirection ? 'figure-face-patrol-rev' : 'figure-face-patrol';
      bodyClass = 'figure-body-elf-hop';
      trackDurationSec = Math.max(12, Math.min(26, Number(((Math.PI * 2) / absSpeed).toFixed(2))));
      bodyDurationSec = 1.05;
      break;
    }
    case 'twirl-spot': {
      trackClass = 'figure-track-static';
      bodyClass = 'figure-body-ballerina-twirl';
      trackDurationSec = 10;
      bodyDurationSec = Math.max(2.6, Math.min(5.2, Number(((Math.PI * 2) / absSpeed).toFixed(2))));
      break;
    }
    case 'rock-spot': {
      trackClass = 'figure-track-static';
      bodyClass = 'figure-body-rock-horse';
      trackDurationSec = 10;
      bodyDurationSec = Math.max(2.2, Math.min(4.6, Number(((Math.PI * 2) / absSpeed).toFixed(2))));
      break;
    }
    case 'sit-cozy': {
      trackClass = 'figure-track-static';
      bodyClass = 'figure-body-cozy-breathe';
      trackDurationSec = 10;
      bodyDurationSec = 3.8;
      break;
    }
  }

  // Negative animation-delay starts every figure naturally mid-motion on first paint
  const normalizedPhase = ((actor.phase / (Math.PI * 2)) % 1 + 1) % 1;
  const trackDelaySec = Number((-normalizedPhase * trackDurationSec).toFixed(2));
  const bodyDelaySec = Number((-normalizedPhase * bodyDurationSec).toFixed(2));

  return {
    trackClass,
    facingClass,
    bodyClass,
    trackDurationSec,
    trackDelaySec,
    bodyDurationSec,
    bodyDelaySec,
    travelVw,
    travelVh,
    reverseDirection,
  };
}

/**
 * Pure deterministic pose evaluation for any actor at `timeSec`.
 * Guarantees finite coordinates and smooth periodic looping.
 */
export function evaluateFigurePose(
  actor: FigureActor,
  timeSec: number,
  width: number,
  height: number,
  cheerBoost = 0,
): FigurePose {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const compactScale = safeW < 640 ? 0.76 : safeW < 1024 ? 0.9 : 1;
  const cheer = Math.max(0, Math.min(1, cheerBoost));
  const cheerHop = cheer > 0.01 ? Math.abs(Math.sin(timeSec * 11 + actor.phase)) * 8 * cheer : 0;

  let x = actor.anchorX * safeW;
  let y = actor.anchorY * safeH;
  let facing: 1 | -1 = 1;
  let depthScale = 1;
  let bobY = -cheerHop;
  let tiltRad = 0;
  let limbPhase = timeSec * 4 + actor.phase;
  let spinScaleX = 1;
  let alpha = 0.96;

  switch (actor.motion) {
    case 'glide-sky': {
      const progress = ((timeSec * actor.speed + actor.phase) % 1 + 1) % 1;
      const span = 1.24;
      const normX = -0.12 + progress * span;
      x = normX * safeW;
      y =
        (actor.anchorY + Math.sin(progress * Math.PI * 2 * 1.5 + actor.phase) * actor.rangeY) *
        safeH;
      facing = 1;
      tiltRad = Math.cos(progress * Math.PI * 3 + actor.phase) * 0.07;
      limbPhase = timeSec * 7.5 + actor.phase;
      const edgeFade = Math.min(1, progress * 10, (1 - progress) * 10);
      alpha = 0.92 * Math.max(0, edgeFade);
      break;
    }

    case 'flutter-sky': {
      const t = timeSec * actor.speed + actor.phase;
      const dx = Math.sin(t);
      const vx = Math.cos(t) * actor.speed;
      x = (actor.anchorX + dx * actor.rangeX) * safeW;
      y = (actor.anchorY + Math.sin(t * 2.1) * actor.rangeY) * safeH;
      facing = vx >= 0 ? 1 : -1;
      tiltRad = Math.cos(t * 2.1) * 0.12 * facing;
      limbPhase = timeSec * 12.5 + actor.phase;
      bobY -= Math.sin(timeSec * 6 + actor.phase) * 2.5;
      break;
    }

    case 'skate-rink': {
      const t = timeSec * actor.speed + actor.phase;
      const cosT = Math.cos(t);
      const sinT = Math.sin(t);
      const vx = -sinT * actor.speed;
      x = (actor.anchorX + cosT * actor.rangeX) * safeW;
      y = (actor.anchorY + sinT * actor.rangeY) * safeH;
      facing = vx >= 0 ? 1 : -1;
      depthScale = 0.84 + ((sinT + 1) * 0.5) * 0.34;
      tiltRad = -cosT * 0.14 * (actor.speed >= 0 ? 1 : -1);
      limbPhase = timeSec * 4.4 + actor.phase;
      bobY -= Math.abs(Math.sin(limbPhase * 0.5)) * 2.2;
      break;
    }

    case 'patrol-ground': {
      const t = timeSec * actor.speed + actor.phase;
      const offset = Math.sin(t);
      const vel = Math.cos(t) * actor.speed;
      x = (actor.anchorX + offset * actor.rangeX) * safeW;
      y = (actor.anchorY + Math.sin(t * 2) * actor.rangeY) * safeH;
      facing = vel >= 0 ? 1 : -1;
      limbPhase = timeSec * 5.2 + actor.phase;
      bobY -= Math.abs(Math.sin(limbPhase)) * 3.0;
      tiltRad = Math.sin(limbPhase) * 0.04;
      break;
    }

    case 'hop-ground': {
      const t = timeSec * actor.speed + actor.phase;
      const offset = Math.sin(t);
      const vel = Math.cos(t) * actor.speed;
      x = (actor.anchorX + offset * actor.rangeX) * safeW;
      y = (actor.anchorY + Math.cos(t * 2) * actor.rangeY) * safeH;
      facing = vel >= 0 ? 1 : -1;
      limbPhase = timeSec * 6.8 + actor.phase;
      const hop = Math.max(0, Math.sin(limbPhase));
      bobY -= hop * hop * 7.5;
      tiltRad = Math.cos(limbPhase) * 0.08 * facing;
      break;
    }

    case 'twirl-spot': {
      const t = timeSec * actor.speed + actor.phase;
      const rawSpin = Math.cos(t);
      facing = rawSpin >= 0 ? 1 : -1;
      const absSpin = Math.abs(rawSpin);
      spinScaleX = (0.28 + 0.72 * absSpin) * facing;
      bobY -= Math.sin(t * 2) * 1.8;
      tiltRad = Math.sin(t) * 0.05;
      limbPhase = t;
      break;
    }

    case 'rock-spot': {
      const t = timeSec * actor.speed + actor.phase;
      tiltRad = Math.sin(t) * (0.2 + cheer * 0.14);
      bobY -= Math.abs(Math.sin(t)) * 2.4;
      limbPhase = t;
      facing = 1;
      break;
    }

    case 'sit-cozy': {
      const t = timeSec * actor.speed + actor.phase;
      bobY -= Math.sin(t * 1.4) * 1.1;
      limbPhase = t;
      facing = -1;
      break;
    }
  }

  return {
    x,
    y,
    facing,
    scale: actor.scale * compactScale * depthScale,
    bobY,
    tiltRad,
    limbPhase,
    spinScaleX,
    alpha,
  };
}
