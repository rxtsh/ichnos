import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useGameStore } from '../store/game-store.js';

interface FloatingReaction {
  readonly id: string;
  readonly emoji: string;
  readonly x: number;
  readonly y: number;
  readonly driftX: number;
  readonly rotate: number;
  readonly delay: number;
}

export function ReactionOverlay() {
  const reactions = useGameStore((s) => s.reactions);
  const reduceMotion = useReducedMotion() === true;
  const [items, setItems] = useState<readonly FloatingReaction[]>([]);
  const seenIds = useRef<Set<string>>(new Set());
  const timersRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const id of timers) {
        clearTimeout(id);
      }
      timers.clear();
    };
  }, []);

  useEffect(() => {
    const currentIds = new Set(reactions.map((r) => r.id));
    for (const id of seenIds.current) {
      if (!currentIds.has(id)) {
        seenIds.current.delete(id);
      }
    }

    const fresh: FloatingReaction[] = [];

    for (const r of reactions) {
      if (seenIds.current.has(r.id)) continue;
      seenIds.current.add(r.id);

      const anchor = document.querySelector(`[data-player-id="${CSS.escape(r.playerId)}"]`);
      const rect = anchor?.getBoundingClientRect();
      const baseX = rect !== undefined ? rect.left + rect.width / 2 : window.innerWidth - 90;
      const baseY = rect !== undefined ? rect.top + rect.height / 2 : window.innerHeight - 130;

      const burstCount = Math.min(Math.max(1, r.count), 6);
      for (let i = 0; i < burstCount; i++) {
        const spread = (i - (burstCount - 1) / 2) * 18;
        const jitter = (Math.random() - 0.5) * 26;
        fresh.push({
          id: `${r.id}-${i}`,
          emoji: r.emoji,
          x: baseX + spread,
          y: baseY,
          driftX: jitter,
          rotate: (Math.random() - 0.5) * 28,
          delay: i * 0.08,
        });
      }
    }

    if (fresh.length === 0) return;

    setItems((prev) => [...prev.slice(-36), ...fresh]);

    const ids = new Set(fresh.map((f) => f.id));
    const timer = window.setTimeout(() => {
      timersRef.current.delete(timer);
      setItems((prev) => prev.filter((item) => !ids.has(item.id)));
    }, 2_100);
    timersRef.current.add(timer);
  }, [reactions]);

  if (reduceMotion) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 overflow-hidden select-none"
    >
      <AnimatePresence>
        {items.map((item) => (
          <motion.span
            key={item.id}
            initial={{
              opacity: 0,
              scale: 0.35,
              x: item.x - 16,
              y: item.y - 16,
              rotate: 0,
            }}
            animate={{
              opacity: [0, 1, 1, 0],
              scale: [0.35, 1.35, 1.15, 0.85],
              x: [item.x - 16, item.x - 16 + item.driftX, item.x - 16 - item.driftX * 0.6],
              y: [item.y - 16, item.y - 95, item.y - 175],
              rotate: [0, item.rotate, -item.rotate * 0.5],
            }}
            exit={{ opacity: 0 }}
            transition={{
              duration: 1.55,
              delay: item.delay,
              ease: 'easeOut',
            }}
            className="absolute top-0 left-0 text-3xl"
          >
            {item.emoji}
          </motion.span>
        ))}
      </AnimatePresence>
    </div>
  );
}
