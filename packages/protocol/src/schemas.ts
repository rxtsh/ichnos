import { z } from 'zod';

export const PROTOCOL_VERSION = 1 as const;
export const SUBPROTOCOL = 'ichnos.v1' as const;

export const CROCKFORD_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const RoomCodeSchema = z
  .string()
  .length(6)
  .regex(/^[0-9A-HJKMNP-TV-Z]{6}$/i)
  .transform((s) => s.toUpperCase());

const PICTOGRAPHIC_RE = /\p{Extended_Pictographic}/u;
const SPECIAL_EMOJI_RE = /^(?:\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3)$/u;
const ASCII_TEXT_RE = /[A-Za-z]/;

export function isSingleEmoji(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 16) return false;
  const segmenter =
    typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
      ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
      : undefined;
  const graphemes =
    segmenter !== undefined
      ? Array.from(segmenter.segment(trimmed), (s) => s.segment)
      : Array.from(trimmed);
  if (graphemes.length !== 1) return false;
  const g = graphemes[0];
  if (g === undefined) return false;
  if (SPECIAL_EMOJI_RE.test(g)) return true;
  return !ASCII_TEXT_RE.test(g) && PICTOGRAPHIC_RE.test(g);
}

export const REACTION_EMOJIS = ['🔥', '👏', '😂', '😱', '💀', '❤️'] as const;
export const ReactionEmojiSchema = z
  .string()
  .trim()
  .min(1)
  .max(16)
  .refine(isSingleEmoji, { message: 'Must be a single emoji' });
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
export const AvatarSchema = z
  .string()
  .trim()
  .min(1)
  .max(16)
  .refine(isSingleEmoji, { message: 'Must be a single emoji' });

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
