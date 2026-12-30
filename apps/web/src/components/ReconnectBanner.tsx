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

  const accentHex =
    connState === 'failed' ? '#ef4444' : connState === 'resynced' ? '#0d9488' : '#f59e0b';

  return (
    <div
      className="pointer-events-none fixed top-16 left-1/2 z-50 -translate-x-1/2 px-4"
      role="status"
      aria-live="polite"
    >
      <AnimatePresence>
        {visible && (
          <motion.div
            key={connState}
            initial={reduceMotion ? false : { opacity: 0, y: -16, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -12, scale: 0.95 }}
            transition={
              reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 28 }
            }
            className="surface-card flex items-center gap-2.5 rounded-2xl px-4 py-2.5 text-xs font-semibold shadow-2xl"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: `color-mix(in srgb, ${accentHex} 55%, transparent)`,
              color: 'var(--text-primary)',
            }}
          >
            {connState === 'resynced' ? (
              <span
                className="flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold text-white"
                style={{ backgroundColor: accentHex }}
                aria-hidden="true"
              >
                ✓
              </span>
            ) : connState === 'failed' ? (
              <span
                className="flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold text-white"
                style={{ backgroundColor: accentHex }}
                aria-hidden="true"
              >
                !
              </span>
            ) : (
              <span
                className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-t-transparent"
                style={{ borderColor: accentHex, borderTopColor: 'transparent' }}
                aria-hidden="true"
              />
            )}
            <span>{label}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
