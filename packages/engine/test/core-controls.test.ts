import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SUDDEN_DEATH_S,
  READY_COUNTDOWN_MS,
  createRoomState,
  reduce,
  type Ctx,
  type RoomState,
} from '../src/index.js';

const SECRET = { word: 'CRANE', salt: 'salt-0' };
const WRONGS = ['SLATE', 'AUDIO', 'GHOST', 'PLUMB', 'BRINK', 'WORLD'] as const;

function ctx(now: number): Ctx {
  return { now, secret: SECRET, nextCommitment: 'commit-1' };
}

function makeThreePlayerLive(): RoomState {
  let s = createRoomState({
    roomId: 'r1',
    code: 'ABC234',
    hostId: 'p1',
    hostName: 'Alice',
    now: 0,
    settings: { rounds: 1 },
  });
  s = reduce(s, { type: 'player.join', playerId: 'p2', name: 'Bob' }, ctx(10)).state;
  s = reduce(s, { type: 'player.join', playerId: 'p3', name: 'Carol' }, ctx(20)).state;
  s = reduce(
    s,
    {
      type: 'series.start',
      playerId: 'p1',
      seed: 'seed',
      dictVersion: 'd1',
      commitment: 'commit-0',
    },
    ctx(100),
  ).state;
  s = reduce(s, { type: 'timer.ready_end' }, ctx(100 + READY_COUNTDOWN_MS)).state;
  return s;
}

