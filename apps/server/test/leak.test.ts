import { afterEach, describe, expect, it } from 'vitest';
import { createIchnosServer, type IchnosServer } from '../src/server.js';
import { TestWsClient } from './helpers/ws-client.js';

describe('leak test (§15 binding security gate)', () => {
  let srv: IchnosServer | undefined;

  afterEach(async () => {
    if (srv !== undefined) {
      await srv.drainAndClose(0);
      srv = undefined;
    }
  });

  it('never leaks answer, salt, internal.*, or opponent guess letters before round.settled', async () => {
    srv = createIchnosServer({ dbPath: ':memory:', logLevel: 'silent', port: 0 });
    await srv.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = srv.app.server.address();
    if (addr === null || typeof addr === 'string') throw new Error('No address');
    const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

    const alice = await TestWsClient.connect(wsUrl);
    const bob = await TestWsClient.connect(wsUrl);
    const sniffer = await TestWsClient.connect(wsUrl);

    try {
      // Alice creates room (2 rounds? use 3 rounds per settings default)
      alice.send('room.create', { name: 'Alice' });
      const created = await alice.waitFor((f) => f.type === 'room.created');
      const createdPayload = created.payload as { roomId: string; code: string; playerId: string };
      const roomId = createdPayload.roomId;
      const code = createdPayload.code;

      bob.send('room.join', { code, name: 'Bob' });
      await bob.waitFor((f) => f.type === 'snapshot');

      // Set revealDelayMs to 0 so pattern.revealed fires immediately during rounds
      alice.send('settings.update', { revealDelayMs: 0, rounds: 3 });
      await bob.waitFor((f) => f.type === 'settings.updated');

      // Start series
      alice.send('series.start', {});
      await alice.waitFor((f) => f.type === 'series.started');

      // Sniffer joins mid-series (spectator) and records EVERY frame
      sniffer.send('room.join', { code, name: 'Sniffer' });
      await sniffer.waitFor((f) => f.type === 'snapshot');

      const room = srv.roomManager.getById(roomId);
      if (room === undefined) throw new Error('Room missing');

      const opponentProbeWords = ['SLATE', 'AUDIO', 'PLUMB', 'GHOST', 'BRINK'];

      for (let roundIndex = 0; roundIndex < 3; roundIndex++) {
        // Trigger ready_end directly on actor for fast deterministic test without waiting 3s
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

        // Bob submits a distinct non-winning guess word per round (avoid colliding with settled round 0)
        const probe =
          opponentProbeWords[roundIndex] !== secret.word
            ? (opponentProbeWords[roundIndex] ?? 'SLATE')
            : (opponentProbeWords[roundIndex + 3] ?? 'BRINK');
        bob.send('guess.submit', { roundIndex, guessId: `b-${roundIndex}-1`, word: probe });
        await bob.waitFor(
          (f) =>
            f.type === 'guess.accepted' &&
            (f.payload as { guessId: string }).guessId === `b-${roundIndex}-1`,
        );

        // Wait briefly for frames to propagate to Alice & Sniffer
        await alice.waitFor(
          (f) =>
            f.type === 'pattern.revealed' &&
            (f.payload as { roundIndex: number }).roundIndex === roundIndex,
        );

        // Also request fresh snapshots mid-round for both Alice and Sniffer
        const aliceIdxBefore = alice.received.length;
        alice.send('request_snapshot', {});
        sniffer.send('request_snapshot', {});
        await alice.waitFor((f) => f.type === 'snapshot', 5_000, aliceIdxBefore);
        await sniffer.waitFor((f) => f.type === 'snapshot', 5_000, snifferIdxBefore);

        // Assert ZERO leakage in ALL frames received by Alice and Sniffer before settlement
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

        // Alice solves the round while Bob is still racing (separate player, no rate-limit conflict)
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

        // Verify Alice's winning word is NOT leaked on solve before round.settled!
        for (const frame of bob.received.slice(bobIdxPreSolve)) {
          expect(frame.type.startsWith('internal.')).toBe(false);
          const raw = JSON.stringify(frame);
          expect(raw).not.toContain(secret.word);
          expect(raw).not.toContain(secret.salt);
        }

        // Settle via sudden death / hard cap trigger (so Bob didn't submit the word either)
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
        expect((settled.payload as { word: string }).word).toBe(secret.word);
        expect((settled.payload as { salt: string }).salt).toBe(secret.salt);

        if (roundIndex < 2) {
          alice.send('round.skip_settled', {});
        }
      }

      // Finalize series
      alice.send('round.skip_settled', {});
      const complete = await sniffer.waitFor((f) => f.type === 'series.completed');
      expect((complete.payload as { words: string[] }).words).toHaveLength(3);
    } finally {
      await alice.close();
      await bob.close();
      await sniffer.close();
    }
  }, 15_000);
});
