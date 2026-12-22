import { memo, useEffect, useRef } from 'react';

export type SnowDensity = 'normal' | 'intense' | 'off';

interface SnowCanvasProps {
  density: SnowDensity;
  vortexTrigger: number;
  glitterColors?: readonly string[];
  opacityScale?: number;
}

interface SnowParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseVy: number;
  radius: number;
  layer: 0 | 1 | 2; // 0: far, 1: mid, 2: near bokeh
  swayPhase: number;
  swaySpeed: number;
  swayAmp: number;
  opacity: number;
  isGlitter: boolean;
  glitterPhase: number;
  glitterSpeed: number;
  glitterRotation: number;
  glitterSpinSpeed: number;
  glitterColor: string;
}

const DEFAULT_GLITTER_COLORS: readonly string[] = [
  '#FFFFFF',
  '#E2E8F0',
  '#BAE6FD',
  '#7DD3FC',
  '#38BDF8',
];

function getParticleCount(
  density: SnowDensity,
  width: number,
  prefersReducedMotion: boolean,
): number {
  if (density === 'off') return 0;
  if (prefersReducedMotion) {
    return density === 'intense' ? 28 : 18;
  }
  const isCompact = width < 768;
  if (density === 'intense') {
    return isCompact ? 95 : 240;
  }
  return isCompact ? 50 : 145;
}

function createParticle(
  width: number,
  height: number,
  scatterY: boolean,
  palette: readonly string[],
): SnowParticle {
  // 3 depth layers: 42% far, 42% mid, 16% near foreground bokeh
  const roll = Math.random();
  const layer: 0 | 1 | 2 = roll < 0.42 ? 0 : roll < 0.84 ? 1 : 2;
  const isGlitter = Math.random() < 0.2; // 20% glitter & shimmer particles

  let radius: number;
  let baseVy: number;
  let swayAmp: number;
  let opacity: number;

  if (layer === 0) {
    radius = 0.9 + Math.random() * 1.1;
    baseVy = 14 + Math.random() * 14;
    swayAmp = 8 + Math.random() * 10;
    opacity = 0.38 + Math.random() * 0.24;
  } else if (layer === 1) {
    radius = 1.9 + Math.random() * 1.7;
    baseVy = 26 + Math.random() * 20;
    swayAmp = 16 + Math.random() * 18;
    opacity = 0.58 + Math.random() * 0.26;
  } else {
    radius = 3.8 + Math.random() * 3.0;
    baseVy = 40 + Math.random() * 24;
    swayAmp = 24 + Math.random() * 22;
    opacity = 0.42 + Math.random() * 0.24;
  }

  return {
    x: Math.random() * width,
    y: scatterY ? Math.random() * height : -12 - Math.random() * 40,
    vx: 0,
    vy: baseVy,
    baseVy,
    radius,
    layer,
    swayPhase: Math.random() * Math.PI * 2,
    swaySpeed: 0.6 + Math.random() * 1.1,
    swayAmp,
    opacity,
    isGlitter,
    glitterPhase: Math.random() * Math.PI * 2,
    glitterSpeed: 2.6 + Math.random() * 3.6,
    glitterRotation: Math.random() * Math.PI,
    glitterSpinSpeed: (Math.random() - 0.5) * 2.4,
    glitterColor: palette[Math.floor(Math.random() * palette.length)] ?? '#FFFFFF',
  };
}

function createBokehSprite(): HTMLCanvasElement {
  const size = 32;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const c = off.getContext('2d');
  if (c) {
    const half = size / 2;
    const grad = c.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.55, 'rgba(240, 249, 255, 0.65)');
    grad.addColorStop(1, 'rgba(186, 230, 253, 0)');
    c.fillStyle = grad;
    c.beginPath();
    c.arc(half, half, half, 0, Math.PI * 2);
    c.fill();
  }
  return off;
}

function createStarSprite(color: string): HTMLCanvasElement {
  const size = 36;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const c = off.getContext('2d');
  if (c) {
    const half = size / 2;
    const outerR = half - 2;
    const innerR = outerR * 0.26;
    c.translate(half, half);
    c.fillStyle = color;
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i * Math.PI) / 4;
      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();
    c.fill();

    c.fillStyle = '#FFFFFF';
    c.beginPath();
    c.arc(0, 0, Math.max(1.2, outerR * 0.22), 0, Math.PI * 2);
    c.fill();
  }
  return off;
}

