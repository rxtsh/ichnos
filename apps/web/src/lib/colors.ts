import type { Tile } from '@ichnos/protocol';

export type PaletteId = 'trace' | 'cobalt' | 'synth';
export type ThemeMode = 'dark' | 'light';

export interface TileStyle {
  readonly bg: string;
  readonly border: string;
  readonly hex: string;
  readonly symbol: string;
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
    name: 'Trace',
    description: 'Teal & amber (default)',
    C: {
      bg: 'bg-[#0D9488]',
      border: 'border-[#0D9488]',
      hex: '#0D9488',
      symbol: '●',
      label: 'exact',
    },
    P: {
      bg: 'bg-[#F59E0B]',
      border: 'border-[#F59E0B]',
      hex: '#F59E0B',
      symbol: '▲',
      label: 'present',
    },
    A: {
      bg: 'bg-[#3F3F46]',
      border: 'border-[#3F3F46]',
      hex: '#3F3F46',
      symbol: '■',
      label: 'absent',
    },
    emojis: { C: '🟩', P: '🟨', A: '⬛' },
  },
  cobalt: {
    id: 'cobalt',
    name: 'Cobalt',
    description: 'Blue & orange (colorblind)',
    C: {
      bg: 'bg-[#2563EB]',
      border: 'border-[#2563EB]',
      hex: '#2563EB',
      symbol: '●',
      label: 'exact',
    },
    P: {
      bg: 'bg-[#EA580C]',
      border: 'border-[#EA580C]',
      hex: '#EA580C',
      symbol: '▲',
      label: 'present',
    },
    A: {
      bg: 'bg-[#3F3F46]',
      border: 'border-[#3F3F46]',
      hex: '#3F3F46',
      symbol: '■',
      label: 'absent',
    },
    emojis: { C: '🟦', P: '🟧', A: '⬛' },
  },
  synth: {
    id: 'synth',
    name: 'Synth',
    description: 'Violet & rose',
    C: {
      bg: 'bg-[#8B5CF6]',
      border: 'border-[#8B5CF6]',
      hex: '#8B5CF6',
      symbol: '●',
      label: 'exact',
    },
    P: {
      bg: 'bg-[#F43F5E]',
      border: 'border-[#F43F5E]',
      hex: '#F43F5E',
      symbol: '▲',
      label: 'present',
    },
    A: {
      bg: 'bg-[#3F3F46]',
      border: 'border-[#3F3F46]',
      hex: '#3F3F46',
      symbol: '■',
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
