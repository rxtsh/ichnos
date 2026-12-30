import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  DNF_TIME_PENALTY_MS,
  MAX_GUESSES,
  MAX_PLAYERS,
  SCORING_CONFIG,
  calculateScore,
  createRoomState,
  isExactPattern,
  reduce,
  type Ctx,
  type DomainEvent,
  type Phase,
  type RoomState,
  type RoundSecret,
} from '../src/index.js';

const PLAYER_IDS = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9'] as const;
const WORDS = [
  'CRANE',
  'TRACE',
  'SLATE',
  'AUDIO',
  'STARE',
  'GHOST',
  'PLUMB',
  'BRINK',
  'WORLD',
  'GRACE',
  'FLUTE',
  'CHIME',
  'STONE',
  'ABIDE',
  'SPEED',
  'LLAMA',
  'ALLOT',
  'ERASE',
  'EERIE',
  'BAD',
] as const;

const ROUND_SECRETS: readonly RoundSecret[] = [
  { word: 'CRANE', salt: 'salt-r0-secret' },
  { word: 'LLAMA', salt: 'salt-r1-secret' },
  { word: 'ERASE', salt: 'salt-r2-secret' },
  { word: 'ABIDE', salt: 'salt-r3-secret' },
  { word: 'TRACE', salt: 'salt-r4-secret' },
];

const LEGAL_TRANSITIONS: Readonly<Record<Phase, readonly Phase[]>> = {
  LOBBY: ['LOBBY', 'ROUND_READY'],
  ROUND_READY: ['ROUND_READY', 'ROUND_LIVE', 'ROUND_SETTLED'],
  ROUND_LIVE: ['ROUND_LIVE', 'ROUND_SETTLED'],
  ROUND_SETTLED: ['ROUND_SETTLED', 'ROUND_READY', 'SERIES_COMPLETE'],
  SERIES_COMPLETE: ['SERIES_COMPLETE', 'LOBBY'],
};

const eventArb: fc.Arbitrary<{ event: DomainEvent; dt: number; rttCreditMs: number }> = fc.record({
  dt: fc.integer({ min: 0, max: 70_000 }),
  rttCreditMs: fc.integer({ min: -50, max: 300 }),
  event: fc.oneof(
    fc.record({
      type: fc.constant('player.join' as const),
      playerId: fc.constantFrom(...PLAYER_IDS),
      name: fc.constantFrom('Alice', 'Bob', 'Carol', 'Dan', 'Eve'),
    }),
    fc.record({
      type: fc.constant('player.leave' as const),
      playerId: fc.constantFrom(...PLAYER_IDS),
    }),
    fc.record({
      type: fc.constant('player.disconnected' as const),
      playerId: fc.constantFrom(...PLAYER_IDS),
    }),
    fc.record({
      type: fc.constant('player.reconnected' as const),
      playerId: fc.constantFrom(...PLAYER_IDS),
    }),
    fc.record({
      type: fc.constant('settings.update' as const),
      playerId: fc.constantFrom(...PLAYER_IDS),
      settings: fc.record(
        {
          rounds: fc.constantFrom(1 as const, 3 as const, 5 as const),
          revealDelayMs: fc.constantFrom(0 as const, 2000 as const, 4000 as const, 8000 as const),
          hardMode: fc.boolean(),
          suddenDeathS: fc.constantFrom(30 as const, 45 as const, 60 as const, 'off' as const),
        },
        { requiredKeys: [] },
      ),
    }),
    fc.record({
      type: fc.constant('series.start' as const),
      playerId: fc.constantFrom(...PLAYER_IDS),
      seed: fc.constant('seed-0'),
      dictVersion: fc.constant('dict-v1'),
      commitment: fc.constant('commit-r0'),
    }),
    fc.record({
      type: fc.constant('guess.submit' as const),
      playerId: fc.constantFrom(...PLAYER_IDS),
      roundIndex: fc.integer({ min: 0, max: 5 }),
      guessId: fc.string({ minLength: 1, maxLength: 8 }),
      word: fc.constantFrom(...WORDS),
    }),
    fc.record({
      type: fc.constant('round.skip_settled' as const),
      playerId: fc.constantFrom(...PLAYER_IDS),
    }),
    fc.constant({ type: 'timer.ready_end' as const }),
    fc.record({
      type: fc.constant('timer.reveal_due' as const),
      playerId: fc.constantFrom(...PLAYER_IDS),
      row: fc.integer({ min: 0, max: 7 }),
    }),
    fc.constant({ type: 'timer.sudden_death_end' as const }),
    fc.constant({ type: 'timer.hard_cap' as const }),
    fc.constant({ type: 'timer.settled_end' as const }),
    fc.record({
      type: fc.constant('timer.grace_expired' as const),
      playerId: fc.constantFrom(...PLAYER_IDS),
    }),
  ),
});

function ctxFor(state: RoomState, now: number, rttCreditMs: number): Ctx {
  const current = state.series?.current ?? 0;
  const secret = ROUND_SECRETS[current] ?? ROUND_SECRETS[0];
  return {
    now,
    secret,
    nextCommitment: `commit-r${current + 1}`,
    rttCreditMs,
  };
}

