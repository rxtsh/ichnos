import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useGameStore } from '../store/game-store.js';
import { IconAlert, IconCheck } from './ui/Icons.js';

export function ReconnectBanner() {
  const connState = useGameStore((s) => s.connState);
  const resyncCount = useGameStore((s) => s.resyncCount);
  const reduceMotion = useReducedMotion() === true;

  const visible = connState !== 'idle' && connState !== 'connected';

  const label =
    connState === 'connecting'
      ? 'Connecting...'
      : connState === 'reconnecting'
        ? 'Reconnecting...'
        : connState === 'resynced'
          ? `Synced ${resyncCount} ${resyncCount === 1 ? 'event' : 'events'}`
          : 'Connection lost. Refresh to rejoin.';

  const accentColor =
    connState === 'failed'
      ? 'var(--danger)'
      : connState === 'resynced'
        ? 'var(--accent)'
        : 'var(--accent-2)';

  return (
    <div
      className="pointer-events-none fixed top-[64px] left-1/2 z-50 -translate-x-1/2 px-4"
      role="status"
      aria-live="polite"
    >
      <AnimatePresence>
        {visible && (
          <motion.div
            key={connState}
            initial={reduceMotion ? false : { opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
            transition={reduceMotion ? { duration: 0 } : { duration: 0.18, ease: 'easeOut' }}
            className="flex items-center gap-2 rounded-md border px-3.5 py-2 text-xs font-semibold shadow-md"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: accentColor,
              color: 'var(--text-primary)',
            }}
          >
            {connState === 'resynced' ? (
              <span style={{ color: accentColor }}>
                <IconCheck size={14} />
              </span>
            ) : connState === 'failed' ? (
              <span style={{ color: accentColor }}>
                <IconAlert size={14} />
              </span>
            ) : (
              <span
                className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-t-transparent"
                style={{ borderColor: accentColor, borderTopColor: 'transparent' }}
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
