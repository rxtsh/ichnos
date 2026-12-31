import { afterEach, describe, expect, it } from 'vitest';
import { createIchnosServer, type IchnosServer } from '../src/server.js';
import { TestWsClient } from './helpers/ws-client.js';

describe('leak test (§15 / TEAM_MODE.md §6 binding security gate)', () => {
  let srv: IchnosServer | undefined;

  afterEach(async () => {
    if (srv !== undefined) {
      await srv.drainAndClose(0);
      srv = undefined;
    }
  });

  it('FFA: never leaks answer, salt, internal.*, or opponent guess letters before round.settled and reveals colors immediately', async () => {
    srv = createIchnosServer({ dbPath: ':memory:', logLevel: 'silent', port: 0 });
    await srv.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = srv.app.server.address();
    if (addr === null || typeof addr === 'string') throw new Error('No address');
    const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

    const alice = await TestWsClient.connect(wsUrl);
    const bob = await TestWsClient.connect(wsUrl);
    const sniffer = await TestWsClient.connect(wsUrl);

    try {
      alice.send('room.create', { name: 'Alice' });
      const created = await alice.waitFor((f) => f.type === 'room.created');
      const createdPayload = created.payload as { roomId: string; code: string; playerId: string };
      const roomId = createdPayload.roomId;
      const code = createdPayload.code;

      bob.send('room.join', { code, name: 'Bob' });
      await bob.waitFor((f) => f.type === 'snapshot');

      alice.send('settings.update', { rounds: 3 });
      await bob.waitFor((f) => f.type === 'settings.updated');

      alice.send('series.start', {});
      await alice.waitFor((f) => f.type === 'series.started');

      // Sniffer joins mid-series (spectator) and records EVERY frame
      sniffer.send('room.join', { code, name: 'Sniffer' });
      await sniffer.waitFor((f) => f.type === 'snapshot');

      const room = srv.roomManager.getById(roomId);
      if (room === undefined) throw new Error('Room missing');

      const opponentProbeWords = ['SLATE', 'AUDIO', 'PLUMB', 'GHOST', 'BRINK'];

      for (let roundIndex = 0; roundIndex < 3; roundIndex++) {
        await room.enqueue(() => {
          room.applyEngineEvent({ type: 'timer.ready_end' }, { now: Date.now() });
        });
        await bob.waitFor(
          (f) =>
            f.type === 'round.started' &&
            (f.payload as { roundIndex: number }).roundIndex === roundIndex,
        );

        const secret = room.getSecretForTest(roundIndex);
        if (secret === undefined) throw new Error(`Missing secret for round ${roundIndex}`);

        const snifferIdxBefore = sniffer.received.length;
        const bobIdxBefore = bob.received.length;
        const aliceIdxBefore = alice.received.length;

        const probe =
          opponentProbeWords[roundIndex] !== secret.word
            ? (opponentProbeWords[roundIndex] ?? 'SLATE')
            : (opponentProbeWords[roundIndex + 3] ?? 'BRINK');
        bob.send('guess.submit', { roundIndex, guessId: `b-${roundIndex}-1`, word: probe });
        const accepted = await bob.waitFor(
          (f) =>
            f.type === 'guess.accepted' &&
            (f.payload as { guessId: string }).guessId === `b-${roundIndex}-1`,
          5_000,
          bobIdxBefore,
        );

        // Zero-delay invariant: pattern.revealed seq is immediately adjacent to guess.accepted.
        const reveal = await alice.waitFor(
          (f) =>
            f.type === 'pattern.revealed' &&
            (f.payload as { roundIndex: number }).roundIndex === roundIndex,
          5_000,
          aliceIdxBefore,
        );
        expect(reveal.seq).toBe(accepted.seq + 1);

        const specReveal = await sniffer.waitFor(
          (f) =>
            f.type === 'pattern.revealed' &&
            (f.payload as { roundIndex: number }).roundIndex === roundIndex,
          5_000,
          snifferIdxBefore,
        );
        expect(specReveal.seq).toBe(accepted.seq + 1);

        const aliceSnapBefore = alice.received.length;
        const snifferSnapBefore = sniffer.received.length;
        alice.send('request_snapshot', {});
        sniffer.send('request_snapshot', {});
        await alice.waitFor((f) => f.type === 'snapshot', 5_000, aliceSnapBefore);
        await sniffer.waitFor((f) => f.type === 'snapshot', 5_000, snifferSnapBefore);

        const preSettleFrames = [
          ...alice.received.slice(aliceIdxBefore),
          ...sniffer.received.slice(snifferIdxBefore),
        ];

        for (const frame of preSettleFrames) {
          expect(frame.type.startsWith('internal.')).toBe(false);
          const raw = JSON.stringify(frame);
          expect(raw).not.toContain(secret.word);
          expect(raw).not.toContain(secret.salt);
          expect(raw).not.toContain(probe);
        }

        const bobIdxPreSolve = bob.received.length;
        alice.send('guess.submit', {
          roundIndex,
          guessId: `a-${roundIndex}-solve`,
          word: secret.word,
        });
        await bob.waitFor(
          (f) =>
            f.type === 'player.solved' &&
            (f.payload as { roundIndex: number }).roundIndex === roundIndex,
        );

        for (const frame of bob.received.slice(bobIdxPreSolve)) {
          expect(frame.type.startsWith('internal.')).toBe(false);
          const raw = JSON.stringify(frame);
          expect(raw).not.toContain(secret.word);
          expect(raw).not.toContain(secret.salt);
        }

        const aliceSettledBefore = alice.received.length;
        const bobSettledBefore = bob.received.length;
        await room.enqueue(() => {
          room.applyEngineEvent(
            { type: 'timer.sudden_death_end' },
            { now: Date.now(), secret: { word: secret.word, salt: secret.salt } },
          );
        });
        const settled = await sniffer.waitFor(
          (f) =>
            f.type === 'round.settled' &&
            (f.payload as { roundIndex: number }).roundIndex === roundIndex,
        );
        const aliceSettled = await alice.waitFor(
          (f) =>
            f.type === 'round.settled' &&
            (f.payload as { roundIndex: number }).roundIndex === roundIndex,
          5_000,
          aliceSettledBefore,
        );
        const bobSettled = await bob.waitFor(
          (f) =>
            f.type === 'round.settled' &&
            (f.payload as { roundIndex: number }).roundIndex === roundIndex,
          5_000,
          bobSettledBefore,
        );
        expect((settled.payload as { word: string }).word).toBe(secret.word);
        expect((settled.payload as { salt: string }).salt).toBe(secret.salt);

        // Even AFTER round.settled, others' guess letters stay hidden (colors only)!
        expect(JSON.stringify(settled)).not.toContain(probe);
        expect(JSON.stringify(aliceSettled)).not.toContain(probe);
        expect(JSON.stringify(bobSettled)).toContain(probe);

        if (roundIndex < 2) {
          alice.send('round.skip_settled', {});
        }
      }

      alice.send('round.skip_settled', {});
      const complete = await sniffer.waitFor((f) => f.type === 'series.completed');
      expect((complete.payload as { words: string[] }).words).toHaveLength(3);
    } finally {
      await alice.close();
      await bob.close();
      await sniffer.close();
    }
  }, 15_000);

  it('Team Mode (2v2): teammates see letters immediately; cross-team and spectator sniffers get zero letters and instant colors', async () => {
    srv = createIchnosServer({ dbPath: ':memory:', logLevel: 'silent', port: 0 });
    await srv.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = srv.app.server.address();
    if (addr === null || typeof addr === 'string') throw new Error('No address');
    const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

    const clients = await Promise.all(Array.from({ length: 5 }, () => TestWsClient.connect(wsUrl)));
    const [p1, p2, p3, p4, spec] = clients;
    if (!p1 || !p2 || !p3 || !p4 || !spec) throw new Error('Missing clients');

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
      for (const [idx, c] of [p2, p3, p4].entries()) {
        c.send('room.join', { code, name: `P${idx + 2}` });
        const snap = await c.waitFor((f) => f.type === 'snapshot');
        idToClient.set((snap.payload as { you: { playerId: string } }).you.playerId, c);
      }
      spec.send('room.join', { code, name: 'Spec', asSpectator: true });
      await spec.waitFor((f) => f.type === 'snapshot');

      p1.send('settings.update', { mode: 'team', rounds: 1 });
      await p4.waitFor((f) => f.type === 'settings.updated');

      p1.send('series.start', {});
      const assignedFrame = await p1.waitFor((f) => f.type === 'teams.assigned');
      const teams = (
        assignedFrame.payload as {
          teams: { teamId: 'team_a' | 'team_b'; members: string[]; roundOneOrder: string[] }[];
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
      await spec.waitFor((f) => f.type === 'round.started');

      const secret = room.getSecretForTest(0);
      if (secret === undefined) throw new Error('Missing secret');
      const probe = secret.word === 'SLATE' ? 'AUDIO' : 'SLATE';

      const aActiveId = teamA.roundOneOrder[0] ?? '';
      const aMateId = teamA.roundOneOrder[1] ?? '';
      const aActive = idToClient.get(aActiveId);
      const aMate = idToClient.get(aMateId);
      const b1 = idToClient.get(teamB.members[0] ?? '');
      const b2 = idToClient.get(teamB.members[1] ?? '');
      if (!aActive || !aMate || !b1 || !b2) throw new Error('Missing mapped clients');

      const aMateIdx = aMate.received.length;
      const b1Idx = b1.received.length;
      const b2Idx = b2.received.length;
      const specIdx = spec.received.length;

      aActive.send('guess.submit', { roundIndex: 0, guessId: 't-g1', word: probe });

      // Teammate MUST see full guess.accepted with letters immediately.
      const mateAccepted = await aMate.waitFor((f) => f.type === 'guess.accepted', 5_000, aMateIdx);
      expect((mateAccepted.payload as { word: string }).word).toBe(probe);

      // Opponents & spectator MUST receive pattern.revealed immediately with adjacent seq.
      const b1Reveal = await b1.waitFor((f) => f.type === 'pattern.revealed', 5_000, b1Idx);
      const specReveal = await spec.waitFor((f) => f.type === 'pattern.revealed', 5_000, specIdx);
      expect(b1Reveal.seq).toBe(mateAccepted.seq + 1);
      expect(specReveal.seq).toBe(mateAccepted.seq + 1);

      // Request mid-round snapshots on opponent & spectator sniffers.
      b1.send('request_snapshot', {});
      b2.send('request_snapshot', {});
      spec.send('request_snapshot', {});
      await b1.waitFor((f) => f.type === 'snapshot', 5_000, b1Idx);
      await b2.waitFor((f) => f.type === 'snapshot', 5_000, b2Idx);
      await spec.waitFor((f) => f.type === 'snapshot', 5_000, specIdx);

      const snifferFrames = [
        ...b1.received.slice(b1Idx),
        ...b2.received.slice(b2Idx),
        ...spec.received.slice(specIdx),
      ];
      for (const frame of snifferFrames) {
        expect(frame.type.startsWith('internal.')).toBe(false);
        const raw = JSON.stringify(frame);
        expect(raw).not.toContain(secret.word);
        expect(raw).not.toContain(secret.salt);
        expect(raw).not.toContain(probe);
      }

      // Now Team A solves -> verify winning word still hidden from Team B & spectator until settlement!
      const b1SolveIdx = b1.received.length;
      const specSolveIdx = spec.received.length;
      aMate.send('guess.submit', { roundIndex: 0, guessId: 't-solve', word: secret.word });
      await b1.waitFor((f) => f.type === 'team.solved', 5_000, b1SolveIdx);
      await spec.waitFor((f) => f.type === 'team.solved', 5_000, specSolveIdx);
      for (const frame of [
        ...b1.received.slice(b1SolveIdx),
        ...spec.received.slice(specSolveIdx),
      ]) {
        expect(frame.type.startsWith('internal.')).toBe(false);
        const raw = JSON.stringify(frame);
        expect(raw).not.toContain(secret.word);
        expect(raw).not.toContain(secret.salt);
      }

      // Settle round: Team A sees its own probe word, Team B & spectator see colors only!
      const b1SettleIdx = b1.received.length;
      const aMateSettleIdx = aMate.received.length;
      const specSettleIdx = spec.received.length;
      await room.enqueue(() => {
        room.applyEngineEvent(
          { type: 'timer.sudden_death_end' },
          { now: Date.now(), secret: { word: secret.word, salt: secret.salt } },
        );
      });
      const b1Settled = await b1.waitFor((f) => f.type === 'round.settled', 5_000, b1SettleIdx);
      const aMateSettled = await aMate.waitFor(
        (f) => f.type === 'round.settled',
        5_000,
        aMateSettleIdx,
      );
      const specSettled = await spec.waitFor(
        (f) => f.type === 'round.settled',
        5_000,
        specSettleIdx,
      );
      expect(JSON.stringify(aMateSettled)).toContain(probe);
      expect(JSON.stringify(b1Settled)).not.toContain(probe);
      expect(JSON.stringify(specSettled)).not.toContain(probe);

      // Post-settlement snapshots also keep opposing team's guess letters hidden.
      const b1PostSnapIdx = b1.received.length;
      b1.send('request_snapshot', {});
      const b1PostSnap = await b1.waitFor((f) => f.type === 'snapshot', 5_000, b1PostSnapIdx);
      expect(JSON.stringify(b1PostSnap)).not.toContain(probe);
    } finally {
      await Promise.all(clients.map((c) => c.close()));
    }
  }, 15_000);
});
