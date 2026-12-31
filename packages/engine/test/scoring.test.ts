import { describe, expect, it } from 'vitest';
import {
  DNF_SCORE,
  DNF_TIME_PENALTY_MS,
  SCORING_CONFIG,
  calculateScore,
  computeRoundStandings,
  computeSeriesStandings,
  elapsedMs,
  formatScore,
  rttCreditMs,
  sharesPlacement,
  tierForRound,
  type PlayerRound,
  type RoundScoringConfig,
  type RoundState,
} from '../src/index.js';

const MEDIUM_SCORING: RoundScoringConfig = {
  tier: 'medium',
  modeKey: 'ffa',
  hardMode: false,
  referenceMs: 90_000,
  referenceSource: 'tier_default',
  guessWeight: 0.5,
  timeWeight: 0.5,
  tieEpsilon: 0.05,
  scoringVersion: 3,
};

function solvedPlayer(solveMs: number, guessesUsed: number, referenceMs = 90_000): PlayerRound {
  const breakdown = calculateScore(guessesUsed, solveMs, referenceMs);
  const rows = Array.from({ length: guessesUsed }, (_, i) => ({
    word: i === guessesUsed - 1 ? 'CRANE' : `AAAA${String.fromCharCode(65 + i)}`,
    pattern:
      i === guessesUsed - 1
        ? (['C', 'C', 'C', 'C', 'C'] as const)
        : (['A', 'A', 'A', 'A', 'A'] as const),
    receivedAt: solveMs,
    ...(i === guessesUsed - 1 ? { solveMs, ...breakdown } : {}),
  }));
  return {
    status: 'solved',
    rows,
    revealedRows: rows.length,
    points: breakdown.finalScore,
    ...breakdown,
  };
}

function dnfPlayer(status: 'exhausted' | 'dnf' | 'racing', guessesUsed = 0): PlayerRound {
  const rows = Array.from({ length: guessesUsed }, (_, i) => ({
    word: `BBBB${String.fromCharCode(65 + i)}`,
    pattern: ['A', 'A', 'A', 'A', 'A'] as const,
    receivedAt: 1000 * (i + 1),
  }));
  return { status, rows, revealedRows: rows.length, points: 0, ...DNF_SCORE };
}

