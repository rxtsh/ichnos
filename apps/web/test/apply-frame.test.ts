import { describe, expect, it } from 'vitest';
import type { ProjectedRoomState, ServerEnvelope } from '@ichnos/protocol';
import { applyServerFrame, type FrameStatePatch } from '../src/store/apply-frame.js';

function makePatch(overrides: Partial<FrameStatePatch> = {}): FrameStatePatch {
  const room: ProjectedRoomState = {
    roomId: 'r1',
    code: '12345',
    phase: 'ROUND_LIVE',
    hostId: 'p1',
    settings: {
      mode: 'ffa',
      rounds: 1,
      difficulty: 'standard',
      hardMode: false,
      suddenDeathS: 120,
      turnTimeoutS: 30,
    },
    players: [
      {
        playerId: 'p1',
        name: 'Alice',
        presence: 'connected',
        role: 'player',
        joinedAt: 1,
      },
    ],
    you: { playerId: 'p1', role: 'player', rttCreditMs: 0 },
    seq: 1,
  };
  return {
    room,
    chat: [],
    reactions: [],
    toast: null,
    announcement: '',
    pendingGuess: { guessId: 'g1', word: 'SLATE' },
    currentInput: 'SLATE',
    drainingMs: null,
    resumeToken: 'tok',
    ...overrides,
  };
}

describe('applyServerFrame pendingGuess unlock guards', () => {
  it('clears pendingGuess on guess rate_limited error while preserving typed input', () => {
    const frame: ServerEnvelope = {
      v: 1,
      seq: 2,
      roomId: 'r1',
      type: 'error',
      payload: {
        code: 'rate_limited',
        message: 'Slow down: 1 guess per second',
        retryable: true,
      },
    };
    const next = applyServerFrame(makePatch(), frame);
    expect(next.pendingGuess).toBeNull();
    expect(next.currentInput).toBe('SLATE');
    expect(next.toast).toBe('Slow down: 1 guess per second');
  });

  it('keeps pendingGuess intact on chat/reaction rate_limited errors', () => {
    const chatErr: ServerEnvelope = {
      v: 1,
      seq: 2,
      roomId: 'r1',
      type: 'error',
      payload: { code: 'rate_limited', message: 'Chat limit: 5 per 10s', retryable: true },
    };
    const reactionErr: ServerEnvelope = {
      v: 1,
      seq: 3,
      roomId: 'r1',
      type: 'error',
      payload: { code: 'rate_limited', message: 'Reaction limit: 10/s', retryable: true },
    };
    expect(applyServerFrame(makePatch(), chatErr).pendingGuess).toEqual({
      guessId: 'g1',
      word: 'SLATE',
    });
    expect(applyServerFrame(makePatch(), reactionErr).pendingGuess).toEqual({
      guessId: 'g1',
      word: 'SLATE',
    });
  });

  it('clears stale pendingGuess when a fresh snapshot arrives', () => {
    const base = makePatch();
    const frame: ServerEnvelope = {
      v: 1,
      seq: 5,
      roomId: 'r1',
      type: 'snapshot',
      payload: base.room,
    };
    const next = applyServerFrame(base, frame);
    expect(next.pendingGuess).toBeNull();
  });
});
