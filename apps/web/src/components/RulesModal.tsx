import { useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { RulesContent } from './RulesContent.js';

interface RulesModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

export function RulesModal({ open, onClose }: RulesModalProps) {
  const reduceMotion = useReducedMotion() === true;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reduceMotion ? undefined : { opacity: 0 }}
          transition={reduceMotion ? { duration: 0 } : { duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Game rules"
        >
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: 12, scale: 0.97 }}
            transition={
              reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 400, damping: 28 }
            }
            className="surface-card flex max-h-[85dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl shadow-2xl"
            style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
            onClick={(e) => {
              e.stopPropagation();
            }}
          >
            <div
              className="flex shrink-0 items-center justify-between border-b px-5 py-3.5"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div>
                <h2
                  className="font-mono-wordmark text-lg font-bold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  How to play Ichnos
                </h2>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Rules, controls & scoring v2
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close rules"
                className="flex h-8 w-8 items-center justify-center rounded-lg border text-sm transition hover:opacity-80 focus-visible:outline-2"
                style={{
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                  backgroundColor: 'var(--bg-input)',
                }}
              >
                ✕
              </button>
            </div>
            <div className="overflow-y-auto p-5">
              <RulesContent />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
