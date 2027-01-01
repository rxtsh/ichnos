import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  PRESENCE_GRACE_MS,
  READY_COUNTDOWN_MS,
  SCORING_CONFIG,
  createRoomState,
  reduce,
  referenceMsForTier,
  scoringModeKey,
  type Ctx,
  type DomainEvent,
  type PlayerId,
  type RoomState,
  type TeamId,
} from '../src/index.js';

const SECRET_0 = { word: 'CRANE', salt: 'salt-t0' };
const SECRET_1 = { word: 'TRACE', salt: 'salt-t1' };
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
    nextCommitment: 'commit-next',
    isValidWord: (w) => DICT.has(w),
    ...overrides,
  };
}

function setupTeamLive(
  playerCount: 2 | 4 | 6,
  options: {
    rounds?: 1 | 3 | 5;
    hardMode?: boolean;
    turnTimeoutS?: 20 | 30 | 45;
    seed?: string;
  } = {},
): RoomState {
  const players = Array.from({ length: playerCount }, (_, i) => `p${i + 1}`);
  let s = createRoomState({
    roomId: 'team-room',
    code: '54321',
    hostId: players[0] ?? 'p1',
    hostName: 'P1',
    now: 0,
    settings: {
      mode: 'ffa',
      rounds: options.rounds ?? 3,
      difficulty: 'standard',
      hints: 'on',
      hardMode: options.hardMode ?? false,
      suddenDeathS: 30,
      turnTimeoutS: options.turnTimeoutS ?? 30,
    },
  });
  for (let i = 1; i < players.length; i++) {
    const pid = players[i];
    if (pid === undefined) continue;
    s = reduce(s, { type: 'player.join', playerId: pid, name: `P${i + 1}` }, makeCtx(i * 10)).state;
  }
  s = reduce(
    s,
    { type: 'settings.update', playerId: 'p1', settings: { mode: 'team' } },
    makeCtx(100),
  ).state;
  s = reduce(
    s,
    {
      type: 'series.start',
      playerId: 'p1',
      seed: options.seed ?? 'team-seed-0001',
      dictVersion: 'd1',
      commitment: 'commit-0',
    },
    makeCtx(200),
  ).state;
  s = reduce(s, { type: 'timer.ready_end' }, makeCtx(200 + READY_COUNTDOWN_MS)).state;
  return s;
}

