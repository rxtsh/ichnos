import type { ChatChannel, ErrorCode, ReactionEmoji, WireSettings } from './schemas.js';
import type {
  GuessRow,
  Pattern,
  Phase,
  PlayerId,
  Presence,
  Role,
  RoundScoringConfig,
  RoundStatus,
  SeriesStanding,
  Standing,
  TeamDefinition,
  TeamId,
  TeamQuota,
} from './types-mirror.js';

export interface ProjectedPlayerInfo {
  readonly playerId: PlayerId;
  readonly name: string;
  readonly avatar?: string;
  readonly presence: Presence;
  readonly role: Role;
  readonly joinedAt: number;
  readonly pingMs?: number;
  readonly teamId?: TeamId;
}

export interface ProjectedPlayerRound {
  readonly status: RoundStatus;
  readonly revealedPatterns: readonly Pattern[];
  readonly totalRows: number;
  readonly ownRows?: readonly GuessRow[];
  readonly hintUsed?: boolean;
  readonly ownHint?: string;
  readonly hintPenalty?: number;
  readonly solveMs?: number;
  readonly rttCreditMs?: number;
  readonly guessScore?: number;
  readonly timeScore?: number;
  readonly finalScore?: number;
  readonly placement?: number;
  readonly points: number;
}

export interface ProjectedTeamRound {
  readonly teamId: TeamId;
  readonly label: string;
  readonly members: readonly PlayerId[];
  readonly status: RoundStatus;
  readonly revealedPatterns: readonly Pattern[];
  readonly totalRows: number;
  readonly board?: readonly GuessRow[];
  readonly hintUsed?: boolean;
  readonly hintUsedBy?: PlayerId;
  readonly ownHint?: string;
  readonly hintPenalty?: number;
  readonly quotas: Readonly<Record<PlayerId, TeamQuota>>;
  readonly turnOrder: readonly PlayerId[];
  readonly activeTurnIndex: number;
  readonly activePlayerId: PlayerId;
  readonly turnEndsAt: number;
  readonly solvedBy?: PlayerId;
  readonly solveMs?: number;
  readonly rttCreditMs?: number;
  readonly guessScore?: number;
  readonly timeScore?: number;
  readonly finalScore?: number;
  readonly placement?: number;
  readonly points: number;
}

export interface ProjectedRoundState {
  readonly index: number;
  readonly commitment: string;
  readonly startedAt: number;
  readonly hardEndsAt: number;
  readonly suddenDeathEndsAt?: number;
  readonly scoring?: RoundScoringConfig;
  readonly players: Readonly<Record<PlayerId, ProjectedPlayerRound>>;
  readonly teams?: Readonly<Record<TeamId, ProjectedTeamRound>>;
  readonly settled?: {
    readonly word: string;
    readonly salt: string;
    readonly meaning?: string;
    readonly standings: readonly Standing[];
    readonly boards: Readonly<Record<PlayerId, readonly GuessRow[]>>;
  };
}

export interface ProjectedRoomState {
  readonly roomId: string;
  readonly code: string;
  readonly phase: Phase;
  readonly hostId: PlayerId;
  readonly settings: WireSettings;
  readonly players: readonly ProjectedPlayerInfo[];
  readonly lobbyTeams?: Readonly<Record<PlayerId, TeamId>>;
  readonly teamLabels?: Readonly<Record<TeamId, string>>;
  readonly you: {
    readonly playerId: PlayerId;
    readonly role: Role;
    readonly rttCreditMs: number;
    readonly teamId?: TeamId;
  };
  readonly series?: {
    readonly dictVersion: string;
    readonly roundCount: 1 | 3 | 5;
    readonly current: number;
    readonly teams?: readonly TeamDefinition[];
    readonly rounds: readonly ProjectedRoundState[];
    readonly finalStandings?: readonly SeriesStanding[];
  };
  readonly readyEndsAt?: number;
  readonly kickVotes?: Readonly<Record<PlayerId, readonly PlayerId[]>>;
  readonly inactivityExpiresAt?: number;
  readonly seq: number;
}

export interface ServerEnvelope<T extends string = string, P = unknown> {
  readonly v: 1;
  readonly seq: number;
  readonly roomId: string;
  readonly type: T;
  readonly payload: P;
}

export interface ChatMessagePayload {
  readonly playerId: PlayerId;
  readonly name: string;
  readonly avatar?: string;
  readonly text: string;
  readonly sentAt: number;
  readonly system?: boolean;
  readonly channel?: ChatChannel;
  readonly teamId?: TeamId;
}

export interface ReactionBurstPayload {
  readonly playerId: PlayerId;
  readonly emoji: ReactionEmoji;
  readonly count: number;
  readonly targetPlayerId?: PlayerId;
}

export interface ErrorPayload {
  readonly code: ErrorCode;
  readonly message: string;
  readonly retryable: boolean;
}

export interface RoomSummaryResponse {
  readonly code: string;
  readonly phase: Phase;
  readonly playerCount: number;
  readonly maxPlayers: number;
}

export interface MatchHistoryStanding {
  readonly playerId: PlayerId;
  readonly name: string;
  readonly avatar: string;
  readonly rank: number;
  readonly totalPoints: number;
  readonly wordsSolved: number;
  readonly roundCount: number;
  readonly totalSolveMs: number;
  readonly avgSolveMs: number | null;
  readonly avgGuesses: number;
  readonly totalGuesses: number;
}

export interface MatchHistoryEntry {
  readonly id: number;
  readonly roomId: string;
  readonly code: string;
  readonly completedAt: number;
  readonly roundCount: number;
  readonly words: readonly string[];
  readonly standings: readonly MatchHistoryStanding[];
}
