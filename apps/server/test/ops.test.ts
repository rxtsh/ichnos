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

  it('isolates team chat to teammates across live fan-out, replay, and public /replay JSON', async () => {
    srv = createIchnosServer({ dbPath: ':memory:', logLevel: 'silent', port: 0 });
    await srv.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = srv.app.server.address();
    if (addr === null || typeof addr === 'string') throw new Error('No address');
    const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

    const clients = await Promise.all([
      TestWsClient.connect(wsUrl),
      TestWsClient.connect(wsUrl),
      TestWsClient.connect(wsUrl),
      TestWsClient.connect(wsUrl),
      TestWsClient.connect(wsUrl),
    ]);
    const [p1, p2, p3, p4, spec] = clients;
    try {
      p1.send('room.create', { name: 'P1' });
      const created = await p1.waitFor((f) => f.type === 'room.created');
      const { roomId, code } = created.payload as { roomId: string; code: string };
      const room = srv.roomManager.getById(roomId);
      if (room === undefined) throw new Error('Room missing');

      p2.send('room.join', { code, name: 'P2' });
      p3.send('room.join', { code, name: 'P3' });
      p4.send('room.join', { code, name: 'P4' });
      spec.send('room.join', { code, name: 'Spec', asSpectator: true });
      await Promise.all([p2, p3, p4, spec].map((c) => c.waitFor((f) => f.type === 'snapshot')));

      p1.send('settings.update', { mode: 'team', rounds: 1 });
      const teamsFrame = await p1.waitFor((f) => f.type === 'teams.updated');
      const lobbyTeams = (teamsFrame.payload as { lobbyTeams: Record<string, string> }).lobbyTeams;

      const ids = Object.keys(lobbyTeams);
      const teamAIds = ids.filter((id) => lobbyTeams[id] === 'team_a');
      const teamBIds = ids.filter((id) => lobbyTeams[id] === 'team_b');
      expect(teamAIds).toHaveLength(2);
      expect(teamBIds).toHaveLength(2);

      // Map playerId -> client via snapshots.
      const clientById = new Map<string, TestWsClient>();
      for (const c of [p1, p2, p3, p4]) {
        const snap = c.received.find((f) => f.type === 'snapshot' || f.type === 'room.created');
        const pid =
          snap?.type === 'room.created'
            ? (snap.payload as { playerId: string }).playerId
            : (snap?.payload as { you: { playerId: string } }).you.playerId;
        clientById.set(pid, c);
      }
      const a1 = clientById.get(teamAIds[0] ?? '');
      const a2 = clientById.get(teamAIds[1] ?? '');
      const b1 = clientById.get(teamBIds[0] ?? '');
      const b2 = clientById.get(teamBIds[1] ?? '');
      if (a1 === undefined || a2 === undefined || b1 === undefined || b2 === undefined) {
        throw new Error('Expected all 4 team clients');
      }
      const seqBeforeChat = room.state.seq;

      // Spectator cannot send team chat.
      spec.send('chat.send', { text: 'nope', channel: 'team' });
      const specErr = await spec.waitFor((f) => f.type === 'error');
      expect((specErr.payload as { code: string }).code).toBe('invalid_payload');

      // Team A sends private team chat -> only A1 & A2 receive it.
      a1.send('chat.send', { text: 'psst secret plan', channel: 'team' });
      const a1Team = await a1.waitFor(
        (f) =>
          f.type === 'chat.message' && (f.payload as { text: string }).text === 'psst secret plan',
      );
      const a2Team = await a2.waitFor(
        (f) =>
          f.type === 'chat.message' && (f.payload as { text: string }).text === 'psst secret plan',
      );
      expect((a1Team.payload as { channel: string; teamId: string }).channel).toBe('team');
      expect((a1Team.payload as { channel: string; teamId: string }).teamId).toBe('team_a');
      expect((a2Team.payload as { teamId: string }).teamId).toBe('team_a');

      // Public all-chat barrier so we know every earlier frame flushed.
      a1.send('chat.send', { text: 'gl hf', channel: 'all' });
      await Promise.all(
        [a1, a2, b1, b2, spec].map((c) =>
          c.waitFor(
            (f) => f.type === 'chat.message' && (f.payload as { text: string }).text === 'gl hf',
          ),
        ),
      );
      for (const outsider of [b1, b2, spec]) {
        const leaked = outsider.received.some(
          (f) =>
            f.type === 'chat.message' &&
            (f.payload as { text: string }).text === 'psst secret plan',
        );
        expect(leaked).toBe(false);
      }

      // Replay must filter private team chat by team membership.
      const collectReplayTexts = (pid: string): string[] => {
        const out: string[] = [];
        room.sendReplayOrSnapshot(pid, seqBeforeChat, {
          bufferedAmount: 0,
          readyState: 1,
          send: (raw: string) => {
            const msg = JSON.parse(raw) as {
              type: string;
              payload: { events?: { type: string; payload: { text?: string } }[] };
            };
            if (msg.type === 'replay') {
              for (const ev of msg.payload.events ?? []) {
                if (ev.type === 'chat.message' && ev.payload.text !== undefined) {
                  out.push(ev.payload.text);
                }
              }
            }
          },
          close: () => {
            // noop
          },
        });
        return out;
      };
      expect(collectReplayTexts(teamAIds[0] ?? '')).toContain('psst secret plan');
      expect(collectReplayTexts(teamBIds[0] ?? '')).not.toContain('psst secret plan');
      expect(collectReplayTexts(teamBIds[0] ?? '')).toContain('gl hf');

      // Complete a 1-round series and verify public /api/rooms/:code/replay omits team chat.
      const now = Date.now();
      room.applyEngineEvent(
        {
          type: 'series.start',
          playerId: (created.payload as { playerId: string }).playerId,
          seed: 'c'.repeat(64),
          dictVersion: 'd1',
          commitment: 'c0',
        },
        { now },
      );
      room.applyEngineEvent(
        { type: 'timer.ready_end' },
        { now: now + 3_000, secret: { word: 'SLATE', salt: 's0' } },
      );
      room.applyEngineEvent(
        { type: 'timer.hard_cap' },
        { now: now + 243_000, secret: { word: 'SLATE', salt: 's0' } },
      );
      room.applyEngineEvent(
        {
          type: 'round.skip_settled',
          playerId: (created.payload as { playerId: string }).playerId,
        },
        { now: now + 244_000 },
      );
      const replayRes = await srv.app.inject({ method: 'GET', url: `/api/rooms/${code}/replay` });
      expect(replayRes.statusCode).toBe(200);
      expect(replayRes.body).not.toContain('psst secret plan');

      // Lobby team swap boundary: sendReplayOrSnapshot falls back to snapshot instead of replaying old team chat.
      const seqBeforeSwap = room.state.seq;
      room.applyEngineEvent(
        { type: 'series.restart', playerId: (created.payload as { playerId: string }).playerId },
        { now: now + 245_000 },
      );
      const sentTypes: string[] = [];
      room.sendReplayOrSnapshot(teamBIds[0] ?? '', seqBeforeSwap, {
        bufferedAmount: 0,
        readyState: 1,
        send: (raw: string) => {
          sentTypes.push((JSON.parse(raw) as { type: string }).type);
        },
        close: () => {
          // noop
        },
      });
      expect(sentTypes).toEqual(['snapshot']);
    } finally {
      await Promise.all(clients.map((c) => c.close()));
    }
  }, 15_000);

  it('enforces hint unlock, on/private opponent visibility, and strips hint.revealed from /replay', async () => {
    srv = createIchnosServer({ dbPath: ':memory:', logLevel: 'silent', port: 0 });
    await srv.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = srv.app.server.address();
    if (addr === null || typeof addr === 'string') throw new Error('No address');
    const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

    const p1 = await TestWsClient.connect(wsUrl);
    const p2 = await TestWsClient.connect(wsUrl);
    try {
      p1.send('room.create', { name: 'P1' });
      const created = await p1.waitFor((f) => f.type === 'room.created');
      const {
        roomId,
        code,
        playerId: p1Id,
      } = created.payload as {
        roomId: string;
        code: string;
        playerId: string;
      };
      const room = srv.roomManager.getById(roomId);
      if (room === undefined) throw new Error('Room missing');

      p2.send('room.join', { code, name: 'P2' });
      await p2.waitFor((f) => f.type === 'snapshot');

      // Mode: ON
      p1.send('settings.update', { rounds: 1, hints: 'on' });
      await p1.waitFor((f) => f.type === 'settings.updated');
      const now = Date.now();
      room.applyEngineEvent(
        {
          type: 'series.start',
          playerId: p1Id,
          seed: 'd'.repeat(64),
          dictVersion: 'd1',
          commitment: 'c0',
        },
        { now },
      );
      room.applyEngineEvent(
        { type: 'timer.ready_end' },
        { now: now + 3_000, secret: { word: 'ABIDE', salt: 's0' } },
      );
      await p1.waitFor((f) => f.type === 'round.started');

      // Before 3 guesses -> hint_locked
      p1.send('hint.request', { roundIndex: 0 });
      const locked = await p1.waitFor((f) => f.type === 'error');
      expect((locked.payload as { code: string }).code).toBe('hint_locked');

      // Execute 3 non-solving guesses directly on actor (bypass 1/s rate limit for speed)
      const guesses = ['SLATE', 'AUDIO', 'PLUMB'];
      for (let i = 0; i < 3; i++) {
        room.applyEngineEvent(
          {
            type: 'guess.submit',
            playerId: p1Id,
            roundIndex: 0,
            guessId: `g-${i}`,
            word: guesses[i] ?? 'SLATE',
          },
          { now: now + 4_000 + i * 1_000, secret: { word: 'ABIDE', salt: 's0' } },
        );
      }

      p1.send('hint.request', { roundIndex: 0 });
      const rev = await p1.waitFor((f) => f.type === 'hint.revealed');
      const hintText = (rev.payload as { hint: string }).hint;
      expect(hintText.length).toBeGreaterThanOrEqual(10);

      // Opponent sees hint.used (no text!) in 'on' mode
      const used = await p2.waitFor((f) => f.type === 'hint.used');
      expect((used.payload as { playerId: string }).playerId).toBe(p1Id);
      expect(p2.received.some((f) => f.type === 'hint.revealed')).toBe(false);

      // Reconnect snapshot includes ownHint for p1 only
      const p1SnapFrames: string[] = [];
      room.sendSnapshot(p1Id, {
        bufferedAmount: 0,
        readyState: 1,
        send: (raw: string) => p1SnapFrames.push(raw),
        close: () => {
          // noop
        },
      });
      expect(p1SnapFrames.join('')).toContain(hintText);

      // Settle round and confirm /api/rooms/:code/replay omits hint.revealed
      room.applyEngineEvent(
        { type: 'timer.hard_cap' },
        { now: now + 243_000, secret: { word: 'ABIDE', salt: 's0' } },
      );
      room.applyEngineEvent({ type: 'round.skip_settled', playerId: p1Id }, { now: now + 244_000 });
      const replayRes = await srv.app.inject({ method: 'GET', url: `/api/rooms/${code}/replay` });
      expect(replayRes.statusCode).toBe(200);
      expect(replayRes.body).not.toContain('hint.revealed');
      expect(replayRes.body).not.toContain('hintUsed');
      expect(replayRes.body).not.toContain('hintPenalty');
      expect(replayRes.body).not.toContain(hintText);

      // Out-of-range hint.request roundIndex returns hint_unavailable instead of throwing.
      p1.send('hint.request', { roundIndex: 5 });
      const badHintErr = await p1.waitFor(
        (f) => f.type === 'error' && (f.payload as { code: string }).code === 'hint_unavailable',
      );
      expect((badHintErr.payload as { code: string }).code).toBe('hint_unavailable');

      // Restart into PRIVATE mode and verify opponent sees neither hint.used nor standing.hintUsed
      room.applyEngineEvent({ type: 'series.restart', playerId: p1Id }, { now: now + 245_000 });
      await p2.waitFor((f) => f.type === 'series.restarted');
      room.applyEngineEvent(
        { type: 'settings.update', playerId: p1Id, settings: { hints: 'private' } },
        { now: now + 246_000 },
      );
      const p2StartIdx = p2.received.length;
      room.applyEngineEvent(
        {
          type: 'series.start',
          playerId: p1Id,
          seed: 'e'.repeat(64),
          dictVersion: 'd1',
          commitment: 'c1',
        },
        { now: now + 247_000 },
      );
      room.applyEngineEvent(
        { type: 'timer.ready_end' },
        { now: now + 250_000, secret: { word: 'ACORN', salt: 's1' } },
      );
      for (let i = 0; i < 3; i++) {
        room.applyEngineEvent(
          {
            type: 'guess.submit',
            playerId: p1Id,
            roundIndex: 0,
            guessId: `p-${i}`,
            word: guesses[i] ?? 'SLATE',
          },
          { now: now + 251_000 + i * 1_000, secret: { word: 'ACORN', salt: 's1' } },
        );
      }
      room.applyEngineEvent(
        { type: 'hint.request', playerId: p1Id, roundIndex: 0 },
        { now: now + 255_000, hint: 'The nut of an oak tree.' },
      );
      room.applyEngineEvent(
        { type: 'timer.hard_cap' },
        { now: now + 490_000, secret: { word: 'ACORN', salt: 's1' } },
      );
      const p2Settled = await p2.waitFor((f) => f.type === 'round.settled', 5_000, p2StartIdx);
      const newP2Frames = p2.received.slice(p2StartIdx);
      expect(newP2Frames.some((f) => f.type === 'hint.used')).toBe(false);
      expect(newP2Frames.some((f) => f.type === 'hint.revealed')).toBe(false);
      const standings = (p2Settled.payload as { standings: Record<string, unknown>[] }).standings;
      const p1Standing = standings.find((s) => s['playerId'] === p1Id);
      expect(p1Standing?.['hintUsed']).toBeUndefined();
      expect(p1Standing?.['hintPenalty']).toBeUndefined();
    } finally {
      await Promise.all([p1.close(), p2.close()]);
    }
  }, 15_000);

  it('counts unique visitors persistently via signed cookie and always includes meaning on round.settled', async () => {
    srv = createIchnosServer({ dbPath: ':memory:', logLevel: 'silent', port: 0 });
    await srv.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = srv.app.server.address();
    if (addr === null || typeof addr === 'string') throw new Error('No address');
    const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

    // First visitor gets a cookie and count = 1.
    const v1 = await srv.app.inject({ method: 'GET', url: '/api/visitors' });
    expect(v1.statusCode).toBe(200);
    expect(v1.json()).toEqual({ uniqueVisitors: 1 });
    const v1Cookie = String(v1.headers['set-cookie'] ?? '').split(';')[0] ?? '';
    expect(v1Cookie).toContain('ichnos_sid=');

    // Repeat visit with same cookie stays at 1.
    const v1Again = await srv.app.inject({
      method: 'GET',
      url: '/api/visitors',
      headers: { cookie: v1Cookie },
    });
    expect(v1Again.json()).toEqual({ uniqueVisitors: 1 });

    // Second distinct visitor increments to 2.
    const v2 = await srv.app.inject({ method: 'GET', url: '/api/visitors' });
    expect(v2.json()).toEqual({ uniqueVisitors: 2 });

    // Even with hints OFF and Pro Mode ON, round.settled includes the word's meaning.
    const p1 = await TestWsClient.connect(wsUrl);
    try {
      p1.send('room.create', { name: 'Host' });
      const created = await p1.waitFor((f) => f.type === 'room.created');
      const { roomId, playerId } = created.payload as { roomId: string; playerId: string };
      const room = srv.roomManager.getById(roomId);
      if (room === undefined) throw new Error('Room missing');
      const now = Date.now();
      room.applyEngineEvent(
        {
          type: 'settings.update',
          playerId,
          settings: { rounds: 1, hints: 'off', hardMode: true },
        },
        { now },
      );
      room.applyEngineEvent(
        {
          type: 'series.start',
          playerId,
          seed: 'f'.repeat(64),
          dictVersion: 'd1',
          commitment: 'c0',
        },
        { now },
      );
      room.applyEngineEvent(
        { type: 'timer.ready_end' },
        { now: now + 3_000, secret: { word: 'ABIDE', salt: 's0' } },
      );
      room.applyEngineEvent(
        { type: 'timer.hard_cap' },
        { now: now + 243_000, secret: { word: 'ABIDE', salt: 's0' } },
      );
      const settled = await p1.waitFor((f) => f.type === 'round.settled');
      expect((settled.payload as { word: string; meaning?: string }).word).toBe('ABIDE');
      expect(
        ((settled.payload as { meaning?: string }).meaning ?? '').length,
      ).toBeGreaterThanOrEqual(10);
    } finally {
      await p1.close();
    }
  }, 15_000);
});
