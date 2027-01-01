import { describe, expect, it } from 'vitest';
import {
  PRESENCE_GRACE_MS,
  READY_COUNTDOWN_MS,
  ROUND_HARD_CAP_MS,
  createRoomState,
  reduce,
  type Ctx,
  type RoomState,
} from '../src/index.js';

const SECRET_0 = { word: 'CRANE', salt: 'salt-0' };
const SECRET_1 = { word: 'TRACE', salt: 'salt-1' };
const DICT = new Set([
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
]);

function makeCtx(now: number, overrides: Partial<Ctx> = {}): Ctx {
  return {
    now,
    secret: SECRET_0,
    isValidWord: (w) => DICT.has(w),
    ...overrides,
  };
}

function setupLiveRoom(settings?: {
  mode?: 'ffa' | 'team';
  rounds?: 1 | 3 | 5;
  hints?: 'on' | 'off' | 'private';
  hardMode?: boolean;
  suddenDeathS?: 30 | 45 | 60 | 120 | 'off';
  turnTimeoutS?: 20 | 30 | 45;
}): RoomState {
  let state = createRoomState({
    roomId: 'room-1',
    code: 'ABC234',
    hostId: 'p1',
    hostName: 'Alice',
    now: 0,
    settings,
  });

  state = reduce(state, { type: 'player.join', playerId: 'p2', name: 'Bob' }, makeCtx(100)).state;
  state = reduce(
    state,
    {
      type: 'series.start',
      playerId: 'p1',
      seed: 'seed-hex',
      dictVersion: 'dict-v1',
      commitment: 'commit-0',
    },
    makeCtx(1_000),
  ).state;
  state = reduce(state, { type: 'timer.ready_end' }, makeCtx(1_000 + READY_COUNTDOWN_MS)).state;
  return state;
}

