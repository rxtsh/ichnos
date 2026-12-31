import type { PlayerId, RoundState, TeamId, TimerKind, TimerOp } from './types.js';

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

export function turnTimeoutKey(roundIndex: number, teamId: TeamId): string {
  return `round:${roundIndex}:turn_timeout:${teamId}`;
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

  if (round.teams !== undefined) {
    for (const teamId of Object.keys(round.teams) as TeamId[]) {
      ops.push(cancelTimer(turnTimeoutKey(round.index, teamId)));
    }
  }

  return ops;
}
