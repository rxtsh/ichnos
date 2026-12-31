import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { getPalette } from '../lib/colors.js';
import { useGameStore } from '../store/game-store.js';

type ParticleShape = 'rect' | 'ribbon' | 'circle' | 'star';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vr: number;
  tilt: number;
  vtilt: number;
  gravity: number;
  drag: number;
  life: number;
  maxLife: number;
  shape: ParticleShape;
}

const CELEBRATION_DURATION_MS = 4_200;

function pick<T>(arr: readonly T[], fallback: T): T {
  const item = arr[Math.floor(Math.random() * arr.length)];
  return item ?? fallback;
}

function spawnCannon(
  out: Particle[],
  originX: number,
  originY: number,
  angleCenter: number,
  spread: number,
  speedMin: number,
  speedMax: number,
  count: number,
  colors: readonly string[],
): void {
  const shapes: readonly ParticleShape[] = ['rect', 'rect', 'ribbon', 'circle', 'star'];
  for (let i = 0; i < count; i++) {
    const angle = angleCenter + (Math.random() - 0.5) * spread;
    const speed = speedMin + Math.random() * (speedMax - speedMin);
    const shape = pick(shapes, 'rect');
    out.push({
      x: originX,
      y: originY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: shape === 'ribbon' ? 10 + Math.random() * 8 : 6 + Math.random() * 7,
      color: pick(colors, '#f4f4f5'),
      rotation: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.28,
      tilt: Math.random() * Math.PI * 2,
      vtilt: 0.08 + Math.random() * 0.14,
      gravity: shape === 'ribbon' ? 0.14 : 0.24 + Math.random() * 0.12,
      drag: shape === 'ribbon' ? 0.985 : 0.982,
      life: 0,
      maxLife: 135 + Math.random() * 100,
      shape,
    });
  }
}

function drawStar(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();
}

