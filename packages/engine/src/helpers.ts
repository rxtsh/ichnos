import {
  DEFAULT_REVEAL_DELAY_MS,
  DEFAULT_ROUNDS,
  DEFAULT_SUDDEN_DEATH_S,
  MAX_NAME_LENGTH,
  RTT_CREDIT_CAP_MS,
} from './constants.js';
import type {
  EngineErrorCode,
  GuessRow,
  PlayerId,
  PlayerInfo,
  PlayerRound,
  ReduceResult,
  RoomState,
  RoundState,
  SeriesState,
  Settings,
} from './types.js';

export const DEFAULT_SETTINGS: Settings = {
  rounds: DEFAULT_ROUNDS,
  revealDelayMs: DEFAULT_REVEAL_DELAY_MS,
  hardMode: false,
  suddenDeathS: DEFAULT_SUDDEN_DEATH_S,
};

export interface CreateRoomParams {
  readonly roomId: string;
  readonly code: string;
  readonly hostId: PlayerId;
  readonly hostName: string;
  readonly hostAvatar?: string;
  readonly now: number;
  readonly settings?: Partial<Settings>;
}

export function sanitizeName(raw: string): string {
  return raw.trim().slice(0, MAX_NAME_LENGTH);
}

export function sanitizeAvatar(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim();
  return trimmed.length > 0 ? trimmed.slice(0, 16) : '🐺';
}

export function createRoomState(params: CreateRoomParams): RoomState {
  const settings: Settings = {
    ...DEFAULT_SETTINGS,
    ...params.settings,
  };
  return {
    roomId: params.roomId,
    code: params.code,
    phase: 'LOBBY',
    hostId: params.hostId,
    settings,
    players: {
      [params.hostId]: {
        name: sanitizeName(params.hostName) || 'Host',
        avatar: sanitizeAvatar(params.hostAvatar),
        presence: 'connected',
        role: 'player',
        joinedAt: params.now,
      },
    },
    seq: 0,
  };
}

export function noop(state: RoomState): ReduceResult {
  return { state, events: [], timers: [] };
}

export function errorResult(
  state: RoomState,
  playerId: PlayerId,
  code: EngineErrorCode,
  message: string,
): ReduceResult {
  return {
    state,
    events: [{ type: 'error', playerId, code, message }],
    timers: [],
  };
}

export function clampRttCredit(raw: number | undefined): number {
  if (raw === undefined || !Number.isFinite(raw) || raw <= 0) {
    return 0;
  }
  return Math.min(raw, RTT_CREDIT_CAP_MS);
}

export function getCurrentRound(state: RoomState): RoundState | undefined {
  if (state.series === undefined) return undefined;
  return state.series.rounds[state.series.current];
}

export function withUpdatedRound(state: RoomState, round: RoundState): RoomState {
  if (state.series === undefined) return state;
  const rounds = state.series.rounds.map((r, idx) => (idx === round.index ? round : r));
  const series: SeriesState = { ...state.series, rounds };
  return { ...state, series };
}

export function createInitialRoundPlayers(
  players: Readonly<Record<PlayerId, PlayerInfo>>,
): Record<PlayerId, PlayerRound> {
  const roundPlayers: Record<PlayerId, PlayerRound> = {};
  for (const [playerId, info] of Object.entries(players)) {
    if (info.role === 'player') {
      roundPlayers[playerId] = {
        status: info.presence === 'abandoned' ? 'dnf' : 'racing',
        rows: [],
        revealedRows: 0,
        points: 0,
      };
    }
  }
  return roundPlayers;
}

export function areAllPlayersFinished(round: RoundState): boolean {
  const entries = Object.values(round.players);
  if (entries.length === 0) return true;
  return entries.every((pr) => pr.status !== 'racing');
}

export function getNextHostId(
  players: Readonly<Record<PlayerId, PlayerInfo>>,
  excludedId: PlayerId,
): PlayerId | undefined {
  const candidates = Object.entries(players)
    .filter(([id, info]) => id !== excludedId && info.presence === 'connected')
    .sort((a, b) => {
      if (a[1].joinedAt !== b[1].joinedAt) return a[1].joinedAt - b[1].joinedAt;
      return a[0].localeCompare(b[0]);
    });
  return candidates[0]?.[0];
}

export function getPublicBoards(round: RoundState): Record<PlayerId, readonly GuessRow[]> {
  const boards: Record<PlayerId, readonly GuessRow[]> = {};
  for (const [playerId, pr] of Object.entries(round.players)) {
    boards[playerId] = pr.rows;
  }
  return boards;
}

export function countConnectedPlayers(players: Readonly<Record<PlayerId, PlayerInfo>>): number {
  let count = 0;
  for (const info of Object.values(players)) {
    if (info.role === 'player' && info.presence === 'connected') {
      count++;
    }
  }
  return count;
}
