import { TEAM_LABELS, type ProjectedRoomState, type TeamId } from '@ichnos/protocol';

const DNF_PENALTY_MS = 300_000;
const TIE_EPSILON = 0.05;

export interface OverallStandingRow {
  readonly id: string;
  readonly teamId?: TeamId;
  readonly label: string;
  readonly avatar: string;
  readonly rank: number;
  readonly totalPoints: number;
  readonly wordsSolved: number;
  readonly roundsPlayed: number;
  readonly totalTimeMs: number;
  readonly avgSolveMs: number | null;
  readonly totalGuesses: number;
  readonly avgGuesses: number;
}

export function resolveSubjectLabel(room: ProjectedRoomState, id: string, teamId?: TeamId): string {
  const resolvedTeamId: TeamId | undefined =
    teamId ?? (id === 'team_a' || id === 'team_b' ? id : undefined);
  if (resolvedTeamId !== undefined) {
    const raw =
      room.series?.teams?.find((t) => t.teamId === resolvedTeamId)?.label ??
      room.teamLabels?.[resolvedTeamId] ??
      TEAM_LABELS[resolvedTeamId];
    if (raw === 'TEAM ■') return TEAM_LABELS.team_a;
    if (raw === 'TEAM □') return TEAM_LABELS.team_b;
    return raw;
  }
  return room.players.find((p) => p.playerId === id)?.name ?? id.slice(0, 6);
}

/**
 * Computes cumulative overall standings across all settled rounds so players see
 * their live match standing after every round (not only when the series finishes).
 */
export function computeOverallStandings(room: ProjectedRoomState): readonly OverallStandingRow[] {
  const series = room.series;
  if (series === undefined) return [];
  const settledRounds = series.rounds.filter((r) => r.settled !== undefined);
  if (settledRounds.length === 0) return [];

  const isTeamMode = series.teams !== undefined;
  const ids = isTeamMode
    ? (['team_a', 'team_b'] as const)
    : Array.from(new Set(settledRounds.flatMap((r) => Object.keys(r.players))));

  const rawRows = ids.map((id) => {
    let totalPoints = 0;
    let wordsSolved = 0;
    let solvedTimeSum = 0;
    let totalTimeMs = 0;
    let totalGuesses = 0;

    for (const r of settledRounds) {
      if (isTeamMode && r.teams !== undefined) {
        const teamId = id as TeamId;
        const tr = r.teams[teamId];
        totalPoints += tr.finalScore ?? tr.points;
        totalGuesses += tr.totalRows;
        if (tr.status === 'solved') {
          const solveMs = tr.solveMs ?? tr.board?.[tr.board.length - 1]?.solveMs ?? 0;
          wordsSolved += 1;
          solvedTimeSum += solveMs;
          totalTimeMs += solveMs;
        } else {
          totalTimeMs += DNF_PENALTY_MS;
        }
        continue;
      }

      const pr = r.players[id];
      if (pr === undefined) continue;
      totalPoints += pr.finalScore ?? pr.points;
      totalGuesses += pr.totalRows;
      if (pr.status === 'solved') {
        const solveMs = pr.solveMs ?? pr.ownRows?.[pr.ownRows.length - 1]?.solveMs ?? 0;
        wordsSolved += 1;
        solvedTimeSum += solveMs;
        totalTimeMs += solveMs;
      } else {
        totalTimeMs += DNF_PENALTY_MS;
      }
    }

    const roundsPlayed = settledRounds.length;
    const teamId = isTeamMode ? (id as TeamId) : undefined;
    const playerMeta = !isTeamMode ? room.players.find((p) => p.playerId === id) : undefined;

    return {
      id,
      ...(teamId !== undefined ? { teamId } : {}),
      label: resolveSubjectLabel(room, id, teamId),
      avatar: isTeamMode ? '' : (playerMeta?.avatar ?? '🐺'),
      totalPoints,
      wordsSolved,
      roundsPlayed,
      totalTimeMs,
      avgSolveMs: wordsSolved > 0 ? solvedTimeSum / wordsSolved : null,
      totalGuesses,
      avgGuesses: roundsPlayed > 0 ? totalGuesses / roundsPlayed : 0,
    };
  });

  rawRows.sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (a.totalTimeMs !== b.totalTimeMs) return a.totalTimeMs - b.totalTimeMs;
    if (a.totalGuesses !== b.totalGuesses) return a.totalGuesses - b.totalGuesses;
    return a.id.localeCompare(b.id);
  });

  const ranked: OverallStandingRow[] = [];
  let i = 0;
  while (i < rawRows.length) {
    const first = rawRows[i];
    if (first === undefined) break;
    let j = i + 1;
    while (j < rawRows.length) {
      const candidate = rawRows[j];
      if (candidate === undefined) break;
      const withinEps = Math.abs(first.totalPoints - candidate.totalPoints) <= TIE_EPSILON;
      if (
        withinEps &&
        candidate.totalTimeMs === first.totalTimeMs &&
        candidate.totalGuesses === first.totalGuesses
      ) {
        j++;
      } else {
        break;
      }
    }
    const rank = i + 1;
    for (let k = i; k < j; k++) {
      const row = rawRows[k];
      if (row !== undefined) {
        ranked.push({ ...row, rank });
      }
    }
    i = j;
  }

  return ranked;
}