export function WinCelebration() {
  const winKey = useGameStore((s) => s.winCelebrationKey);
  const paletteId = useGameStore((s) => s.paletteId);
  const reduceMotion = useReducedMotion() === true;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastSeenKeyRef = useRef(winKey);
  const [activeKey, setActiveKey] = useState<number | null>(null);
  const [showStamp, setShowStamp] = useState(false);

  useEffect(() => {
    if (winKey === 0) {
      lastSeenKeyRef.current = 0;
      setActiveKey(null);
      setShowStamp(false);
      return;
    }
    if (winKey <= lastSeenKeyRef.current) return;
    lastSeenKeyRef.current = winKey;
    setActiveKey(winKey);
    setShowStamp(true);

    const stampTimer = window.setTimeout(() => {
      setShowStamp(false);
    }, 2_200);
    const hideTimer = window.setTimeout(() => {
      setActiveKey(null);
    }, CELEBRATION_DURATION_MS);

    return () => {
      clearTimeout(stampTimer);
      clearTimeout(hideTimer);
    };
  }, [winKey]);

  useEffect(() => {
    if (activeKey === null || reduceMotion) return;
    const canvas = canvasRef.current;
    if (canvas === null) return;
    const ctx = canvas.getContext('2d');
    if (ctx === null) return;

    const palette = getPalette(paletteId);
    const colors =
      paletteId === 'mono'
        ? ['#f4f4f5', '#d4d4d8', '#a1a1aa', '#71717a', '#3f3f46', '#18181b']
        : [palette.C.hex, palette.P.hex, '#f4f4f5', '#fde047', '#38bdf8', '#fb7185'];

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const particles: Particle[] = [];
    const w = () => window.innerWidth;
    const h = () => window.innerHeight;

    // Wave 1: dual bottom-corner party popper cannons!
    spawnCannon(particles, 24, h() - 24, -Math.PI * 0.34, 0.55, 13, 25, 48, colors);
    spawnCannon(particles, w() - 24, h() - 24, -Math.PI * 0.66, 0.55, 13, 25, 48, colors);

    // Wave 2: explosive center star burst
    const timers: number[] = [];
    timers.push(
      window.setTimeout(() => {
        spawnCannon(particles, w() * 0.5, h() * 0.42, -Math.PI / 2, Math.PI * 2, 4, 17, 56, colors);
      }, 220),
    );

    // Wave 3: mid-height side cannons
    timers.push(
      window.setTimeout(() => {
        spawnCannon(particles, 16, h() * 0.6, -Math.PI * 0.25, 0.55, 12, 22, 34, colors);
        spawnCannon(particles, w() - 16, h() * 0.6, -Math.PI * 0.75, 0.55, 12, 22, 34, colors);
      }, 620),
    );

    // Wave 4: celebratory topper burst from upper corners
    timers.push(
      window.setTimeout(() => {
        spawnCannon(particles, w() * 0.22, h() * 0.16, Math.PI * 0.18, 0.9, 5, 14, 24, colors);
        spawnCannon(particles, w() * 0.78, h() * 0.16, Math.PI * 0.82, 0.9, 5, 14, 24, colors);
      }, 1_050),
    );

    let rafId = 0;
    const render = () => {
      ctx.clearRect(0, 0, w(), h());
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        if (p === undefined) continue;
        p.life += 1;
        if (p.life >= p.maxLife || p.y > h() + 40) {
          particles.splice(i, 1);
          continue;
        }
        p.vx *= p.drag;
        p.vy = p.vy * p.drag + p.gravity;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.vr;
        p.tilt += p.vtilt;

        const fadeStart = p.maxLife * 0.68;
        const alpha =
          p.life > fadeStart ? Math.max(0, 1 - (p.life - fadeStart) / (p.maxLife - fadeStart)) : 1;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;

        if (p.shape === 'rect') {
          const squash = Math.cos(p.tilt);
          ctx.fillRect(-p.size / 2, (-p.size * 0.42 * squash) / 2, p.size, p.size * 0.42 * squash);
        } else if (p.shape === 'ribbon') {
          const wobble = Math.sin(p.tilt) * 0.5 + 0.5;
          ctx.fillRect(-p.size * 0.18, -p.size * 0.7, p.size * 0.36, p.size * (0.9 + wobble * 0.5));
        } else if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.35, 0, Math.PI * 2);
          ctx.fill();
        } else {
          drawStar(ctx, p.size * 0.55);
        }
        ctx.restore();
      }
      if (particles.length > 0 || timers.length > 0) {
        rafId = window.requestAnimationFrame(render);
      }
    };
    rafId = window.requestAnimationFrame(render);

    return () => {
      window.removeEventListener('resize', resize);
      window.cancelAnimationFrame(rafId);
      for (const id of timers) clearTimeout(id);
    };
  }, [activeKey, paletteId, reduceMotion]);

  if (activeKey === null) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 overflow-hidden select-none"
    >
      {!reduceMotion && <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />}

      {/* Dual party-popper icons popping from bottom corners */}
      {!reduceMotion && (
        <>
          <motion.span
            key={`pop-l-${activeKey}`}
            initial={{ scale: 0, rotate: -30, opacity: 0, x: -20, y: 20 }}
            animate={{
              scale: [0, 1.5, 1.15, 0.9, 0],
              rotate: [-30, 8, -4, 4, 0],
              opacity: [0, 1, 1, 0.9, 0],
              x: [-20, 12, 8, 6, 0],
              y: [20, -14, -10, -8, 0],
            }}
            transition={{ duration: 1.5, ease: 'easeOut' }}
            className="fixed bottom-4 left-4 text-5xl sm:bottom-6 sm:left-6 sm:text-6xl"
          >
            🎉
          </motion.span>
          <motion.span
            key={`pop-r-${activeKey}`}
            initial={{ scale: 0, rotate: 30, opacity: 0, x: 20, y: 20 }}
            animate={{
              scale: [0, 1.5, 1.15, 0.9, 0],
              rotate: [30, -8, 4, -4, 0],
              opacity: [0, 1, 1, 0.9, 0],
              x: [20, -12, -8, -6, 0],
              y: [20, -14, -10, -8, 0],
            }}
            transition={{ duration: 1.5, ease: 'easeOut' }}
            className="fixed right-4 bottom-4 -scale-x-100 text-5xl sm:right-6 sm:bottom-6 sm:text-6xl"
          >
            🎉
          </motion.span>

          {/* Expanding shockwave ring */}
          <motion.div
            key={`ring-${activeKey}`}
            initial={{ scale: 0.25, opacity: 0.8 }}
            animate={{ scale: 4.5, opacity: 0 }}
            transition={{ duration: 1.1, ease: 'easeOut' }}
            className="fixed top-[42%] left-1/2 h-28 w-28 -translate-x-1/2 -translate-y-1/2 rounded-full border-4"
            style={{ borderColor: 'var(--tile-c)' }}
          />
        </>
      )}

      {/* Punchy celebratory stamp */}
      <AnimatePresence>
        {showStamp && (
          <motion.div
            key={`stamp-${activeKey}`}
            initial={reduceMotion ? false : { scale: 0.4, opacity: 0, y: 24, rotate: -6 }}
            animate={{ scale: 1, opacity: 1, y: 0, rotate: 0 }}
            exit={reduceMotion ? undefined : { scale: 1.15, opacity: 0, y: -18 }}
            transition={
              reduceMotion
                ? { duration: 0.15 }
                : { type: 'spring', stiffness: 420, damping: 18, mass: 0.8 }
            }
            className="fixed top-[20%] left-1/2 -translate-x-1/2 rounded-[8px] border-2 px-6 py-2.5 font-mono text-2xl font-bold tracking-[0.22em] uppercase sm:text-3xl"
            style={{
              backgroundColor: 'var(--tile-c)',
              color: 'var(--tile-c-fg)',
              borderColor: 'var(--tile-p)',
            }}
          >
            Solved!
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
