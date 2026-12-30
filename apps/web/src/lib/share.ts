import type { GuessRow, ProjectedRoomState } from '@ichnos/protocol';
import { getPalette, tileEmoji, type PaletteId } from './colors.js';

export function buildShareText(state: ProjectedRoomState, paletteId: PaletteId): string {
  const series = state.series;
  if (series === undefined) return '';
  const me = state.you.playerId;
  const lines: string[] = [`ichnos · room ${state.code}`];

  for (const round of series.rounds) {
    const pr = round.players[me];
    const rows = pr?.ownRows ?? [];
    const statusLabel = pr?.status === 'solved' ? `${rows.length}/6` : 'DNF';
    const pts = pr?.points ?? 0;
    lines.push(`R${round.index + 1} ${statusLabel} (${pts} pts)`);
    for (const row of rows) {
      lines.push(row.pattern.map((t) => tileEmoji(t, paletteId)).join(''));
    }
  }

  return lines.join('\n');
}

export function downloadShareCardPng(state: ProjectedRoomState, paletteId: PaletteId): void {
  const series = state.series;
  if (series === undefined) return;
  const me = state.you.playerId;
  const palette = getPalette(paletteId);
  const rounds = series.rounds;
  const tile = 24;
  const gap = 4;
  const colWidth = 5 * (tile + gap) + 32;
  const width = Math.max(420, rounds.length * colWidth + 48);
  const height = 340;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx === null) return;

  ctx.fillStyle = '#050507';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#0e0e14';
  ctx.fillRect(16, 16, width - 32, height - 32);

  ctx.fillStyle = '#f4f4f5';
  ctx.font = 'bold 28px ui-monospace, monospace';
  ctx.fillText('ichnos', 36, 62);

  ctx.fillStyle = '#a1a1aa';
  ctx.font = '14px ui-sans-serif, system-ui, sans-serif';
  ctx.fillText(`Room ${state.code} · Follow the traces. Find the word.`, 155, 60);

  const myStanding = series.finalStandings?.find((s) => s.playerId === me);
  if (myStanding !== undefined) {
    ctx.fillStyle = palette.C.hex;
    ctx.font = 'bold 16px ui-monospace, monospace';
    ctx.fillText(
      `Rank #${myStanding.rank} · ${myStanding.totalPoints} pts · ${(myStanding.totalSolveMs / 1000).toFixed(2)}s`,
      36,
      96,
    );
  }

  rounds.forEach((round, rIdx) => {
    const x0 = 36 + rIdx * colWidth;
    const pr = round.players[me];
    const rows: readonly GuessRow[] = pr?.ownRows ?? [];
    ctx.fillStyle = '#d4d4d8';
    ctx.font = 'bold 13px ui-monospace, monospace';
    ctx.fillText(`R${round.index + 1}`, x0, 128);

    for (let row = 0; row < 6; row++) {
      const y = 140 + row * (tile + gap);
      for (let col = 0; col < 5; col++) {
        const x = x0 + col * (tile + gap);
        const t = rows[row]?.pattern[col];
        ctx.fillStyle = t === undefined ? '#27272a' : palette[t].hex;
        ctx.fillRect(x, y, tile, tile);
      }
    }
  });

  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = `ichnos-${state.code}.png`;
  a.click();
}
