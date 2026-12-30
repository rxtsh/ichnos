import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

interface CountdownOverlayProps {
  readonly readyEndsAt: number | undefined;
  readonly roundIndex: number;
}

export function CountdownOverlay({ readyEndsAt, roundIndex }: CountdownOverlayProps) {
  const [now, setNow] = useState(() => Date.now());
  const reduceMotion = useReducedMotion() === true;

  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(Date.now());
    }, 80);
    return () => {
      clearInterval(id);
    };
  }, [readyEndsAt]);

  const remainingMs = readyEndsAt !== undefined ? Math.max(0, readyEndsAt - now) : 3000;
  const digit = Math.min(3, Math.max(1, Math.ceil(remainingMs / 1000)));

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col items-center justify-center"
      style={{ backgroundColor: 'color-mix(in srgb, var(--bg-base) 92%, transparent)' }}
      role="status"
      aria-live="assertive"
      aria-label={`Starting round ${roundIndex + 1} in ${digit}`}
    >
      <p
        className="font-mono-num mb-4 text-xs font-semibold tracking-[0.18em] uppercase"
        style={{ color: 'var(--text-muted)' }}
      >
        Round {roundIndex + 1}
      </p>

      <AnimatePresence mode="wait">
        <motion.div
          key={digit}
          initial={reduceMotion ? false : { scale: 1.18, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={reduceMotion ? undefined : { scale: 0.85, opacity: 0 }}
          transition={reduceMotion ? { duration: 0 } : { duration: 0.28, ease: 'easeOut' }}
          className="font-display text-[9rem] leading-none font-black select-none sm:text-[12rem]"
          style={{ color: 'var(--accent)' }}
        >
          {digit}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
