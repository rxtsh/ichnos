import { z } from 'zod';

export const PROTOCOL_VERSION = 1 as const;
export const SUBPROTOCOL = 'ichnos.v1' as const;

export const ROOM_CODE_LENGTH = 5 as const;
export const RoomCodeSchema = z
  .string()
  .length(ROOM_CODE_LENGTH)
  .regex(/^\d{5}$/, { message: 'Room code must be 5 digits' });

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
  'not_your_turn',
  'quota_exhausted',
  'teams_locked',
  'invalid_team_size',
  'hint_locked',
  'hint_unavailable',
  'not_host',
  'lobby_only',
  'rate_limited',
  'room_full',
  'room_not_found',
  'invalid_payload',
  'protocol_version',
]);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

export const ChatChannelSchema = z.enum(['all', 'team']);
export type ChatChannel = z.infer<typeof ChatChannelSchema>;

export const HintsModeSchema = z.enum(['on', 'off', 'private']);
export type HintsMode = z.infer<typeof HintsModeSchema>;

export const GameModeSchema = z.enum(['ffa', 'team']);
export type GameMode = z.infer<typeof GameModeSchema>;

export const WordDifficultySchema = z.enum(['standard', 'easy', 'medium', 'hard']);
export type WordDifficulty = z.infer<typeof WordDifficultySchema>;

export const TurnTimeoutSSchema = z.union([z.literal(20), z.literal(30), z.literal(45)]);
export type TurnTimeoutS = z.infer<typeof TurnTimeoutSSchema>;

export const TeamIdSchema = z.enum(['team_a', 'team_b']);
export const ScoringModeKeySchema = z.enum(['ffa', 'team_1v1', 'team_2v2', 'team_3v3']);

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
  mode: GameModeSchema,
  rounds: z.union([z.literal(1), z.literal(3), z.literal(5)]),
  difficulty: WordDifficultySchema,
  hints: HintsModeSchema,
  hardMode: z.boolean(),
  suddenDeathS: z.union([
    z.literal(30),
    z.literal(45),
    z.literal(60),
    z.literal(120),
    z.literal('off'),
  ]),
  turnTimeoutS: TurnTimeoutSSchema,
});
export const PartialSettingsSchema = SettingsSchema.partial();
export type WireSettings = z.infer<typeof SettingsSchema>;
