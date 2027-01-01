import {
  DEFAULT_GAME_MODE,
  DEFAULT_HINTS_MODE,
  DEFAULT_ROUNDS,
  DEFAULT_SUDDEN_DEATH_S,
  DEFAULT_TURN_TIMEOUT_S,
  DEFAULT_WORD_DIFFICULTY,
  MAX_NAME_LENGTH,
  RTT_CREDIT_CAP_MS,
  TEAM_IDS,
  TEAM_LABELS,
  TEAM_NAME_ADJECTIVES,
  TEAM_NAME_NOUNS,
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
  TeamDefinition,
  TeamId,
} from './types.js';

export const DEFAULT_SETTINGS: Settings = {
  mode: DEFAULT_GAME_MODE,
  rounds: DEFAULT_ROUNDS,
  difficulty: DEFAULT_WORD_DIFFICULTY,
  hints: DEFAULT_HINTS_MODE,
  hardMode: false,
  suddenDeathS: DEFAULT_SUDDEN_DEATH_S,
  turnTimeoutS: DEFAULT_TURN_TIMEOUT_S,
};

export function areHintsEnabled(settings: Settings): boolean {
  return !settings.hardMode && settings.hints !== 'off';
}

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
  if (round.teams !== undefined) {
    const teamEntries = Object.values(round.teams);
    if (teamEntries.length === 0) return true;
    return teamEntries.every((t) => t.status !== 'racing');
  }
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

export function getPublicBoards(round: RoundState): Record<string, readonly GuessRow[]> {
  const boards: Record<string, readonly GuessRow[]> = {};
  if (round.teams !== undefined) {
    for (const [teamId, team] of Object.entries(round.teams)) {
      boards[teamId] = team.board;
    }
    return boards;
  }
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

export function getActiveLobbyPlayerIds(players: Readonly<Record<PlayerId, PlayerInfo>>): string[] {
  return Object.entries(players)
    .filter(([, info]) => info.role === 'player' && info.presence !== 'abandoned')
    .sort((a, b) => {
      if (a[1].joinedAt !== b[1].joinedAt) return a[1].joinedAt - b[1].joinedAt;
      return a[0].localeCompare(b[0]);
    })
    .map(([id]) => id);
}

export function isValidTeamPlayerCount(count: number): boolean {
  return count === 2 || count === 4 || count === 6;
}

export function buildDefaultLobbyTeams(
  players: Readonly<Record<PlayerId, PlayerInfo>>,
): Record<PlayerId, TeamId> | undefined {
  const active = getActiveLobbyPlayerIds(players);
  if (!isValidTeamPlayerCount(active.length)) return undefined;
  const result: Record<PlayerId, TeamId> = {};
  for (let i = 0; i < active.length; i++) {
    const pid = active[i];
    if (pid === undefined) continue;
    result[pid] = i % 2 === 0 ? TEAM_IDS[0] : TEAM_IDS[1];
  }
  return result;
}

export function isLobbyTeamsValid(
  players: Readonly<Record<PlayerId, PlayerInfo>>,
  lobbyTeams: Readonly<Record<PlayerId, TeamId>> | undefined,
): boolean {
  if (lobbyTeams === undefined) return false;
  const active = getActiveLobbyPlayerIds(players);
  if (!isValidTeamPlayerCount(active.length)) return false;
  const keys = Object.keys(lobbyTeams);
  if (keys.length !== active.length) return false;
  let a = 0;
  let b = 0;
  for (const pid of active) {
    const tid = lobbyTeams[pid];
    if (tid === 'team_a') a++;
    else if (tid === 'team_b') b++;
    else return false;
  }
  return a === b;
}

export function generateTeamLabels(seed: string): Readonly<Record<TeamId, string>> {
  const adjs = deterministicShuffle(TEAM_NAME_ADJECTIVES, `${seed}:adj`);
  const nouns = deterministicShuffle(TEAM_NAME_NOUNS, `${seed}:noun`);
  const aAdj = adjs[0] ?? 'Slate';
  const aNoun = nouns[0] ?? 'Ravens';
  const bAdj = adjs[1] ?? 'Amber';
  const bNoun = nouns[1] ?? 'Foxes';
  return {
    team_a: `${aAdj} ${aNoun}`,
    team_b: `${bAdj} ${bNoun}`,
  };
}

export function isValidTeamLabels(
  labels: Readonly<Record<TeamId, string>> | undefined,
): labels is Readonly<Record<TeamId, string>> {
  return (
    labels !== undefined &&
    labels.team_a.trim().length > 0 &&
    labels.team_b.trim().length > 0 &&
    labels.team_a !== labels.team_b
  );
}

export function resolveTeamLabel(state: RoomState, teamId: TeamId): string {
  return (
    getTeamDefinition(state.series?.teams, teamId)?.label ??
    state.teamLabels?.[teamId] ??
    TEAM_LABELS[teamId]
  );
}

export function withoutLobbyTeams(state: RoomState): RoomState {
  return {
    roomId: state.roomId,
    code: state.code,
    phase: state.phase,
    hostId: state.hostId,
    settings: state.settings,
    players: state.players,
    ...(state.series !== undefined ? { series: state.series } : {}),
    ...(state.readyEndsAt !== undefined ? { readyEndsAt: state.readyEndsAt } : {}),
    ...(state.kickVotes !== undefined ? { kickVotes: state.kickVotes } : {}),
    seq: state.seq,
  };
}

export function syncLobbyTeams(state: RoomState): RoomState {
  if (state.settings.mode !== 'team') {
    if (state.lobbyTeams === undefined && state.teamLabels === undefined) return state;
    return withoutLobbyTeams(state);
  }
  const nextLabels = isValidTeamLabels(state.teamLabels)
    ? state.teamLabels
    : generateTeamLabels(`${state.roomId}:${state.code}:${state.seq}`);
  if (isLobbyTeamsValid(state.players, state.lobbyTeams)) {
    return state.teamLabels === nextLabels ? state : { ...state, teamLabels: nextLabels };
  }
  const built = buildDefaultLobbyTeams(state.players);
  if (built === undefined) {
    return withoutLobbyTeams(state);
  }
  return { ...state, lobbyTeams: built, teamLabels: nextLabels };
}

export function getPlayerTeamId(state: RoomState, playerId: PlayerId): TeamId | undefined {
  const teams = state.series?.teams;
  if (teams !== undefined) {
    return teams.find((t) => t.members.includes(playerId))?.teamId;
  }
  return state.lobbyTeams?.[playerId];
}

export function getTeamDefinition(
  teams: readonly TeamDefinition[] | undefined,
  teamId: TeamId,
): TeamDefinition | undefined {
  return teams?.find((t) => t.teamId === teamId);
}

/**
 * Pure deterministic PRNG seeded from a string (FNV-1a 32-bit hash -> Mulberry32).
 * Zero Node/Web crypto dependencies so packages/engine stays strictly pure.
 */
function hashSeed32(seed: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function deterministicShuffle<T>(items: readonly T[], seed: string): T[] {
  const arr = [...items];
  let s = hashSeed32(seed);
  const nextRand = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 0x1_0000_0000;
  };
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    const tmp = arr[i];
    const swap = arr[j];
    if (tmp !== undefined && swap !== undefined) {
      arr[i] = swap;
      arr[j] = tmp;
    }
  }
  return arr;
}
