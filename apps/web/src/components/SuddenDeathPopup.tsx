import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { formatElapsedMs } from '../lib/format-time.js';
import { IconZap } from './ui/Icons.js';

interface SuddenDeathPopupProps {
  readonly endsAt: number | undefined;
  readonly roundIndex: number;
  readonly remainingMs: number;
}

export function SuddenDeathPopup({ endsAt, roundIndex, remainingMs }: SuddenDeathPopupProps) {
  const [visible, setVisible] = useState(false);
  const reduceMotion = useReducedMotion() === true;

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
    <div className="pointer-events-none fixed top-[68px] left-1/2 z-50 -translate-x-1/2 px-4">
      <AnimatePresence>
        {visible && (
          <motion.div
            role="alert"
            initial={reduceMotion ? false : { opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
            transition={reduceMotion ? { duration: 0 } : { duration: 0.2, ease: 'easeOut' }}
            className="flex items-center gap-3 rounded-md border px-4 py-2.5 shadow-lg"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--accent-2)',
            }}
          >
            <span style={{ color: 'var(--accent-2)' }}>
              <IconZap size={16} />
            </span>
            <div className="flex items-baseline gap-2.5">
              <span
                className="font-display text-xs font-extrabold tracking-wide uppercase"
                style={{ color: 'var(--accent-2)' }}
              >
                Sudden death
              </span>
              <span className="font-mono-num text-xs" style={{ color: 'var(--text-secondary)' }}>
                {formatElapsedMs(remainingMs)} left
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
