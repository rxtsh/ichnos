export type PlayerId = string;
export type TeamId = 'team_a' | 'team_b';
export type GameMode = 'ffa' | 'team';
export type TurnTimeoutS = 20 | 30 | 45;
export type ScoringModeKey = 'ffa' | 'team_1v1' | 'team_2v2' | 'team_3v3';

export type Tile = 'C' | 'P' | 'A';
export type Pattern = readonly [Tile, Tile, Tile, Tile, Tile];

export type Phase = 'LOBBY' | 'ROUND_READY' | 'ROUND_LIVE' | 'ROUND_SETTLED' | 'SERIES_COMPLETE';

export type Presence = 'connected' | 'reconnecting' | 'abandoned';
export type Role = 'player' | 'spectator';
export type RoundStatus = 'racing' | 'solved' | 'exhausted' | 'dnf';
export type FailureReason = 'exhausted' | 'cutoff' | 'abandoned';
export type DifficultyTier = 'easy' | 'medium' | 'hard';
export type WordDifficulty = 'standard' | DifficultyTier;
export type HintsMode = 'on' | 'off' | 'private';

export interface RoundScoringConfig {
  readonly tier: DifficultyTier;
  readonly modeKey: ScoringModeKey;
  readonly hardMode: boolean;
  readonly referenceMs: number;
  readonly referenceSource: 'tier_default';
  readonly guessWeight: number;
  readonly timeWeight: number;
  readonly tieEpsilon: number;
  readonly scoringVersion: 3;
}

export type EngineErrorCode =
  | 'bad_length'
  | 'not_in_dict'
  | 'duplicate_guess'
  | 'hard_mode_violation'
  | 'round_not_live'
  | 'round_mismatch'
  | 'rows_exhausted'
  | 'already_finished'
  | 'not_your_turn'
  | 'quota_exhausted'
  | 'teams_locked'
  | 'invalid_team_size'
  | 'hint_locked'
  | 'hint_unavailable'
  | 'not_host'
  | 'lobby_only'
  | 'room_full'
  | 'invalid_payload';

export interface Settings {
  readonly mode: GameMode;
  readonly rounds: 1 | 3 | 5;
  readonly difficulty: WordDifficulty;
  readonly hints: HintsMode;
  readonly hardMode: boolean;
  readonly suddenDeathS: 30 | 45 | 60 | 120 | 'off';
  readonly turnTimeoutS: TurnTimeoutS;
}

export interface PlayerInfo {
  readonly name: string;
  readonly avatar?: string;
  readonly presence: Presence;
  readonly role: Role;
  readonly joinedAt: number;
}

export interface GuessRow {
  readonly word: string;
  readonly pattern: Pattern;
  readonly receivedAt: number;
  readonly submitterId?: PlayerId;
  readonly solveMs?: number;
  readonly rttCreditMs?: number;
  readonly guessScore?: number;
  readonly timeScore?: number;
  readonly finalScore?: number;
}

export interface PlayerRound {
  readonly status: RoundStatus;
  readonly rows: readonly GuessRow[];
  readonly revealedRows: number;
  readonly hintUsed?: boolean;
  readonly hintPenalty?: number;
  readonly placement?: number;
  readonly points: number;
  readonly guessScore?: number;
  readonly timeScore?: number;
  readonly finalScore?: number;
  readonly rttCreditMs?: number;
}

export interface TeamQuota {
  readonly cap: number;
  readonly used: number;
  readonly skipped: number;
}

export interface TeamMemberContribution {
  readonly guessesContributed: number;
  readonly turnsSkipped: number;
}

export interface TeamTurnState {
  readonly teamId: TeamId;
  readonly activeTurnIndex: number;
  readonly activePlayerId: PlayerId;
  readonly turnEndsAt: number;
  readonly status: RoundStatus;
  readonly solvedBy?: PlayerId;
  readonly quotas: Readonly<Record<PlayerId, TeamQuota>>;
}

export interface TeamDefinition {
  readonly teamId: TeamId;
  readonly label: string;
  readonly members: readonly PlayerId[];
  readonly caps: Readonly<Record<PlayerId, number>>;
  readonly roundOneOrder: readonly PlayerId[];
}

