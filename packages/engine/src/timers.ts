import type { PlayerId, RoundState, TimerKind, TimerOp } from './types.js';

export function readyEndKey(roundIndex: number): string {
  return `round:${roundIndex}:ready_end`;
}

export function hardCapKey(roundIndex: number): string {
  return `round:${roundIndex}:hard_cap`;
}

export function suddenDeathKey(roundIndex: number): string {
  return `round:${roundIndex}:sudden_death_end`;
}

export function settledEndKey(roundIndex: number): string {
  return `round:${roundIndex}:settled_end`;
}

export function revealKey(roundIndex: number, playerId: PlayerId, row: number): string {
  return `round:${roundIndex}:reveal:${playerId}:${row}`;
}

export function graceKey(playerId: PlayerId): string {
  return `player:${playerId}:grace_expired`;
}

export function scheduleTimer(
  key: string,
  kind: TimerKind,
  at: number,
  payload: Readonly<Record<string, string | number>>,
): TimerOp {
  return { op: 'schedule', key, kind, at, payload };
}

export function cancelTimer(key: string): TimerOp {
  return { op: 'cancel', key };
}

export function cancelAllRoundTimers(round: RoundState): TimerOp[] {
  const ops: TimerOp[] = [cancelTimer(hardCapKey(round.index))];

  if (round.suddenDeathEndsAt !== undefined) {
    ops.push(cancelTimer(suddenDeathKey(round.index)));
  }

  for (const [playerId, pr] of Object.entries(round.players)) {
    for (let row = pr.revealedRows; row < pr.rows.length; row++) {
      ops.push(cancelTimer(revealKey(round.index, playerId, row)));
    }
  }

  return ops;
}
