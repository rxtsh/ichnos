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
          transition={reduceMotion ? { duration: 0 } : { duration: 0.14 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Game rules"
        >
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: 8 }}
            transition={reduceMotion ? { duration: 0 } : { duration: 0.16 }}
            className="surface-panel flex max-h-[85dvh] w-full max-w-2xl flex-col overflow-hidden"
            onClick={(e) => {
              e.stopPropagation();
            }}
          >
            <div
              className="flex shrink-0 items-center justify-between border-b px-5 py-3.5"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <h2
                className="font-mono text-[11px] font-bold tracking-wider uppercase"
                style={{ color: 'var(--text-muted)' }}
              >
                How to play Ichnos
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close rules"
                className="btn-quiet h-8 px-2 text-xs"
              >
                Close
              </button>
            </div>
            <div className="overflow-y-auto p-5 sm:p-6">
              <RulesContent onDone={onClose} />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
