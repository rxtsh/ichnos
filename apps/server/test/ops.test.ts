import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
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

    const og = await srv.app.inject({ method: 'GET', url: '/og/abc234.svg' });
    expect(og.statusCode).toBe(200);
    expect(og.headers['content-type']).toContain('image/svg+xml');
    expect(og.body).toContain('ABC234');

    const html = await srv.app.inject({ method: 'GET', url: '/r/abc234' });
    expect(html.statusCode).toBe(200);
    expect(html.body).toContain('og:title');
    expect(html.body).toContain('/og/ABC234.svg');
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
      a.send('settings.update', { rounds: 1, revealDelayMs: 0 });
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
    } finally {
      await a.close();
      await b.close();
    }
  });
});
