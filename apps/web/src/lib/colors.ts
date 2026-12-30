export type PaletteId = 'trace' | 'cobalt' | 'synth';
export type ThemeMode = 'dark' | 'light';

export interface TileStyle {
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
}

export const PALETTES: Readonly<Record<PaletteId, TilePalette>> = {
  trace: {
    id: 'trace',
    name: 'Trace',
    description: 'Teal & amber (default)',
    C: { hex: '#0D9488', label: 'exact' },
    P: { hex: '#F59E0B', label: 'present' },
    A: { hex: '#3F3F46', label: 'absent' },
  },
  cobalt: {
    id: 'cobalt',
    name: 'Cobalt',
    description: 'Blue & orange',
    C: { hex: '#2563EB', label: 'exact' },
    P: { hex: '#EA580C', label: 'present' },
    A: { hex: '#3F3F46', label: 'absent' },
  },
  synth: {
    id: 'synth',
    name: 'Synth',
    description: 'Violet & rose',
    C: { hex: '#8B5CF6', label: 'exact' },
    P: { hex: '#F43F5E', label: 'present' },
    A: { hex: '#3F3F46', label: 'absent' },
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
