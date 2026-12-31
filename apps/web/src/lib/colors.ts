export type PaletteId = 'trace' | 'cobalt' | 'synth' | 'forest' | 'crimson' | 'mono';
export type ThemeMode = 'dark' | 'light';

export interface TileStyle {
  readonly hex: string;
  readonly fgHex: string;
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
    C: { hex: '#0D9488', fgHex: '#FFFFFF', label: 'exact' },
    P: { hex: '#F59E0B', fgHex: '#FFFFFF', label: 'present' },
    A: { hex: '#3F3F46', fgHex: '#FFFFFF', label: 'absent' },
  },
  cobalt: {
    id: 'cobalt',
    name: 'Cobalt',
    description: 'Blue & orange',
    C: { hex: '#2563EB', fgHex: '#FFFFFF', label: 'exact' },
    P: { hex: '#EA580C', fgHex: '#FFFFFF', label: 'present' },
    A: { hex: '#3F3F46', fgHex: '#FFFFFF', label: 'absent' },
  },
  synth: {
    id: 'synth',
    name: 'Synth',
    description: 'Violet & rose',
    C: { hex: '#8B5CF6', fgHex: '#FFFFFF', label: 'exact' },
    P: { hex: '#F43F5E', fgHex: '#FFFFFF', label: 'present' },
    A: { hex: '#3F3F46', fgHex: '#FFFFFF', label: 'absent' },
  },
  forest: {
    id: 'forest',
    name: 'Forest',
    description: 'Emerald & gold',
    C: { hex: '#16A34A', fgHex: '#FFFFFF', label: 'exact' },
    P: { hex: '#CA8A04', fgHex: '#FFFFFF', label: 'present' },
    A: { hex: '#3F3F46', fgHex: '#FFFFFF', label: 'absent' },
  },
  crimson: {
    id: 'crimson',
    name: 'Crimson',
    description: 'Rose-red & sky',
    C: { hex: '#E11D48', fgHex: '#FFFFFF', label: 'exact' },
    P: { hex: '#0EA5E9', fgHex: '#FFFFFF', label: 'present' },
    A: { hex: '#3F3F46', fgHex: '#FFFFFF', label: 'absent' },
  },
  mono: {
    id: 'mono',
    name: 'Mono',
    description: 'Black, white & gray',
    C: { hex: '#F4F4F5', fgHex: '#09090B', label: 'exact' },
    P: { hex: '#71717A', fgHex: '#FAFAFA', label: 'present' },
    A: { hex: '#27272A', fgHex: '#A1A1AA', label: 'absent' },
  },
};

export const PALETTE_LIST: readonly TilePalette[] = [
  PALETTES.trace,
  PALETTES.cobalt,
  PALETTES.synth,
  PALETTES.forest,
  PALETTES.crimson,
  PALETTES.mono,
];

export function isPaletteId(value: string | null): value is PaletteId {
  return (
    value === 'trace' ||
    value === 'cobalt' ||
    value === 'synth' ||
    value === 'forest' ||
    value === 'crimson' ||
    value === 'mono'
  );
}

export function getPalette(paletteId: PaletteId): TilePalette {
  return PALETTES[paletteId];
}

export function tileCssVars(tile: 'C' | 'P' | 'A'): {
  readonly bg: string;
  readonly fg: string;
} {
  if (tile === 'C') return { bg: 'var(--tile-c)', fg: 'var(--tile-c-fg)' };
  if (tile === 'P') return { bg: 'var(--tile-p)', fg: 'var(--tile-p-fg)' };
  return { bg: 'var(--tile-a)', fg: 'var(--tile-a-fg)' };
}
