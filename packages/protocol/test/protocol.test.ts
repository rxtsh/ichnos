import { describe, expect, it } from 'vitest';
import {
  AvatarSchema,
  ClientCommandSchema,
  ErrorCodeSchema,
  PROTOCOL_VERSION,
  ReactionEmojiSchema,
  RoomCodeSchema,
  SUBPROTOCOL,
  isSingleEmoji,
} from '../src/index.js';

describe('@ichnos/protocol', () => {
  it('exposes PROTOCOL_VERSION 1 and SUBPROTOCOL ichnos.v1', () => {
    expect(PROTOCOL_VERSION).toBe(1);
    expect(SUBPROTOCOL).toBe('ichnos.v1');
  });

  it('validates 5-digit numeric room codes', () => {
    expect(RoomCodeSchema.parse('01234')).toBe('01234');
    expect(RoomCodeSchema.parse('98765')).toBe('98765');
    expect(() => RoomCodeSchema.parse('ABCDE')).toThrow();
    expect(() => RoomCodeSchema.parse('123456')).toThrow();
    expect(() => RoomCodeSchema.parse('1234')).toThrow();
    expect(() => RoomCodeSchema.parse('12A45')).toThrow();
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

  it('accepts only single emojis for avatars and reactions', () => {
    for (const valid of ['🔥', '🐺', '❤️', '❤', '🇮🇳', '1️⃣', '👨‍💻', '👍🏽']) {
      expect(isSingleEmoji(valid)).toBe(true);
      expect(ReactionEmojiSchema.safeParse(valid).success).toBe(true);
      expect(AvatarSchema.safeParse(valid).success).toBe(true);
    }
    for (const invalid of ['', '   ', 'a', 'abc', '5', '!', '🔥a', 'a🔥', '🔥🔥', 'hi!']) {
      expect(isSingleEmoji(invalid)).toBe(false);
      expect(ReactionEmojiSchema.safeParse(invalid).success).toBe(false);
      expect(AvatarSchema.safeParse(invalid).success).toBe(false);
    }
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
      'not_your_turn',
      'quota_exhausted',
      'teams_locked',
      'invalid_team_size',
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
