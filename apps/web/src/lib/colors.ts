import type { Tile } from '@ichnos/protocol';

export interface TilePalette {
  readonly C: {
    readonly bg: string;
    readonly border: string;
    readonly hex: string;
    readonly symbol: string;
    readonly label: string;
  };
  readonly P: {
    readonly bg: string;
    readonly border: string;
    readonly hex: string;
    readonly symbol: string;
    readonly label: string;
  };
  readonly A: {
    readonly bg: string;
    readonly border: string;
    readonly hex: string;
    readonly symbol: string;
    readonly label: string;
  };
}

export const DEFAULT_PALETTE: TilePalette = {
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
};

export const COLORBLIND_PALETTE: TilePalette = {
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
};

export function getPalette(colorblind: boolean): TilePalette {
  return colorblind ? COLORBLIND_PALETTE : DEFAULT_PALETTE;
}

export function tileEmoji(tile: Tile, colorblind: boolean): string {
  if (colorblind) {
    return tile === 'C' ? '🟦' : tile === 'P' ? '🟧' : '⬛';
  }
  return tile === 'C' ? '🟩' : tile === 'P' ? '🟨' : '⬛';
}
