import {
  DNF_POINTS,
  DNF_TIME_PENALTY_MS,
  PLACEMENT_POINTS,
  SCORING_CONFIG,
  SIXTH_PLUS_POINTS,
} from './constants.js';
import type {
  DifficultyTier,
  FailureReason,
  PlayerId,
  PlayerInfo,
  PlayerRound,
  RoundScoringConfig,
  RoundState,
  SeriesStanding,
  Standing,
} from './types.js';

export interface ScoreBreakdown {
  readonly guessScore: number;
  readonly timeScore: number;
  readonly finalScore: number;
}

export const DNF_SCORE: ScoreBreakdown = {
  guessScore: 0,
  timeScore: 0,
  finalScore: 0,
};

export function rttCreditMs(minRttMs: number | undefined): number {
  if (minRttMs === undefined || !Number.isFinite(minRttMs) || minRttMs <= 0) {
    return 0;
  }
  return Math.min(minRttMs / 2, SCORING_CONFIG.rttCreditCapMs);
}

export function elapsedMs(receivedAt: number, roundStartedAt: number, creditMs: number): number {
  return Math.max(SCORING_CONFIG.minElapsedMs, receivedAt - creditMs - roundStartedAt);
}

/**
 * SCORING.MD v2 reference formula (pure, division-only for IEEE-754 replay determinism).
 */
export function calculateScore(
  guessesUsed: number,
  elapsed: number,
  referenceMs: number,
  guessWeight: number = SCORING_CONFIG.guessWeight,
  timeWeight: number = SCORING_CONFIG.timeWeight,
): ScoreBreakdown {
  if (
    !Number.isInteger(guessesUsed) ||
    guessesUsed < 1 ||
    guessesUsed > SCORING_CONFIG.maxGuesses
  ) {
    throw new RangeError('guessesUsed must be an integer in 1..6');
  }
  if (!Number.isFinite(elapsed) || elapsed < SCORING_CONFIG.minElapsedMs) {
    throw new RangeError('elapsed must be a finite number >= 1');
  }
  if (!Number.isFinite(referenceMs) || referenceMs <= 0) {
    throw new RangeError('referenceMs must be finite and positive');
  }
  if (guessWeight + timeWeight !== 1) {
    throw new RangeError('weights must sum to 1');
  }

  const guessScore = (100 * (7 - guessesUsed)) / 6;
  const timeScore = 100 / (1 + elapsed / referenceMs);
  const finalScore = guessScore * guessWeight + timeScore * timeWeight;
  return { guessScore, timeScore, finalScore };
}

export function sharesPlacement(
  a: number,
  b: number,
  eps: number = SCORING_CONFIG.tieEpsilon,
): boolean {
  return Math.abs(a - b) <= eps;
}

export function formatScore(score: number): string {
  return score.toFixed(2);
}

export function tierForRound(roundCount: 1 | 3 | 5, roundIndex: number): DifficultyTier {
  if (roundCount === 1) return 'medium';
  if (roundCount === 3) {
    return roundIndex === 0 ? 'easy' : 'medium';
  }
  if (roundIndex === 0) return 'easy';
  if (roundIndex <= 2) return 'medium';
  return 'hard';
}

export function referenceMsForTier(tier: DifficultyTier): number {
  return SCORING_CONFIG.referenceMsByTier[tier];
}

export function buildRoundScoringConfig(
  roundCount: 1 | 3 | 5,
  roundIndex: number,
): RoundScoringConfig {
  const tier = tierForRound(roundCount, roundIndex);
  return {
    tier,
    referenceMs: referenceMsForTier(tier),
    referenceSource: 'tier_default',
    guessWeight: SCORING_CONFIG.guessWeight,
    timeWeight: SCORING_CONFIG.timeWeight,
    tieEpsilon: SCORING_CONFIG.tieEpsilon,
    scoringVersion: SCORING_CONFIG.scoringVersion,
  };
}

/**
 * Legacy helper retained for exports/compatibility.
 */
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
  readonly rttCreditMs: number;
  readonly breakdown: ScoreBreakdown;
}

function getSolveMs(pr: PlayerRound): number | undefined {
  if (pr.status !== 'solved') return undefined;
  const lastRow = pr.rows[pr.rows.length - 1];
  return lastRow?.solveMs;
}

function getFailureReason(
  pr: PlayerRound,
  roomPlayers?: Readonly<Record<PlayerId, PlayerInfo>>,
  playerId?: PlayerId,
): FailureReason {
  if (pr.status === 'exhausted') return 'exhausted';
  if (playerId !== undefined && roomPlayers?.[playerId]?.presence === 'abandoned') {
    return 'abandoned';
  }
  if (pr.status === 'dnf') return 'abandoned';
  return 'cutoff';
}

/**
 * Round scoring (SCORING.MD v2 §7):
 * - Every solve scores 0–100 (guessWeight * guessScore + timeWeight * timeScore)
 *   against the round's frozen referenceMs.
 * - Sort solves by unrounded finalScore DESC (presentation tie order: guesses ASC, elapsed ASC).
 * - Group into shared placements iff finalScore >= groupAnchorScore - tieEpsilon (0.05).
 * - Competition ranking (1, 1, 3).
 * - All DNF players (exhausted / cutoff / abandoned) score 0 and share the bottom (no placement).
 */
