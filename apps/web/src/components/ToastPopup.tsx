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
          <motion.p
            key={toast}
            role="alert"
            initial={reduceMotion ? false : { opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
            transition={reduceMotion ? { duration: 0 } : { duration: 0.14 }}
            className="max-w-[min(92vw,420px)] rounded-[4px] border px-3.5 py-2 text-center font-mono text-xs leading-snug font-semibold"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            {toast}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
