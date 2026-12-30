import { z } from 'zod';

export const PROTOCOL_VERSION = 1 as const;
export const SUBPROTOCOL = 'ichnos.v1' as const;

export const CROCKFORD_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const RoomCodeSchema = z
  .string()
  .length(6)
  .regex(/^[0-9A-HJKMNP-TV-Z]{6}$/i)
  .transform((s) => s.toUpperCase());

export const REACTION_EMOJIS = ['🔥', '👏', '😂', '😱', '💀', '❤️'] as const;
export const ReactionEmojiSchema = z.string().trim().min(1).max(16);
export type ReactionEmoji = z.infer<typeof ReactionEmojiSchema>;

export const DEFAULT_AVATARS = [
  '🐺',
  '🦊',
  '🐙',
  '🦉',
  '🐸',
  '🦁',
  '🐼',
  '🐉',
  '👻',
  '🤖',
  '⚡',
  '🎯',
] as const;
export const AvatarSchema = z.string().trim().min(1).max(16);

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

export const TileSchema = z.enum(['C', 'P', 'A']);
export const PatternSchema = z.tuple([TileSchema, TileSchema, TileSchema, TileSchema, TileSchema]);
export const PhaseSchema = z.enum([
  'LOBBY',
  'ROUND_READY',
  'ROUND_LIVE',
  'ROUND_SETTLED',
  'SERIES_COMPLETE',
]);
export const PresenceSchema = z.enum(['connected', 'reconnecting', 'abandoned']);
export const RoleSchema = z.enum(['player', 'spectator']);
export const RoundStatusSchema = z.enum(['racing', 'solved', 'exhausted', 'dnf']);

export const SettingsSchema = z.object({
  rounds: z.union([z.literal(1), z.literal(3), z.literal(5)]),
  revealDelayMs: z.union([z.literal(0), z.literal(2000), z.literal(4000), z.literal(8000)]),
  hardMode: z.boolean(),
  suddenDeathS: z.union([
    z.literal(30),
    z.literal(45),
    z.literal(60),
    z.literal(120),
    z.literal('off'),
  ]),
});
export const PartialSettingsSchema = SettingsSchema.partial();
export type WireSettings = z.infer<typeof SettingsSchema>;