export interface TeamRound {
  readonly teamId: TeamId;
  readonly board: readonly GuessRow[];
  readonly revealedRows: number;
  readonly hintUsed?: boolean;
  readonly hintUsedBy?: PlayerId;
  readonly hintPenalty?: number;
  readonly quotas: Readonly<Record<PlayerId, TeamQuota>>;
  readonly turnOrder: readonly PlayerId[];
  readonly activeTurnIndex: number;
  readonly turnEndsAt: number;
  readonly status: RoundStatus;
  readonly solvedBy?: PlayerId;
  readonly placement?: number;
  readonly points: number;
  readonly guessScore?: number;
  readonly timeScore?: number;
  readonly finalScore?: number;
  readonly rttCreditMs?: number;
}

export interface Standing {
  readonly playerId: PlayerId;
  readonly teamId?: TeamId;
  readonly solvedBy?: PlayerId;
  readonly memberStats?: Readonly<Record<PlayerId, TeamMemberContribution>>;
  readonly status: RoundStatus;
  readonly failureReason?: FailureReason;
  readonly placement?: number;
  readonly points: number;
  readonly guessScore?: number;
  readonly timeScore?: number;
  readonly finalScore?: number;
  readonly rttCreditMs?: number;
  readonly hintUsed?: boolean;
  readonly hintPenalty?: number;
  readonly solveMs?: number;
  readonly guessesUsed: number;
}

export interface SeriesStanding {
  readonly playerId: PlayerId;
  readonly teamId?: TeamId;
  readonly rank: number;
  readonly totalPoints: number;
  readonly totalSolveMs: number;
  readonly totalGuesses: number;
}

export interface SettledRound {
  readonly word: string;
  readonly salt: string;
  readonly standings: readonly Standing[];
}

export interface RoundState {
  readonly index: number;
  readonly commitment: string;
  readonly startedAt: number;
  readonly hardEndsAt: number;
  readonly suddenDeathEndsAt?: number;
  readonly scoring?: RoundScoringConfig;
  readonly players: Readonly<Record<PlayerId, PlayerRound>>;
  readonly teams?: Readonly<Record<TeamId, TeamRound>>;
  readonly settled?: SettledRound;
}

export interface SeriesState {
  readonly seed: string;
  readonly dictVersion: string;
  readonly roundCount: 1 | 3 | 5;
  readonly current: number;
  readonly teams?: readonly TeamDefinition[];
  readonly rounds: readonly RoundState[];
  readonly finalStandings?: readonly SeriesStanding[];
}

export interface RoomState {
  readonly roomId: string;
  readonly code: string;
  readonly phase: Phase;
  readonly hostId: PlayerId;
  readonly settings: Settings;
  readonly players: Readonly<Record<PlayerId, PlayerInfo>>;
  readonly lobbyTeams?: Readonly<Record<PlayerId, TeamId>>;
  readonly teamLabels?: Readonly<Record<TeamId, string>>;
  readonly series?: SeriesState;
  readonly readyEndsAt?: number;
  readonly kickVotes?: Readonly<Record<PlayerId, readonly PlayerId[]>>;
  readonly seq: number;
}

export interface RoundSecret {
  readonly word: string;
  readonly salt: string;
}

export interface Ctx {
  readonly now: number;
  readonly secret?: RoundSecret;
  readonly hint?: string;
  readonly nextCommitment?: string;
  readonly rttCreditMs?: number;
  readonly isValidWord?: (word: string) => boolean;
}

export type TimerKind =
  'ready_end' | 'sudden_death_end' | 'hard_cap' | 'settled_end' | 'grace_expired' | 'turn_timeout';

export interface TimerOpSchedule {
  readonly op: 'schedule';
  readonly key: string;
  readonly kind: TimerKind;
  readonly at: number;
  readonly payload: Readonly<Record<string, string | number>>;
}

export interface TimerOpCancel {
  readonly op: 'cancel';
  readonly key: string;
}

export type TimerOp = TimerOpSchedule | TimerOpCancel;

