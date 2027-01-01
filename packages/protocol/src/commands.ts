import { z } from 'zod';
import {
  AvatarSchema,
  ChatChannelSchema,
  PROTOCOL_VERSION,
  PartialSettingsSchema,
  ReactionEmojiSchema,
  RoomCodeSchema,
} from './schemas.js';

export const PlayerNameSchema = z.string().trim().min(1).max(20);

const CmdBase = {
  v: z.literal(PROTOCOL_VERSION),
  cmdId: z.string().min(1).max(100),
};

export const RoomCreateCommandSchema = z.object({
  ...CmdBase,
  type: z.literal('room.create'),
  payload: z.object({ name: PlayerNameSchema, avatar: AvatarSchema.optional() }),
});

export const RoomJoinCommandSchema = z.object({
  ...CmdBase,
  type: z.literal('room.join'),
  payload: z.object({
    code: RoomCodeSchema,
    name: PlayerNameSchema,
    avatar: AvatarSchema.optional(),
    asSpectator: z.boolean().optional(),
  }),
});

export const RoomLeaveCommandSchema = z.object({
  ...CmdBase,
  type: z.literal('room.leave'),
  payload: z.object({}),
});

export const PlayerRenameCommandSchema = z.object({
  ...CmdBase,
  type: z.literal('player.rename'),
  payload: z.object({ name: PlayerNameSchema }),
});

export const SettingsUpdateCommandSchema = z.object({
  ...CmdBase,
  type: z.literal('settings.update'),
  payload: PartialSettingsSchema,
});

export const SeriesStartCommandSchema = z.object({
  ...CmdBase,
  type: z.literal('series.start'),
  payload: z.object({}),
});

export const GuessSubmitCommandSchema = z.object({
  ...CmdBase,
  type: z.literal('guess.submit'),
  payload: z.object({
    roundIndex: z.number().int().min(0).max(10),
    guessId: z.string().min(1).max(100),
    word: z.string().min(1).max(20),
  }),
});

export const HintRequestCommandSchema = z.object({
  ...CmdBase,
  type: z.literal('hint.request'),
  payload: z.object({
    roundIndex: z.number().int().min(0).max(10),
  }),
});

export const RoundSkipSettledCommandSchema = z.object({
  ...CmdBase,
  type: z.literal('round.skip_settled'),
  payload: z.object({}),
});

export const SeriesRestartCommandSchema = z.object({
  ...CmdBase,
  type: z.literal('series.restart'),
  payload: z.object({}),
});

export const VoteKickCastCommandSchema = z.object({
  ...CmdBase,
  type: z.literal('vote_kick.cast'),
  payload: z.object({ targetPlayerId: z.string().min(1).max(100) }),
});

export const TeamsSwapCommandSchema = z.object({
  ...CmdBase,
  type: z.literal('teams.swap'),
  payload: z.object({
    playerA: z.string().min(1).max(100),
    playerB: z.string().min(1).max(100),
  }),
});

export const ChatSendCommandSchema = z.object({
  ...CmdBase,
  type: z.literal('chat.send'),
  payload: z.object({
    text: z.string().trim().min(1).max(200),
    channel: ChatChannelSchema.optional(),
  }),
});

export const ReactionSendCommandSchema = z.object({
  ...CmdBase,
  type: z.literal('reaction.send'),
  payload: z.object({
    emoji: ReactionEmojiSchema,
    targetPlayerId: z.string().min(1).max(100).optional(),
  }),
});

export const ResumeCommandSchema = z.object({
  ...CmdBase,
  type: z.literal('resume'),
  payload: z.object({
    roomId: z.string().min(1).max(100),
    resumeToken: z.string().min(1).max(200),
    lastSeq: z.number().int().min(0),
  }),
});

export const RequestSnapshotCommandSchema = z.object({
  ...CmdBase,
  type: z.literal('request_snapshot'),
  payload: z.object({}),
});

export const PongCommandSchema = z.object({
  ...CmdBase,
  type: z.literal('pong'),
  payload: z.object({ t0: z.number().finite() }),
});

export const ClientCommandSchema = z.discriminatedUnion('type', [
  RoomCreateCommandSchema,
  RoomJoinCommandSchema,
  RoomLeaveCommandSchema,
  PlayerRenameCommandSchema,
  SettingsUpdateCommandSchema,
  SeriesStartCommandSchema,
  GuessSubmitCommandSchema,
  HintRequestCommandSchema,
  RoundSkipSettledCommandSchema,
  SeriesRestartCommandSchema,
  VoteKickCastCommandSchema,
  TeamsSwapCommandSchema,
  ChatSendCommandSchema,
  ReactionSendCommandSchema,
  ResumeCommandSchema,
  RequestSnapshotCommandSchema,
  PongCommandSchema,
]);

export type ClientCommand = z.infer<typeof ClientCommandSchema>;
