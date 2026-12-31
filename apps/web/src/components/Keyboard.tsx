import type { GuessRow, Tile } from '@ichnos/protocol';
import { tileCssVars } from '../lib/colors.js';

const ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['BACK', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'ENTER'],
] as const;

const RANK: Readonly<Record<Tile, number>> = { A: 1, P: 2, C: 3 };

interface KeyboardProps {
  readonly rows: readonly GuessRow[];
  readonly disabled: boolean;
  readonly lockedLabel?: string;
  readonly onChar: (ch: string) => void;
  readonly onBackspace: () => void;
  readonly onEnter: () => void;
}

export function Keyboard({
  rows,
  disabled,
  lockedLabel,
  onChar,
  onBackspace,
  onEnter,
}: KeyboardProps) {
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

  const isTurnLocked = lockedLabel !== undefined;

  return (
    <div className="relative mx-auto w-full max-w-[490px]">
      <div
        className={`flex w-full flex-col gap-1.5 transition-opacity ${
          isTurnLocked ? 'pointer-events-none opacity-40' : ''
        }`}
        aria-label="On-screen keyboard"
      >
        {ROWS.map((keys, rIdx) => (
          <div key={rIdx} className="flex justify-center gap-1">
            {keys.map((key) => {
              const isAction = key === 'ENTER' || key === 'BACK';
              const state = isAction ? undefined : keyStates.get(key);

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
                  style={
                    state === 'C' || state === 'P'
                      ? (() => {
                          const ts = tileCssVars(state);
                          return {
                            backgroundColor: ts.bg,
                            borderColor: ts.bg,
                            color: ts.fg,
                          };
                        })()
                      : state === 'A'
                        ? {
                            backgroundColor: 'var(--bg-key-absent)',
                            borderColor: 'var(--border-key-absent)',
                            color: 'var(--text-key-absent)',
                          }
                        : {
                            backgroundColor: 'var(--bg-key-unused)',
                            borderColor: 'var(--border-key-unused)',
                            color: 'var(--text-primary)',
                          }
                  }
                  className={`kb-key touch-key flex h-11 items-center justify-center rounded-[4px] border font-mono leading-none font-bold focus-visible:outline-2 focus-visible:outline-offset-1 disabled:opacity-40 sm:h-12 ${
                    key === 'ENTER'
                      ? 'min-w-[52px] px-1.5 text-[11px] tracking-tight sm:min-w-[66px] sm:px-2.5 sm:text-xs'
                      : key === 'BACK'
                        ? 'min-w-[44px] px-1 text-[18px] sm:min-w-[56px] sm:px-2.5 sm:text-xl'
                        : 'min-w-0 flex-1 text-[17px] sm:text-lg'
                  }`}
                >
                  {key === 'BACK' ? '⌫' : key}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {isTurnLocked && (
        <div
          role="status"
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
        >
          <span
            className="rounded-[4px] border px-3.5 py-1.5 font-mono text-xs font-semibold"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-secondary)',
            }}
          >
            {lockedLabel}
          </span>
        </div>
      )}
    </div>
  );
}
