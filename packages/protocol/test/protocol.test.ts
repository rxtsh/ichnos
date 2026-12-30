import { describe, expect, it } from 'vitest';
import {
  ClientCommandSchema,
  ErrorCodeSchema,
  PROTOCOL_VERSION,
  RoomCodeSchema,
  SUBPROTOCOL,
} from '../src/index.js';

describe('@ichnos/protocol', () => {
  it('exposes PROTOCOL_VERSION 1 and SUBPROTOCOL ichnos.v1', () => {
    expect(PROTOCOL_VERSION).toBe(1);
    expect(SUBPROTOCOL).toBe('ichnos.v1');
  });

  it('validates Crockford base32 room codes (excluding I, L, O, U)', () => {
    expect(RoomCodeSchema.parse('abc234')).toBe('ABC234');
    expect(() => RoomCodeSchema.parse('ABCDEI')).toThrow();
    expect(() => RoomCodeSchema.parse('ABCDEL')).toThrow();
    expect(() => RoomCodeSchema.parse('ABCDEO')).toThrow();
    expect(() => RoomCodeSchema.parse('ABCDEU')).toThrow();
    expect(() => RoomCodeSchema.parse('ABC')).toThrow();
  });

  it('validates all client commands and rejects bad envelopes', () => {
    const create = ClientCommandSchema.parse({
      v: 1,
      cmdId: 'c1',
      type: 'room.create',
      payload: { name: '  Alice  ' },
    });
    expect(create.type).toBe('room.create');
    if (create.type === 'room.create') {
      expect(create.payload.name).toBe('Alice');
    }

    const guess = ClientCommandSchema.parse({
      v: 1,
      cmdId: 'c2',
      type: 'guess.submit',
      payload: { roundIndex: 0, guessId: 'g1', word: 'CRANE' },
    });
    expect(guess.type).toBe('guess.submit');

    expect(
      ClientCommandSchema.safeParse({
        v: 2,
        cmdId: 'c3',
        type: 'room.leave',
        payload: {},
      }).success,
    ).toBe(false);

    expect(
      ClientCommandSchema.safeParse({
        v: 1,
        cmdId: 'c4',
        type: 'reaction.send',
        payload: { emoji: '🚀' },
      }).success,
    ).toBe(true);

    expect(
      ClientCommandSchema.safeParse({
        v: 1,
        cmdId: 'c5',
        type: 'reaction.send',
        payload: { emoji: '   ' },
      }).success,
    ).toBe(false);
  });

  it('includes all canonical error codes', () => {
    const codes = [
      'bad_length',
      'not_in_dict',
      'duplicate_guess',
      'hard_mode_violation',
      'round_not_live',
      'round_mismatch',
      'rows_exhausted',
      'already_finished',
      'not_host',
      'lobby_only',
      'rate_limited',
      'room_full',
      'room_not_found',
      'invalid_payload',
      'protocol_version',
    ];
    for (const c of codes) {
      expect(ErrorCodeSchema.parse(c)).toBe(c);
    }
  });
});
