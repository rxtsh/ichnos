import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useGameStore } from '../store/game-store.js';

export function ReconnectBanner() {
  const connState = useGameStore((s) => s.connState);
  const resyncCount = useGameStore((s) => s.resyncCount);
  const reduceMotion = useReducedMotion() === true;

  const visible = connState !== 'idle' && connState !== 'connected';

  const label =
    connState === 'connecting'
      ? 'Connecting to room...'
      : connState === 'reconnecting'
        ? 'Connection lost — reconnecting...'
        : connState === 'resynced'
          ? `Back online · synced ${resyncCount} ${resyncCount === 1 ? 'event' : 'events'}`
          : 'Could not reconnect. Refresh to rejoin.';

  const textColor =
    connState === 'failed' ? '#f87171' : connState === 'resynced' ? 'var(--accent)' : '#fbbf24';

  return (
    <div role="status" aria-live="polite" className="max-w-full">
      <AnimatePresence>
        {visible && (
          <motion.p
            key={connState}
            initial={reduceMotion ? false : { opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
            transition={reduceMotion ? { duration: 0 } : { duration: 0.14 }}
            className="max-w-[92vw] rounded-[4px] border px-3.5 py-2 text-center font-mono text-xs font-semibold"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: textColor,
            }}
          >
            {label}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
