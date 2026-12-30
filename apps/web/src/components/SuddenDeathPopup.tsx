import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { formatElapsedMs } from '../lib/format-time.js';
import { useGameStore } from '../store/game-store.js';

interface SuddenDeathPopupProps {
  readonly endsAt: number | undefined;
  readonly roundIndex: number;
  readonly remainingMs: number;
}

export function SuddenDeathPopup({ endsAt, roundIndex, remainingMs }: SuddenDeathPopupProps) {
  const [visible, setVisible] = useState(false);
  const toast = useGameStore((s) => s.toast);
  const connState = useGameStore((s) => s.connState);
  const reduceMotion = useReducedMotion() === true;
  const connVisible = connState !== 'idle' && connState !== 'connected';
  const topClass =
    toast !== null && connVisible ? 'top-44' : toast !== null || connVisible ? 'top-32' : 'top-16';

  useEffect(() => {
    if (endsAt === undefined) {
      setVisible(false);
      return;
    }
    setVisible(true);
    const id = window.setTimeout(() => {
      setVisible(false);
    }, 3_500);
    return () => {
      clearTimeout(id);
    };
  }, [endsAt, roundIndex]);

  return (
    <div
      className={`pointer-events-none fixed ${topClass} left-1/2 z-50 w-full max-w-sm -translate-x-1/2 px-4 transition-[top] duration-150`}
    >
      <AnimatePresence>
        {visible && (
          <motion.div
            role="alert"
            initial={reduceMotion ? false : { opacity: 0, y: -22, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -16, scale: 0.94 }}
            transition={
              reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 400, damping: 24 }
            }
            className="surface-card flex items-center gap-3 rounded-2xl px-5 py-3 shadow-2xl"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'color-mix(in srgb, var(--accent-2) 65%, transparent)',
              boxShadow: '0 16px 40px -12px var(--accent-2-glow)',
            }}
          >
            <span
              className="flex h-8 w-8 items-center justify-center rounded-xl text-base"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--accent-2) 20%, transparent)',
                color: 'var(--accent-2)',
              }}
              aria-hidden="true"
            >
              ⚡
            </span>
            <div>
              <p
                className="font-mono text-xs font-bold tracking-wider uppercase"
                style={{ color: 'var(--accent-2)' }}
              >
                Sudden Death
              </p>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                {formatElapsedMs(remainingMs)} left to finish the word
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
