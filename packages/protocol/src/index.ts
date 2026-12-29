import { z } from 'zod';

export const PROTOCOL_VERSION = 1 as const;
export const SUBPROTOCOL = 'ichnos.v1' as const;

export const ErrorCodeSchema = z.enum([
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
]);

export type ErrorCode = z.infer<typeof ErrorCodeSchema>;
