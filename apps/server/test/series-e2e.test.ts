import { afterEach, describe, expect, it } from 'vitest';
import { createIchnosServer, type IchnosServer } from '../src/server.js';
import { TestWsClient } from './helpers/ws-client.js';

describe('end-to-end WS series, timing, reconnect & chat (Phases 4, 5, 6, 8)', () => {
  let srv: IchnosServer | undefined;

  afterEach(async () => {
    if (srv !== undefined) {
      await srv.drainAndClose(0);
      srv = undefined;
    }
  });

  it('Phase 4: 3 clients complete a single round with measured reveal delay (±150ms) and sudden death', async () => {
    srv = createIchnosServer({ dbPath: ':memory:', logLevel: 'silent', port: 0 });
    await srv.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = srv.app.server.address();
    if (addr === null || typeof addr === 'string') throw new Error('No address');
    const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

    const p1 = await TestWsClient.connect(wsUrl);
    const p2 = await TestWsClient.connect(wsUrl);
    const p3 = await TestWsClient.connect(wsUrl);

    try {
      p1.send('room.create', { name: 'Alice' });
      const created = await p1.waitFor((f) => f.type === 'room.created');
      const { roomId, code } = created.payload as { roomId: string; code: string };

      p2.send('room.join', { code, name: 'Bob' });
      await p2.waitFor((f) => f.type === 'snapshot');
      p3.send('room.join', { code, name: 'Carol' });
      await p3.waitFor((f) => f.type === 'snapshot');

      // Use 2000ms reveal delay so the test measures real timer jitter within ±150ms quickly.
      p1.send('settings.update', { rounds: 1, revealDelayMs: 2000, suddenDeathS: 30 });
      await p3.waitFor((f) => f.type === 'settings.updated');

      p1.send('series.start', {});
      await p1.waitFor((f) => f.type === 'series.started');

      const room = srv.roomManager.getById(roomId);
      if (room === undefined) throw new Error('Room missing');
      await room.enqueue(() => {
        room.applyEngineEvent({ type: 'timer.ready_end' }, { now: Date.now() });
      });
      await p2.waitFor((f) => f.type === 'round.started');

      const secret = room.getSecretForTest(0);
      if (secret === undefined) throw new Error('Secret missing');
      const probe = secret.word === 'SLATE' ? 'AUDIO' : 'SLATE';

      // Measure reveal delay on p2 when p1 submits a non-winning guess
      const sentAt = Date.now();
      p1.send('guess.submit', { roundIndex: 0, guessId: 'p1-g1', word: probe });
      const reveal = await p2.waitFor((f) => f.type === 'pattern.revealed', 5_000);
      const elapsed = Date.now() - sentAt;

      expect(Math.abs(elapsed - 2000)).toBeLessThanOrEqual(150);
      expect(JSON.stringify(reveal)).not.toContain(probe);

      // p2 solves -> sudden_death.started fires
      p2.send('guess.submit', { roundIndex: 0, guessId: 'p2-solve', word: secret.word });
      const sd = await p3.waitFor((f) => f.type === 'sudden_death.started');
      expect((sd.payload as { endsAt: number }).endsAt).toBeGreaterThan(Date.now());

      // E9: p3 disconnects and reconnects during ROUND_SETTLED
      const p3Cookie = p3.sessionCookie;
      await room.enqueue(() => {
        room.applyEngineEvent(
          { type: 'timer.sudden_death_end' },
          { now: Date.now(), secret: { word: secret.word, salt: secret.salt } },
        );
      });
      await p1.waitFor((f) => f.type === 'round.settled');
      await p3.close();

      const p3Back = await TestWsClient.connect(wsUrl, p3Cookie);
      try {
        p3Back.send('room.join', { code, name: 'Carol' });
        const snap = await p3Back.waitFor((f) => f.type === 'snapshot');
        const round0 = (snap.payload as { series: { rounds: { settled?: { word: string } }[] } })
          .series.rounds[0];
        expect(round0?.settled?.word).toBe(secret.word);
      } finally {
        await p3Back.close();
      }
    } finally {
      await p1.close();
      await p2.close();
      await p3.close();
    }
  }, 15_000);

  it('Phase 6 & 8: enforces chat rate limit (5 per 10s), spectator exclusion (E13), and host migration (E12)', async () => {
    srv = createIchnosServer({ dbPath: ':memory:', logLevel: 'silent', port: 0 });
    await srv.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = srv.app.server.address();
    if (addr === null || typeof addr === 'string') throw new Error('No address');
    const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

    const host = await TestWsClient.connect(wsUrl);
    const p2 = await TestWsClient.connect(wsUrl);
    const spec = await TestWsClient.connect(wsUrl);

    try {
      host.send('room.create', { name: 'Host' });
      const created = await host.waitFor((f) => f.type === 'room.created');
      const { roomId, code } = created.payload as { roomId: string; code: string };
      const hostId = (created.payload as { playerId: string }).playerId;

      p2.send('room.join', { code, name: 'Bob' });
      const p2Snap = await p2.waitFor((f) => f.type === 'snapshot');
      const p2Id = (p2Snap.payload as { you: { playerId: string } }).you.playerId;

      // Chat rate limit: 5 allowed per 10s, 6th rejected
      for (let i = 0; i < 6; i++) {
        host.send('chat.send', { text: `msg ${i}` });
      }
      await host.waitFor(
        (f) => f.type === 'error' && (f.payload as { code: string }).code === 'rate_limited',
      );
      await p2.waitFor(
        (f) => f.type === 'chat.message' && (f.payload as { text: string }).text === 'msg 4',
      );
      const chatMsgs = p2.received.filter((f) => f.type === 'chat.message');
      expect(chatMsgs.length).toBe(5);

      host.send('series.start', {});
      await host.waitFor((f) => f.type === 'series.started');

      // E13: mid-series joiner is spectator
      spec.send('room.join', { code, name: 'Spec' });
      const specSnap = await spec.waitFor((f) => f.type === 'snapshot');
      expect((specSnap.payload as { you: { role: string } }).you.role).toBe('spectator');

      // E12: host leaves mid-series -> host migrates to Bob without reclaim
      const room = srv.roomManager.getById(roomId);
      if (room === undefined) throw new Error('Room missing');
      host.send('room.leave', {});
      await p2.waitFor((f) => f.type === 'host.changed');
      expect(room.state.hostId).toBe(p2Id);
      expect(room.state.hostId).not.toBe(hostId);
    } finally {
      await host.close();
      await p2.close();
      await spec.close();
    }
  });

  it('Phase 5: broadcasts server.draining on graceful shutdown (E15)', async () => {
    const localSrv = createIchnosServer({ dbPath: ':memory:', logLevel: 'silent', port: 0 });
    await localSrv.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = localSrv.app.server.address();
    if (addr === null || typeof addr === 'string') throw new Error('No address');
    const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

    const c = await TestWsClient.connect(wsUrl);
    try {
      c.send('room.create', { name: 'Alice' });
      await c.waitFor((f) => f.type === 'room.created');

      const drainPromise = localSrv.drainAndClose(1234);
      const drainFrame = await c.waitFor((f) => f.type === 'server.draining');
      expect((drainFrame.payload as { reconnectAfterMs: number }).reconnectAfterMs).toBe(1234);
      await drainPromise;
    } finally {
      await c.close();
    }
  });
});