export type InboundEvent =
  | {
      readonly type: 'player.join';
      readonly playerId: PlayerId;
      readonly name: string;
      readonly avatar?: string;
      readonly asSpectator?: boolean;
    }
  | { readonly type: 'player.leave'; readonly playerId: PlayerId }
  | { readonly type: 'player.disconnected'; readonly playerId: PlayerId }
  | { readonly type: 'player.reconnected'; readonly playerId: PlayerId }
  | { readonly type: 'player.rename'; readonly playerId: PlayerId; readonly name: string }
  | {
      readonly type: 'settings.update';
      readonly playerId: PlayerId;
      readonly settings: Partial<Settings>;
    }
  | {
      readonly type: 'teams.swap';
      readonly playerId: PlayerId;
      readonly playerA: PlayerId;
      readonly playerB: PlayerId;
    }
  | {
      readonly type: 'series.start';
      readonly playerId: PlayerId;
      readonly seed: string;
      readonly dictVersion: string;
      readonly commitment: string;
    }
  | {
      readonly type: 'guess.submit';
      readonly playerId: PlayerId;
      readonly roundIndex: number;
      readonly guessId: string;
      readonly word: string;
    }
  | {
      readonly type: 'hint.request';
      readonly playerId: PlayerId;
      readonly roundIndex: number;
    }
  | { readonly type: 'round.skip_settled'; readonly playerId: PlayerId }
  | { readonly type: 'series.restart'; readonly playerId: PlayerId }
  | {
      readonly type: 'vote_kick.cast';
      readonly playerId: PlayerId;
      readonly targetPlayerId: PlayerId;
    }
  | { readonly type: 'timer.ready_end' }
  | { readonly type: 'timer.turn_timeout'; readonly teamId: TeamId }
  | { readonly type: 'timer.sudden_death_end' }
  | { readonly type: 'timer.hard_cap' }
  | { readonly type: 'timer.settled_end' }
  | { readonly type: 'timer.grace_expired'; readonly playerId: PlayerId };

