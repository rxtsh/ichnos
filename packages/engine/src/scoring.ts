import {
  DNF_POINTS,
  DNF_TIME_PENALTY_MS,
  PLACEMENT_POINTS,
  SIXTH_PLUS_POINTS,
  TIE_BUCKET_MS,
} from './constants.js';
import type { PlayerId, PlayerRound, RoundState, SeriesStanding, Standing } from './types.js';

export function pointsForPlacement(placement: number | undefined): number {
  if (placement === undefined || placement < 1) {
    return DNF_POINTS;
  }
  return PLACEMENT_POINTS[placement] ?? SIXTH_PLUS_POINTS;
}

interface SolverEntry {
  readonly playerId: PlayerId;
  readonly solveMs: number;
  readonly guessesUsed: number;
}

function getSolveMs(pr: PlayerRound): number | undefined {
  if (pr.status !== 'solved') return undefined;
  const lastRow = pr.rows[pr.rows.length - 1];
  return lastRow?.solveMs;
}

/**
 * Round scoring (§6.3):
 * - Sort solves by solveMs ASC.
 * - Partition into 100ms tie buckets anchored at the first member of each bucket.
 * - Inside a tie bucket, fewer guesses wins.
 * - Solvers share placement iff in the same bucket AND equal guessesUsed.
 * - Competition ranking: next group's placement = (players strictly ahead + 1).
 * - Everyone else (exhausted, racing, abandoned) is DNF with 0 points.
 */
export function computeRoundStandings(
  players: Readonly<Record<PlayerId, PlayerRound>>,
): readonly Standing[] {
  const solvers: SolverEntry[] = [];
  const dnfs: Standing[] = [];

  for (const [playerId, pr] of Object.entries(players)) {
    const solveMs = getSolveMs(pr);
    if (pr.status === 'solved' && solveMs !== undefined) {
      solvers.push({ playerId, solveMs, guessesUsed: pr.rows.length });
    } else {
      dnfs.push({
        playerId,
        status: 'dnf',
        points: DNF_POINTS,
        guessesUsed: pr.rows.length,
      });
    }
  }

  solvers.sort((a, b) => {
    if (a.solveMs !== b.solveMs) return a.solveMs - b.solveMs;
    if (a.guessesUsed !== b.guessesUsed) return a.guessesUsed - b.guessesUsed;
    return a.playerId.localeCompare(b.playerId);
  });

  // Partition into 100ms tie buckets anchored at first solver in each bucket.
  const buckets: SolverEntry[][] = [];
  for (const solver of solvers) {
    const currentBucket = buckets[buckets.length - 1];
    const anchor = currentBucket?.[0];
    if (
      currentBucket !== undefined &&
      anchor !== undefined &&
      solver.solveMs - anchor.solveMs <= TIE_BUCKET_MS
    ) {
      currentBucket.push(solver);
    } else {
      buckets.push([solver]);
    }
  }

  const rankedSolvers: Standing[] = [];
  let strictlyAhead = 0;

  for (const bucket of buckets) {
    // Fewer guesses wins inside a tie bucket.
    bucket.sort((a, b) => {
      if (a.guessesUsed !== b.guessesUsed) return a.guessesUsed - b.guessesUsed;
      if (a.solveMs !== b.solveMs) return a.solveMs - b.solveMs;
      return a.playerId.localeCompare(b.playerId);
    });

    let i = 0;
    while (i < bucket.length) {
      const first = bucket[i];
      if (first === undefined) break;

      let j = i + 1;
      while (j < bucket.length && bucket[j]?.guessesUsed === first.guessesUsed) {
        j++;
      }

      const placement = strictlyAhead + 1;
      const points = pointsForPlacement(placement);

      for (let k = i; k < j; k++) {
        const entry = bucket[k];
        if (entry === undefined) continue;
        rankedSolvers.push({
          playerId: entry.playerId,
          status: 'solved',
          placement,
          points,
          solveMs: entry.solveMs,
          guessesUsed: entry.guessesUsed,
        });
      }

      strictlyAhead += j - i;
      i = j;
    }
  }

  dnfs.sort((a, b) => a.playerId.localeCompare(b.playerId));
  return [...rankedSolvers, ...dnfs];
}

/**
 * Series ranking (§6.3):
 * totalPoints DESC -> cumulative solveMs ASC (DNF=300s) -> totalGuesses ASC -> shared victory.
 */
export function computeSeriesStandings(
  rounds: readonly RoundState[],
  playerIds: readonly PlayerId[],
): readonly SeriesStanding[] {
  const entries = playerIds.map((playerId) => {
    let totalPoints = 0;
    let totalSolveMs = 0;
    let totalGuesses = 0;

    for (const round of rounds) {
      const pr = round.players[playerId];
      if (pr === undefined) continue;
      totalPoints += pr.points;
      totalGuesses += pr.rows.length;

      const solveMs = getSolveMs(pr);
      if (pr.status === 'solved' && solveMs !== undefined) {
        totalSolveMs += solveMs;
      } else {
        totalSolveMs += DNF_TIME_PENALTY_MS;
      }
    }

    return { playerId, totalPoints, totalSolveMs, totalGuesses };
  });

  entries.sort((a, b) => {
    if (a.totalPoints !== b.totalPoints) return b.totalPoints - a.totalPoints;
    if (a.totalSolveMs !== b.totalSolveMs) return a.totalSolveMs - b.totalSolveMs;
    if (a.totalGuesses !== b.totalGuesses) return a.totalGuesses - b.totalGuesses;
    return a.playerId.localeCompare(b.playerId);
  });

  const standings: SeriesStanding[] = [];
  let i = 0;
  while (i < entries.length) {
    const first = entries[i];
    if (first === undefined) break;

    let j = i + 1;
    while (
      j < entries.length &&
      entries[j]?.totalPoints === first.totalPoints &&
      entries[j]?.totalSolveMs === first.totalSolveMs &&
      entries[j]?.totalGuesses === first.totalGuesses
    ) {
      j++;
    }

    const rank = i + 1;
    for (let k = i; k < j; k++) {
      const e = entries[k];
      if (e === undefined) continue;
      standings.push({
        playerId: e.playerId,
        rank,
        totalPoints: e.totalPoints,
        totalSolveMs: e.totalSolveMs,
        totalGuesses: e.totalGuesses,
      });
    }

    i = j;
  }

  return standings;
}
