import { afterEach, describe, expect, it } from 'vitest';
import { createRoomState } from '@ichnos/engine';
import { projectFor } from '../src/projection.js';
import { createIchnosServer, type IchnosServer } from '../src/server.js';
import { TestWsClient } from './helpers/ws-client.js';

describe('gateway, rooms, idempotency & resync', () => {
  let srv: IchnosServer | undefined;

  afterEach(async () => {
    if (srv !== undefined) {
      await srv.drainAndClose(0);
      srv = undefined;
    }
  });

  it('projectFor strips internal.* and restricts guess.* to owner', () => {
    const state = createRoomState({
      roomId: 'r1',
      code: 'ABC234',
      hostId: 'p1',
      hostName: 'Alice',
      now: 0,
    });
    expect(
      projectFor(
        { type: 'internal.round.secret', roundIndex: 0, word: 'CRANE', salt: 'secret' },
        { playerId: 'p1', role: 'player' },
        state,
        1,
      ),
    ).toBeNull();

    const accepted = {
      type: 'guess.accepted' as const,
      playerId: 'p1',
      roundIndex: 0,
      guessId: 'g1',
      row: 0,
      word: 'CRANE',
      pattern: ['C', 'C', 'C', 'C', 'C'] as const,
      solveMs: 5000,
    };
    expect(projectFor(accepted, { playerId: 'p2', role: 'player' }, state, 2)).toBeNull();
    expect(projectFor(accepted, { playerId: 'p1', role: 'player' }, state, 2)).not.toBeNull();

    const reveal = {
      type: 'pattern.revealed' as const,
      playerId: 'p1',
      roundIndex: 0,
      row: 0,
      pattern: ['A', 'P', 'C', 'A', 'A'] as const,
    };
    // Spectator blocked without allowSpectatorPatternReveal
    expect(projectFor(reveal, { playerId: 'p3', role: 'spectator' }, state, 3)).toBeNull();
    expect(
      projectFor(reveal, { playerId: 'p3', role: 'spectator' }, state, 3, {
        allowSpectatorPatternReveal: true,
      }),
    ).not.toBeNull();
  });

  it('completes two-client lobby handshake with signed cookie, summary endpoint, and cmdId dedupe (E5)', async () => {
    srv = createIchnosServer({ dbPath: ':memory:', logLevel: 'silent', port: 0 });
    await srv.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = srv.app.server.address();
    if (addr === null || typeof addr === 'string') throw new Error('No address');
    const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

    const alice = await TestWsClient.connect(wsUrl);
    const bob = await TestWsClient.connect(wsUrl);

    try {
      expect(alice.sessionCookie).toMatch(/^ichnos_sid=/);
      expect(bob.sessionCookie).toMatch(/^ichnos_sid=/);

      alice.send('room.create', { name: 'Alice' });
      const created = await alice.waitFor((f) => f.type === 'room.created');
      const { roomId, code, resumeToken } = created.payload as {
        roomId: string;
        code: string;
        resumeToken: string;
      };
      expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{6}$/);

      // Summary HTTP endpoint reflects room
      const summaryRes = await srv.app.inject({
        method: 'GET',
        url: `/api/rooms/${code}/summary`,
      });
      expect(summaryRes.statusCode).toBe(200);
      expect(summaryRes.json()).toEqual({
        code,
        phase: 'LOBBY',
        playerCount: 1,
        maxPlayers: 8,
      });

      bob.send('room.join', { code, name: 'Bob' });
      await bob.waitFor((f) => f.type === 'snapshot');
      await alice.waitFor((f) => f.type === 'player.joined');

      alice.send('settings.update', { rounds: 1, revealDelayMs: 0 });
      await bob.waitFor((f) => f.type === 'settings.updated');

      alice.send('series.start', {});
      await alice.waitFor((f) => f.type === 'series.started');

      const room = srv.roomManager.getById(roomId);
      if (room === undefined) throw new Error('Room missing');
      await room.enqueue(() => {
        room.applyEngineEvent({ type: 'timer.ready_end' }, { now: Date.now() });
      });
      await alice.waitFor((f) => f.type === 'round.started');

      const secret = room.getSecretForTest(0);
      const safeWord = secret?.word === 'SLATE' ? 'AUDIO' : 'SLATE';

      // E5: Retry same cmdId x5 -> exactly ONE row consumed, identical responses
      const before = alice.received.length;
      for (let i = 0; i < 5; i++) {
        alice.send(
          'guess.submit',
          { roundIndex: 0, guessId: 'dup-g1', word: safeWord },
          'same-cmd-id-123',
        );
      }
      await alice.waitFor((f) => f.type === 'guess.accepted', 5_000, before);
      // Wait briefly for remaining retried responses
      await new Promise((r) => setTimeout(r, 100));
      const acceptedCount = alice.received
        .slice(before)
        .filter((f) => f.type === 'guess.accepted').length;
      expect(acceptedCount).toBe(5);
      expect(
        room.state.series?.rounds[0]?.players[Object.keys(room.state.players)[0] ?? '']?.rows,
      ).toHaveLength(1);

      // E10: Resume with lastSeq replays missed events
      const aliceCookie = alice.sessionCookie;
      const lastSeq = alice.received[alice.received.length - 1]?.seq ?? 0;
      await alice.close();

      const reconnected = await TestWsClient.connect(wsUrl, aliceCookie);
      try {
        reconnected.send('resume', { roomId, resumeToken, lastSeq: Math.max(0, lastSeq - 1) });
        const replay = await reconnected.waitFor(
          (f) => f.type === 'replay' || f.type === 'snapshot',
        );
        expect(replay.type).toBe('replay');
      } finally {
        await reconnected.close();
      }
    } finally {
      await alice.close();
      await bob.close();
    }
  });

  it('coalesces 50 reactions into burst events and enforces server-side rate limits', async () => {
    srv = createIchnosServer({ dbPath: ':memory:', logLevel: 'silent', port: 0 });
    await srv.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = srv.app.server.address();
    if (addr === null || typeof addr === 'string') throw new Error('No address');
    const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

    const alice = await TestWsClient.connect(wsUrl);
    try {
      alice.send('room.create', { name: 'Alice' });
      await alice.waitFor((f) => f.type === 'room.created');

      for (let i = 0; i < 50; i++) {
        alice.send('reaction.send', { emoji: '🔥' });
      }
      const burst = await alice.waitFor((f) => f.type === 'reaction.burst');
      expect((burst.payload as { count: number }).count).toBe(10); // rate limit 10/s
      const rateLimited = alice.received.filter(
        (f) => f.type === 'error' && (f.payload as { code: string }).code === 'rate_limited',
      );
      expect(rateLimited.length).toBeGreaterThanOrEqual(1);
    } finally {
      await alice.close();
    }
  });

  it('restores state and secrets across restart via SQLite event log replay (E16)', async () => {
    const tmpDb = `/tmp/ichnos-replay-${Date.now()}.sqlite`;
    const srv1 = createIchnosServer({ dbPath: tmpDb, logLevel: 'silent', port: 0 });
    await srv1.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = srv1.app.server.address();
    if (addr === null || typeof addr === 'string') throw new Error('No address');
    const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

    const a = await TestWsClient.connect(wsUrl);
    const b = await TestWsClient.connect(wsUrl);
    let roomId = '';
    let secretWord = '';
    let secretSalt = '';

    try {
      a.send('room.create', { name: 'Alice' });
      const created = await a.waitFor((f) => f.type === 'room.created');
      const cp = created.payload as { roomId: string; code: string };
      roomId = cp.roomId;

      b.send('room.join', { code: cp.code, name: 'Bob' });
      await b.waitFor((f) => f.type === 'snapshot');

      a.send('series.start', {});
      await a.waitFor((f) => f.type === 'series.started');

      const room = srv1.roomManager.getById(roomId);
      if (room === undefined) throw new Error('Missing room');
      await room.enqueue(() => {
        room.applyEngineEvent({ type: 'timer.ready_end' }, { now: Date.now() });
      });
      await a.waitFor((f) => f.type === 'round.started');
      const secret = room.getSecretForTest(0);
      secretWord = secret?.word ?? '';
      secretSalt = secret?.salt ?? '';
    } finally {
      await a.close();
      await b.close();
      await srv1.drainAndClose(0);
    }

    // Boot fresh server pointing at same SQLite file
    srv = createIchnosServer({ dbPath: tmpDb, logLevel: 'silent', port: 0 });
    const restoredRoom = srv.roomManager.getById(roomId);
    expect(restoredRoom).toBeDefined();
    expect(restoredRoom?.state.phase).toBe('ROUND_LIVE');
    expect(restoredRoom?.getSecretForTest(0)?.word).toBe(secretWord);
    expect(restoredRoom?.getSecretForTest(0)?.salt).toBe(secretSalt);
  });
});