export type EmittedEvent =
  | {
      readonly type: 'player.joined';
      readonly playerId: PlayerId;
      readonly name: string;
      readonly avatar?: string;
      readonly role: Role;
      readonly joinedAt: number;
    }
  | { readonly type: 'player.left'; readonly playerId: PlayerId }
  | {
      readonly type: 'player.presence';
      readonly playerId: PlayerId;
      readonly presence: Presence;
      readonly role: Role;
    }
  | { readonly type: 'host.changed'; readonly hostId: PlayerId }
  | { readonly type: 'settings.updated'; readonly settings: Settings }
  | {
      readonly type: 'teams.updated';
      readonly lobbyTeams: Readonly<Record<PlayerId, TeamId>>;
      readonly teamLabels?: Readonly<Record<TeamId, string>>;
    }
  | {
      readonly type: 'teams.assigned';
      readonly teams: readonly TeamDefinition[];
    }
  | {
      readonly type: 'series.started';
      readonly dictVersion: string;
      readonly roundCount: 1 | 3 | 5;
      readonly roundIndex: number;
      readonly readyEndsAt: number;
    }
  | {
      readonly type: 'round.ready';
      readonly roundIndex: number;
      readonly readyEndsAt: number;
    }
  | {
      readonly type: 'series.restarted';
      readonly hostId: PlayerId;
      readonly players: Readonly<Record<PlayerId, PlayerInfo>>;
      readonly settings: Settings;
      readonly lobbyTeams?: Readonly<Record<PlayerId, TeamId>>;
      readonly teamLabels?: Readonly<Record<TeamId, string>>;
    }
  | {
      readonly type: 'vote_kick.updated';
      readonly targetPlayerId: PlayerId;
      readonly votes: readonly PlayerId[];
      readonly required: number;
    }
  | { readonly type: 'player.kicked'; readonly playerId: PlayerId }
  | {
      readonly type: 'round.started';
      readonly roundIndex: number;
      readonly commitment: string;
      readonly startedAt: number;
      readonly hardEndsAt: number;
      readonly scoring?: RoundScoringConfig;
    }
  | {
      readonly type: 'turn.changed';
      readonly roundIndex: number;
      readonly teamId: TeamId;
      readonly activePlayerId: PlayerId;
      readonly activeTurnIndex: number;
      readonly turnEndsAt: number;
    }
  | {
      readonly type: 'turn.skipped';
      readonly roundIndex: number;
      readonly teamId: TeamId;
      readonly playerId: PlayerId;
      readonly reason: 'timeout';
    }
  | {
      readonly type: 'quota.transferred';
      readonly roundIndex: number;
      readonly teamId: TeamId;
      readonly from: PlayerId;
      readonly to: readonly PlayerId[];
      readonly amount: number;
    }
  | {
      readonly type: 'guess.accepted';
      readonly playerId: PlayerId;
      readonly teamId?: TeamId;
      readonly submitterId?: PlayerId;
      readonly rowIndex?: number;
      readonly quotaUsed?: number;
      readonly turnState?: TeamTurnState;
      readonly roundIndex: number;
      readonly guessId: string;
      readonly row: number;
      readonly word: string;
      readonly pattern: Pattern;
      readonly solveMs?: number;
      readonly rttCreditMs?: number;
      readonly guessScore?: number;
      readonly timeScore?: number;
      readonly finalScore?: number;
    }
  | {
      readonly type: 'guess.rejected';
      readonly playerId: PlayerId;
      readonly roundIndex: number;
      readonly guessId: string;
      readonly code: EngineErrorCode;
    }
  | {
      readonly type: 'hint.revealed';
      readonly roundIndex: number;
      readonly playerId: PlayerId;
      readonly teamId?: TeamId;
      readonly usedBy: PlayerId;
      readonly hint: string;
    }
  | {
      readonly type: 'hint.used';
      readonly roundIndex: number;
      readonly playerId: PlayerId;
      readonly teamId?: TeamId;
    }
  | {
      readonly type: 'pattern.revealed';
      readonly playerId: PlayerId;
      readonly teamId?: TeamId;
      readonly roundIndex: number;
      readonly row: number;
      readonly pattern: Pattern;
    }
  | {
      readonly type: 'player.solved';
      readonly playerId: PlayerId;
      readonly roundIndex: number;
      readonly row: number;
      readonly solveMs: number;
      readonly rttCreditMs?: number;
      readonly guessScore?: number;
      readonly timeScore?: number;
      readonly finalScore?: number;
    }
  | {
      readonly type: 'team.solved';
      readonly teamId: TeamId;
      readonly solvedBy: PlayerId;
      readonly roundIndex: number;
      readonly row: number;
      readonly solveMs: number;
      readonly rttCreditMs?: number;
      readonly guessScore?: number;
      readonly timeScore?: number;
      readonly finalScore?: number;
    }
  | {
      readonly type: 'player.exhausted';
      readonly playerId: PlayerId;
      readonly roundIndex: number;
    }
  | {
      readonly type: 'team.exhausted';
      readonly teamId: TeamId;
      readonly roundIndex: number;
    }
  | {
      readonly type: 'sudden_death.started';
      readonly roundIndex: number;
      readonly endsAt: number;
    }
  | {
      readonly type: 'round.settled';
      readonly roundIndex: number;
      readonly word: string;
      readonly salt: string;
      readonly standings: readonly Standing[];
      readonly boards: Readonly<Record<string, readonly GuessRow[]>>;
      readonly settledEndsAt: number;
    }
  | {
      readonly type: 'series.completed';
      readonly finalStandings: readonly SeriesStanding[];
      readonly words: readonly string[];
    }
  | {
      readonly type: 'internal.round.secret';
      readonly roundIndex: number;
      readonly word: string;
      readonly salt: string;
    }
  | {
      readonly type: 'error';
      readonly playerId: PlayerId;
      readonly code: EngineErrorCode;
      readonly message: string;
    };

export type DomainEvent = InboundEvent;

export interface ReduceResult {
  readonly state: RoomState;
  readonly events: readonly EmittedEvent[];
  readonly timers: readonly TimerOp[];
}
