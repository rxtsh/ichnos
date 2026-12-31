import { afterEach, describe, expect, it } from 'vitest';
import { createIchnosServer, type IchnosServer } from '../src/server.js';
import { TestWsClient } from './helpers/ws-client.js';

describe('end-to-end WS series, zero-delay, team mode T8-T11, reconnect & chat', () => {
  let srv: IchnosServer | undefined;

  afterEach(async () => {
    if (srv !== undefined) {
      await srv.drainAndClose(0);
      srv = undefined;
    }
  });

  it('FFA: 3 clients complete a round with instant color reveal (0ms delay), sudden death, and E9 reconnect', async () => {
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

      p1.send('settings.update', { rounds: 1, difficulty: 'hard', suddenDeathS: 30 });
      await p3.waitFor((f) => f.type === 'settings.updated');

      p1.send('series.start', {});
      await p1.waitFor((f) => f.type === 'series.started');

      const room = srv.roomManager.getById(roomId);
      if (room === undefined) throw new Error('Room missing');
      await room.enqueue(() => {
        room.applyEngineEvent({ type: 'timer.ready_end' }, { now: Date.now() });
      });
      const started = await p2.waitFor((f) => f.type === 'round.started');
      expect(
        (started.payload as { scoring?: { tier: string; referenceMs: number } }).scoring,
      ).toMatchObject({ tier: 'hard', referenceMs: 120_000 });

      const secret = room.getSecretForTest(0);
      if (secret === undefined) throw new Error('Secret missing');
      const probe = secret.word === 'SLATE' ? 'AUDIO' : 'SLATE';

      // Instant color reveal (zero delay)
      const p1Before = p1.received.length;
      const p2Before = p2.received.length;
      p1.send('guess.submit', { roundIndex: 0, guessId: 'p1-g1', word: probe });
      const accepted = await p1.waitFor((f) => f.type === 'guess.accepted', 5_000, p1Before);
      const reveal = await p2.waitFor((f) => f.type === 'pattern.revealed', 5_000, p2Before);

      expect(reveal.seq).toBe(accepted.seq + 1);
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

  it('Team Mode: verifies T8 (idempotent retry restores turn state & score), T10 (reconnect sees activePlayerId & turnEndsAt), and T11 (not_your_turn)', async () => {
    srv = createIchnosServer({ dbPath: ':memory:', logLevel: 'silent', port: 0 });
    await srv.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = srv.app.server.address();
    if (addr === null || typeof addr === 'string') throw new Error('No address');
    const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

    const clients = await Promise.all(Array.from({ length: 4 }, () => TestWsClient.connect(wsUrl)));
    const [p1, p2, p3, p4] = clients;
    if (!p1 || !p2 || !p3 || !p4) throw new Error('Missing clients');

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
      const idToClient = new Map<string, TestWsClient>([[p1Id, p1]]);
      for (const [i, c] of [p2, p3, p4].entries()) {
        c.send('room.join', { code, name: `P${i + 2}` });
        const snap = await c.waitFor((f) => f.type === 'snapshot');
        idToClient.set((snap.payload as { you: { playerId: string } }).you.playerId, c);
      }

      p1.send('settings.update', { mode: 'team', rounds: 1, turnTimeoutS: 30 });
      await p4.waitFor((f) => f.type === 'settings.updated');
      p1.send('series.start', {});
      const assigned = await p1.waitFor((f) => f.type === 'teams.assigned');
      const teams = (
        assigned.payload as {
          teams: { teamId: 'team_a' | 'team_b'; roundOneOrder: string[] }[];
        }
      ).teams;
      const teamA = teams.find((t) => t.teamId === 'team_a');
      const teamB = teams.find((t) => t.teamId === 'team_b');
      if (!teamA || !teamB) throw new Error('Missing teams');

      const room = srv.roomManager.getById(roomId);
      if (room === undefined) throw new Error('Missing room');
      await room.enqueue(() => {
        room.applyEngineEvent({ type: 'timer.ready_end' }, { now: Date.now() });
      });
      await p1.waitFor((f) => f.type === 'round.started');

      const secret = room.getSecretForTest(0);
      if (secret === undefined) throw new Error('Missing secret');
      const a0Id = teamA.roundOneOrder[0] ?? '';
      const a1Id = teamA.roundOneOrder[1] ?? '';
      const b0Id = teamB.roundOneOrder[0] ?? '';
      const a0 = idToClient.get(a0Id);
      const a1 = idToClient.get(a1Id);
      const b0 = idToClient.get(b0Id);
      if (!a0 || !a1 || !b0) throw new Error('Missing team sockets');

      // T11: out-of-turn submission rejected cleanly
      a1.send('guess.submit', { roundIndex: 0, guessId: 't11', word: 'SLATE' });
      const oot = await a1.waitFor((f) => f.type === 'guess.rejected');
      expect((oot.payload as { code: string }).code).toBe('not_your_turn');

      // T8: winning guess ack retry with identical cmdId restores board, score, solvedBy, AND turnState
      const beforeWin = a0.received.length;
      a0.send(
        'guess.submit',
        { roundIndex: 0, guessId: 't8-win', word: secret.word },
        't8-cmd-retry',
      );
      const win1 = await a0.waitFor((f) => f.type === 'guess.accepted', 5_000, beforeWin);
      const p1Payload = win1.payload as {
        finalScore?: number;
        turnState?: { status: string; solvedBy?: string; activePlayerId: string };
      };
      expect(p1Payload.turnState?.status).toBe('solved');
      expect(p1Payload.turnState?.solvedBy).toBe(a0Id);
      expect(p1Payload.finalScore).toBeGreaterThan(0);

      const retryStart = a0.received.length;
      a0.send(
        'guess.submit',
        { roundIndex: 0, guessId: 't8-win', word: secret.word },
        't8-cmd-retry',
      );
      const winRetry = await a0.waitFor((f) => f.type === 'guess.accepted', 5_000, retryStart);
      expect(winRetry.payload).toEqual(win1.payload);

      // T10: reconnect during opponent's turn returns activePlayerId + turnEndsAt in snapshot
      const b0Cookie = b0.sessionCookie;
      await b0.close();
      const b0Back = await TestWsClient.connect(wsUrl, b0Cookie);
      try {
        b0Back.send('room.join', { code, name: 'B0' });
        const snap = await b0Back.waitFor((f) => f.type === 'snapshot');
        const round0 = (
          snap.payload as {
            series: {
              rounds: {
                teams: Record<'team_a' | 'team_b', { activePlayerId: string; turnEndsAt: number }>;
              }[];
            };
          }
        ).series.rounds[0];
        expect(round0?.teams.team_b.activePlayerId).toBe(b0Id);
        expect(round0?.teams.team_b.turnEndsAt).toBeGreaterThan(Date.now());
      } finally {
        await b0Back.close();
      }
    } finally {
      await Promise.all(clients.map((c) => c.close()));
    }
  }, 15_000);

  it('enforces chat rate limit (5 per 10s), spectator exclusion (E13), and host migration (E12)', async () => {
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

      spec.send('room.join', { code, name: 'Spec' });
      const specSnap = await spec.waitFor((f) => f.type === 'snapshot');
      expect((specSnap.payload as { you: { role: string } }).you.role).toBe('spectator');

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

  it('allows smooth 2-player team mode selection, full series, restart into same lobby, swap, and 2nd series', async () => {
    srv = createIchnosServer({ dbPath: ':memory:', logLevel: 'silent', port: 0 });
    await srv.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = srv.app.server.address();
    if (addr === null || typeof addr === 'string') throw new Error('No address');
    const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

    const p1 = await TestWsClient.connect(wsUrl);
    const p2 = await TestWsClient.connect(wsUrl);

    try {
      p1.send('room.create', { name: 'Alice' });
      const created = await p1.waitFor((f) => f.type === 'room.created');
      const {
        roomId,
        code,
        playerId: p1Id,
      } = created.payload as { roomId: string; code: string; playerId: string };

      p2.send('room.join', { code, name: 'Bob' });
      const p2Snap = await p2.waitFor((f) => f.type === 'snapshot');
      const p2Id = (p2Snap.payload as { you: { playerId: string } }).you.playerId;

      // Host selects team mode with 2 players in lobby
      p1.send('settings.update', { mode: 'team', rounds: 1, suddenDeathS: 30 });
      await p2.waitFor((f) => f.type === 'settings.updated');
      const initialTeams = await p1.waitFor((f) => f.type === 'teams.updated');
      const initialTeamsPayload = initialTeams.payload as {
        lobbyTeams: Record<string, string>;
        teamLabels: { team_a: string; team_b: string };
      };
      expect(Object.keys(initialTeamsPayload.lobbyTeams).length).toBe(2);
      expect(initialTeamsPayload.teamLabels.team_a).not.toBe(initialTeamsPayload.teamLabels.team_b);
      expect(initialTeamsPayload.teamLabels.team_a).not.toMatch(/[■□]/);
      expect(initialTeamsPayload.teamLabels.team_b).not.toMatch(/[■□]/);

      // Play round 1 to completion
      p1.send('series.start', {});
      const assigned = await p1.waitFor((f) => f.type === 'teams.assigned');
      const assignedTeams = (assigned.payload as { teams: { teamId: string; label: string }[] })
        .teams;
      expect(assignedTeams.find((t) => t.teamId === 'team_a')?.label).toBe(
        initialTeamsPayload.teamLabels.team_a,
      );
      expect(assignedTeams.find((t) => t.teamId === 'team_b')?.label).toBe(
        initialTeamsPayload.teamLabels.team_b,
      );
      const room = srv.roomManager.getById(roomId);
      if (room === undefined) throw new Error('Room missing');
      await room.enqueue(() => {
        room.applyEngineEvent({ type: 'timer.ready_end' }, { now: Date.now() });
      });
      await p2.waitFor((f) => f.type === 'round.started');
      const secret1 = room.getSecretForTest(0);
      if (secret1 === undefined) throw new Error('Secret missing');

      const settledBefore = p1.received.length;
      p1.send('guess.submit', { roundIndex: 0, guessId: 's1-p1', word: secret1.word });
      p2.send('guess.submit', { roundIndex: 0, guessId: 's1-p2', word: secret1.word });
      await p1.waitFor((f) => f.type === 'round.settled', 5_000, settledBefore);

      p1.send('round.skip_settled', {});
      await p2.waitFor((f) => f.type === 'series.completed');

      // Match history and replay expose the exact generated team names (no box symbols)
      const histRes = await srv.app.inject({ method: 'GET', url: `/api/rooms/${code}/history` });
      const histBody = histRes.json<{
        matches: { id: number; standings: { name: string; avatar: string }[] }[];
      }>();
      const histNames = histBody.matches[0]?.standings.map((s) => s.name) ?? [];
      expect(histNames).toContain(initialTeamsPayload.teamLabels.team_a);
      expect(histNames).toContain(initialTeamsPayload.teamLabels.team_b);
      expect(histBody.matches[0]?.standings.every((s) => s.avatar === '')).toBe(true);

      const replayRes = await srv.app.inject({
        method: 'GET',
        url: `/api/rooms/${code}/replay?matchId=${histBody.matches[0]?.id}`,
      });
      const replayBody = replayRes.json<{ teamLabels?: { team_a: string; team_b: string } }>();
      expect(replayBody.teamLabels).toEqual(initialTeamsPayload.teamLabels);

      // Restart back into same lobby
      p1.send('series.restart', {});
      const restarted = await p2.waitFor((f) => f.type === 'series.restarted');
      const restartedPayload = restarted.payload as {
        lobbyTeams?: Record<string, string>;
        teamLabels?: { team_a: string; team_b: string };
      };
      expect(restartedPayload.lobbyTeams).toBeDefined();
      expect(Object.keys(restartedPayload.lobbyTeams ?? {}).sort()).toEqual([p1Id, p2Id].sort());
      expect(restartedPayload.teamLabels).toEqual(initialTeamsPayload.teamLabels);

      // Host swaps teams, toggles ffa -> team cleanly
      const teamsBeforeSwap = p1.received.length;
      p1.send('teams.swap', { playerA: p1Id, playerB: p2Id });
      await p1.waitFor((f) => f.type === 'teams.updated', 5_000, teamsBeforeSwap);

      const settingsBeforeToggle = p1.received.length;
      p1.send('settings.update', { mode: 'ffa' });
      await p1.waitFor((f) => f.type === 'settings.updated', 5_000, settingsBeforeToggle);

      const settingsBackTeam = p1.received.length;
      p1.send('settings.update', { mode: 'team' });
      const backTeam = await p1.waitFor(
        (f) => f.type === 'settings.updated',
        5_000,
        settingsBackTeam,
      );
      expect((backTeam.payload as { settings: { mode: string } }).settings.mode).toBe('team');

      // Start & finish a 2nd team series smoothly in the same room
      const start2Before = p1.received.length;
      p1.send('series.start', {});
      await p1.waitFor((f) => f.type === 'teams.assigned', 5_000, start2Before);
      const started2Before = p2.received.length;
      await room.enqueue(() => {
        room.applyEngineEvent({ type: 'timer.ready_end' }, { now: Date.now() });
      });
      await p2.waitFor((f) => f.type === 'round.started', 5_000, started2Before);
      const secret2 = room.getSecretForTest(0);
      if (secret2 === undefined) throw new Error('Secret 2 missing');

      const settled2Before = p1.received.length;
      p1.send('guess.submit', { roundIndex: 0, guessId: 's2-p1', word: secret2.word });
      p2.send('guess.submit', { roundIndex: 0, guessId: 's2-p2', word: secret2.word });
      await p1.waitFor((f) => f.type === 'round.settled', 5_000, settled2Before);
    } finally {
      await p1.close();
      await p2.close();
    }
  }, 15_000);

  it('returns invalid_team_size (not room_full) when a 7th player tries to join a team lobby', async () => {
    srv = createIchnosServer({ dbPath: ':memory:', logLevel: 'silent', port: 0 });
    await srv.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = srv.app.server.address();
    if (addr === null || typeof addr === 'string') throw new Error('No address');
    const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

    const clients = await Promise.all(Array.from({ length: 7 }, () => TestWsClient.connect(wsUrl)));
    const host = clients[0];
    const seventh = clients[6];
    if (!host || !seventh) throw new Error('Missing clients');

    try {
      host.send('room.create', { name: 'P1' });
      const created = await host.waitFor((f) => f.type === 'room.created');
      const { code } = created.payload as { code: string };

      for (let i = 1; i <= 5; i++) {
        const c = clients[i];
        if (!c) throw new Error('Missing client');
        c.send('room.join', { code, name: `P${i + 1}` });
        await c.waitFor((f) => f.type === 'snapshot');
      }

      host.send('settings.update', { mode: 'team' });
      await host.waitFor((f) => f.type === 'settings.updated');

      seventh.send('room.join', { code, name: 'P7' });
      const err = await seventh.waitFor((f) => f.type === 'error');
      expect((err.payload as { code: string }).code).toBe('invalid_team_size');
    } finally {
      await Promise.all(clients.map((c) => c.close()));
    }
  }, 15_000);

  it('does not mark a player disconnected when a superseded old socket closes after reconnect', async () => {
    srv = createIchnosServer({ dbPath: ':memory:', logLevel: 'silent', port: 0 });
    await srv.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = srv.app.server.address();
    if (addr === null || typeof addr === 'string') throw new Error('No address');
    const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

    const oldSock = await TestWsClient.connect(wsUrl);
    oldSock.send('room.create', { name: 'Alice' });
    const created = await oldSock.waitFor((f) => f.type === 'room.created');
    const { roomId, code, playerId } = created.payload as {
      roomId: string;
      code: string;
      playerId: string;
    };
    const room = srv.roomManager.getById(roomId);
    if (room === undefined) throw new Error('Room missing');

    // Replacement socket attaches with the same session cookie BEFORE old socket closes.
    const newSock = await TestWsClient.connect(wsUrl, oldSock.sessionCookie);
    try {
      newSock.send('room.join', { code, name: 'Alice' });
      await newSock.waitFor((f) => f.type === 'snapshot');

      // Now close the superseded old socket -> player MUST remain connected (no grace timer).
      await oldSock.close();
      await new Promise((r) => setTimeout(r, 50));
      await room.enqueue(() => {
        // Flush queued tasks
      });
      expect(room.state.players[playerId]?.presence).toBe('connected');
      expect(room.connectedSocketCount).toBe(1);
    } finally {
      await newSock.close();
    }
  });

  it('broadcasts server.draining on graceful shutdown (E15)', async () => {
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