describe('Team Mode engine, quotas, rotation & T1-T12 (§12)', () => {
  it('blocks odd counts and 4v4 (>6) with invalid_team_size', () => {
    let s = createRoomState({
      roomId: 'r1',
      code: '11111',
      hostId: 'p1',
      hostName: 'P1',
      now: 0,
    });

    // 1 player (odd)
    const odd1 = reduce(
      s,
      { type: 'settings.update', playerId: 'p1', settings: { mode: 'team' } },
      makeCtx(10),
    );
    expect(odd1.events).toContainEqual({
      type: 'error',
      playerId: 'p1',
      code: 'invalid_team_size',
      message: 'team mode needs 2, 4, or 6 players',
    });

    // 3 players (odd)
    s = reduce(s, { type: 'player.join', playerId: 'p2', name: 'P2' }, makeCtx(20)).state;
    s = reduce(s, { type: 'player.join', playerId: 'p3', name: 'P3' }, makeCtx(30)).state;
    const odd3 = reduce(
      s,
      { type: 'settings.update', playerId: 'p1', settings: { mode: 'team' } },
      makeCtx(40),
    );
    expect(odd3.events[0]?.type).toBe('error');

    // 8 players (4v4 unsupported)
    for (let i = 4; i <= 8; i++) {
      s = reduce(
        s,
        { type: 'player.join', playerId: `p${i}`, name: `P${i}` },
        makeCtx(i * 10),
      ).state;
    }
    const eight = reduce(
      s,
      { type: 'settings.update', playerId: 'p1', settings: { mode: 'team' } },
      makeCtx(100),
    );
    expect(eight.events).toContainEqual({
      type: 'error',
      playerId: 'p1',
      code: 'invalid_team_size',
      message: 'team mode needs 2, 4, or 6 players',
    });
  });

  it('supports 1v1, 2v2, and 3v3 quotas, Scoring v3 mode keys/par times, and round-to-round rotation', () => {
    // Mode keys & team par times (Scoring v3)
    expect(SCORING_CONFIG.scoringVersion).toBe(3);
    expect(scoringModeKey('ffa', 4)).toBe('ffa');
    expect(scoringModeKey('team', 2)).toBe('team_1v1');
    expect(scoringModeKey('team', 4)).toBe('team_2v2');
    expect(scoringModeKey('team', 6)).toBe('team_3v3');
    expect(referenceMsForTier('easy', 'team_2v2')).toBe(95_000);
    expect(referenceMsForTier('medium', 'team_2v2')).toBe(115_000);
    expect(referenceMsForTier('hard', 'team_2v2')).toBe(150_000);

    // 1v1: cap 6 each
    const duel = setupTeamLive(2, { rounds: 1 });
    expect(duel.series?.rounds[0]?.scoring?.modeKey).toBe('team_1v1');
    expect(duel.series?.rounds[0]?.scoring?.referenceMs).toBe(115_000);
    for (const tid of ['team_a', 'team_b'] as const) {
      const team = duel.series?.rounds[0]?.teams?.[tid];
      expect(team?.turnOrder).toHaveLength(1);
      const only = team?.turnOrder[0] ?? '';
      expect(team?.quotas[only]?.cap).toBe(6);
    }

    // 3v3: cap 2 each
    const threeVThree = setupTeamLive(6, { rounds: 1 });
    expect(threeVThree.series?.rounds[0]?.scoring?.modeKey).toBe('team_3v3');
    for (const tid of ['team_a', 'team_b'] as const) {
      const team = threeVThree.series?.rounds[0]?.teams?.[tid];
      expect(team?.turnOrder).toHaveLength(3);
      for (const pid of team?.turnOrder ?? []) {
        expect(team?.quotas[pid]?.cap).toBe(2);
      }
    }

    // 2v2: cap 3 each, rotation shifts by 1 each round
    let s = setupTeamLive(4, { rounds: 3 });
    const r0OrderA = s.series?.rounds[0]?.teams?.team_a.turnOrder;
    expect(r0OrderA).toHaveLength(2);
    for (const pid of r0OrderA ?? []) {
      expect(s.series?.rounds[0]?.teams?.team_a.quotas[pid]?.cap).toBe(3);
    }

    s = reduce(s, { type: 'timer.hard_cap' }, makeCtx(250_000)).state;
    s = reduce(s, { type: 'round.skip_settled', playerId: 'p1' }, makeCtx(251_000)).state;
    s = reduce(
      s,
      { type: 'timer.ready_end' },
      makeCtx(251_000 + READY_COUNTDOWN_MS, { secret: SECRET_1 }),
    ).state;
    const r1OrderA = s.series?.rounds[1]?.teams?.team_a.turnOrder;
    expect(r1OrderA).toEqual([r0OrderA?.[1], r0OrderA?.[0]]);
  });

  it('allows host to swap lobby pairs and locks teams after series.start', () => {
    let s = createRoomState({
      roomId: 'r1',
      code: '22222',
      hostId: 'p1',
      hostName: 'P1',
      now: 0,
    });
    for (let i = 2; i <= 4; i++) {
      s = reduce(
        s,
        { type: 'player.join', playerId: `p${i}`, name: `P${i}` },
        makeCtx(i * 10),
      ).state;
    }
    s = reduce(
      s,
      { type: 'settings.update', playerId: 'p1', settings: { mode: 'team' } },
      makeCtx(50),
    ).state;
    // Default alternating: p1->a, p2->b, p3->a, p4->b
    expect(s.lobbyTeams?.['p1']).toBe('team_a');
    expect(s.lobbyTeams?.['p2']).toBe('team_b');

    const swapped = reduce(
      s,
      { type: 'teams.swap', playerId: 'p1', playerA: 'p1', playerB: 'p2' },
      makeCtx(60),
    );
    expect(swapped.state.lobbyTeams?.['p1']).toBe('team_b');
    expect(swapped.state.lobbyTeams?.['p2']).toBe('team_a');
    expect(swapped.events[0]?.type).toBe('teams.updated');

    const started = reduce(
      swapped.state,
      {
        type: 'series.start',
        playerId: 'p1',
        seed: 'swap-seed',
        dictVersion: 'd1',
        commitment: 'c0',
      },
      makeCtx(70),
    );
    const locked = reduce(
      started.state,
      { type: 'teams.swap', playerId: 'p1', playerA: 'p1', playerB: 'p2' },
      makeCtx(80),
    );
    expect(locked.events[0]?.type).toBe('error');
    if (locked.events[0]?.type === 'error') {
      expect(locked.events[0].code).toBe('teams_locked');
    }
  });

  it('enforces team-level duplicates, hard mode, zero-delay reveal, and T11/T12 without burning turn', () => {
    let s = setupTeamLive(4, { rounds: 1, hardMode: true });
    const teamA = s.series?.rounds[0]?.teams?.team_a;
    if (teamA === undefined) throw new Error('Missing team_a');
    const first = teamA.turnOrder[0] ?? '';
    const second = teamA.turnOrder[1] ?? '';

    // T11: out-of-turn submission rejected cleanly
    const oot = reduce(
      s,
      { type: 'guess.submit', playerId: second, roundIndex: 0, guessId: 'g-oot', word: 'TRACE' },
      makeCtx(4_000),
    );
    expect(oot.events).toContainEqual({
      type: 'guess.rejected',
      playerId: second,
      roundIndex: 0,
      guessId: 'g-oot',
      code: 'not_your_turn',
    });

    // Rejected guess (not in dict) does NOT consume quota or advance turn
    const bad = reduce(
      s,
      { type: 'guess.submit', playerId: first, roundIndex: 0, guessId: 'g-bad', word: 'ZZZZZ' },
      makeCtx(4_100),
    );
    expect(bad.events[0]?.type).toBe('guess.rejected');
    expect(bad.state.series?.rounds[0]?.teams?.team_a.activeTurnIndex).toBe(0);
    expect(bad.state.series?.rounds[0]?.teams?.team_a.quotas[first]?.used).toBe(0);

    // Accepted guess by first -> pattern.revealed synchronous immediately after guess.accepted
    const ok1 = reduce(
      s,
      { type: 'guess.submit', playerId: first, roundIndex: 0, guessId: 'g1', word: 'TRACE' },
      makeCtx(4_500),
    );
    expect(ok1.events[0]?.type).toBe('guess.accepted');
    expect(ok1.events[1]?.type).toBe('pattern.revealed');
    expect(ok1.events[2]?.type).toBe('turn.changed');
    s = ok1.state;
    expect(s.series?.rounds[0]?.teams?.team_a.board[0]?.submitterId).toBe(first);

    // Team-level duplicate rejected without burning second's turn
    const dup = reduce(
      s,
      { type: 'guess.submit', playerId: second, roundIndex: 0, guessId: 'g-dup', word: 'TRACE' },
      makeCtx(5_000),
    );
    expect(dup.events[0]).toMatchObject({ type: 'guess.rejected', code: 'duplicate_guess' });
    expect(dup.state.series?.rounds[0]?.teams?.team_a.activeTurnIndex).toBe(1);

    // Team-level hard mode violation rejected without burning second's turn
    const hm = reduce(
      s,
      { type: 'guess.submit', playerId: second, roundIndex: 0, guessId: 'g-hm', word: 'GHOST' },
      makeCtx(5_100),
    );
    expect(hm.events[0]).toMatchObject({ type: 'guess.rejected', code: 'hard_mode_violation' });
    expect(hm.state.series?.rounds[0]?.teams?.team_a.activeTurnIndex).toBe(1);

    // Solve by second uses submitting player's RTT credit and records solvedBy
    const solve = reduce(
      s,
      { type: 'guess.submit', playerId: second, roundIndex: 0, guessId: 'g-win', word: 'CRANE' },
      makeCtx(10_000, { rttCreditMs: 120 }),
    );
    const settledTeam = solve.state.series?.rounds[0]?.teams?.team_a;
    expect(settledTeam?.status).toBe('solved');
    expect(settledTeam?.solvedBy).toBe(second);
    expect(settledTeam?.board[1]?.solveMs).toBe(10_000 - 120 - (200 + READY_COUNTDOWN_MS));
    expect(solve.events.some((e) => e.type === 'team.solved' && e.solvedBy === second)).toBe(true);
  });

  it('handles T1-T7 disconnect, reconnect, timeout, quota transfer, and T12 quota_exhausted', () => {
    let s = setupTeamLive(4, { rounds: 1, turnTimeoutS: 30 });
    const teamA = s.series?.rounds[0]?.teams?.team_a;
    if (teamA === undefined) throw new Error('Missing team_a');
    const a1 = teamA.turnOrder[0] ?? '';
    const a2 = teamA.turnOrder[1] ?? '';
    const initialEndsAt = teamA.turnEndsAt;

    // T1 & T2: active disconnects and reconnects before timeout -> keeps turn & turnEndsAt
    s = reduce(s, { type: 'player.disconnected', playerId: a1 }, makeCtx(5_000)).state;
    expect(s.series?.rounds[0]?.teams?.team_a.turnEndsAt).toBe(initialEndsAt);
    s = reduce(s, { type: 'player.reconnected', playerId: a1 }, makeCtx(7_000)).state;
    expect(s.series?.rounds[0]?.teams?.team_a.activeTurnIndex).toBe(0);
    expect(s.series?.rounds[0]?.teams?.team_a.turnEndsAt).toBe(initialEndsAt);

    // T3: stale timeout before turnEndsAt is ignored (race guard)
    const staleTimeout = reduce(
      s,
      { type: 'timer.turn_timeout', teamId: 'team_a' },
      makeCtx(10_000),
    );
    expect(staleTimeout.events).toHaveLength(0);
    expect(staleTimeout.state.series?.rounds[0]?.teams?.team_a.activeTurnIndex).toBe(0);

    // T3: timeout passes turn to a2, preserves a1 quota, increments skipped
    s = reduce(s, { type: 'player.disconnected', playerId: a1 }, makeCtx(8_000)).state;
    const timeout = reduce(s, { type: 'timer.turn_timeout', teamId: 'team_a' }, makeCtx(33_200));
    expect(timeout.events[0]).toMatchObject({
      type: 'turn.skipped',
      playerId: a1,
      reason: 'timeout',
    });
    s = timeout.state;
    expect(s.series?.rounds[0]?.teams?.team_a.activeTurnIndex).toBe(1);
    expect(s.series?.rounds[0]?.teams?.team_a.quotas[a1]).toEqual({ cap: 3, used: 0, skipped: 1 });

    // Reconnect after timeout -> re-enters rotation, does NOT reclaim active turn
    s = reduce(s, { type: 'player.reconnected', playerId: a1 }, makeCtx(35_000)).state;
    expect(s.series?.rounds[0]?.teams?.team_a.activeTurnIndex).toBe(1);

    // Exhaust a2's 3 guesses via alternating turns -> T12 quota_exhausted
    const words = ['SLATE', 'AUDIO', 'GHOST', 'PLUMB', 'BRINK', 'WORLD'] as const;
    for (let i = 0; i < 6; i++) {
      const actor =
        s.series?.rounds[0]?.teams?.team_a.turnOrder[
          s.series.rounds[0].teams.team_a.activeTurnIndex
        ];
      if (actor === undefined) break;
      if (i === 5) {
        // Test T12 on a2 (already used 3) right before a1 makes the 6th team guess
        const ex = reduce(
          s,
          { type: 'guess.submit', playerId: a2, roundIndex: 0, guessId: 'g-qex', word: 'STONE' },
          makeCtx(40_000 + i * 100),
        );
        expect(ex.events[0]).toMatchObject({ type: 'guess.rejected', code: 'quota_exhausted' });
        break;
      }
      s = reduce(
        s,
        {
          type: 'guess.submit',
          playerId: actor,
          roundIndex: 0,
          guessId: `g-${i}`,
          word: words[i] ?? 'STONE',
        },
        makeCtx(36_000 + i * 100),
      ).state;
    }

    // T6 & T7: fresh 2v2 where a1 abandons -> quota transfers to a2; then a2 abandons -> team_a dnf
    let s2 = setupTeamLive(4, { rounds: 1 });
    const ta2 = s2.series?.rounds[0]?.teams?.team_a;
    if (ta2 === undefined) throw new Error('Missing team_a');
    const pFirst = ta2.turnOrder[0] ?? '';
    const pSecond = ta2.turnOrder[1] ?? '';

    s2 = reduce(s2, { type: 'player.disconnected', playerId: pFirst }, makeCtx(5_000)).state;
    const grace1 = reduce(
      s2,
      { type: 'timer.grace_expired', playerId: pFirst },
      makeCtx(5_000 + PRESENCE_GRACE_MS),
    );
    expect(grace1.events).toContainEqual({
      type: 'quota.transferred',
      roundIndex: 0,
      teamId: 'team_a',
      from: pFirst,
      to: [pSecond],
      amount: 3,
    });
    expect(grace1.state.series?.rounds[0]?.teams?.team_a.quotas[pSecond]?.cap).toBe(6);
    expect(grace1.state.series?.rounds[0]?.teams?.team_a.activeTurnIndex).toBe(1);

    // Second teammate leaves -> team_a marked dnf
    const left2 = reduce(
      grace1.state,
      { type: 'player.leave', playerId: pSecond },
      makeCtx(70_000),
    );
    expect(left2.state.series?.rounds[0]?.teams?.team_a.status).toBe('dnf');
  });

  it('syncs lobbyTeams on series.restart, join/leave transitions, and LOBBY abandon/reconnect', () => {
    // 1. 2-player team lobby: P2 disconnects & grace expires in LOBBY -> teams cleared;
    //    P2 reconnects while still in LOBBY -> restored as player, teams rebuilt, mode selectable.
    let s = createRoomState({
      roomId: 'r-sync',
      code: '77777',
      hostId: 'p1',
      hostName: 'P1',
      now: 0,
    });
    s = reduce(s, { type: 'player.join', playerId: 'p2', name: 'P2' }, makeCtx(10)).state;
    s = reduce(
      s,
      { type: 'settings.update', playerId: 'p1', settings: { mode: 'team', rounds: 1 } },
      makeCtx(20),
    ).state;
    expect(s.lobbyTeams).toEqual({ p1: 'team_a', p2: 'team_b' });

    s = reduce(s, { type: 'player.disconnected', playerId: 'p2' }, makeCtx(30)).state;
    const graceInLobby = reduce(
      s,
      { type: 'timer.grace_expired', playerId: 'p2' },
      makeCtx(30 + PRESENCE_GRACE_MS),
    );
    expect(graceInLobby.state.lobbyTeams).toBeUndefined();
    expect(graceInLobby.events).toContainEqual({ type: 'teams.updated', lobbyTeams: {} });

    const backInLobby = reduce(
      graceInLobby.state,
      { type: 'player.reconnected', playerId: 'p2' },
      makeCtx(35 + PRESENCE_GRACE_MS),
    );
    expect(backInLobby.state.players['p2']?.role).toBe('player');
    expect(backInLobby.state.lobbyTeams).toEqual({ p1: 'team_a', p2: 'team_b' });
    expect(backInLobby.state.teamLabels).toBeDefined();
    expect(backInLobby.state.teamLabels?.team_a).not.toBe(backInLobby.state.teamLabels?.team_b);
    expect(backInLobby.state.teamLabels?.team_a).not.toMatch(/[■□]/);
    expect(backInLobby.state.teamLabels?.team_b).not.toMatch(/[■□]/);
    expect(backInLobby.events).toContainEqual({
      type: 'teams.updated',
      lobbyTeams: { p1: 'team_a', p2: 'team_b' },
      teamLabels: backInLobby.state.teamLabels,
    });

    // 2. 3rd player joins team lobby -> lobbyTeams cleared cleanly; leaves -> restored.
    const join3 = reduce(
      backInLobby.state,
      { type: 'player.join', playerId: 'p3', name: 'P3' },
      makeCtx(70_000),
    );
    expect(join3.state.lobbyTeams).toBeUndefined();
    expect(join3.events).toContainEqual({ type: 'teams.updated', lobbyTeams: {} });

    const leave3 = reduce(join3.state, { type: 'player.leave', playerId: 'p3' }, makeCtx(71_000));
    expect(leave3.state.lobbyTeams).toEqual({ p1: 'team_a', p2: 'team_b' });
    expect(leave3.events).toContainEqual({
      type: 'teams.updated',
      lobbyTeams: { p1: 'team_a', p2: 'team_b' },
      teamLabels: leave3.state.teamLabels,
    });

    // 3. Start 2-player team series, 2 spectators join mid-series, finish, restart ->
    //    all 4 promoted players get valid lobbyTeams included in series.restarted.
    let match = reduce(
      leave3.state,
      {
        type: 'series.start',
        playerId: 'p1',
        seed: 'restart-sync-1',
        dictVersion: 'd1',
        commitment: 'c0',
      },
      makeCtx(72_000),
    ).state;
    match = reduce(match, { type: 'timer.ready_end' }, makeCtx(72_000 + READY_COUNTDOWN_MS)).state;
    match = reduce(
      match,
      { type: 'player.join', playerId: 'p3', name: 'P3' },
      makeCtx(76_000),
    ).state;
    match = reduce(
      match,
      { type: 'player.join', playerId: 'p4', name: 'P4' },
      makeCtx(76_100),
    ).state;
    match = reduce(match, { type: 'timer.hard_cap' }, makeCtx(320_000)).state;
    match = reduce(match, { type: 'round.skip_settled', playerId: 'p1' }, makeCtx(321_000)).state;
    expect(match.phase).toBe('SERIES_COMPLETE');

    const restarted = reduce(match, { type: 'series.restart', playerId: 'p1' }, makeCtx(322_000));
    expect(restarted.state.phase).toBe('LOBBY');
    expect(restarted.state.lobbyTeams).toBeDefined();
    expect(Object.keys(restarted.state.lobbyTeams ?? {}).sort()).toEqual(['p1', 'p2', 'p3', 'p4']);
    const teamCounts = Object.values(restarted.state.lobbyTeams ?? {}).reduce<
      Record<string, number>
    >((acc, tid) => ({ ...acc, [tid]: (acc[tid] ?? 0) + 1 }), {});
    expect(teamCounts).toEqual({ team_a: 2, team_b: 2 });
    const restartEvent = restarted.events.find((e) => e.type === 'series.restarted');
    expect(restartEvent?.type).toBe('series.restarted');
    if (restartEvent?.type === 'series.restarted') {
      expect(restartEvent.lobbyTeams).toEqual(restarted.state.lobbyTeams);
      expect(restartEvent.teamLabels).toEqual(restarted.state.teamLabels);
    }

    // Starting a 2nd team series with the restarted lobby succeeds cleanly.
    const match2 = reduce(
      restarted.state,
      {
        type: 'series.start',
        playerId: 'p1',
        seed: 'restart-sync-2',
        dictVersion: 'd1',
        commitment: 'c1',
      },
      makeCtx(323_000),
    );
    expect(match2.state.phase).toBe('ROUND_READY');
    expect(match2.state.series?.teams).toHaveLength(2);

    // Joining an empty lobby transfers hostId to the new joiner.
    let emptyLobby = createRoomState({
      roomId: 'r-empty',
      code: '88888',
      hostId: 'old-host',
      hostName: 'Old',
      now: 0,
    });
    emptyLobby = reduce(
      emptyLobby,
      { type: 'player.leave', playerId: 'old-host' },
      makeCtx(10),
    ).state;
    expect(Object.keys(emptyLobby.players)).toHaveLength(0);
    const rejoin = reduce(
      emptyLobby,
      { type: 'player.join', playerId: 'new-host', name: 'New' },
      makeCtx(20),
    );
    expect(rejoin.state.hostId).toBe('new-host');
    expect(rejoin.events).toContainEqual({ type: 'host.changed', hostId: 'new-host' });
  });

  it('preserves all Team Mode invariants and byte-for-byte replay determinism (fast-check)', () => {
    const WORDS = [
      'CRANE',
      'TRACE',
      'SLATE',
      'AUDIO',
      'GHOST',
      'PLUMB',
      'BRINK',
      'STONE',
      'BAD',
    ] as const;
    const stepArb = fc.record({
      dt: fc.integer({ min: 0, max: 35_000 }),
      rttCreditMs: fc.integer({ min: 0, max: 250 }),
      event: fc.oneof(
        fc.record({
          type: fc.constant('guess.submit' as const),
          playerId: fc.constantFrom('p1', 'p2', 'p3', 'p4', 'p5', 'p6'),
          roundIndex: fc.integer({ min: 0, max: 1 }),
          guessId: fc.constantFrom('g1', 'g2', 'g3', 'g4'),
          word: fc.constantFrom(...WORDS),
        }),
        fc.record({
          type: fc.constant('timer.turn_timeout' as const),
          teamId: fc.constantFrom('team_a' as TeamId, 'team_b' as TeamId),
        }),
        fc.record({
          type: fc.constant('player.disconnected' as const),
          playerId: fc.constantFrom('p1', 'p2', 'p3', 'p4', 'p5', 'p6'),
        }),
        fc.record({
          type: fc.constant('player.reconnected' as const),
          playerId: fc.constantFrom('p1', 'p2', 'p3', 'p4', 'p5', 'p6'),
        }),
        fc.record({
          type: fc.constant('timer.grace_expired' as const),
          playerId: fc.constantFrom('p1', 'p2', 'p3', 'p4', 'p5', 'p6'),
        }),
      ),
    });

    fc.assert(
      fc.property(
        fc.constantFrom(2 as const, 4 as const, 6 as const),
        fc.boolean(),
        fc.string({ minLength: 4, maxLength: 16 }),
        fc.array(stepArb, { minLength: 1, maxLength: 50 }),
        (playerCount, hardMode, seed, steps) => {
          const initial = setupTeamLive(playerCount, { rounds: 1, hardMode, seed });
          let state = initial;
          let now = 200 + READY_COUNTDOWN_MS;
          const capIncreases = new Map<PlayerId, number>();
          const log: { event: DomainEvent; ctx: Ctx }[] = [];

          for (const step of steps) {
            now += step.dt;
            const ctx: Ctx = {
              now,
              secret: SECRET_0,
              rttCreditMs: step.rttCreditMs,
              isValidWord: (w) => DICT.has(w),
            };
            const prevRound = state.series?.rounds[0];
            const res = reduce(state, step.event, ctx);
            log.push({ event: step.event, ctx });

            for (const ev of res.events) {
              if (ev.type === 'quota.transferred') {
                for (const rid of ev.to) {
                  capIncreases.set(rid, (capIncreases.get(rid) ?? 0) + ev.amount);
                }
              }
            }

            // Rejected guess never advances turn or consumes quota
            if (
              step.event.type === 'guess.submit' &&
              res.events[0]?.type === 'guess.rejected' &&
              prevRound?.teams !== undefined
            ) {
              for (const tid of ['team_a', 'team_b'] as const) {
                expect(res.state.series?.rounds[0]?.teams?.[tid].activeTurnIndex).toBe(
                  prevRound.teams[tid].activeTurnIndex,
                );
                expect(res.state.series?.rounds[0]?.teams?.[tid].board.length).toBe(
                  prevRound.teams[tid].board.length,
                );
              }
            }

            state = res.state;
            const round = state.series?.rounds[0];
            if (round?.teams === undefined) continue;

            for (const tid of ['team_a', 'team_b'] as const) {
              const team = round.teams[tid];
              const usedSum = Object.values(team.quotas).reduce((acc, q) => acc + q.used, 0);
              expect(usedSum).toBe(team.board.length);
              expect(team.revealedRows).toBe(team.board.length);

              const baseCap = 6 / team.turnOrder.length;
              for (const [pid, q] of Object.entries(team.quotas)) {
                expect(q.used).toBeLessThanOrEqual(q.cap);
                expect(q.cap).toBeLessThanOrEqual(baseCap + (capIncreases.get(pid) ?? 0));
              }

              if (team.status === 'racing') {
                const holder = team.turnOrder[team.activeTurnIndex];
                expect(holder).toBeDefined();
                const holderInfo = holder !== undefined ? state.players[holder] : undefined;
                const holderQuota = holder !== undefined ? team.quotas[holder] : undefined;
                expect(holderInfo?.role).toBe('player');
                expect(holderInfo?.presence).not.toBe('abandoned');
                expect((holderQuota?.used ?? 0) < (holderQuota?.cap ?? 0)).toBe(true);
              }
            }
          }

          // Byte-for-byte replay determinism
          let replayed = initial;
          for (const entry of log) {
            replayed = reduce(replayed, entry.event, entry.ctx).state;
          }
          expect(JSON.stringify(replayed)).toBe(JSON.stringify(state));
        },
      ),
      { numRuns: 2_000 },
    );
  }, 30_000);
});
