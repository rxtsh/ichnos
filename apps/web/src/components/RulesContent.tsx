import { useEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { tileCssVars } from '../lib/colors.js';

interface RuleCardSpec {
  readonly id: string;
  readonly tag: string;
  readonly title: string;
  readonly visual: ReactNode;
  readonly points: readonly string[];
}

function TileRowDemo({
  letters,
  states,
}: {
  readonly letters: readonly string[];
  readonly states: readonly ('C' | 'P' | 'A')[];
}) {
  return (
    <div className="flex justify-center gap-2">
      {letters.map((ch, idx) => {
        const s = states[idx] ?? 'A';
        const ts = tileCssVars(s);
        return (
          <motion.span
            key={`${ch}-${idx}`}
            initial={{ y: 8, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: idx * 0.06, duration: 0.25 }}
            className="flex h-12 w-12 items-center justify-center rounded-[4px] font-mono text-xl font-bold select-none sm:h-13 sm:w-13 sm:text-2xl"
            style={{ backgroundColor: ts.bg, color: ts.fg }}
          >
            {ch}
          </motion.span>
        );
      })}
    </div>
  );
}

function RaceVisual() {
  return (
    <div className="flex items-center justify-center gap-6 py-2">
      <div className="surface-inset flex flex-col gap-1.5 p-3">
        <span
          className="font-mono text-[10px] font-semibold"
          style={{ color: 'var(--text-muted)' }}
        >
          You
        </span>
        {(['A', 'P', 'C'] as const).map((_, r) => (
          <div key={r} className="flex gap-1">
            {[0, 1, 2, 3, 4].map((c) => {
              const tile: 'C' | 'P' | 'A' =
                r === 2 ? 'C' : r === 1 && c === 2 ? 'P' : r === 0 && c === 0 ? 'P' : 'A';
              const ts = tileCssVars(tile);
              return (
                <motion.span
                  key={c}
                  animate={{ opacity: [0.55, 1, 0.55] }}
                  transition={{ duration: 2.2, repeat: Infinity, delay: r * 0.35 + c * 0.08 }}
                  className="h-4 w-4 rounded-[2px]"
                  style={{ backgroundColor: ts.bg }}
                />
              );
            })}
          </div>
        ))}
      </div>

      <svg width="28" height="24" viewBox="0 0 28 24" fill="none" aria-hidden="true">
        <path
          d="M2 12h24M20 6l6 6-6 6"
          stroke="var(--text-muted)"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      <div className="surface-inset flex flex-col gap-1.5 p-3">
        <span
          className="font-mono text-[10px] font-semibold"
          style={{ color: 'var(--text-muted)' }}
        >
          Opponent
        </span>
        {[0, 1, 2].map((r) => (
          <div key={r} className="flex gap-1">
            {[0, 1, 2, 3, 4].map((c) => {
              const tile: 'C' | 'P' | 'A' =
                r === 1 && (c === 1 || c === 4) ? 'C' : r === 0 && c === 3 ? 'P' : 'A';
              const ts = tileCssVars(tile);
              return (
                <motion.span
                  key={c}
                  animate={{ scale: [1, 1.08, 1] }}
                  transition={{ duration: 2.4, repeat: Infinity, delay: r * 0.4 + c * 0.09 }}
                  className="h-4 w-4 rounded-[2px]"
                  style={{ backgroundColor: ts.bg }}
                />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function ColorsVisual() {
  return (
    <div className="flex flex-col gap-3 py-1">
      <TileRowDemo letters={['T', 'R', 'A', 'C', 'E']} states={['C', 'P', 'A', 'C', 'A']} />
      <div className="grid grid-cols-3 gap-2 text-center text-xs font-medium sm:text-sm">
        <div className="flex flex-col items-center gap-1">
          <span
            className="h-3 w-8 rounded-[2px]"
            style={{ backgroundColor: tileCssVars('C').bg }}
          />
          <span style={{ color: 'var(--text-primary)' }}>Right spot</span>
        </div>
        <div className="flex flex-col items-center gap-1">
          <span
            className="h-3 w-8 rounded-[2px]"
            style={{ backgroundColor: tileCssVars('P').bg }}
          />
          <span style={{ color: 'var(--text-primary)' }}>Wrong spot</span>
        </div>
        <div className="flex flex-col items-center gap-1">
          <span
            className="h-3 w-8 rounded-[2px]"
            style={{ backgroundColor: tileCssVars('A').bg }}
          />
          <span style={{ color: 'var(--text-primary)' }}>Not in word</span>
        </div>
      </div>
    </div>
  );
}

function HintVisual() {
  return (
    <div className="flex flex-col items-center gap-3 py-1">
      <div className="flex items-center gap-3">
        {[1, 2, 3].map((step) => (
          <div key={step} className="flex items-center gap-3">
            <span
              className="flex h-9 w-9 items-center justify-center rounded-[4px] font-mono text-sm font-bold"
              style={{
                backgroundColor: step === 3 ? 'var(--tile-p)' : 'var(--bg-input)',
                color: step === 3 ? 'var(--tile-p-fg)' : 'var(--text-muted)',
              }}
            >
              {step}
            </span>
            {step < 3 && (
              <span
                className="h-px w-4"
                style={{ backgroundColor: 'var(--border-hover)' }}
                aria-hidden="true"
              />
            )}
          </div>
        ))}
        <motion.div
          animate={{ scale: [1, 1.1, 1] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
          className="ml-1 flex h-12 w-12 items-center justify-center rounded-[8px] border"
          style={{
            borderColor: '#f59e0b',
            backgroundColor: 'color-mix(in srgb, #f59e0b 16%, transparent)',
            color: '#f59e0b',
          }}
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.7 10.72c.65.52 1.2 1.2 1.4 2.02l.1.26h4.4l.1-.26c.2-.82.75-1.5 1.4-2.02A6 6 0 0 0 12 3Z"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </motion.div>
      </div>
      <p className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
        Hint button unlocks after your 3rd guess
      </p>
    </div>
  );
}

function ModesVisual() {
  const chips = [
    { label: 'Easy', color: '#2dd4bf' },
    { label: 'Medium', color: '#fbbf24' },
    { label: 'Hard', color: '#fb7185' },
    { label: 'Pro Mode', color: 'var(--text-primary)' },
  ];
  return (
    <div className="flex flex-wrap justify-center gap-2 py-3">
      {chips.map((c, idx) => (
        <motion.span
          key={c.label}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: idx * 0.06 }}
          className="surface-inset border px-3.5 py-2 font-mono text-sm font-semibold"
          style={{ borderColor: 'var(--border-subtle)', color: c.color }}
        >
          {c.label}
        </motion.span>
      ))}
    </div>
  );
}

function TeamVisual() {
  return (
    <div className="grid grid-cols-2 gap-3 py-2">
      <div className="surface-inset p-3 text-center">
        <p className="font-mono text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
          Team Alpha
        </p>
        <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
          Shared board
        </p>
        <p
          className="mt-2 inline-block rounded-[4px] px-2 py-0.5 font-mono text-[11px]"
          style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--accent)' }}
        >
          Team chat only
        </p>
      </div>
      <div className="surface-inset p-3 text-center">
        <p className="font-mono text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
          Team Bravo
        </p>
        <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
          Shared board
        </p>
        <p
          className="mt-2 inline-block rounded-[4px] px-2 py-0.5 font-mono text-[11px]"
          style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--accent)' }}
        >
          Team chat only
        </p>
      </div>
    </div>
  );
}

function ScoringVisual() {
  return (
    <div className="mx-auto flex w-full max-w-xs flex-col gap-3 py-2">
      <div>
        <div className="mb-1 flex justify-between font-mono text-xs">
          <span style={{ color: 'var(--text-primary)' }}>Fewer guesses</span>
          <span style={{ color: 'var(--text-muted)' }}>50%</span>
        </div>
        <div
          className="h-3 w-full overflow-hidden rounded-[3px]"
          style={{ backgroundColor: 'var(--bg-input)' }}
        >
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: '50%' }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
            className="h-full"
            style={{ backgroundColor: 'var(--tile-c)' }}
          />
        </div>
      </div>
      <div>
        <div className="mb-1 flex justify-between font-mono text-xs">
          <span style={{ color: 'var(--text-primary)' }}>Faster solve time</span>
          <span style={{ color: 'var(--text-muted)' }}>50%</span>
        </div>
        <div
          className="h-3 w-full overflow-hidden rounded-[3px]"
          style={{ backgroundColor: 'var(--bg-input)' }}
        >
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: '50%' }}
            transition={{ duration: 0.45, delay: 0.1, ease: 'easeOut' }}
            className="h-full"
            style={{ backgroundColor: 'var(--tile-p)' }}
          />
        </div>
      </div>
    </div>
  );
}

const RULE_CARDS: readonly RuleCardSpec[] = [
  {
    id: 'race',
    tag: 'Basics',
    title: 'One word, one clock',
    visual: <RaceVisual />,
    points: [
      'Everyone races to guess the same hidden 5-letter word in up to 6 tries.',
      'Invalid or duplicate words do not use up a guess.',
      'Play solo or with up to 8 friends using a 5-digit room code.',
    ],
  },
  {
    id: 'colors',
    tag: 'Clues',
    title: 'Follow the colors',
    visual: <ColorsVisual />,
    points: [
      'Colors appear to other players right away so everyone tracks progress.',
      'Other players never see your letters — only your color rows, even after the round ends.',
      'Spectators can watch live without affecting scores or timers.',
    ],
  },
  {
    id: 'hints',
    tag: 'Hints',
    title: 'Unlock a meaning after 3 guesses',
    visual: <HintVisual />,
    points: [
      'After 3 accepted guesses, tap the lightbulb to read a spoiler-free meaning.',
      'Using a hint costs 10 points if you solve the word.',
      'Host can set hints to On (shows a small bulb icon on your card), Private (hidden), or Off.',
    ],
  },
  {
    id: 'modes',
    tag: 'Modes',
    title: 'Difficulty and Pro Mode',
    visual: <ModesVisual />,
    points: [
      'Pick Standard (mixed tiers), Easy, Medium, or Hard words for the match.',
      'Pro Mode forces you to reuse every revealed clue — and automatically disables hints.',
      'Sudden death starts after the first solve or when more than half run out of guesses. Every round has a 10-minute time limit (hard cap).',
    ],
  },
  {
    id: 'teams',
    tag: 'Teams',
    title: 'Play together with Team Chat',
    visual: <TeamVisual />,
    points: [
      'Play 1 vs 1, 2 vs 2, or 3 vs 3 on a shared 6-guess board with rotating turns.',
      'Use the private Team tab in chat so only your teammates can read your messages.',
      'In Team Mode, the hint unlocks after 3 team guesses and is shared with your whole team.',
    ],
  },
  {
    id: 'scoring',
    tag: 'Scoring & Rooms',
    title: 'How points and rooms work',
    visual: <ScoringVisual />,
    points: [
      'Each solve scores up to 100 points: half from guesses used and half from solve speed.',
      'Not finishing scores 0 points. After each round, you see both round and overall standings.',
      'Rooms close after 5 minutes of inactivity. Refreshing rejoins your game automatically.',
    ],
  },
];

export function RulesContent({ onDone }: { readonly onDone?: () => void } = {}) {
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const reduceMotion = useReducedMotion() === true;
  const total = RULE_CARDS.length;
  const card = RULE_CARDS[index] ?? RULE_CARDS[0];

  const goTo = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(total - 1, nextIdx));
    if (clamped === index) return;
    setDirection(clamped > index ? 1 : -1);
    setIndex(clamped);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target !== null &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.key === 'ArrowRight') goTo(index + 1);
      if (e.key === 'ArrowLeft') goTo(index - 1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [index]);

  if (card === undefined) return null;

  return (
    <div className="flex flex-col gap-5">
      {/* Progress step bars */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-1 gap-1.5" role="tablist" aria-label="Rule cards">
          {RULE_CARDS.map((c, idx) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={idx === index}
              aria-label={`Card ${idx + 1}: ${c.title}`}
              onClick={() => {
                goTo(idx);
              }}
              className="h-2 flex-1 cursor-pointer rounded-[2px] transition-colors"
              style={{
                backgroundColor: idx <= index ? 'var(--accent)' : 'var(--bg-input)',
              }}
            />
          ))}
        </div>
        <span
          className="shrink-0 font-mono text-xs font-semibold tabular-nums"
          style={{ color: 'var(--text-muted)' }}
        >
          {index + 1} of {total}
        </span>
      </div>

      {/* Swipeable card area */}
      <div className="overflow-hidden">
        <AnimatePresence mode="wait" initial={false}>
          <motion.article
            key={card.id}
            drag={reduceMotion ? false : 'x'}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.22}
            onDragEnd={(_, info) => {
              if (info.offset.x < -55 || info.velocity.x < -300) {
                goTo(index + 1);
              } else if (info.offset.x > 55 || info.velocity.x > 300) {
                goTo(index - 1);
              }
            }}
            initial={reduceMotion ? false : { opacity: 0, x: direction * 44 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, x: direction * -44 }}
            transition={reduceMotion ? { duration: 0 } : { duration: 0.2, ease: 'easeOut' }}
            className="surface-inset flex min-h-[310px] cursor-grab flex-col justify-between gap-5 p-6 active:cursor-grabbing sm:p-7"
          >
            <div>
              <p
                className="font-mono text-xs font-semibold tracking-wider uppercase"
                style={{ color: 'var(--accent)' }}
              >
                {card.tag}
              </p>
              <h3
                className="font-mono-wordmark mt-1 text-2xl font-bold sm:text-3xl"
                style={{ color: 'var(--text-primary)' }}
              >
                {card.title}
              </h3>
            </div>

            <div>{card.visual}</div>

            <ul
              className="space-y-2.5 text-base leading-relaxed"
              style={{ color: 'var(--text-secondary)' }}
            >
              {card.points.map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <span
                    aria-hidden="true"
                    className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-[1px]"
                    style={{ backgroundColor: 'var(--accent)' }}
                  />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </motion.article>
        </AnimatePresence>
      </div>

      {/* Navigation controls */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          disabled={index === 0}
          onClick={() => {
            goTo(index - 1);
          }}
          className="btn-secondary h-11 px-5 text-sm"
        >
          Previous
        </button>

        <span className="hidden text-xs sm:inline" style={{ color: 'var(--text-muted)' }}>
          Swipe or use arrow keys
        </span>

        <button
          type="button"
          disabled={index === total - 1 && onDone === undefined}
          onClick={() => {
            if (index === total - 1) {
              onDone?.();
            } else {
              goTo(index + 1);
            }
          }}
          className="btn-primary h-11 px-5 text-sm"
        >
          {index === total - 1 ? 'Done' : 'Next'}
        </button>
      </div>
    </div>
  );
}
