import type { GuessRow, Tile } from '@ichnos/protocol';
import { getPalette, type PaletteId } from '../lib/colors.js';
import { IconDelete } from './ui/Icons.js';

const ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['ENTER', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'BACK'],
] as const;

const RANK: Readonly<Record<Tile, number>> = { A: 1, P: 2, C: 3 };

interface KeyboardProps {
  readonly rows: readonly GuessRow[];
  readonly paletteId: PaletteId;
  readonly disabled: boolean;
  readonly onChar: (ch: string) => void;
  readonly onBackspace: () => void;
  readonly onEnter: () => void;
}

export function Keyboard({
  rows,
  paletteId,
  disabled,
  onChar,
  onBackspace,
  onEnter,
}: KeyboardProps) {
  const palette = getPalette(paletteId);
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
      className="mx-auto flex w-full max-w-[496px] flex-col gap-[6px]"
      aria-label="On-screen keyboard"
    >
      {ROWS.map((keys, rIdx) => (
        <div key={rIdx} className="flex justify-center gap-[5px]">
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
                    ? {
                        backgroundColor: palette[state].hex,
                        borderColor: palette[state].hex,
                        color: '#ffffff',
                      }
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
                className={`ui-focus font-display flex h-[50px] items-center justify-center rounded-[4px] border text-xs font-bold tracking-wide transition active:translate-y-[1px] disabled:opacity-40 sm:text-[13px] ${
                  state === 'A' ? '' : 'hover:brightness-95 dark:hover:brightness-110'
                } ${isAction ? 'min-w-[56px] px-2.5 text-[11px]' : 'min-w-0 flex-1'}`}
              >
                {key === 'BACK' ? <IconDelete size={17} /> : key}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
