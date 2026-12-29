import type { GuessRow, Tile } from '@ichnos/protocol';
import { getPalette } from '../lib/colors.js';

const ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['ENTER', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'BACK'],
] as const;

const RANK: Readonly<Record<Tile, number>> = { A: 1, P: 2, C: 3 };

interface KeyboardProps {
  readonly rows: readonly GuessRow[];
  readonly colorblind: boolean;
  readonly disabled: boolean;
  readonly onChar: (ch: string) => void;
  readonly onBackspace: () => void;
  readonly onEnter: () => void;
}

export function Keyboard({
  rows,
  colorblind,
  disabled,
  onChar,
  onBackspace,
  onEnter,
}: KeyboardProps) {
  const palette = getPalette(colorblind);
  const keyStates = new Map<string, Tile>();

  for (const row of rows) {
    for (let i = 0; i < 5; i++) {
      const ch = row.word[i];
      const tile = row.pattern[i];
      if (ch === undefined || tile === undefined) continue;
      const prev = keyStates.get(ch);
      if (prev === undefined || RANK[tile] > RANK[prev]) {
        keyStates.set(ch, tile);
      }
    }
  }

  return (
    <div
      className="mx-auto flex w-full max-w-[480px] flex-col gap-1.5"
      aria-label="On-screen keyboard"
    >
      {ROWS.map((keys, rIdx) => (
        <div key={rIdx} className="flex justify-center gap-1">
          {keys.map((key) => {
            const isAction = key === 'ENTER' || key === 'BACK';
            const state = isAction ? undefined : keyStates.get(key);
            const cls =
              state !== undefined
                ? `${palette[state].bg} text-white`
                : 'bg-zinc-800 text-zinc-100 hover:bg-zinc-700';

            return (
              <button
                key={key}
                type="button"
                disabled={disabled}
                onClick={() => {
                  if (key === 'ENTER') onEnter();
                  else if (key === 'BACK') onBackspace();
                  else onChar(key);
                }}
                aria-label={key === 'BACK' ? 'Backspace' : key === 'ENTER' ? 'Submit guess' : key}
                className={`flex h-12 items-center justify-center rounded-md font-mono text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-400 disabled:opacity-40 sm:text-sm ${
                  isAction ? 'min-w-[54px] px-2' : 'flex-1 min-w-0'
                } ${cls}`}
              >
                {key === 'BACK' ? '⌫' : key}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
