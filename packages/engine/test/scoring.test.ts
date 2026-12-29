import { describe, expect, it } from 'vitest';
import {
  DNF_TIME_PENALTY_MS,
  computeRoundStandings,
  computeSeriesStandings,
  pointsForPlacement,
  type PlayerRound,
  type RoundState,
} from '../src/index.js';

function solvedPlayer(solveMs: number, guessesUsed: number): PlayerRound {
  const rows = Array.from({ length: guessesUsed }, (_, i) => ({
    word: i === guessesUsed - 1 ? 'CRANE' : `AAAA${String.fromCharCode(65 + i)}`,
    pattern:
      i === guessesUsed - 1
        ? (['C', 'C', 'C', 'C', 'C'] as const)
        : (['A', 'A', 'A', 'A', 'A'] as const),
    receivedAt: solveMs,
    ...(i === guessesUsed - 1 ? { solveMs } : {}),
  }));
  return { status: 'solved', rows, revealedRows: rows.length, points: 0 };
}

function dnfPlayer(status: 'exhausted' | 'dnf' | 'racing', guessesUsed = 0): PlayerRound {
  const rows = Array.from({ length: guessesUsed }, (_, i) => ({
    word: `BBBB${String.fromCharCode(65 + i)}`,
    pattern: ['A', 'A', 'A', 'A', 'A'] as const,
    receivedAt: 1000 * (i + 1),
  }));
  return { status, rows, revealedRows: rows.length, points: 0 };
}

describe('pointsForPlacement (§6.3)', () => {
  it('matches the binding points table', () => {
    expect(pointsForPlacement(1)).toBe(10);
    expect(pointsForPlacement(2)).toBe(7);
    expect(pointsForPlacement(3)).toBe(5);
    expect(pointsForPlacement(4)).toBe(3);
    expect(pointsForPlacement(5)).toBe(2);
    expect(pointsForPlacement(6)).toBe(1);
    expect(pointsForPlacement(7)).toBe(1);
    expect(pointsForPlacement(8)).toBe(1);
    expect(pointsForPlacement(undefined)).toBe(0);
  });
});

describe('computeRoundStandings (§6.3)', () => {
  it('gives shared placement for solves <= 100ms apart with equal guesses (E7)', () => {
    const standings = computeRoundStandings({
      p1: solvedPlayer(10_000, 3),
      p2: solvedPlayer(10_100, 3),
      p3: solvedPlayer(10_101, 3),
    });

    const byId = Object.fromEntries(standings.map((s) => [s.playerId, s]));
    expect(byId['p1']?.placement).toBe(1);
    expect(byId['p1']?.points).toBe(10);
    expect(byId['p2']?.placement).toBe(1);
    expect(byId['p2']?.points).toBe(10);
    // Competition ranking: next player after two 1sts is 3rd (5 pts).
    expect(byId['p3']?.placement).toBe(3);
    expect(byId['p3']?.points).toBe(5);
  });

  it('ranks fewer guesses ahead inside a 100ms tie bucket', () => {
    const standings = computeRoundStandings({
      pSlowFewer: solvedPlayer(10_060, 2),
      pFastMore: solvedPlayer(10_000, 4),
      pMidFewer: solvedPlayer(10_080, 2),
    });

    const byId = Object.fromEntries(standings.map((s) => [s.playerId, s]));
    expect(byId['pSlowFewer']?.placement).toBe(1);
    expect(byId['pSlowFewer']?.points).toBe(10);
    expect(byId['pMidFewer']?.placement).toBe(1);
    expect(byId['pMidFewer']?.points).toBe(10);
    expect(byId['pFastMore']?.placement).toBe(3);
    expect(byId['pFastMore']?.points).toBe(5);
  });

  it('scores exhausted, racing, and abandoned players as DNF (0 pts)', () => {
    const standings = computeRoundStandings({
      p1: solvedPlayer(50_000, 6),
      p2: dnfPlayer('exhausted', 6),
      p3: dnfPlayer('racing', 2),
      p4: dnfPlayer('dnf', 0),
    });

    const byId = Object.fromEntries(standings.map((s) => [s.playerId, s]));
    expect(byId['p1']?.placement).toBe(1);
    expect(byId['p1']?.points).toBe(10);
    for (const id of ['p2', 'p3', 'p4']) {
      expect(byId[id]?.placement).toBeUndefined();
      expect(byId[id]?.points).toBe(0);
      expect(byId[id]?.status).toBe('dnf');
    }
  });

  it('handles 8 players with 6+ getting 1 point', () => {
    const players: Record<string, PlayerRound> = {};
    for (let i = 1; i <= 8; i++) {
      players[`p${i}`] = solvedPlayer(i * 1_000, 3);
    }
    const standings = computeRoundStandings(players);
    expect(standings.map((s) => [s.placement, s.points])).toEqual([
      [1, 10],
      [2, 7],
      [3, 5],
      [4, 3],
      [5, 2],
      [6, 1],
      [7, 1],
      [8, 1],
    ]);
  });
});