function assertInvariants(state: RoomState): void {
  expect(Object.keys(state.players).length).toBeLessThanOrEqual(MAX_PLAYERS);

  if (state.series === undefined) return;

  for (const round of state.series.rounds) {
    // Secret must never appear in RoomState before settlement
    const secret = ROUND_SECRETS[round.index];
    if (round.settled === undefined && secret !== undefined) {
      const serialized = JSON.stringify(round);
      expect(serialized).not.toContain(secret.salt);
    }

    for (const pr of Object.values(round.players)) {
      // Accepted rows <= 6 and unique
      expect(pr.rows.length).toBeLessThanOrEqual(MAX_GUESSES);
      const uniqueWords = new Set(pr.rows.map((r) => r.word));
      expect(uniqueWords.size).toBe(pr.rows.length);

      // revealedRows bounded
      expect(pr.revealedRows).toBeGreaterThanOrEqual(0);
      expect(pr.revealedRows).toBeLessThanOrEqual(pr.rows.length);

      // solved => last row all-C
      if (pr.status === 'solved') {
        const last = pr.rows[pr.rows.length - 1];
        expect(last).toBeDefined();
        if (last !== undefined) {
          expect(isExactPattern(last.pattern)).toBe(true);
        }
      }

      // exhausted => 6 rows, none all-C
      if (pr.status === 'exhausted') {
        expect(pr.rows.length).toBe(MAX_GUESSES);
        expect(pr.rows.every((r) => !isExactPattern(r.pattern))).toBe(true);
      }
    }

    if (round.settled !== undefined) {
      // Competition ranking and points table check
      const standings = round.settled.standings;
      const solvers = standings
        .filter((s) => s.status === 'solved')
        .sort((a, b) => (a.placement ?? 99) - (b.placement ?? 99));

      for (const s of solvers) {
        expect(s.placement).toBeDefined();
        expect(s.points).toBeGreaterThan(0);
        expect(s.points).toBeLessThanOrEqual(100);
        if (s.solveMs !== undefined && round.scoring !== undefined) {
          const expected = calculateScore(
            s.guessesUsed,
            s.solveMs,
            round.scoring.referenceMs,
            round.scoring.guessWeight,
            round.scoring.timeWeight,
          );
          expect(s.points).toBe(expected.finalScore);
        }
      }

      // Next distinct placement equals strictly ahead + 1
      let idx = 0;
      while (idx < solvers.length) {
        const p = solvers[idx]?.placement;
        expect(p).toBe(idx + 1);
        while (idx < solvers.length && solvers[idx]?.placement === p) {
          idx++;
        }
      }

      for (const s of standings.filter((x) => x.status !== 'solved')) {
        expect(s.placement).toBeUndefined();
        expect(s.points).toBe(0);
      }
      expect(SCORING_CONFIG.scoringVersion).toBe(2);
    }
  }

  if (state.phase === 'SERIES_COMPLETE' && state.series.finalStandings !== undefined) {
    for (const fs of state.series.finalStandings) {
      let expectedPoints = 0;
      let expectedSolveMs = 0;
      let expectedGuesses = 0;
      for (const round of state.series.rounds) {
        const pr = round.players[fs.playerId];
        if (pr === undefined) continue;
        expectedPoints += pr.points;
        expectedGuesses += pr.rows.length;
        if (pr.status === 'solved') {
          const last = pr.rows[pr.rows.length - 1];
          expectedSolveMs += last?.solveMs ?? 0;
        } else {
          expectedSolveMs += DNF_TIME_PENALTY_MS;
        }
      }
      expect(fs.totalPoints).toBe(expectedPoints);
      expect(fs.totalSolveMs).toBe(expectedSolveMs);
      expect(fs.totalGuesses).toBe(expectedGuesses);
    }
  }
}

