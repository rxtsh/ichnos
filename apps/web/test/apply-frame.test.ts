import { describe, expect, it } from 'vitest';
import type { ProjectedRoomState, ServerEnvelope } from '@ichnos/protocol';
import { formatHumanDuration } from '../src/lib/format-time.js';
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
      hints: 'on',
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
    const hintErr: ServerEnvelope = {
      v: 1,
      seq: 4,
      roomId: 'r1',
      type: 'error',
      payload: { code: 'rate_limited', message: 'Hint limit: slow down', retryable: true },
    };
    expect(applyServerFrame(makePatch(), chatErr).pendingGuess).toEqual({
      guessId: 'g1',
      word: 'SLATE',
    });
    expect(applyServerFrame(makePatch(), reactionErr).pendingGuess).toEqual({
      guessId: 'g1',
      word: 'SLATE',
    });
    expect(applyServerFrame(makePatch(), hintErr).pendingGuess).toEqual({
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

  it('deduplicates FFA guess.accepted rows by row index on retried/replayed acks', () => {
    const base = makePatch({
      room: {
        roomId: 'r1',
        code: '12345',
        phase: 'ROUND_LIVE',
        hostId: 'p1',
        settings: {
          mode: 'ffa',
          rounds: 1,
          difficulty: 'standard',
          hints: 'on',
          hardMode: false,
          suddenDeathS: 120,
          turnTimeoutS: 30,
        },
        players: [
          { playerId: 'p1', name: 'Alice', presence: 'connected', role: 'player', joinedAt: 1 },
        ],
        you: { playerId: 'p1', role: 'player', rttCreditMs: 0 },
        series: {
          dictVersion: 'v1',
          roundCount: 1,
          current: 0,
          rounds: [
            {
              index: 0,
              commitment: 'abc',
              startedAt: 100,
              hardEndsAt: 240_100,
              players: {
                p1: {
                  status: 'racing',
                  revealedPatterns: [],
                  totalRows: 0,
                  ownRows: [],
                  points: 0,
                },
              },
            },
          ],
        },
        seq: 1,
      },
    });
    const ack: ServerEnvelope = {
      v: 1,
      seq: 2,
      roomId: 'r1',
      type: 'guess.accepted',
      payload: {
        roundIndex: 0,
        guessId: 'g1',
        row: 0,
        word: 'SLATE',
        pattern: ['A', 'A', 'P', 'A', 'A'],
      },
    };
    const afterFirst = applyServerFrame(base, ack);
    const afterRetry = applyServerFrame(afterFirst, { ...ack, seq: 3 });
    const round = afterRetry.room?.series?.rounds[0];
    expect(round?.players['p1']?.ownRows).toHaveLength(1);
    expect(round?.players['p1']?.totalRows).toBe(1);
    expect(round?.players['p1']?.status).toBe('racing');
  });

  it('clears currentInput when the local player is skipped on turn timeout', () => {
    const base = makePatch({
      currentInput: 'CRA',
      pendingGuess: null,
      room: {
        roomId: 'r1',
        code: '12345',
        phase: 'ROUND_LIVE',
        hostId: 'p1',
        settings: {
          mode: 'team',
          rounds: 1,
          difficulty: 'standard',
          hints: 'on',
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
            teamId: 'team_a',
          },
        ],
        you: { playerId: 'p1', role: 'player', rttCreditMs: 0, teamId: 'team_a' },
        series: {
          dictVersion: 'v1',
          roundCount: 1,
          current: 0,
          rounds: [
            {
              index: 0,
              commitment: 'abc',
              startedAt: 100,
              hardEndsAt: 240_100,
              players: {},
              teams: {
                team_a: {
                  teamId: 'team_a',
                  label: 'Slate Ravens',
                  members: ['p1'],
                  status: 'racing',
                  revealedPatterns: [],
                  totalRows: 0,
                  board: [],
                  quotas: { p1: { cap: 6, used: 0, skipped: 0 } },
                  turnOrder: ['p1'],
                  activeTurnIndex: 0,
                  activePlayerId: 'p1',
                  turnEndsAt: 30_100,
                  points: 0,
                },
                team_b: {
                  teamId: 'team_b',
                  label: 'Amber Foxes',
                  members: ['p2'],
                  status: 'racing',
                  revealedPatterns: [],
                  totalRows: 0,
                  quotas: { p2: { cap: 6, used: 0, skipped: 0 } },
                  turnOrder: ['p2'],
                  activeTurnIndex: 0,
                  activePlayerId: 'p2',
                  turnEndsAt: 30_100,
                  points: 0,
                },
              },
            },
          ],
        },
        seq: 1,
      },
    });
    const skippedSelf: ServerEnvelope = {
      v: 1,
      seq: 2,
      roomId: 'r1',
      type: 'turn.skipped',
      payload: { roundIndex: 0, teamId: 'team_a', playerId: 'p1', reason: 'timeout' },
    };
    expect(applyServerFrame(base, skippedSelf).currentInput).toBe('');

    const skippedOther: ServerEnvelope = {
      v: 1,
      seq: 2,
      roomId: 'r1',
      type: 'turn.skipped',
      payload: { roundIndex: 0, teamId: 'team_b', playerId: 'p2', reason: 'timeout' },
    };
    expect(applyServerFrame(base, skippedOther).currentInput).toBe('CRA');
  });

  it('clears pendingGuess and currentInput on round.settled', () => {
    const base = makePatch({
      room: {
        roomId: 'r1',
        code: '12345',
        phase: 'ROUND_LIVE',
        hostId: 'p1',
        settings: {
          mode: 'ffa',
          rounds: 1,
          difficulty: 'standard',
          hints: 'on',
          hardMode: false,
          suddenDeathS: 120,
          turnTimeoutS: 30,
        },
        players: [
          { playerId: 'p1', name: 'Alice', presence: 'connected', role: 'player', joinedAt: 1 },
        ],
        you: { playerId: 'p1', role: 'player', rttCreditMs: 0 },
        series: {
          dictVersion: 'v1',
          roundCount: 1,
          current: 0,
          rounds: [
            {
              index: 0,
              commitment: 'abc',
              startedAt: 100,
              hardEndsAt: 240_100,
              players: {
                p1: {
                  status: 'racing',
                  revealedPatterns: [],
                  totalRows: 0,
                  ownRows: [],
                  points: 0,
                },
              },
            },
          ],
        },
        seq: 1,
      },
    });
    const settled: ServerEnvelope = {
      v: 1,
      seq: 2,
      roomId: 'r1',
      type: 'round.settled',
      payload: {
        roundIndex: 0,
        word: 'SLATE',
        salt: 'salt',
        standings: [],
        boards: {},
      },
    };
    const next = applyServerFrame(base, settled);
    expect(next.pendingGuess).toBeNull();
    expect(next.currentInput).toBe('');
  });

  it('drops stale team chat messages when switching teams or returning to FFA', () => {
    const base = makePatch({
      chat: [
        { playerId: 'p1', name: 'Alice', text: 'hello all', sentAt: 1, channel: 'all' },
        {
          playerId: 'p1',
          name: 'Alice',
          text: 'team secret',
          sentAt: 2,
          channel: 'team',
          teamId: 'team_a',
        },
      ],
      room: {
        roomId: 'r1',
        code: '12345',
        phase: 'LOBBY',
        hostId: 'p1',
        settings: {
          mode: 'team',
          rounds: 1,
          difficulty: 'standard',
          hints: 'on',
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
            teamId: 'team_a',
          },
          {
            playerId: 'p2',
            name: 'Bob',
            presence: 'connected',
            role: 'player',
            joinedAt: 2,
            teamId: 'team_b',
          },
        ],
        lobbyTeams: { p1: 'team_a', p2: 'team_b' },
        you: { playerId: 'p1', role: 'player', rttCreditMs: 0, teamId: 'team_a' },
        seq: 1,
      },
    });

    const swapped = applyServerFrame(base, {
      v: 1,
      seq: 2,
      roomId: 'r1',
      type: 'teams.updated',
      payload: { lobbyTeams: { p1: 'team_b', p2: 'team_a' } },
    });
    expect(swapped.chat.map((m) => m.text)).toEqual(['hello all']);

    const toFfa = applyServerFrame(base, {
      v: 1,
      seq: 2,
      roomId: 'r1',
      type: 'settings.updated',
      payload: {
        settings: {
          mode: 'ffa',
          rounds: 1,
          difficulty: 'standard',
          hints: 'on',
          hardMode: false,
          suddenDeathS: 120,
          turnTimeoutS: 30,
        },
      },
    });
    expect(toFfa.chat.map((m) => m.text)).toEqual(['hello all']);
  });

  it('handles hint.revealed and gates hint.used by settings.hints', () => {
    const baseRoom: ProjectedRoomState = {
      roomId: 'r1',
      code: '12345',
      phase: 'ROUND_LIVE',
      hostId: 'p1',
      settings: {
        mode: 'ffa',
        rounds: 1,
        difficulty: 'standard',
        hints: 'on',
        hardMode: false,
        suddenDeathS: 120,
        turnTimeoutS: 30,
      },
      players: [
        { playerId: 'p1', name: 'Alice', presence: 'connected', role: 'player', joinedAt: 1 },
        { playerId: 'p2', name: 'Bob', presence: 'connected', role: 'player', joinedAt: 2 },
      ],
      you: { playerId: 'p1', role: 'player', rttCreditMs: 0 },
      series: {
        dictVersion: 'v1',
        roundCount: 1,
        current: 0,
        rounds: [
          {
            index: 0,
            commitment: 'abc',
            startedAt: 100,
            hardEndsAt: 240_100,
            players: {
              p1: { status: 'racing', revealedPatterns: [], totalRows: 3, ownRows: [], points: 0 },
              p2: { status: 'racing', revealedPatterns: [], totalRows: 3, points: 0 },
            },
          },
        ],
      },
      seq: 1,
    };
    const base = makePatch({ room: baseRoom });

    const revealed = applyServerFrame(base, {
      v: 1,
      seq: 2,
      roomId: 'r1',
      type: 'hint.revealed',
      payload: { roundIndex: 0, playerId: 'p1', usedBy: 'p1', hint: 'Test clue.' },
    });
    expect(revealed.room?.series?.rounds[0]?.players['p1']?.ownHint).toBe('Test clue.');
    expect(revealed.room?.series?.rounds[0]?.players['p1']?.hintUsed).toBe(true);

    const usedOn = applyServerFrame(revealed, {
      v: 1,
      seq: 3,
      roomId: 'r1',
      type: 'hint.used',
      payload: { roundIndex: 0, playerId: 'p2' },
    });
    expect(usedOn.room?.series?.rounds[0]?.players['p2']?.hintUsed).toBe(true);

    const privateBase = makePatch({
      room: { ...baseRoom, settings: { ...baseRoom.settings, hints: 'private' } },
    });
    const usedPriv = applyServerFrame(privateBase, {
      v: 1,
      seq: 4,
      roomId: 'r1',
      type: 'hint.used',
      payload: { roundIndex: 0, playerId: 'p2' },
    });
    expect(usedPriv.room?.series?.rounds[0]?.players['p2']?.hintUsed).toBeUndefined();
  });

  it('stores word meaning on settled rounds even when hints are disabled', () => {
    const base = makePatch({
      room: {
        roomId: 'r1',
        code: '12345',
        phase: 'ROUND_LIVE',
        hostId: 'p1',
        settings: {
          mode: 'ffa',
          rounds: 1,
          difficulty: 'standard',
          hints: 'off',
          hardMode: true,
          suddenDeathS: 120,
          turnTimeoutS: 30,
        },
        players: [
          { playerId: 'p1', name: 'Alice', presence: 'connected', role: 'player', joinedAt: 1 },
        ],
        you: { playerId: 'p1', role: 'player', rttCreditMs: 0 },
        series: {
          dictVersion: 'v1',
          roundCount: 1,
          current: 0,
          rounds: [
            {
              index: 0,
              commitment: 'abc',
              startedAt: 100,
              hardEndsAt: 240_100,
              players: {
                p1: {
                  status: 'racing',
                  revealedPatterns: [],
                  totalRows: 0,
                  ownRows: [],
                  points: 0,
                },
              },
            },
          ],
        },
        seq: 1,
      },
    });
    const next = applyServerFrame(base, {
      v: 1,
      seq: 2,
      roomId: 'r1',
      type: 'round.settled',
      payload: {
        roundIndex: 0,
        word: 'ABIDE',
        salt: 's0',
        meaning: 'Put up with something or somebody unpleasant.',
        standings: [],
        boards: {},
      },
    });
    expect(next.room?.series?.rounds[0]?.settled?.meaning).toBe(
      'Put up with something or somebody unpleasant.',
    );
  });

  it('rounds human durations cleanly across minute boundaries', () => {
    expect(formatHumanDuration(59_600)).toBe('1 minute');
    expect(formatHumanDuration(119_700)).toBe('2 minutes');
    expect(formatHumanDuration(61_200)).toBe('1 minute 1 second');
    expect(formatHumanDuration(9_400)).toBe('9.4 seconds');
  });
});