describe('computeSeriesStandings (§6.3)', () => {
  it('breaks ties by total points DESC -> cumulative solve time ASC (DNF=300s) -> total guesses ASC', () => {
    const r0: RoundState = {
      index: 0,
      commitment: 'c0',
      startedAt: 0,
      hardEndsAt: 240_000,
      players: {
        // p1 wins r0 (10 pts, 10s, 3 guesses), DNFs r1 (0 pts, 300s, 6 guesses) -> 10 pts, 310s, 9 guesses
        p1: { ...solvedPlayer(10_000, 3), placement: 1, points: 10 },
        // p2 DNFs r0 (0 pts, 300s, 4 guesses), wins r1 (10 pts, 10s, 2 guesses) -> 10 pts, 310s, 6 guesses
        p2: { ...dnfPlayer('dnf', 4), points: 0 },
        // p3 gets 10 pts, 20s + 300s = 320s
        p3: { ...solvedPlayer(20_000, 2), placement: 1, points: 10 },
      },
      settled: { word: 'CRANE', salt: 's0', standings: [] },
    };
    const r1: RoundState = {
      index: 1,
      commitment: 'c1',
      startedAt: 0,
      hardEndsAt: 240_000,
      players: {
        p1: { ...dnfPlayer('exhausted', 6), points: 0 },
        p2: { ...solvedPlayer(10_000, 2), placement: 1, points: 10 },
        p3: { ...dnfPlayer('dnf', 0), points: 0 },
      },
      settled: { word: 'TRACE', salt: 's1', standings: [] },
    };

    const standings = computeSeriesStandings([r0, r1], ['p1', 'p2', 'p3']);
    expect(standings.map((s) => s.playerId)).toEqual(['p2', 'p1', 'p3']);
    expect(standings[0]?.totalSolveMs).toBe(10_000 + DNF_TIME_PENALTY_MS);
    expect(standings[0]?.totalGuesses).toBe(6);
    expect(standings[1]?.totalSolveMs).toBe(10_000 + DNF_TIME_PENALTY_MS);
    expect(standings[1]?.totalGuesses).toBe(9);
    expect(standings[2]?.totalSolveMs).toBe(20_000 + DNF_TIME_PENALTY_MS);
  });

  it('assigns shared victory when all three criteria tie', () => {
    const r0: RoundState = {
      index: 0,
      commitment: 'c0',
      startedAt: 0,
      hardEndsAt: 240_000,
      players: {
        p1: { ...solvedPlayer(10_000, 3), placement: 1, points: 10 },
        p2: { ...solvedPlayer(10_000, 3), placement: 1, points: 10 },
        p3: { ...solvedPlayer(12_000, 3), placement: 3, points: 5 },
      },
      settled: { word: 'CRANE', salt: 's0', standings: [] },
    };

    const standings = computeSeriesStandings([r0], ['p1', 'p2', 'p3']);
    expect(standings[0]?.rank).toBe(1);
    expect(standings[1]?.rank).toBe(1);
    expect(standings[2]?.rank).toBe(3);
  });
});
