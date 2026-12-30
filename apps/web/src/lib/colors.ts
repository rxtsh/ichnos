import type { Tile } from '@ichnos/protocol';

export type PaletteId = 'trace' | 'cobalt' | 'synth';
export type ThemeMode = 'dark' | 'light';

export interface TileStyle {
  readonly bg: string;
  readonly border: string;
  readonly hex: string;
  readonly label: string;
}

export interface TilePalette {
  readonly id: PaletteId;
  readonly name: string;
  readonly description: string;
  readonly C: TileStyle;
  readonly P: TileStyle;
  readonly A: TileStyle;
  readonly emojis: { readonly C: string; readonly P: string; readonly A: string };
}

export const PALETTES: Readonly<Record<PaletteId, TilePalette>> = {
  trace: {
    id: 'trace',
    name: 'Teal / Amber',
    description: 'Default high-contrast pair',
    C: {
      bg: 'bg-[#0D9488]',
      border: 'border-[#0D9488]',
      hex: '#0D9488',
      label: 'exact',
    },
    P: {
      bg: 'bg-[#D97706]',
      border: 'border-[#D97706]',
      hex: '#D97706',
      label: 'present',
    },
    A: {
      bg: 'bg-[#34343B]',
      border: 'border-[#34343B]',
      hex: 'var(--tile-absent)',
      label: 'absent',
    },
    emojis: { C: '🟩', P: '🟨', A: '⬛' },
  },
  cobalt: {
    id: 'cobalt',
    name: 'Cobalt / Orange',
    description: 'Sharp blue and warm orange',
    C: {
      bg: 'bg-[#2563EB]',
      border: 'border-[#2563EB]',
      hex: '#2563EB',
      label: 'exact',
    },
    P: {
      bg: 'bg-[#EA580C]',
      border: 'border-[#EA580C]',
      hex: '#EA580C',
      label: 'present',
    },
    A: {
      bg: 'bg-[#34343B]',
      border: 'border-[#34343B]',
      hex: 'var(--tile-absent)',
      label: 'absent',
    },
    emojis: { C: '🟦', P: '🟧', A: '⬛' },
  },
  synth: {
    id: 'synth',
    name: 'Violet / Rose',
    description: 'Editorial plum and crimson',
    C: {
      bg: 'bg-[#7C3AED]',
      border: 'border-[#7C3AED]',
      hex: '#7C3AED',
      label: 'exact',
    },
    P: {
      bg: 'bg-[#E11D48]',
      border: 'border-[#E11D48]',
      hex: '#E11D48',
      label: 'present',
    },
    A: {
      bg: 'bg-[#34343B]',
      border: 'border-[#34343B]',
      hex: 'var(--tile-absent)',
      label: 'absent',
    },
    emojis: { C: '🟪', P: '🟥', A: '⬛' },
  },
};

export const PALETTE_LIST: readonly TilePalette[] = [
  PALETTES.trace,
  PALETTES.cobalt,
  PALETTES.synth,
];

export function isPaletteId(value: string | null): value is PaletteId {
  return value === 'trace' || value === 'cobalt' || value === 'synth';
}

export function getPalette(paletteId: PaletteId): TilePalette {
  return PALETTES[paletteId];
}

export function tileEmoji(tile: Tile, paletteId: PaletteId): string {
  return PALETTES[paletteId].emojis[tile];
}
