import { useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useGameStore } from '../store/game-store.js';

export function ToastPopup() {
  const toast = useGameStore((s) => s.toast);
  const clearToast = useGameStore((s) => s.clearToast);
  const reduceMotion = useReducedMotion() === true;

  useEffect(() => {
    if (toast === null) return;
    const id = window.setTimeout(clearToast, 3_000);
    return () => {
      clearTimeout(id);
    };
  }, [toast, clearToast]);

  return (
    <div className="max-w-full">
      <AnimatePresence>
        {toast !== null && (
          <motion.div
            key={toast}
            role="alert"
            initial={reduceMotion ? false : { opacity: 0, y: -16, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -12, scale: 0.96 }}
            transition={
              reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 28 }
            }
            className="surface-card flex max-w-[min(92vw,420px)] items-center gap-2 rounded-2xl px-4 py-2.5 text-center text-xs leading-snug font-semibold shadow-2xl"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'color-mix(in srgb, var(--accent-2) 65%, transparent)',
              color: 'var(--text-primary)',
              boxShadow: '0 14px 36px -12px var(--accent-2-glow)',
            }}
          >
            <span
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--accent-2) 20%, transparent)',
                color: 'var(--accent-2)',
              }}
              aria-hidden="true"
            >
              !
            </span>
            <span>{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