export function computeRoundStandings(
  players: Readonly<Record<PlayerId, PlayerRound>>,
  scoring?: RoundScoringConfig,
  roomPlayers?: Readonly<Record<PlayerId, PlayerInfo>>,
): readonly Standing[] {
  const referenceMs = scoring?.referenceMs ?? SCORING_CONFIG.referenceMsByTier.medium;
  const guessWeight = scoring?.guessWeight ?? SCORING_CONFIG.guessWeight;
  const timeWeight = scoring?.timeWeight ?? SCORING_CONFIG.timeWeight;
  const tieEpsilon = scoring?.tieEpsilon ?? SCORING_CONFIG.tieEpsilon;

  const solvers: SolverEntry[] = [];
  const dnfs: Standing[] = [];

  for (const [playerId, pr] of Object.entries(players)) {
    const solveMs = getSolveMs(pr);
    if (pr.status === 'solved' && solveMs !== undefined) {
      const guessesUsed = pr.rows.length;
      const lastRow = pr.rows[pr.rows.length - 1];
      const breakdown =
        lastRow?.finalScore !== undefined &&
        lastRow.guessScore !== undefined &&
        lastRow.timeScore !== undefined
          ? {
              guessScore: lastRow.guessScore,
              timeScore: lastRow.timeScore,
              finalScore: lastRow.finalScore,
            }
          : calculateScore(
              guessesUsed,
              Math.max(SCORING_CONFIG.minElapsedMs, solveMs),
              referenceMs,
              guessWeight,
              timeWeight,
            );
      solvers.push({
        playerId,
        solveMs,
        guessesUsed,
        rttCreditMs: lastRow?.rttCreditMs ?? pr.rttCreditMs ?? 0,
        breakdown,
      });
    } else {
      dnfs.push({
        playerId,
        status: 'dnf',
        failureReason: getFailureReason(pr, roomPlayers, playerId),
        points: DNF_POINTS,
        guessScore: DNF_SCORE.guessScore,
        timeScore: DNF_SCORE.timeScore,
        finalScore: DNF_SCORE.finalScore,
        guessesUsed: pr.rows.length,
      });
    }
  }

  solvers.sort((a, b) => {
    if (b.breakdown.finalScore !== a.breakdown.finalScore) {
      return b.breakdown.finalScore - a.breakdown.finalScore;
    }
    if (a.guessesUsed !== b.guessesUsed) return a.guessesUsed - b.guessesUsed;
    if (a.solveMs !== b.solveMs) return a.solveMs - b.solveMs;
    return a.playerId.localeCompare(b.playerId);
  });

  const rankedSolvers: Standing[] = [];
  let strictlyAhead = 0;
  let i = 0;

  while (i < solvers.length) {
    const anchor = solvers[i];
    if (anchor === undefined) break;

    let j = i + 1;
    while (j < solvers.length) {
      const candidate = solvers[j];
      if (candidate === undefined) break;
      if (candidate.breakdown.finalScore >= anchor.breakdown.finalScore - tieEpsilon) {
        j++;
      } else {
        break;
      }
    }

    const group = solvers.slice(i, j);
    // Presentation order within a tie group: guesses ASC, elapsed ASC.
    group.sort((a, b) => {
      if (a.guessesUsed !== b.guessesUsed) return a.guessesUsed - b.guessesUsed;
      if (a.solveMs !== b.solveMs) return a.solveMs - b.solveMs;
      return a.playerId.localeCompare(b.playerId);
    });

    const placement = strictlyAhead + 1;
    for (const entry of group) {
      rankedSolvers.push({
        playerId: entry.playerId,
        status: 'solved',
        placement,
        points: entry.breakdown.finalScore,
        guessScore: entry.breakdown.guessScore,
        timeScore: entry.breakdown.timeScore,
        finalScore: entry.breakdown.finalScore,
        rttCreditMs: entry.rttCreditMs,
        solveMs: entry.solveMs,
        guessesUsed: entry.guessesUsed,
      });
    }

    strictlyAhead += group.length;
    i = j;
  }

  dnfs.sort((a, b) => a.playerId.localeCompare(b.playerId));
  return [...rankedSolvers, ...dnfs];
}

/**
 * Series ranking (SCORING.MD v2 §8):
 * seriesScore DESC (epsilon 0.05) -> total elapsed ASC (DNF = 300,000ms) ->
 * total accepted guesses ASC -> shared victory.
 */
export function computeSeriesStandings(
  rounds: readonly RoundState[],
  playerIds: readonly PlayerId[],
  tieEpsilon: number = SCORING_CONFIG.tieEpsilon,
): readonly SeriesStanding[] {
  const entries = playerIds.map((playerId) => {
    let totalPoints = 0;
    let totalSolveMs = 0;
    let totalGuesses = 0;

    for (const round of rounds) {
      const pr = round.players[playerId];
      if (pr === undefined) continue;
      totalPoints += pr.finalScore ?? pr.points;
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
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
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
    while (j < entries.length) {
      const candidate = entries[j];
      if (candidate === undefined) break;
      const withinEpsilon = Math.abs(first.totalPoints - candidate.totalPoints) <= tieEpsilon;
      if (!withinEpsilon) break;
      if (
        candidate.totalSolveMs === first.totalSolveMs &&
        candidate.totalGuesses === first.totalGuesses
      ) {
        j++;
      } else {
        // Different elapsed or guesses breaks the epsilon tie per §8.
        break;
      }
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
