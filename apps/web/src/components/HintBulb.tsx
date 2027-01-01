import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

interface HintBulbProps {
  readonly guessesUsed: number;
  readonly unlockAt?: number;
  readonly hintText: string | undefined;
  readonly isTeamMode: boolean;
  readonly unlockedByName?: string;
  readonly onRequestHint: () => void;
  readonly onLockedClick: (remaining: number) => void;
}

const RAY_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315] as const;

export function HintBulb({
  guessesUsed,
  unlockAt = 3,
  hintText,
  isTeamMode,
  unlockedByName,
  onRequestHint,
  onLockedClick,
}: HintBulbProps) {
  const reduceMotion = useReducedMotion() === true;
  const isUnlocked = guessesUsed >= unlockAt;
  const isRevealed = hintText !== undefined && hintText.length > 0;
  const remaining = Math.max(0, unlockAt - guessesUsed);

  const [open, setOpen] = useState(false);
  const [shaking, setShaking] = useState(false);
  const [justUnlocked, setJustUnlocked] = useState(false);
  const [burstSeq, setBurstSeq] = useState(0);
  const prevUnlockedRef = useRef(isUnlocked);
  const prevRevealedRef = useRef(isRevealed);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const shakeTimerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current !== undefined) {
        clearTimeout(shakeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!prevUnlockedRef.current && isUnlocked) {
      setJustUnlocked(true);
      const id = window.setTimeout(() => {
        setJustUnlocked(false);
      }, 900);
      prevUnlockedRef.current = isUnlocked;
      return () => {
        clearTimeout(id);
      };
    }
    prevUnlockedRef.current = isUnlocked;
    return undefined;
  }, [isUnlocked]);

  useEffect(() => {
    if (!prevRevealedRef.current && isRevealed) {
      setOpen(true);
      setBurstSeq((n) => n + 1);
    }
    prevRevealedRef.current = isRevealed;
  }, [isRevealed]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current !== null && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleClick = () => {
    if (!isUnlocked) {
      setShaking(true);
      if (shakeTimerRef.current !== undefined) clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = window.setTimeout(() => {
        shakeTimerRef.current = undefined;
        setShaking(false);
      }, 300);
      onLockedClick(remaining);
      return;
    }
    if (isRevealed) {
      setOpen((prev) => !prev);
      return;
    }
    onRequestHint();
  };

  const bulbColor = isRevealed ? '#f59e0b' : isUnlocked ? 'var(--accent)' : 'var(--text-muted)';

  return (
    <div ref={rootRef} className="relative inline-flex items-center">
      <motion.button
        type="button"
        onClick={handleClick}
        aria-label={
          isRevealed
            ? open
              ? 'Hide hint'
              : 'Show hint'
            : isUnlocked
              ? 'Reveal hint (-10 points)'
              : `Hint locked — ${remaining} more guess${remaining === 1 ? '' : 'es'} needed`
        }
        aria-expanded={isRevealed ? open : undefined}
        title={
          isRevealed
            ? 'Toggle hint meaning'
            : isUnlocked
              ? 'Reveal word meaning (-10 pts)'
              : `Unlocks after ${unlockAt} guesses`
        }
        initial={reduceMotion ? false : justUnlocked ? { scale: 0.8 } : false}
        animate={
          reduceMotion
            ? { scale: 1, x: 0 }
            : shaking
              ? { x: [0, -4, 4, -3, 2, 0] }
              : justUnlocked
                ? { scale: [0.8, 1.18, 1] }
                : { scale: 1, x: 0 }
        }
        whileHover={reduceMotion || !isUnlocked ? undefined : { scale: 1.05 }}
        transition={
          reduceMotion
            ? { duration: 0 }
            : shaking
              ? { duration: 0.28, ease: 'easeInOut' }
              : { duration: 0.32, ease: 'easeOut' }
        }
        className="btn-secondary relative inline-flex h-7 items-center gap-1.5 overflow-visible px-2 font-mono text-[11px] font-semibold focus-visible:outline-2"
        style={{
          color: bulbColor,
          borderColor: isRevealed
            ? '#f59e0b'
            : isUnlocked
              ? 'var(--accent)'
              : 'var(--border-subtle)',
          opacity: isUnlocked ? 1 : 0.72,
        }}
      >
        {!reduceMotion && isUnlocked && !isRevealed && (
          <motion.span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[4px]"
            style={{ border: '1px solid var(--accent)' }}
            initial={{ opacity: 0.75, scale: 1 }}
            animate={{ opacity: 0, scale: 1.28 }}
            transition={{ duration: 1.35, repeat: Infinity, ease: 'easeOut' }}
          />
        )}

        <span className="relative flex h-4 w-4 items-center justify-center">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="overflow-visible"
          >
            {isRevealed && !reduceMotion && (
              <motion.g
                key={burstSeq}
                initial={{ scale: 0.45, opacity: 0 }}
                animate={{ scale: [0.45, 1.18, 1], opacity: [0, 1, 0.85] }}
                transition={{ duration: 0.45, ease: 'easeOut' }}
                style={{ transformOrigin: '12px 10px' }}
              >
                {RAY_ANGLES.map((deg) => (
                  <line
                    key={deg}
                    x1="12"
                    y1="1.5"
                    x2="12"
                    y2="3.5"
                    stroke="#f59e0b"
                    strokeWidth="2"
                    strokeLinecap="round"
                    transform={`rotate(${deg} 12 10)`}
                  />
                ))}
              </motion.g>
            )}
            <path
              d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.7 10.72c.65.52 1.2 1.2 1.4 2.02l.1.26h4.4l.1-.26c.2-.82.75-1.5 1.4-2.02A6 6 0 0 0 12 3Z"
              fill={isRevealed ? 'color-mix(in srgb, #f59e0b 28%, transparent)' : 'none'}
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M10.5 11.5 12 9.5l1.5 2"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>

        <span>{isRevealed ? 'Hint' : isUnlocked ? 'Hint' : `${guessesUsed}/${unlockAt}`}</span>
      </motion.button>

      <AnimatePresence>
        {open && isRevealed && (
          <motion.div
            role="status"
            aria-live="polite"
            initial={reduceMotion ? false : { opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -4, scale: 0.97 }}
            transition={reduceMotion ? { duration: 0 } : { duration: 0.14, ease: 'easeOut' }}
            className="surface-panel fixed top-28 left-1/2 z-50 w-[min(92vw,320px)] -translate-x-1/2 p-3.5 text-left sm:absolute sm:top-full sm:left-1/2 sm:mt-2 sm:w-72 sm:-translate-x-1/2"
            style={{ borderColor: '#f59e0b' }}
          >
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span
                className="font-mono text-[10px] font-bold tracking-wider uppercase"
                style={{ color: '#f59e0b' }}
              >
                {isTeamMode ? 'Team Hint' : 'Hint'} · −10 pts
              </span>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                }}
                aria-label="Close hint"
                className="btn-quiet h-6 px-1.5 font-mono text-[11px]"
              >
                ✕
              </button>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-primary)' }}>
              {hintText}
            </p>
            {isTeamMode && unlockedByName !== undefined && (
              <p className="mt-1.5 font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                Unlocked by {unlockedByName}
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * Tiny bulb indicator rendered on opponent/team cards when hints mode is "on" (never "private").
 */
export function HintUsedIcon({ label = 'Used hint (-10 pts)' }: { readonly label?: string }) {
  return (
    <span
      title={label}
      aria-label={label}
      className="inline-flex shrink-0 items-center"
      style={{ color: '#f59e0b' }}
    >
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.7 10.72c.65.52 1.2 1.2 1.4 2.02l.1.26h4.4l.1-.26c.2-.82.75-1.5 1.4-2.02A6 6 0 0 0 12 3Z"
          fill="color-mix(in srgb, #f59e0b 35%, transparent)"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
