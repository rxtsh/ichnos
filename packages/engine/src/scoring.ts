import {
  DNF_POINTS,
  DNF_TIME_PENALTY_MS,
  HINT_PENALTY_POINTS,
  SCORING_CONFIG,
} from './constants.js';
import type {
  DifficultyTier,
  FailureReason,
  GameMode,
  PlayerId,
  PlayerInfo,
  PlayerRound,
  RoundScoringConfig,
  RoundState,
  ScoringModeKey,
  SeriesStanding,
  Standing,
  TeamId,
  TeamMemberContribution,
  TeamRound,
  WordDifficulty,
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
 * SCORING.MD v3 reference formula (pure, division-only for IEEE-754 replay determinism).
 * Unchanged from v2.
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

export function applyHintPenalty(
  breakdown: ScoreBreakdown,
  hintUsed: boolean,
): { readonly breakdown: ScoreBreakdown; readonly hintPenalty: number } {
  if (!hintUsed) {
    return { breakdown, hintPenalty: 0 };
  }
  const finalScore = Math.max(0, breakdown.finalScore - HINT_PENALTY_POINTS);
  return {
    breakdown: { ...breakdown, finalScore },
    hintPenalty: HINT_PENALTY_POINTS,
  };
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

export function tierForRound(
  roundCount: 1 | 3 | 5,
  roundIndex: number,
  difficulty: WordDifficulty = 'standard',
): DifficultyTier {
  if (difficulty !== 'standard') return difficulty;
  if (roundCount === 1) return 'medium';
  if (roundCount === 3) {
    return roundIndex === 0 ? 'easy' : 'medium';
  }
  if (roundIndex === 0) return 'easy';
  if (roundIndex <= 2) return 'medium';
  return 'hard';
}

export function scoringModeKey(mode: GameMode, playerCount: number): ScoringModeKey {
  if (mode === 'ffa') return 'ffa';
  if (playerCount === 2) return 'team_1v1';
  if (playerCount === 4) return 'team_2v2';
  return 'team_3v3';
}

export function referenceMsForTier(tier: DifficultyTier, modeKey: ScoringModeKey = 'ffa'): number {
  return modeKey === 'ffa'
    ? SCORING_CONFIG.referenceMsByTier[tier]
    : SCORING_CONFIG.teamReferenceMsByTier[tier];
}

export function buildRoundScoringConfig(
  roundCount: 1 | 3 | 5,
  roundIndex: number,
  mode: GameMode = 'ffa',
  playerCount = 2,
  hardMode = false,
  difficulty: WordDifficulty = 'standard',
): RoundScoringConfig {
  const tier = tierForRound(roundCount, roundIndex, difficulty);
  const modeKey = scoringModeKey(mode, playerCount);
  return {
    tier,
    modeKey,
    hardMode,
    referenceMs: referenceMsForTier(tier, modeKey),
    referenceSource: 'tier_default',
    guessWeight: SCORING_CONFIG.guessWeight,
    timeWeight: SCORING_CONFIG.timeWeight,
    tieEpsilon: SCORING_CONFIG.tieEpsilon,
    scoringVersion: SCORING_CONFIG.scoringVersion,
  };
}

interface SolverEntry {
  readonly subjectId: string;
  readonly teamId?: TeamId;
  readonly solvedBy?: PlayerId;
  readonly memberStats?: Readonly<Record<PlayerId, TeamMemberContribution>>;
  readonly solveMs: number;
  readonly guessesUsed: number;
  readonly rttCreditMs: number;
  readonly hintUsed?: boolean;
  readonly hintPenalty?: number;
  readonly breakdown: ScoreBreakdown;
}

function rankSolversAndDnfs(
  solvers: SolverEntry[],
  dnfs: Standing[],
  tieEpsilon: number,
): readonly Standing[] {
  solvers.sort((a, b) => {
    if (b.breakdown.finalScore !== a.breakdown.finalScore) {
      return b.breakdown.finalScore - a.breakdown.finalScore;
    }
    if (a.guessesUsed !== b.guessesUsed) return a.guessesUsed - b.guessesUsed;
    if (a.solveMs !== b.solveMs) return a.solveMs - b.solveMs;
    return a.subjectId.localeCompare(b.subjectId);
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
    group.sort((a, b) => {
      if (a.guessesUsed !== b.guessesUsed) return a.guessesUsed - b.guessesUsed;
      if (a.solveMs !== b.solveMs) return a.solveMs - b.solveMs;
      return a.subjectId.localeCompare(b.subjectId);
    });

    const placement = strictlyAhead + 1;
    for (const entry of group) {
      rankedSolvers.push({
        playerId: entry.subjectId,
        ...(entry.teamId !== undefined ? { teamId: entry.teamId } : {}),
        ...(entry.solvedBy !== undefined ? { solvedBy: entry.solvedBy } : {}),
        ...(entry.memberStats !== undefined ? { memberStats: entry.memberStats } : {}),
        status: 'solved',
        placement,
        points: entry.breakdown.finalScore,
        guessScore: entry.breakdown.guessScore,
        timeScore: entry.breakdown.timeScore,
        finalScore: entry.breakdown.finalScore,
        rttCreditMs: entry.rttCreditMs,
        ...(entry.hintUsed === true ? { hintUsed: true } : {}),
        ...(entry.hintPenalty !== undefined && entry.hintPenalty > 0
          ? { hintPenalty: entry.hintPenalty }
          : {}),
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

function getSolveMs(pr: PlayerRound): number | undefined {
  if (pr.status !== 'solved') return undefined;
  return pr.rows[pr.rows.length - 1]?.solveMs;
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
      const rawBreakdown =
        lastRow?.finalScore !== undefined &&
        lastRow.guessScore !== undefined &&
        lastRow.timeScore !== undefined
          ? {
              guessScore: lastRow.guessScore,
              timeScore: lastRow.timeScore,
              finalScore: lastRow.finalScore,
            }
          : applyHintPenalty(
              calculateScore(
                guessesUsed,
                Math.max(SCORING_CONFIG.minElapsedMs, solveMs),
                referenceMs,
                guessWeight,
                timeWeight,
              ),
              pr.hintUsed === true,
            ).breakdown;
      const hintPenalty = pr.hintUsed === true ? (pr.hintPenalty ?? HINT_PENALTY_POINTS) : 0;
      solvers.push({
        subjectId: playerId,
        solveMs,
        guessesUsed,
        rttCreditMs: lastRow?.rttCreditMs ?? pr.rttCreditMs ?? 0,
        ...(pr.hintUsed === true ? { hintUsed: true, hintPenalty } : {}),
        breakdown: rawBreakdown,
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
        ...(pr.hintUsed === true ? { hintUsed: true } : {}),
        guessesUsed: pr.rows.length,
      });
    }
  }

  return rankSolversAndDnfs(solvers, dnfs, tieEpsilon);
}

function buildMemberStats(team: TeamRound): Record<PlayerId, TeamMemberContribution> {
  const stats: Record<PlayerId, TeamMemberContribution> = {};
  for (const [pid, quota] of Object.entries(team.quotas)) {
    stats[pid] = {
      guessesContributed: quota.used,
      turnsSkipped: quota.skipped,
    };
  }
  return stats;
}

export function computeTeamRoundStandings(
  teams: Readonly<Record<TeamId, TeamRound>>,
  scoring?: RoundScoringConfig,
): readonly Standing[] {
  const referenceMs = scoring?.referenceMs ?? SCORING_CONFIG.teamReferenceMsByTier.medium;
  const guessWeight = scoring?.guessWeight ?? SCORING_CONFIG.guessWeight;
  const timeWeight = scoring?.timeWeight ?? SCORING_CONFIG.timeWeight;
  const tieEpsilon = scoring?.tieEpsilon ?? SCORING_CONFIG.tieEpsilon;

  const solvers: SolverEntry[] = [];
  const dnfs: Standing[] = [];

  for (const [teamId, team] of Object.entries(teams) as [TeamId, TeamRound][]) {
    const lastRow = team.board[team.board.length - 1];
    const solveMs = team.status === 'solved' ? lastRow?.solveMs : undefined;
    const memberStats = buildMemberStats(team);

    if (team.status === 'solved' && solveMs !== undefined) {
      const guessesUsed = team.board.length;
      const breakdown =
        lastRow?.finalScore !== undefined &&
        lastRow.guessScore !== undefined &&
        lastRow.timeScore !== undefined
          ? {
              guessScore: lastRow.guessScore,
              timeScore: lastRow.timeScore,
              finalScore: lastRow.finalScore,
            }
          : applyHintPenalty(
              calculateScore(
                guessesUsed,
                Math.max(SCORING_CONFIG.minElapsedMs, solveMs),
                referenceMs,
                guessWeight,
                timeWeight,
              ),
              team.hintUsed === true,
            ).breakdown;
      const hintPenalty = team.hintUsed === true ? (team.hintPenalty ?? HINT_PENALTY_POINTS) : 0;
      solvers.push({
        subjectId: teamId,
        teamId,
        ...(team.solvedBy !== undefined ? { solvedBy: team.solvedBy } : {}),
        memberStats,
        solveMs,
        guessesUsed,
        rttCreditMs: lastRow?.rttCreditMs ?? team.rttCreditMs ?? 0,
        ...(team.hintUsed === true ? { hintUsed: true, hintPenalty } : {}),
        breakdown,
      });
    } else {
      const failureReason: FailureReason =
        team.status === 'exhausted' ? 'exhausted' : team.status === 'dnf' ? 'abandoned' : 'cutoff';
      dnfs.push({
        playerId: teamId,
        teamId,
        memberStats,
        status: 'dnf',
        failureReason,
        points: DNF_POINTS,
        guessScore: DNF_SCORE.guessScore,
        timeScore: DNF_SCORE.timeScore,
        finalScore: DNF_SCORE.finalScore,
        ...(team.hintUsed === true ? { hintUsed: true } : {}),
        guessesUsed: team.board.length,
      });
    }
  }

  return rankSolversAndDnfs(solvers, dnfs, tieEpsilon);
}

function finalizeSeriesRanking(
  entries: {
    subjectId: string;
    teamId?: TeamId;
    totalPoints: number;
    totalSolveMs: number;
    totalGuesses: number;
  }[],
  tieEpsilon: number,
): readonly SeriesStanding[] {
  entries.sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (a.totalSolveMs !== b.totalSolveMs) return a.totalSolveMs - b.totalSolveMs;
    if (a.totalGuesses !== b.totalGuesses) return a.totalGuesses - b.totalGuesses;
    return a.subjectId.localeCompare(b.subjectId);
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
        break;
      }
    }

    const rank = i + 1;
    for (let k = i; k < j; k++) {
      const e = entries[k];
      if (e === undefined) continue;
      standings.push({
        playerId: e.subjectId,
        ...(e.teamId !== undefined ? { teamId: e.teamId } : {}),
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

    return { subjectId: playerId, totalPoints, totalSolveMs, totalGuesses };
  });

  return finalizeSeriesRanking(entries, tieEpsilon);
}

export function computeTeamSeriesStandings(
  rounds: readonly RoundState[],
  teamIds: readonly TeamId[],
  tieEpsilon: number = SCORING_CONFIG.tieEpsilon,
): readonly SeriesStanding[] {
  const entries = teamIds.map((teamId) => {
    let totalPoints = 0;
    let totalSolveMs = 0;
    let totalGuesses = 0;

    for (const round of rounds) {
      const team = round.teams?.[teamId];
      if (team === undefined) continue;
      totalPoints += team.finalScore ?? team.points;
      totalGuesses += team.board.length;

      const solveMs =
        team.status === 'solved' ? team.board[team.board.length - 1]?.solveMs : undefined;
      if (team.status === 'solved' && solveMs !== undefined) {
        totalSolveMs += solveMs;
      } else {
        totalSolveMs += DNF_TIME_PENALTY_MS;
      }
    }

    return { subjectId: teamId, teamId, totalPoints, totalSolveMs, totalGuesses };
  });

  return finalizeSeriesRanking(entries, tieEpsilon);
}