describe('SCORING.MD v2 reference formula & acceptance tests (§13)', () => {
  it('matches every §13 acceptance vector (par = 90,000ms)', () => {
    const cases: readonly [number, number, number, number, number][] = [
      [1, 90_000, 100, 50, 75.0],
      [3, 90_000, 66.67, 50, 58.33],
      [6, 90_000, 16.67, 50, 33.33],
      [3, 45_000, 66.67, 66.67, 66.67],
      [3, 180_000, 66.67, 33.33, 50.0],
      [6, 240_000, 16.67, 27.27, 21.97],
    ];
    for (const [g, t, expG, expT, expF] of cases) {
      const s = calculateScore(g, t, 90_000);
      expect(Number(formatScore(s.guessScore))).toBe(expG);
      expect(Number(formatScore(s.timeScore))).toBe(expT);
      expect(Number(formatScore(s.finalScore))).toBe(expF);
    }
    expect(DNF_SCORE).toEqual({ guessScore: 0, timeScore: 0, finalScore: 0 });
  });

  it('caps RTT credit at 150ms, returns 0 for missing RTT, and clamps elapsed to >= 1ms', () => {
    expect(rttCreditMs(1_000)).toBe(150);
    expect(rttCreditMs(80)).toBe(40);
    expect(rttCreditMs(undefined)).toBe(0);
    expect(rttCreditMs(-10)).toBe(0);
    expect(elapsedMs(100, 100, 40)).toBe(1);
    expect(elapsedMs(15_000, 10_000, 40)).toBe(4_960);
  });

  it('shares placement within the 0.05 epsilon (§6.3)', () => {
    const a = calculateScore(3, 60_000, 90_000).finalScore;
    const b = calculateScore(4, 27_391, 90_000).finalScore;
    expect(sharesPlacement(a, b, SCORING_CONFIG.tieEpsilon)).toBe(true);

    const standings = computeRoundStandings(
      {
        alice: solvedPlayer(60_000, 3),
        bob: solvedPlayer(27_391, 4),
        charlie: solvedPlayer(90_000, 3),
      },
      MEDIUM_SCORING,
    );
    const byId = Object.fromEntries(standings.map((s) => [s.playerId, s]));
    expect(byId['alice']?.placement).toBe(1);
    expect(byId['bob']?.placement).toBe(1);
    // Competition ranking: 1, 1, 3
    expect(byId['charlie']?.placement).toBe(3);
  });

  it('scores exhausted, cutoff, and abandoned players as DNF = 0 with failureReason', () => {
    const standings = computeRoundStandings(
      {
        p1: solvedPlayer(50_000, 4),
        p2: dnfPlayer('exhausted', 6),
        p3: dnfPlayer('racing', 2),
        p4: dnfPlayer('dnf', 0),
      },
      MEDIUM_SCORING,
    );
    const byId = Object.fromEntries(standings.map((s) => [s.playerId, s]));
    expect(byId['p1']?.placement).toBe(1);
    expect(byId['p1']?.finalScore).toBeGreaterThan(0);
    expect(byId['p2']?.failureReason).toBe('exhausted');
    expect(byId['p3']?.failureReason).toBe('cutoff');
    expect(byId['p4']?.failureReason).toBe('abandoned');
    for (const id of ['p2', 'p3', 'p4']) {
      expect(byId[id]?.placement).toBeUndefined();
      expect(byId[id]?.points).toBe(0);
      expect(byId[id]?.finalScore).toBe(0);
    }
  });

  it('maps round tiers consistently with words selection schedule', () => {
    expect(tierForRound(5, 4, 'easy')).toBe('easy');
    expect(tierForRound(5, 0, 'medium')).toBe('medium');
    expect(tierForRound(3, 0, 'hard')).toBe('hard');
    expect(tierForRound(1, 0)).toBe('medium');
    expect([0, 1, 2].map((i) => tierForRound(3, i))).toEqual(['easy', 'medium', 'medium']);
    expect([0, 1, 2, 3, 4].map((i) => tierForRound(5, i))).toEqual([
      'easy',
      'medium',
      'medium',
      'hard',
      'hard',
    ]);
  });

  it('ranks series by sum of round scores DESC, then elapsed ASC (DNF=300s), then guesses ASC', () => {
    const r0: RoundState = {
      index: 0,
      commitment: 'c0',
      startedAt: 0,
      hardEndsAt: 240_000,
      scoring: MEDIUM_SCORING,
      players: {
        p1: solvedPlayer(30_000, 3),
        p2: dnfPlayer('dnf', 4),
        p3: solvedPlayer(90_000, 3),
      },
      settled: { word: 'CRANE', salt: 's0', standings: [] },
    };
    const r1: RoundState = {
      index: 1,
      commitment: 'c1',
      startedAt: 0,
      hardEndsAt: 240_000,
      scoring: MEDIUM_SCORING,
      players: {
        p1: solvedPlayer(90_000, 4),
        p2: solvedPlayer(30_000, 3),
        p3: dnfPlayer('exhausted', 6),
      },
      settled: { word: 'TRACE', salt: 's1', standings: [] },
    };

    const standings = computeSeriesStandings([r0, r1], ['p1', 'p2', 'p3']);
    // p1 solved both rounds (~121.67); p2 solved 1 (~70.83); p3 solved 1 slower (~58.33)
    expect(standings.map((s) => s.playerId)).toEqual(['p1', 'p2', 'p3']);
    expect(standings[1]?.totalSolveMs).toBe(30_000 + DNF_TIME_PENALTY_MS);
    expect(standings[2]?.totalSolveMs).toBe(90_000 + DNF_TIME_PENALTY_MS);
  });

  it('assigns shared victory when score, elapsed, and guesses all tie', () => {
    const r0: RoundState = {
      index: 0,
      commitment: 'c0',
      startedAt: 0,
      hardEndsAt: 240_000,
      scoring: MEDIUM_SCORING,
      players: {
        p1: solvedPlayer(60_000, 3),
        p2: solvedPlayer(60_000, 3),
        p3: solvedPlayer(90_000, 3),
      },
      settled: { word: 'CRANE', salt: 's0', standings: [] },
    };
    const standings = computeSeriesStandings([r0], ['p1', 'p2', 'p3']);
    expect(standings[0]?.rank).toBe(1);
    expect(standings[1]?.rank).toBe(1);
    expect(standings[2]?.rank).toBe(3);
  });
});