describe('core controls & gameplay upgrades', () => {
  it('defaults suddenDeathS to 120s (2 minutes)', () => {
    const s = createRoomState({
      roomId: 'r1',
      code: 'ABC234',
      hostId: 'p1',
      hostName: 'Alice',
      now: 0,
    });
    expect(DEFAULT_SUDDEN_DEATH_S).toBe(120);
    expect(s.settings.suddenDeathS).toBe(120);
  });

  it('blocks series.start while a lobby player is reconnecting', () => {
    let s = createRoomState({
      roomId: 'r1',
      code: 'ABC234',
      hostId: 'p1',
      hostName: 'Alice',
      now: 0,
    });
    s = reduce(s, { type: 'player.join', playerId: 'p2', name: 'Bob' }, ctx(10)).state;
    s = reduce(s, { type: 'player.join', playerId: 'p3', name: 'Carol' }, ctx(20)).state;
    s = reduce(s, { type: 'player.disconnected', playerId: 'p3' }, ctx(30)).state;

    const blocked = reduce(
      s,
      {
        type: 'series.start',
        playerId: 'p1',
        seed: 's',
        dictVersion: 'd',
        commitment: 'c0',
      },
      ctx(40),
    );
    expect(blocked.state.phase).toBe('LOBBY');
    expect(blocked.events[0]?.type).toBe('error');

    s = reduce(s, { type: 'player.reconnected', playerId: 'p3' }, ctx(50)).state;
    const ok = reduce(
      s,
      {
        type: 'series.start',
        playerId: 'p1',
        seed: 's',
        dictVersion: 'd',
        commitment: 'c0',
      },
      ctx(60),
    );
    expect(ok.state.phase).toBe('ROUND_READY');
    expect(ok.state.readyEndsAt).toBe(60 + READY_COUNTDOWN_MS);
  });

  it('triggers 2m sudden death when more than half of players are out of guesses', () => {
    let s = makeThreePlayerLive();

    // p1 exhausts all 6 guesses (1/3 -> NOT > half)
    for (let i = 0; i < WRONGS.length; i++) {
      const res = reduce(
        s,
        {
          type: 'guess.submit',
          playerId: 'p1',
          roundIndex: 0,
          guessId: `a${i}`,
          word: WRONGS[i] ?? 'SLATE',
        },
        ctx(4_000 + i * 1_000),
      );
      s = res.state;
      expect(res.events.some((e) => e.type === 'sudden_death.started')).toBe(false);
    }
    expect(s.series?.rounds[0]?.players['p1']?.status).toBe('exhausted');

    // p2 exhausts all 6 guesses (2/3 > 1.5 -> triggers 2m sudden death!)
    let sdFired = false;
    for (let i = 0; i < WRONGS.length; i++) {
      const res = reduce(
        s,
        {
          type: 'guess.submit',
          playerId: 'p2',
          roundIndex: 0,
          guessId: `b${i}`,
          word: WRONGS[i] ?? 'SLATE',
        },
        ctx(10_000 + i * 1_000),
      );
      s = res.state;
      if (res.events.some((e) => e.type === 'sudden_death.started')) {
        sdFired = true;
      }
    }
    expect(sdFired).toBe(true);
    expect(s.series?.rounds[0]?.suddenDeathEndsAt).toBe(15_000 + 120_000);
  });

  it('allows host to restart SERIES_COMPLETE -> LOBBY and edit settings again', () => {
    let s = makeThreePlayerLive();
    s = reduce(s, { type: 'timer.hard_cap' }, ctx(250_000)).state;
    expect(s.phase).toBe('ROUND_SETTLED');
    s = reduce(s, { type: 'round.skip_settled', playerId: 'p1' }, ctx(251_000)).state;
    expect(s.phase).toBe('SERIES_COMPLETE');

    // Non-host cannot restart
    const denied = reduce(s, { type: 'series.restart', playerId: 'p2' }, ctx(252_000));
    expect(denied.state.phase).toBe('SERIES_COMPLETE');
    expect(denied.events[0]?.type).toBe('error');

    // Host restarts -> LOBBY, settings editable again
    const restarted = reduce(s, { type: 'series.restart', playerId: 'p1' }, ctx(253_000));
    expect(restarted.state.phase).toBe('LOBBY');
    expect(restarted.state.series).toBeUndefined();
    expect(restarted.events.some((e) => e.type === 'series.restarted')).toBe(true);

    const updated = reduce(
      restarted.state,
      { type: 'settings.update', playerId: 'p1', settings: { rounds: 5, hardMode: true } },
      ctx(254_000),
    );
    expect(updated.state.settings.rounds).toBe(5);
    expect(updated.state.settings.hardMode).toBe(true);
  });

  it('requires unanimous vote from all other players to kick mid-game and settles if done', () => {
    let s = makeThreePlayerLive();

    // Cannot vote to kick yourself
    const self = reduce(
      s,
      { type: 'vote_kick.cast', playerId: 'p1', targetPlayerId: 'p1' },
      ctx(5_000),
    );
    expect(self.events[0]?.type).toBe('error');

    // p1 votes to kick p3 -> 1/2, NOT kicked yet
    const v1 = reduce(
      s,
      { type: 'vote_kick.cast', playerId: 'p1', targetPlayerId: 'p3' },
      ctx(5_100),
    );
    s = v1.state;
    expect(s.players['p3']?.presence).toBe('connected');
    expect(v1.events).toContainEqual({
      type: 'vote_kick.updated',
      targetPlayerId: 'p3',
      votes: ['p1'],
      required: 2,
    });

    // p2 also votes to kick p3 -> 2/2 unanimous -> kicked & marked dnf
    const v2 = reduce(
      s,
      { type: 'vote_kick.cast', playerId: 'p2', targetPlayerId: 'p3' },
      ctx(5_200),
    );
    s = v2.state;
    expect(s.players['p3']?.presence).toBe('abandoned');
    expect(s.series?.rounds[0]?.players['p3']?.status).toBe('dnf');
    expect(v2.events.some((e) => e.type === 'player.kicked' && e.playerId === 'p3')).toBe(true);
    expect(s.kickVotes).toBeUndefined();
  });

  it('emits round.ready with readyEndsAt when advancing between rounds', () => {
    let s = createRoomState({
      roomId: 'r1',
      code: 'ABC234',
      hostId: 'p1',
      hostName: 'Alice',
      now: 0,
      settings: { rounds: 3 },
    });
    s = reduce(s, { type: 'player.join', playerId: 'p2', name: 'Bob' }, ctx(10)).state;
    s = reduce(
      s,
      {
        type: 'series.start',
        playerId: 'p1',
        seed: 's',
        dictVersion: 'd',
        commitment: 'c0',
      },
      ctx(100),
    ).state;
    s = reduce(s, { type: 'timer.ready_end' }, ctx(100 + READY_COUNTDOWN_MS)).state;
    s = reduce(s, { type: 'timer.hard_cap' }, ctx(250_000)).state;
    const next = reduce(s, { type: 'round.skip_settled', playerId: 'p1' }, ctx(251_000));
    expect(next.state.phase).toBe('ROUND_READY');
    expect(next.state.readyEndsAt).toBe(251_000 + READY_COUNTDOWN_MS);
    expect(next.events).toContainEqual({
      type: 'round.ready',
      roundIndex: 1,
      readyEndsAt: 251_000 + READY_COUNTDOWN_MS,
    });
  });

  it('marks players dnf when leaving or timing out during ROUND_READY so round settles immediately', () => {
    let s = createRoomState({
      roomId: 'r1',
      code: '12345',
      hostId: 'p1',
      hostName: 'Alice',
      now: 0,
      settings: { rounds: 1 },
    });
    s = reduce(s, { type: 'player.join', playerId: 'p2', name: 'Bob' }, ctx(10)).state;
    s = reduce(
      s,
      {
        type: 'series.start',
        playerId: 'p1',
        seed: 's',
        dictVersion: 'd',
        commitment: 'c0',
      },
      ctx(100),
    ).state;
    expect(s.phase).toBe('ROUND_READY');

    // p1 leaves during countdown, p2 disconnects and grace expires during countdown
    s = reduce(s, { type: 'player.leave', playerId: 'p1' }, ctx(200)).state;
    s = reduce(s, { type: 'player.disconnected', playerId: 'p2' }, ctx(300)).state;
    s = reduce(s, { type: 'timer.grace_expired', playerId: 'p2' }, ctx(60_300)).state;

    expect(s.series?.rounds[0]?.players['p1']?.status).toBe('dnf');
    expect(s.series?.rounds[0]?.players['p2']?.status).toBe('dnf');

    const started = reduce(s, { type: 'timer.ready_end' }, ctx(60_400));
    expect(started.state.phase).toBe('ROUND_SETTLED');
    expect(started.events.some((e) => e.type === 'round.settled')).toBe(true);
  });

  it('clamps FFA suddenDeathEndsAt to round.hardEndsAt when triggered late', () => {
    const s = makeThreePlayerLive();
    const round = s.series?.rounds[0];
    expect(round).toBeDefined();
    const hardEndsAt = round?.hardEndsAt ?? 0;

    // Solve at hardEndsAt - 40s with 120s suddenDeathS -> must clamp to hardEndsAt, not +120s.
    const res = reduce(
      s,
      { type: 'guess.submit', playerId: 'p1', roundIndex: 0, guessId: 'late-win', word: 'CRANE' },
      ctx(hardEndsAt - 40_000),
    );
    expect(res.state.series?.rounds[0]?.suddenDeathEndsAt).toBe(hardEndsAt);
    expect(res.events).toContainEqual({
      type: 'sudden_death.started',
      roundIndex: 0,
      endsAt: hardEndsAt,
    });
    expect(res.timers).toContainEqual({
      op: 'schedule',
      key: 'round:0:sudden_death_end',
      kind: 'sudden_death_end',
      at: hardEndsAt,
      payload: { roundIndex: 0 },
    });

    // Solve right at hardEndsAt -> do not emit a 0-second sudden_death.started event.
    const atCap = reduce(
      s,
      { type: 'guess.submit', playerId: 'p1', roundIndex: 0, guessId: 'cap-win', word: 'CRANE' },
      ctx(hardEndsAt),
    );
    expect(atCap.state.series?.rounds[0]?.suddenDeathEndsAt).toBeUndefined();
    expect(atCap.events.some((e) => e.type === 'sudden_death.started')).toBe(false);
  });

  it('clamps team mode suddenDeathEndsAt to round.hardEndsAt when triggered late', () => {
    let s = createRoomState({
      roomId: 'r-team',
      code: '24680',
      hostId: 'p1',
      hostName: 'Alice',
      now: 0,
      settings: { mode: 'team', rounds: 1, suddenDeathS: 120 },
    });
    s = reduce(s, { type: 'player.join', playerId: 'p2', name: 'Bob' }, ctx(10)).state;
    s = reduce(
      s,
      {
        type: 'series.start',
        playerId: 'p1',
        seed: 'seed-team',
        dictVersion: 'd1',
        commitment: 'commit-0',
      },
      ctx(100),
    ).state;
    s = reduce(s, { type: 'timer.ready_end' }, ctx(100 + READY_COUNTDOWN_MS)).state;

    const round = s.series?.rounds[0];
    const hardEndsAt = round?.hardEndsAt ?? 0;
    const teamA = round?.teams?.['team_a'];
    const activePid = teamA?.turnOrder[teamA.activeTurnIndex] ?? 'p1';

    const res = reduce(
      s,
      {
        type: 'guess.submit',
        playerId: activePid,
        roundIndex: 0,
        guessId: 'team-late-win',
        word: 'CRANE',
      },
      ctx(hardEndsAt - 45_000),
    );
    expect(res.state.series?.rounds[0]?.suddenDeathEndsAt).toBe(hardEndsAt);
    expect(res.events).toContainEqual({
      type: 'sudden_death.started',
      roundIndex: 0,
      endsAt: hardEndsAt,
    });
  });
});