describe('engine property tests (§15)', () => {
  it('preserves all invariants and replay determinism over 10,000 generated event streams', () => {
    fc.assert(
      fc.property(fc.array(eventArb, { minLength: 1, maxLength: 40 }), (steps) => {
        const init = createRoomState({
          roomId: 'prop-room',
          code: 'PROP23',
          hostId: 'p1',
          hostName: 'Host',
          now: 0,
        });

        let state = init;
        let now = 0;
        const settledRounds = new Set<number>();
        const trace: { event: DomainEvent; ctx: Ctx }[] = [];

        for (const step of steps) {
          now += step.dt;
          const ctx = ctxFor(state, now, step.rttCreditMs);
          trace.push({ event: step.event, ctx });

          const prevPhase = state.phase;
          const res = reduce(state, step.event, ctx);

          // Legal phase transition
          expect(LEGAL_TRANSITIONS[prevPhase]).toContain(res.state.phase);

          // A round cannot settle twice
          const settledCount = res.events.filter((e) => e.type === 'round.settled').length;
          expect(settledCount).toBeLessThanOrEqual(1);
          for (const ev of res.events) {
            if (ev.type === 'round.settled') {
              expect(settledRounds.has(ev.roundIndex)).toBe(false);
              settledRounds.add(ev.roundIndex);
            }
          }

          state = res.state;
          assertInvariants(state);
        }

        // Log replay reproduces final state byte-for-byte
        let replayed = init;
        for (const item of trace) {
          replayed = reduce(replayed, item.event, item.ctx).state;
        }
        expect(JSON.stringify(replayed)).toBe(JSON.stringify(state));
      }),
      { numRuns: 10_000 },
    );
  }, 60_000);

  it('preserves scoring, settlement, and replay invariants in live multi-round series (10,000 streams)', () => {
    const liveEventArb = fc.record({
      dt: fc.integer({ min: 0, max: 35_000 }),
      rttCreditMs: fc.integer({ min: -50, max: 300 }),
      event: fc.oneof(
        {
          weight: 5,
          arbitrary: fc.record({
            type: fc.constant('guess.submit' as const),
            playerId: fc.constantFrom('p1', 'p2', 'p3', 'p4'),
            roundIndex: fc.integer({ min: 0, max: 2 }),
            guessId: fc.string({ minLength: 1, maxLength: 6 }),
            word: fc.constantFrom(...WORDS),
          }),
        },
        {
          weight: 2,
          arbitrary: fc.record({
            type: fc.constant('timer.reveal_due' as const),
            playerId: fc.constantFrom('p1', 'p2', 'p3', 'p4'),
            row: fc.integer({ min: 0, max: 6 }),
          }),
        },
        {
          weight: 1,
          arbitrary: fc.record({
            type: fc.constant('player.disconnected' as const),
            playerId: fc.constantFrom('p1', 'p2', 'p3', 'p4'),
          }),
        },
        {
          weight: 1,
          arbitrary: fc.record({
            type: fc.constant('player.reconnected' as const),
            playerId: fc.constantFrom('p1', 'p2', 'p3', 'p4'),
          }),
        },
        {
          weight: 1,
          arbitrary: fc.record({
            type: fc.constant('timer.grace_expired' as const),
            playerId: fc.constantFrom('p1', 'p2', 'p3', 'p4'),
          }),
        },
        { weight: 1, arbitrary: fc.constant({ type: 'timer.sudden_death_end' as const }) },
        { weight: 1, arbitrary: fc.constant({ type: 'timer.hard_cap' as const }) },
        { weight: 2, arbitrary: fc.constant({ type: 'timer.settled_end' as const }) },
        { weight: 2, arbitrary: fc.constant({ type: 'timer.ready_end' as const }) },
        {
          weight: 1,
          arbitrary: fc.record({
            type: fc.constant('player.join' as const),
            playerId: fc.constantFrom('p5', 'p6'),
            name: fc.constant('Spec'),
          }),
        },
      ),
    });

    fc.assert(
      fc.property(
        fc.constantFrom(1 as const, 3 as const),
        fc.constantFrom(0 as const, 4000 as const),
        fc.boolean(),
        fc.array(liveEventArb, { minLength: 5, maxLength: 35 }),
        (rounds, revealDelayMs, hardMode, steps) => {
          let state = createRoomState({
            roomId: 'live-prop',
            code: 'LIVE23',
            hostId: 'p1',
            hostName: 'P1',
            now: 0,
            settings: { rounds, revealDelayMs, hardMode, suddenDeathS: 30 },
          });
          for (const pid of ['p2', 'p3', 'p4']) {
            state = reduce(
              state,
              { type: 'player.join', playerId: pid, name: pid },
              ctxFor(state, 10, 0),
            ).state;
          }
          state = reduce(
            state,
            {
              type: 'series.start',
              playerId: 'p1',
              seed: 's',
              dictVersion: 'd',
              commitment: 'commit-r0',
            },
            ctxFor(state, 100, 0),
          ).state;
          state = reduce(state, { type: 'timer.ready_end' }, ctxFor(state, 3_100, 0)).state;

          const startSnap = state;
          let now = 3_100;
          const settledRounds = new Set<number>();
          const trace: { event: DomainEvent; ctx: Ctx }[] = [];

          for (const step of steps) {
            now += step.dt;
            const ctx = ctxFor(state, now, step.rttCreditMs);
            trace.push({ event: step.event, ctx });

            const prevPhase = state.phase;
            const res = reduce(state, step.event, ctx);
            expect(LEGAL_TRANSITIONS[prevPhase]).toContain(res.state.phase);
            for (const ev of res.events) {
              if (ev.type === 'round.settled') {
                expect(settledRounds.has(ev.roundIndex)).toBe(false);
                settledRounds.add(ev.roundIndex);
              }
            }
            state = res.state;
            assertInvariants(state);
          }

          let replayed = startSnap;
          for (const item of trace) {
            replayed = reduce(replayed, item.event, item.ctx).state;
          }
          expect(JSON.stringify(replayed)).toBe(JSON.stringify(state));
        },
      ),
      { numRuns: 10_000 },
    );
  }, 60_000);
});
