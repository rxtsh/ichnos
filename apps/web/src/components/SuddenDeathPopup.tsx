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
      className={`pointer-events-none fixed ${topClass} left-1/2 z-50 flex w-full max-w-sm -translate-x-1/2 justify-center px-4 transition-[top] duration-150`}
    >
      <AnimatePresence>
        {visible && (
          <motion.p
            role="alert"
            initial={reduceMotion ? false : { opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
            transition={reduceMotion ? { duration: 0 } : { duration: 0.14 }}
            className="rounded-[4px] border px-3.5 py-2 font-mono text-xs font-semibold tabular-nums"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--accent-2)',
            }}
          >
            Sudden death — {formatElapsedMs(remainingMs)} left
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