describe('engine lifecycle & edge cases', () => {
  it('starts in LOBBY and transitions cleanly through ROUND_READY -> ROUND_LIVE -> ROUND_SETTLED -> SERIES_COMPLETE', () => {
    const start = createRoomState({
      roomId: 'r1',
      code: 'KLMN23',
      hostId: 'p1',
      hostName: 'Alice',
      now: 0,
      settings: { rounds: 1 },
    });
    expect(start.phase).toBe('LOBBY');

    // Single player in lobby can start a solo game
    const solo = reduce(
      start,
      { type: 'series.start', playerId: 'p1', seed: 's', dictVersion: 'd', commitment: 'c0' },
      makeCtx(100),
    );
    expect(solo.state.phase).toBe('ROUND_READY');

    const joined = reduce(
      start,
      { type: 'player.join', playerId: 'p2', name: 'Bob' },
      makeCtx(200),
    );
    const started = reduce(
      joined.state,
      { type: 'series.start', playerId: 'p1', seed: 's', dictVersion: 'd', commitment: 'c0' },
      makeCtx(1_000),
    );
    expect(started.state.phase).toBe('ROUND_READY');
    expect(started.timers).toEqual([
      {
        op: 'schedule',
        key: 'round:0:ready_end',
        kind: 'ready_end',
        at: 1_000 + READY_COUNTDOWN_MS,
        payload: { roundIndex: 0 },
      },
    ]);

    // Answer and salt must NEVER appear in RoomState before settlement
    const stateJson = JSON.stringify(started.state);
    expect(stateJson).not.toContain(SECRET_0.word);
    expect(stateJson).not.toContain(SECRET_0.salt);

    // E11: Guess during ROUND_READY -> round_not_live
    const earlyGuess = reduce(
      started.state,
      { type: 'guess.submit', playerId: 'p1', roundIndex: 0, guessId: 'g1', word: 'SLATE' },
      makeCtx(2_000),
    );
    expect(earlyGuess.events).toContainEqual({
      type: 'guess.rejected',
      playerId: 'p1',
      roundIndex: 0,
      guessId: 'g1',
      code: 'round_not_live',
    });

    const live = reduce(started.state, { type: 'timer.ready_end' }, makeCtx(4_000));
    expect(live.state.phase).toBe('ROUND_LIVE');
    expect(live.events.some((e) => e.type === 'internal.round.secret')).toBe(true);
    expect(live.events).toContainEqual({
      type: 'round.started',
      roundIndex: 0,
      commitment: 'c0',
      startedAt: 4_000,
      hardEndsAt: 4_000 + ROUND_HARD_CAP_MS,
      scoring: {
        tier: 'medium',
        modeKey: 'ffa',
        hardMode: false,
        referenceMs: 90_000,
        referenceSource: 'tier_default',
        guessWeight: 0.5,
        timeWeight: 0.5,
        tieEpsilon: 0.05,
        scoringVersion: 3,
      },
    });
    expect(JSON.stringify(live.state)).not.toContain(SECRET_0.word);
    expect(JSON.stringify(live.state)).not.toContain(SECRET_0.salt);

    // Both solve -> settles immediately
    const p1Solved = reduce(
      live.state,
      { type: 'guess.submit', playerId: 'p1', roundIndex: 0, guessId: 'g1', word: 'CRANE' },
      makeCtx(9_000, { rttCreditMs: 100 }),
    );
    expect(p1Solved.state.phase).toBe('ROUND_LIVE');
    // Sudden death scheduled
    expect(p1Solved.timers.some((t) => t.op === 'schedule' && t.kind === 'sudden_death_end')).toBe(
      true,
    );
    // Secret STILL not in RoomState
    expect(JSON.stringify(p1Solved.state)).not.toContain(SECRET_0.salt);

    const p2Solved = reduce(
      p1Solved.state,
      { type: 'guess.submit', playerId: 'p2', roundIndex: 0, guessId: 'g2', word: 'CRANE' },
      makeCtx(12_000),
    );
    expect(p2Solved.state.phase).toBe('ROUND_SETTLED');
    expect(p2Solved.state.series?.rounds[0]?.settled?.word).toBe('CRANE');
    expect(p2Solved.state.series?.rounds[0]?.settled?.salt).toBe('salt-0');
    // Cancels sudden death & hard cap timers
    expect(p2Solved.timers.some((t) => t.op === 'cancel' && t.key === 'round:0:hard_cap')).toBe(
      true,
    );
    expect(
      p2Solved.timers.some((t) => t.op === 'cancel' && t.key === 'round:0:sudden_death_end'),
    ).toBe(true);

    // Auto-advance timer does nothing; only host can advance settled -> SERIES_COMPLETE
    const noAuto = reduce(p2Solved.state, { type: 'timer.settled_end' }, makeCtx(50_000));
    expect(noAuto.state.phase).toBe('ROUND_SETTLED');
    expect(p2Solved.timers.some((t) => t.op === 'schedule' && t.kind === 'settled_end')).toBe(
      false,
    );

    const completed = reduce(
      p2Solved.state,
      { type: 'round.skip_settled', playerId: 'p1' },
      makeCtx(12_500),
    );
    expect(completed.state.phase).toBe('SERIES_COMPLETE');
    expect(completed.events.some((e) => e.type === 'series.completed')).toBe(true);
  });

  it('rejects duplicate, invalid, not_in_dict, and hard-mode guesses without burning rows (E1)', () => {
    let state = setupLiveRoom({ hardMode: true });

    const badLen = reduce(
      state,
      { type: 'guess.submit', playerId: 'p1', roundIndex: 0, guessId: 'g1', word: 'CAT' },
      makeCtx(5_000),
    );
    expect(badLen.events).toContainEqual({
      type: 'guess.rejected',
      playerId: 'p1',
      roundIndex: 0,
      guessId: 'g1',
      code: 'bad_length',
    });

    const notDict = reduce(
      state,
      { type: 'guess.submit', playerId: 'p1', roundIndex: 0, guessId: 'g2', word: 'ZZZZZ' },
      makeCtx(5_000),
    );
    expect(notDict.events).toContainEqual({
      type: 'guess.rejected',
      playerId: 'p1',
      roundIndex: 0,
      guessId: 'g2',
      code: 'not_in_dict',
    });

    // Accept TRACE against CRANE (R exact? no: C-R-A-N-E vs T-R-A-C-E -> A, C, C, P, C)
    const first = reduce(
      state,
      { type: 'guess.submit', playerId: 'p1', roundIndex: 0, guessId: 'g3', word: 'TRACE' },
      makeCtx(5_000),
    );
    state = first.state;
    expect(state.series?.rounds[0]?.players['p1']?.rows).toHaveLength(1);

    // Duplicate
    const dup = reduce(
      state,
      { type: 'guess.submit', playerId: 'p1', roundIndex: 0, guessId: 'g4', word: 'TRACE' },
      makeCtx(6_000),
    );
    expect(dup.events).toContainEqual({
      type: 'guess.rejected',
      playerId: 'p1',
      roundIndex: 0,
      guessId: 'g4',
      code: 'duplicate_guess',
    });

    // Hard mode violation (GHOST misses R, A, E, C)
    const hm = reduce(
      state,
      { type: 'guess.submit', playerId: 'p1', roundIndex: 0, guessId: 'g5', word: 'GHOST' },
      makeCtx(6_000),
    );
    expect(hm.events).toContainEqual({
      type: 'guess.rejected',
      playerId: 'p1',
      roundIndex: 0,
      guessId: 'g5',
      code: 'hard_mode_violation',
    });
    expect(hm.state.series?.rounds[0]?.players['p1']?.rows).toHaveLength(1);
  });

  it('treats 6th guess solve as solved, not exhausted (E2)', () => {
    let state = setupLiveRoom();
    const wrongGuesses = ['SLATE', 'AUDIO', 'GHOST', 'PLUMB', 'BRINK'];
    for (let i = 0; i < wrongGuesses.length; i++) {
      const word = wrongGuesses[i] ?? 'SLATE';
      state = reduce(
        state,
        { type: 'guess.submit', playerId: 'p1', roundIndex: 0, guessId: `g${i}`, word },
        makeCtx(5_000 + i * 1_000),
      ).state;
    }
    const sixth = reduce(
      state,
      { type: 'guess.submit', playerId: 'p1', roundIndex: 0, guessId: 'g5', word: 'CRANE' },
      makeCtx(12_000),
    );
    expect(sixth.state.series?.rounds[0]?.players['p1']?.status).toBe('solved');
    expect(sixth.events.some((e) => e.type === 'player.solved')).toBe(true);
    expect(sixth.events.some((e) => e.type === 'player.exhausted')).toBe(false);
  });

  it('honors serial order at exact sudden-death expiry (E3)', () => {
    let state = setupLiveRoom({ suddenDeathS: 30 });
    const p1 = reduce(
      state,
      { type: 'guess.submit', playerId: 'p1', roundIndex: 0, guessId: 'g1', word: 'CRANE' },
      makeCtx(10_000),
    );
    state = p1.state;
    const sdEnd = state.series?.rounds[0]?.suddenDeathEndsAt ?? 0;
    expect(sdEnd).toBe(40_000);

    // Zero-delay model: pattern.revealed fires synchronously on guess.accepted.
    const p2Guess = reduce(
      state,
      { type: 'guess.submit', playerId: 'p2', roundIndex: 0, guessId: 'g2', word: 'SLATE' },
      makeCtx(39_000),
    );
    state = p2Guess.state;
    expect(p2Guess.events.some((e) => e.type === 'pattern.revealed')).toBe(true);
    expect(p2Guess.state.series?.rounds[0]?.players['p2']?.revealedRows).toBe(1);

    // Solve arriving at exact suddenDeathEndsAt processed BEFORE timer counts!
    const exactSolve = reduce(
      state,
      { type: 'guess.submit', playerId: 'p2', roundIndex: 0, guessId: 'g3', word: 'CRANE' },
      makeCtx(sdEnd),
    );
    expect(exactSolve.state.phase).toBe('ROUND_SETTLED');
    expect(exactSolve.state.series?.rounds[0]?.players['p2']?.status).toBe('solved');
    expect(exactSolve.state.series?.rounds[0]?.players['p2']?.revealedRows).toBe(2);
  });

  it('rejects stale roundIndex with round_mismatch (E6)', () => {
    let state = setupLiveRoom({ rounds: 3 });
    state = reduce(
      state,
      { type: 'guess.submit', playerId: 'p1', roundIndex: 0, guessId: 'g1', word: 'CRANE' },
      makeCtx(6_000),
    ).state;
    state = reduce(
      state,
      { type: 'guess.submit', playerId: 'p2', roundIndex: 0, guessId: 'g2', word: 'CRANE' },
      makeCtx(7_000),
    ).state;
    // Skip settled to round 1
    state = reduce(
      state,
      { type: 'round.skip_settled', playerId: 'p1' },
      makeCtx(8_000, { nextCommitment: 'commit-1' }),
    ).state;
    state = reduce(
      state,
      { type: 'timer.ready_end' },
      makeCtx(8_000 + READY_COUNTDOWN_MS, { secret: SECRET_1 }),
    ).state;

    const stale = reduce(
      state,
      { type: 'guess.submit', playerId: 'p1', roundIndex: 0, guessId: 'g3', word: 'TRACE' },
      makeCtx(15_000, { secret: SECRET_1 }),
    );
    expect(stale.events).toContainEqual({
      type: 'guess.rejected',
      playerId: 'p1',
      roundIndex: 0,
      guessId: 'g3',
      code: 'round_mismatch',
    });
  });

  it('settles immediately when all players abandon mid-round (E8) and migrates host without reclaim (E12)', () => {
    let state = setupLiveRoom({ rounds: 3 });
    // Host disconnects -> grace expires -> host migrates to p2
    state = reduce(state, { type: 'player.disconnected', playerId: 'p1' }, makeCtx(5_000)).state;
    expect(state.players['p1']?.presence).toBe('reconnecting');
    const grace = reduce(
      state,
      { type: 'timer.grace_expired', playerId: 'p1' },
      makeCtx(5_000 + PRESENCE_GRACE_MS),
    );
    state = grace.state;
    expect(state.players['p1']?.presence).toBe('abandoned');
    expect(state.hostId).toBe('p2');
    expect(grace.events).toContainEqual({ type: 'host.changed', hostId: 'p2' });
    expect(state.series?.rounds[0]?.players['p1']?.status).toBe('dnf');

    // Reconnect after abandonment -> spectator, does NOT reclaim host
    const back = reduce(state, { type: 'player.reconnected', playerId: 'p1' }, makeCtx(70_000));
    expect(back.state.players['p1']?.role).toBe('spectator');
    expect(back.state.hostId).toBe('p2');

    // p2 abandons -> round settles immediately as all-DNF
    state = reduce(state, { type: 'player.disconnected', playerId: 'p2' }, makeCtx(66_000)).state;
    const allOut = reduce(
      state,
      { type: 'timer.grace_expired', playerId: 'p2' },
      makeCtx(66_000 + PRESENCE_GRACE_MS),
    );
    expect(allOut.state.phase).toBe('ROUND_SETTLED');
    expect(allOut.state.series?.rounds[0]?.settled?.standings).toHaveLength(2);
    expect(allOut.state.series?.rounds[0]?.settled?.standings.every((s) => s.points === 0)).toBe(
      true,
    );
  });

  it('treats mid-series joiners as spectators excluded from end conditions (E13)', () => {
    let state = setupLiveRoom();
    const spec = reduce(
      state,
      { type: 'player.join', playerId: 'p3', name: 'Eve' },
      makeCtx(5_000),
    );
    state = spec.state;
    expect(state.players['p3']?.role).toBe('spectator');

    // Spectator cannot guess
    const specGuess = reduce(
      state,
      { type: 'guess.submit', playerId: 'p3', roundIndex: 0, guessId: 'g1', word: 'CRANE' },
      makeCtx(6_000),
    );
    expect(specGuess.events[0]?.type).toBe('guess.rejected');

    // Both players solve -> round settles even though p3 never guessed
    state = reduce(
      state,
      { type: 'guess.submit', playerId: 'p1', roundIndex: 0, guessId: 'g1', word: 'CRANE' },
      makeCtx(7_000),
    ).state;
    state = reduce(
      state,
      { type: 'guess.submit', playerId: 'p2', roundIndex: 0, guessId: 'g2', word: 'CRANE' },
      makeCtx(8_000),
    ).state;
    expect(state.phase).toBe('ROUND_SETTLED');
    expect(state.series?.rounds[0]?.settled?.standings.map((s) => s.playerId)).toEqual([
      'p1',
      'p2',
    ]);
  });

  it('locks solved player input (E14) and applies RTT credit clamp [0, 150ms]', () => {
    let state = setupLiveRoom();
    const solved = reduce(
      state,
      { type: 'guess.submit', playerId: 'p1', roundIndex: 0, guessId: 'g1', word: 'CRANE' },
      makeCtx(10_000, { rttCreditMs: 500 }),
    );
    state = solved.state;
    // round started at 4000, receivedAt 10000, credit clamped to 150 -> solveMs = 5850
    const row = state.series?.rounds[0]?.players['p1']?.rows[0];
    expect(row?.solveMs).toBe(5_850);

    const extra = reduce(
      state,
      { type: 'guess.submit', playerId: 'p1', roundIndex: 0, guessId: 'g2', word: 'SLATE' },
      makeCtx(11_000),
    );
    expect(extra.events).toContainEqual({
      type: 'guess.rejected',
      playerId: 'p1',
      roundIndex: 0,
      guessId: 'g2',
      code: 'already_finished',
    });
  });

  it('restricts settings updates to host in LOBBY', () => {
    let state = createRoomState({
      roomId: 'r1',
      code: 'ABC234',
      hostId: 'p1',
      hostName: 'Alice',
      now: 0,
    });
    state = reduce(state, { type: 'player.join', playerId: 'p2', name: 'Bob' }, makeCtx(100)).state;

    const nonHost = reduce(
      state,
      { type: 'settings.update', playerId: 'p2', settings: { rounds: 5 } },
      makeCtx(200),
    );
    expect(nonHost.events[0]?.type).toBe('error');
    expect(nonHost.state.settings.rounds).toBe(3);

    const ok = reduce(
      state,
      {
        type: 'settings.update',
        playerId: 'p1',
        settings: {
          mode: 'ffa',
          rounds: 5,
          difficulty: 'standard',
          hints: 'on',
          hardMode: true,
          suddenDeathS: 'off',
          turnTimeoutS: 20,
        },
      },
      makeCtx(300),
    );
    expect(ok.state.settings).toEqual({
      mode: 'ffa',
      rounds: 5,
      difficulty: 'standard',
      hints: 'on',
      hardMode: true,
      suddenDeathS: 'off',
      turnTimeoutS: 20,
    });
  });

  it('enforces 3-guess hint unlock, -10 penalty, private mode, and Pro Mode auto-disable', () => {
    const HINT = 'A small fruit.';
    let state = setupLiveRoom({ hints: 'on', hardMode: false });

    // 0 guesses -> locked
    const locked0 = reduce(
      state,
      { type: 'hint.request', playerId: 'p1', roundIndex: 0 },
      { ...makeCtx(5_000), hint: HINT },
    );
    expect(locked0.events).toEqual([
      {
        type: 'error',
        playerId: 'p1',
        code: 'hint_locked',
        message: 'Hint unlocks after 3 guesses (3 more)',
      },
    ]);

    // 3 non-solving guesses
    const words = ['SLATE', 'AUDIO', 'PLUMB'];
    for (let i = 0; i < 3; i++) {
      state = reduce(
        state,
        {
          type: 'guess.submit',
          playerId: 'p1',
          roundIndex: 0,
          guessId: `hg-${i}`,
          word: words[i] ?? 'SLATE',
        },
        makeCtx(5_000 + i * 1_000),
      ).state;
    }

    // Now unlocks; hint text never enters RoomState
    const unlocked = reduce(
      state,
      { type: 'hint.request', playerId: 'p1', roundIndex: 0 },
      { ...makeCtx(9_000), hint: HINT },
    );
    expect(JSON.stringify(unlocked.state)).not.toContain(HINT);
    expect(unlocked.events.some((e) => e.type === 'hint.revealed')).toBe(true);
    expect(unlocked.events.some((e) => e.type === 'hint.used')).toBe(true);

    // Retry is idempotent (no duplicate hint.used)
    const retry = reduce(
      unlocked.state,
      { type: 'hint.request', playerId: 'p1', roundIndex: 0 },
      { ...makeCtx(9_500), hint: HINT },
    );
    expect(retry.events.some((e) => e.type === 'hint.revealed')).toBe(true);
    expect(retry.events.some((e) => e.type === 'hint.used')).toBe(false);

    // Solve with hint -> -10 penalty vs no-hint p2 solving in same guesses/time
    const withoutHint = reduce(
      setupLiveRoom({ hints: 'on', hardMode: false }),
      { type: 'guess.submit', playerId: 'p2', roundIndex: 0, guessId: 'w1', word: 'CRANE' },
      makeCtx(10_000),
    ).state;
    const p1Solve = reduce(
      unlocked.state,
      { type: 'guess.submit', playerId: 'p1', roundIndex: 0, guessId: 'hs', word: 'CRANE' },
      makeCtx(10_000),
    );
    const p1HintedScore = p1Solve.state.series?.rounds[0]?.players['p1']?.finalScore ?? 0;
    const p1Penalty = p1Solve.state.series?.rounds[0]?.players['p1']?.hintPenalty ?? 0;
    expect(p1Penalty).toBe(10);
    expect(p1HintedScore).toBeGreaterThanOrEqual(0);
    expect(withoutHint.series?.rounds[0]?.players['p2']?.hintPenalty).toBeUndefined();

    // Compare against identical 4-guess unhinted solve -> exact -10 delta
    let unhinted = setupLiveRoom({ hints: 'on', hardMode: false });
    for (let i = 0; i < 3; i++) {
      unhinted = reduce(
        unhinted,
        {
          type: 'guess.submit',
          playerId: 'p1',
          roundIndex: 0,
          guessId: `ug-${i}`,
          word: words[i] ?? 'SLATE',
        },
        makeCtx(5_000 + i * 1_000),
      ).state;
    }
    const unhintedSolve = reduce(
      unhinted,
      { type: 'guess.submit', playerId: 'p1', roundIndex: 0, guessId: 'us', word: 'CRANE' },
      makeCtx(10_000),
    );
    const rawScore = unhintedSolve.state.series?.rounds[0]?.players['p1']?.finalScore ?? 0;
    expect(p1HintedScore).toBeCloseTo(Math.max(0, rawScore - 10), 6);

    // Private mode suppresses hint.used broadcast
    let priv = setupLiveRoom({ hints: 'private', hardMode: false });
    for (let i = 0; i < 3; i++) {
      priv = reduce(
        priv,
        {
          type: 'guess.submit',
          playerId: 'p1',
          roundIndex: 0,
          guessId: `pg-${i}`,
          word: words[i] ?? 'SLATE',
        },
        makeCtx(5_000 + i * 1_000),
      ).state;
    }
    const privRes = reduce(
      priv,
      { type: 'hint.request', playerId: 'p1', roundIndex: 0 },
      { ...makeCtx(9_000), hint: HINT },
    );
    expect(privRes.events.some((e) => e.type === 'hint.revealed')).toBe(true);
    expect(privRes.events.some((e) => e.type === 'hint.used')).toBe(false);

    // Pro Mode auto-disables hints even when settings.hints is 'on'
    const proState = setupLiveRoom({ hints: 'on', hardMode: true });
    const proRes = reduce(
      proState,
      { type: 'hint.request', playerId: 'p1', roundIndex: 0 },
      { ...makeCtx(5_000), hint: HINT },
    );
    expect(proRes.events[0]).toMatchObject({ type: 'error', code: 'hint_unavailable' });
  });

  it('always emits pattern.revealed synchronously immediately after guess.accepted (zero delay)', () => {
    const instant = setupLiveRoom();
    const res0 = reduce(
      instant,
      { type: 'guess.submit', playerId: 'p1', roundIndex: 0, guessId: 'g1', word: 'SLATE' },
      makeCtx(5_000),
    );
    expect(res0.events[0]?.type).toBe('guess.accepted');
    expect(res0.events[1]?.type).toBe('pattern.revealed');
    expect(res0.state.series?.rounds[0]?.players['p1']?.revealedRows).toBe(1);
    expect(res0.timers.some((t) => t.op === 'schedule' && t.kind === 'sudden_death_end')).toBe(
      false,
    );
  });
});
