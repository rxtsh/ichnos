import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useGameStore } from '../store/game-store.js';

interface FallingTile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vr: number;
  alpha: number;
  color: string;
}

const OVERLAY_DURATION_MS = 2_800;

export function RoundEndOverlay() {
  const roundEndKey = useGameStore((s) => s.roundEndKey);
  const roundEndReason = useGameStore((s) => s.roundEndReason);
  const reduceMotion = useReducedMotion() === true;
  const [visible, setVisible] = useState(false);
  const [activeReason, setActiveReason] = useState<'exhausted' | 'timeout' | null>(null);
  const lastSeenKeyRef = useRef(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (roundEndKey === 0) {
      lastSeenKeyRef.current = 0;
      setVisible(false);
      setActiveReason(null);
      return;
    }
    if (roundEndKey === lastSeenKeyRef.current || roundEndReason === null) return;
    lastSeenKeyRef.current = roundEndKey;
    setActiveReason(roundEndReason);
    setVisible(true);

    const timer = window.setTimeout(() => {
      setVisible(false);
    }, OVERLAY_DURATION_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [roundEndKey, roundEndReason]);

  useEffect(() => {
    if (!visible || reduceMotion || activeReason !== 'exhausted') return;
    const canvas = canvasRef.current;
    if (canvas === null) return;
    const ctx = canvas.getContext('2d');
    if (ctx === null) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const colors = ['#3f3f46', '#52525b', '#71717a', '#f87171'];
    const tiles: FallingTile[] = Array.from({ length: 34 }, () => ({
      x: width * 0.2 + Math.random() * width * 0.6,
      y: height * 0.15 + Math.random() * height * 0.2,
      vx: (Math.random() - 0.5) * 4.5,
      vy: -2.2 + Math.random() * 2.5,
      size: 7 + Math.random() * 9,
      rotation: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.16,
      alpha: 0.78,
      color: colors[Math.floor(Math.random() * colors.length)] ?? '#52525b',
    }));

    const start = performance.now();
    let rafId = 0;

    const frame = (now: number) => {
      const elapsed = now - start;
      ctx.clearRect(0, 0, width, height);
      for (const t of tiles) {
        t.vy += 0.18;
        t.x += t.vx;
        t.y += t.vy;
        t.rotation += t.vr;
        t.alpha = Math.max(0, 0.8 * (1 - elapsed / OVERLAY_DURATION_MS));
        ctx.save();
        ctx.translate(t.x, t.y);
        ctx.rotate(t.rotation);
        ctx.globalAlpha = t.alpha;
        ctx.fillStyle = t.color;
        ctx.fillRect(-t.size / 2, -t.size / 2, t.size, t.size);
        ctx.restore();
      }
      if (elapsed < OVERLAY_DURATION_MS) {
        rafId = requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };
    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [visible, reduceMotion, activeReason]);

  const isTimeUp = activeReason === 'timeout';

  return (
    <AnimatePresence>
      {visible && activeReason !== null && (
        <motion.div
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reduceMotion ? undefined : { opacity: 0 }}
          transition={reduceMotion ? { duration: 0 } : { duration: 0.22 }}
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center"
          role="status"
          aria-live="assertive"
        >
          {activeReason === 'exhausted' && (
            <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-hidden="true" />
          )}

          {isTimeUp && !reduceMotion && (
            <motion.div
              aria-hidden="true"
              initial={{ scale: 0.5, opacity: 0.7 }}
              animate={{ scale: 2.3, opacity: 0 }}
              transition={{ duration: 1.05, ease: 'easeOut', repeat: 1 }}
              className="absolute h-40 w-40 rounded-full border-2"
              style={{ borderColor: '#f59e0b' }}
            />
          )}

          <motion.div
            initial={
              reduceMotion
                ? false
                : isTimeUp
                  ? { scale: 0.85, opacity: 0 }
                  : { y: 12, opacity: 0, x: 0 }
            }
            animate={
              reduceMotion
                ? { scale: 1, opacity: 1 }
                : isTimeUp
                  ? { scale: [0.85, 1.06, 1], opacity: 1 }
                  : { y: 0, opacity: 1, x: [0, -6, 6, -4, 3, 0] }
            }
            exit={reduceMotion ? undefined : { opacity: 0, scale: 0.96 }}
            transition={reduceMotion ? { duration: 0 } : { duration: 0.42, ease: 'easeOut' }}
            className="surface-panel relative flex flex-col items-center gap-2 px-7 py-5 text-center"
            style={{ borderColor: isTimeUp ? '#f59e0b' : '#f87171' }}
          >
            {isTimeUp ? (
              <svg width="36" height="36" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <circle cx="12" cy="13" r="8" stroke="#f59e0b" strokeWidth="2" />
                <path
                  d="M12 9v4l2.5 2.5M9 2h6M12 2v3"
                  stroke="#f59e0b"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            ) : (
              <svg width="36" height="36" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <rect x="3" y="3" width="18" height="18" rx="3" stroke="#f87171" strokeWidth="2" />
                <path
                  d="m9 9 6 6M15 9l-6 6"
                  stroke="#f87171"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            )}
            <p
              className="font-mono-wordmark text-2xl font-bold sm:text-3xl"
              style={{ color: isTimeUp ? '#f59e0b' : '#f87171' }}
            >
              {isTimeUp ? 'Time is up' : 'Out of guesses'}
            </p>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              {isTimeUp ? 'The round clock ran out.' : 'You used all 6 guesses for this round.'}
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
