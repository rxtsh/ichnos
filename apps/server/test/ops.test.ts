import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parseCookieHeader } from '../src/codes.js';
import { createIchnosServer, type IchnosServer } from '../src/server.js';
import { TestWsClient } from './helpers/ws-client.js';

describe('Phase 9 ops endpoints (/metrics, /og, /r/:code meta, /replay)', () => {
  let srv: IchnosServer | undefined;

  afterEach(async () => {
    if (srv !== undefined) {
      await srv.drainAndClose(0);
      srv = undefined;
    }
  });

  it('protects /metrics with bearer token and exposes required histograms/gauges', async () => {
    srv = createIchnosServer({
      dbPath: ':memory:',
      logLevel: 'silent',
      metricsToken: 'secret-token',
    });

    const unauth = await srv.app.inject({ method: 'GET', url: '/metrics' });
    expect(unauth.statusCode).toBe(401);

    const ok = await srv.app.inject({
      method: 'GET',
      url: '/metrics',
      headers: { authorization: 'Bearer secret-token' },
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.body).toContain('rooms_active');
    expect(ok.body).toContain('sockets_connected');
    expect(ok.body).toContain('guess_ack_seconds');
    expect(ok.body).toContain('reveal_jitter_seconds');
    expect(ok.body).toContain('reducer_duration_seconds');
    expect(ok.body).toContain('log_append_seconds');
  });

  it('serves /og/:code.svg and injects OG meta tags on /r/:code', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ichnos-static-'));
    writeFileSync(
      join(dir, 'index.html'),
      '<!doctype html><html><head><title>ichnos</title></head><body><div id="root"></div></body></html>',
    );

    srv = createIchnosServer({ dbPath: ':memory:', logLevel: 'silent', staticDir: dir });

    const og = await srv.app.inject({ method: 'GET', url: '/og/12345.svg' });
    expect(og.statusCode).toBe(200);
    expect(og.headers['content-type']).toContain('image/svg+xml');
    expect(og.body).toContain('12345');

    const html = await srv.app.inject({ method: 'GET', url: '/r/12345' });
    expect(html.statusCode).toBe(200);
    expect(html.headers['cache-control']).toBe('no-cache');
    expect(html.body).toContain('og:title');
    expect(html.body).toContain('/og/12345.svg');

    const robots = await srv.app.inject({ method: 'GET', url: '/robots.txt' });
    expect(robots.statusCode).toBe(200);
    expect(robots.body).toContain('Disallow: /');

    mkdirSync(join(dir, 'assets'), { recursive: true });
    writeFileSync(join(dir, 'assets', 'app-hash.js'), 'console.log("ichnos");'.repeat(120));
    const asset = await srv.app.inject({
      method: 'GET',
      url: '/assets/app-hash.js',
      headers: { 'accept-encoding': 'gzip, br' },
    });
    expect(asset.statusCode).toBe(200);
    expect(asset.headers['content-encoding']).toBe('gzip');
    expect(asset.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(asset.headers['vary']).toBe('Accept-Encoding');
  });

  it('serves /api/rooms/:code/replay only after SERIES_COMPLETE and omits internal.*', async () => {
    srv = createIchnosServer({ dbPath: ':memory:', logLevel: 'silent', port: 0 });
    await srv.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = srv.app.server.address();
    if (addr === null || typeof addr === 'string') throw new Error('No address');
    const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

    const a = await TestWsClient.connect(wsUrl);
    const b = await TestWsClient.connect(wsUrl);
    try {
      a.send('room.create', { name: 'Alice' });
      const created = await a.waitFor((f) => f.type === 'room.created');
      const { roomId, code } = created.payload as { roomId: string; code: string };

      b.send('room.join', { code, name: 'Bob' });
      await b.waitFor((f) => f.type === 'snapshot');
      a.send('settings.update', { rounds: 1 });
      await b.waitFor((f) => f.type === 'settings.updated');
      a.send('series.start', {});
      await a.waitFor((f) => f.type === 'series.started');

      // Live series replay must be blocked (409)
      const early = await srv.app.inject({ method: 'GET', url: `/api/rooms/${code}/replay` });
      expect(early.statusCode).toBe(409);

      const room = srv.roomManager.getById(roomId);
      if (room === undefined) throw new Error('Missing room');
      await room.enqueue(() => {
        room.applyEngineEvent({ type: 'timer.ready_end' }, { now: Date.now() });
      });
      await a.waitFor((f) => f.type === 'round.started');
      const secret = room.getSecretForTest(0);
      if (secret === undefined) throw new Error('Missing secret');

      await room.enqueue(() => {
        room.applyEngineEvent(
          { type: 'timer.hard_cap' },
          { now: Date.now(), secret: { word: secret.word, salt: secret.salt } },
        );
      });
      await a.waitFor((f) => f.type === 'round.settled');
      a.send('round.skip_settled', {});
      await a.waitFor((f) => f.type === 'series.completed');

      const replay = await srv.app.inject({ method: 'GET', url: `/api/rooms/${code}/replay` });
      expect(replay.statusCode).toBe(200);
      expect(replay.body).not.toContain('internal.round.secret');

      // Match history is recorded per room and readable by everyone
      const history = await srv.app.inject({ method: 'GET', url: `/api/rooms/${code}/history` });
      expect(history.statusCode).toBe(200);
      const historyBody = history.json<{
        matches: { id: number; roundCount: number; standings: unknown[]; words: string[] }[];
      }>();
      expect(historyBody.matches.length).toBe(1);
      expect(historyBody.matches[0]?.roundCount).toBe(1);
      expect(historyBody.matches[0]?.standings.length).toBe(2);

      // Restart back to lobby and verify completed match timeline is still readable by matchId
      const matchId = historyBody.matches[0]?.id;
      a.send('series.restart', {});
      await a.waitFor((f) => f.type === 'series.restarted');
      const pastReplay = await srv.app.inject({
        method: 'GET',
        url: `/api/rooms/${code}/replay?matchId=${matchId}`,
      });
      expect(pastReplay.statusCode).toBe(200);
      expect(pastReplay.body).not.toContain('internal.round.secret');
      expect(pastReplay.body).toContain('series.completed');
    } finally {
      await a.close();
      await b.close();
    }
  });

  it('allows joining a lobby explicitly as a spectator and sets 5-minute inactivity expiry', async () => {
    srv = createIchnosServer({ dbPath: ':memory:', logLevel: 'silent', port: 0 });
    await srv.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = srv.app.server.address();
    if (addr === null || typeof addr === 'string') throw new Error('No address');
    const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

    const host = await TestWsClient.connect(wsUrl);
    const spec = await TestWsClient.connect(wsUrl);
    try {
      host.send('room.create', { name: 'Host' });
      const created = await host.waitFor((f) => f.type === 'room.created');
      const { code, snapshot } = created.payload as {
        code: string;
        snapshot: { inactivityExpiresAt?: number };
      };
      expect(code).toMatch(/^\d{5}$/);
      expect(snapshot.inactivityExpiresAt).toBeGreaterThan(Date.now());

      spec.send('room.join', { code, name: 'Watcher', asSpectator: true });
      const specSnap = await spec.waitFor((f) => f.type === 'snapshot');
      expect((specSnap.payload as { you: { role: string } }).you.role).toBe('spectator');
    } finally {
      await host.close();
      await spec.close();
    }
  });

  it('restores lastActivityAt from latest activity (not createdAt) on replay', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ichnos-replay-ttl-'));
    const dbPath = join(dir, 'test.sqlite');
    const now = Date.now();
    const tenMinAgo = now - 10 * 60_000;
    const thirtySecAgo = now - 30_000;

    const s1 = createIchnosServer({ dbPath, logLevel: 'silent' });
    const room = s1.roomManager.createRoom('p1', 'Host', undefined, tenMinAgo);
    if (room === undefined) throw new Error('Expected room');
    room.applyEngineEvent(
      { type: 'settings.update', playerId: 'p1', settings: { rounds: 1 } },
      { now: thirtySecAgo },
    );
    s1.dbHandle.close();

    const s2 = createIchnosServer({ dbPath, logLevel: 'silent' });
    try {
      const restored = s2.roomManager.getById(room.roomId);
      expect(restored).toBeDefined();
      expect(restored?.lastActivityAt).toBeGreaterThanOrEqual(thirtySecAgo);
      expect(restored?.inactivityExpiresAt).toBeGreaterThan(now);
    } finally {
      s2.roomManager.shutdown();
      s2.dbHandle.close();
    }
  });

  it('handles malformed percent-encoded cookies safely and reschedules timers on reboot replay', async () => {
    const parsed = parseCookieHeader('bad=%ZZ; ichnos_sid=abc.123');
    expect(parsed.get('bad')).toBe('%ZZ');
    expect(parsed.get('ichnos_sid')).toBe('abc.123');

    const dir = mkdtempSync(join(tmpdir(), 'ichnos-replay-timers-'));
    const dbPath = join(dir, 'timers.sqlite');
    const s1 = createIchnosServer({ dbPath, logLevel: 'silent' });
    const room = s1.roomManager.createRoom('p1', 'Host', undefined, Date.now());
    if (room === undefined) throw new Error('Expected room');
    room.applyEngineEvent(
      {
        type: 'series.start',
        playerId: 'p1',
        seed: 'a'.repeat(64),
        dictVersion: 'd1',
        commitment: 'c0',
      },
      { now: Date.now() - 10_000 },
    );
    s1.roomManager.shutdown();
    s1.dbHandle.close();

    const s2 = createIchnosServer({ dbPath, logLevel: 'silent' });
    try {
      const restored = s2.roomManager.getById(room.roomId);
      expect(restored?.state.phase).toBe('ROUND_READY');
      // Overdue ready_end timer should fire automatically and advance to ROUND_LIVE.
      await new Promise((r) => setTimeout(r, 100));
      expect(restored?.state.phase).toBe('ROUND_LIVE');
    } finally {
      s2.roomManager.shutdown();
      s2.dbHandle.close();
    }
  });

  it('sends a fresh snapshot instead of replaying across a series.restarted boundary', () => {
    const srv = createIchnosServer({ dbPath: ':memory:', logLevel: 'silent' });
    try {
      const room = srv.roomManager.createRoom('p1', 'Host', undefined, Date.now());
      if (room === undefined) throw new Error('Expected room');
      const now = Date.now();
      room.applyEngineEvent(
        { type: 'settings.update', playerId: 'p1', settings: { rounds: 1 } },
        { now },
      );
      room.applyEngineEvent(
        {
          type: 'series.start',
          playerId: 'p1',
          seed: 'b'.repeat(64),
          dictVersion: 'd1',
          commitment: 'c0',
        },
        { now },
      );
      const seqBeforeRestart = room.state.seq;
      room.applyEngineEvent(
        { type: 'timer.ready_end' },
        { now: now + 3_000, secret: { word: 'SLATE', salt: 's0' } },
      );
      room.applyEngineEvent(
        { type: 'timer.hard_cap' },
        { now: now + 243_000, secret: { word: 'SLATE', salt: 's0' } },
      );
      room.applyEngineEvent({ type: 'round.skip_settled', playerId: 'p1' }, { now: now + 244_000 });
      room.applyEngineEvent({ type: 'series.restart', playerId: 'p1' }, { now: now + 245_000 });

      const sent: string[] = [];
      const fakeSocket = {
        bufferedAmount: 0,
        readyState: 1,
        send: (data: string) => {
          sent.push((JSON.parse(data) as { type: string }).type);
        },
        close: () => {
          // noop
        },
      };
      room.sendReplayOrSnapshot('p1', seqBeforeRestart, fakeSocket);
      expect(sent).toEqual(['snapshot']);
    } finally {
      srv.roomManager.shutdown();
      srv.dbHandle.close();
    }
  });

  it('does not schedule grace_expired or resurrect a destroyed room when its old socket closes', async () => {
    const srv = createIchnosServer({ dbPath: ':memory:', logLevel: 'silent' });
    try {
      const now = Date.now();
      const room = srv.roomManager.createRoom('p1', 'Host', undefined, now);
      if (room === undefined) throw new Error('Expected room');
      const fakeSocket = {
        bufferedAmount: 0,
        readyState: 1,
        send: () => {
          // noop
        },
        close: () => {
          // noop
        },
      };
      room.attachSocket('p1', fakeSocket);
      room.broadcastClosed('Room closed after 5 minutes of inactivity.');
      room.destroy();
      srv.eventLog.markRoomFinished(room.roomId, now);

      // Simulate the still-open client tab closing long after room TTL expiry.
      room.handleDisconnect('p1', fakeSocket);
      room.handleCommand('p1', 'c1', 'chat.send', { text: 'hello' });
      await room.enqueue(() => {
        // flush queue
      });

      expect(room.isDestroyed).toBe(true);
      expect(room.connectedSocketCount).toBe(0);
      expect(room.state.players['p1']?.presence).toBe('connected');
      expect(srv.eventLog.getRoomById(room.roomId)?.finishedAt).toBe(now);
      expect(srv.eventLog.listUnfinishedRooms()).toHaveLength(0);
    } finally {
      srv.roomManager.shutdown();
      srv.dbHandle.close();
    }
  });
});