export const SnowCanvas = memo(function SnowCanvas({
  density,
  vortexTrigger,
  glitterColors = DEFAULT_GLITTER_COLORS,
  opacityScale = 1,
}: SnowCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<SnowParticle[]>([]);
  const vortexEnergyRef = useRef<number>(0);
  const lastTriggerRef = useRef<number>(vortexTrigger);
  const densityRef = useRef<SnowDensity>(density);
  const glitterColorsRef = useRef<readonly string[]>(glitterColors);
  const opacityScaleRef = useRef<number>(opacityScale);
  const starSpritesRef = useRef<Map<string, HTMLCanvasElement>>(new Map());
  const loopControlRef = useRef<{ start: () => void; stop: () => void }>({
    start: () => {},
    stop: () => {},
  });
  const reducedMotionRef = useRef<boolean>(false);

  // Sync scene-harmonized glitter palette & cached star sprites without restarting rAF
  useEffect(() => {
    const activePalette = glitterColors.length > 0 ? glitterColors : DEFAULT_GLITTER_COLORS;
    glitterColorsRef.current = activePalette;

    const nextSprites = new Map<string, HTMLCanvasElement>();
    for (const color of activePalette) {
      nextSprites.set(color, createStarSprite(color));
    }
    starSpritesRef.current = nextSprites;

    for (const p of particlesRef.current) {
      p.glitterColor = activePalette[Math.floor(Math.random() * activePalette.length)] ?? '#FFFFFF';
    }
  }, [glitterColors]);

  useEffect(() => {
    opacityScaleRef.current = Math.max(0.15, Math.min(1, opacityScale));
  }, [opacityScale]);

  // Trigger vortex burst whenever vortexTrigger increments
  useEffect(() => {
    if (vortexTrigger > lastTriggerRef.current) {
      lastTriggerRef.current = vortexTrigger;
      if (reducedMotionRef.current || densityRef.current === 'off') {
        return;
      }
      vortexEnergyRef.current = 1;

      const canvas = canvasRef.current;
      const width = canvas ? canvas.clientWidth : window.innerWidth;
      const height = canvas ? canvas.clientHeight : window.innerHeight;
      const cx = width * 0.5;
      const cy = height * 0.52;

      for (const p of particlesRef.current) {
        const dx = p.x - cx;
        const dy = p.y - cy;
        const dist = Math.hypot(dx, dy) + 1;
        // Tangential swirl + upward lift + gentle burst
        const swirl = 260 + Math.random() * 240;
        const lift = 180 + Math.random() * 260;
        p.vx += (-dy / dist) * swirl + (Math.random() - 0.5) * 140;
        p.vy = -lift + (dx / dist) * 110;
      }
    }
  }, [vortexTrigger]);

  // Adjust particle pool cleanly and halt/resume rAF when density changes
  useEffect(() => {
    densityRef.current = density;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    const targetCount = getParticleCount(density, width, reducedMotionRef.current);
    const current = particlesRef.current;

    if (targetCount === 0) {
      particlesRef.current = [];
      loopControlRef.current.stop();
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
      return;
    }

    if (current.length < targetCount) {
      while (current.length < targetCount) {
        current.push(createParticle(width, height, true, glitterColorsRef.current));
      }
    } else if (current.length > targetCount) {
      current.length = targetCount;
    }

    if (document.visibilityState !== 'hidden') {
      loopControlRef.current.start();
    }
  }, [density]);

  // Main 60 FPS HiDPI particle simulation loop using cached offscreen sprites
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bokehSprite = createBokehSprite();
    if (starSpritesRef.current.size === 0) {
      const initialSprites = new Map<string, HTMLCanvasElement>();
      for (const color of glitterColorsRef.current) {
        initialSprites.set(color, createStarSprite(color));
      }
      starSpritesRef.current = initialSprites;
    }

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const reducedMotionQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    reducedMotionRef.current = Boolean(reducedMotionQuery?.matches);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const targetCount = getParticleCount(densityRef.current, width, reducedMotionRef.current);
      if (targetCount === 0) {
        particlesRef.current = [];
      } else if (particlesRef.current.length < targetCount) {
        while (particlesRef.current.length < targetCount) {
          particlesRef.current.push(
            createParticle(width, height, true, glitterColorsRef.current),
          );
        }
      } else if (particlesRef.current.length > targetCount) {
        particlesRef.current.length = targetCount;
      }
    };

    const handleMotionPreferenceChange = () => {
      reducedMotionRef.current = Boolean(reducedMotionQuery?.matches);
      resize();
    };

    resize();
    window.addEventListener('resize', resize);
    reducedMotionQuery?.addEventListener?.('change', handleMotionPreferenceChange);

    let rafId = 0;
    let isRunning = false;
    let lastTime = performance.now();

    const tick = (now: number) => {
      if (!isRunning) return;

      if (document.visibilityState === 'hidden' || densityRef.current === 'off') {
        isRunning = false;
        rafId = 0;
        return;
      }

      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const particles = particlesRef.current;
      if (particles.length === 0) {
        isRunning = false;
        rafId = 0;
        return;
      }

      ctx.clearRect(0, 0, width, height);

      const speedScale = reducedMotionRef.current ? 0.35 : 1;

      // Smoothly decay vortex energy over ~3.5 seconds
      if (vortexEnergyRef.current > 0.004) {
        vortexEnergyRef.current *= Math.exp(-dt * 0.92);
      } else {
        vortexEnergyRef.current = 0;
      }

      const vortex = vortexEnergyRef.current;
      const cx = width * 0.5;
      const cy = height * 0.48;
      const damping = Math.exp(-dt * 1.85);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.swayPhase += p.swaySpeed * dt * speedScale;

        if (vortex > 0.01) {
          const dx = p.x - cx;
          const dy = p.y - cy;
          const dist = Math.hypot(dx, dy) + 18;
          const tangentX = -dy / dist;
          const tangentY = dx / dist;
          const swirlStrength = 340 * vortex * (0.65 + p.layer * 0.3);
          const pullStrength = 65 * vortex;

          p.vx += (tangentX * swirlStrength - (dx / dist) * pullStrength) * dt;
          p.vy += (tangentY * swirlStrength * 0.6 - 95 * vortex) * dt;
        }

        // Ease velocity gently back toward natural calm snowfall
        p.vx *= damping;
        p.vy = p.baseVy + (p.vy - p.baseVy) * damping;

        const swayX = Math.sin(p.swayPhase) * p.swayAmp;
        p.x += (p.vx + swayX) * dt * speedScale;
        p.y += p.vy * dt * speedScale;

        // Wrap seamlessly around edges
        if (p.y > height + 18) {
          p.y = -12;
          p.x = Math.random() * width;
          p.vx = 0;
          p.vy = p.baseVy;
        } else if (p.y < -36 && vortex > 0.05) {
          p.y = height + 10;
          p.x = Math.random() * width;
        }

        if (p.x < -20) p.x = width + 18;
        else if (p.x > width + 20) p.x = -18;

        const alphaScale = opacityScaleRef.current;

        // Render particle using pre-rendered sprites (zero per-frame gradient allocations)
        if (p.isGlitter) {
          p.glitterPhase += p.glitterSpeed * dt * (1 + vortex * 2.2);
          p.glitterRotation += p.glitterSpinSpeed * dt * (1 + vortex * 3.0);

          const wave = Math.max(0, Math.sin(p.glitterPhase));
          const sparkle = Math.pow(wave, 5);
          const baseAlpha = p.opacity * (0.34 + 0.66 * wave) * Math.min(1, alphaScale + 0.25);

          if (sparkle > 0.26) {
            const starSprite = starSpritesRef.current.get(p.glitterColor);
            if (starSprite) {
              const drawSize = p.radius * (4.0 + sparkle * 4.4);
              ctx.save();
              ctx.translate(p.x, p.y);
              ctx.rotate(p.glitterRotation);
              ctx.globalAlpha = Math.min(1, baseAlpha + sparkle * 0.45);
              ctx.drawImage(starSprite, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
              ctx.restore();
            }
          } else {
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.glitterRotation);
            ctx.globalAlpha = baseAlpha;
            ctx.fillStyle = p.glitterColor;
            const d = p.radius * 1.15;
            ctx.beginPath();
            ctx.moveTo(0, -d);
            ctx.lineTo(d * 0.72, 0);
            ctx.lineTo(0, d);
            ctx.lineTo(-d * 0.72, 0);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
        } else if (p.layer === 2) {
          const drawSize = p.radius * 2;
          ctx.globalAlpha = p.opacity * alphaScale;
          ctx.drawImage(bokehSprite, p.x - p.radius, p.y - p.radius, drawSize, drawSize);
        } else {
          ctx.globalAlpha = p.opacity * alphaScale;
          ctx.fillStyle = p.layer === 0 ? '#F0F9FF' : '#FFFFFF';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      if (isRunning) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const startLoop = () => {
      if (isRunning || densityRef.current === 'off' || document.visibilityState === 'hidden') {
        return;
      }
      isRunning = true;
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const stopLoop = () => {
      if (!isRunning) return;
      isRunning = false;
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    };

    loopControlRef.current = { start: startLoop, stop: stopLoop };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        stopLoop();
      } else {
        startLoop();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    if (document.visibilityState !== 'hidden' && densityRef.current !== 'off') {
      startLoop();
    }

    return () => {
      stopLoop();
      loopControlRef.current = { start: () => {}, stop: () => {} };
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('resize', resize);
      reducedMotionQuery?.removeEventListener?.('change', handleMotionPreferenceChange);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      data-testid="snow-canvas"
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-10"
    />
  );
});
