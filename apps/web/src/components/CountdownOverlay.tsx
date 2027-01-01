import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useGameStore } from '../store/game-store.js';

interface CountdownOverlayProps {
  readonly readyEndsAt: number | undefined;
  readonly roundIndex: number;
}

export function CountdownOverlay({ readyEndsAt, roundIndex }: CountdownOverlayProps) {
  const [now, setNow] = useState(() => Date.now());
  const serverClockOffsetMs = useGameStore((s) => s.serverClockOffsetMs);
  const reduceMotion = useReducedMotion() === true;

  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => {
      setNow(Date.now());
    }, 80);
    return () => {
      clearInterval(id);
    };
  }, [readyEndsAt]);

  const remainingMs =
    readyEndsAt !== undefined ? Math.max(0, readyEndsAt - (now + serverClockOffsetMs)) : 3000;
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
        className="mb-3 font-mono text-xs font-semibold tracking-[0.25em] uppercase"
        style={{ color: 'var(--text-muted)' }}
      >
        Round {roundIndex + 1}
      </p>

      <AnimatePresence mode="wait">
        <motion.div
          key={digit}
          initial={reduceMotion ? false : { scale: 1.35, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={reduceMotion ? undefined : { scale: 0.72, opacity: 0 }}
          transition={reduceMotion ? { duration: 0 } : { duration: 0.35, ease: 'easeOut' }}
          className="font-mono-wordmark text-[10rem] leading-none font-bold select-none sm:text-[13rem]"
          style={{ color: 'var(--accent)' }}
        >
          {digit}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
