import {
  ALLOWED_GAME_MODES,
  ALLOWED_HINTS_MODES,
  ALLOWED_ROUNDS,
  ALLOWED_SUDDEN_DEATH_S,
  ALLOWED_TURN_TIMEOUT_S,
  ALLOWED_WORD_DIFFICULTIES,
  MAX_PLAYERS,
  MIN_PLAYERS,
  READY_COUNTDOWN_MS,
  TEAM_MAX_PLAYERS,
} from '../constants.js';
import {
  areAllPlayersFinished,
  countConnectedPlayers,
  createInitialRoundPlayers,
  errorResult,
  getActiveLobbyPlayerIds,
  getCurrentRound,
  getNextHostId,
  isValidTeamPlayerCount,
  noop,
  sanitizeAvatar,
  sanitizeName,
  syncLobbyTeams,
  withUpdatedRound,
  withoutLobbyTeams,
} from '../helpers.js';
import { cancelTimer, graceKey, readyEndKey, scheduleTimer } from '../timers.js';
import type {
  Ctx,
  EmittedEvent,
  InboundEvent,
  PlayerInfo,
  ReduceResult,
  RoomState,
  RoundState,
  SeriesState,
  Settings,
  TimerOp,
} from '../types.js';
import { advanceAfterSettled, restartToLobby, settleRound } from './series.js';
import { assignTeamsFromSeed, handleTeamAbandonment } from './team.js';
import { pruneKickVotes } from './vote-kick.js';

function isValidPartialSettings(partial: Partial<Settings>): boolean {
  if (partial.mode !== undefined && !ALLOWED_GAME_MODES.includes(partial.mode)) {
    return false;
  }
  if (partial.rounds !== undefined && !ALLOWED_ROUNDS.includes(partial.rounds)) {
    return false;
  }
  if (partial.difficulty !== undefined && !ALLOWED_WORD_DIFFICULTIES.includes(partial.difficulty)) {
    return false;
  }
  if (partial.hints !== undefined && !ALLOWED_HINTS_MODES.includes(partial.hints)) {
    return false;
  }
  if (
    partial.suddenDeathS !== undefined &&
    !ALLOWED_SUDDEN_DEATH_S.includes(partial.suddenDeathS)
  ) {
    return false;
  }
  if (
    partial.turnTimeoutS !== undefined &&
    !ALLOWED_TURN_TIMEOUT_S.includes(partial.turnTimeoutS)
  ) {
    return false;
  }
  if (partial.hardMode !== undefined && typeof partial.hardMode !== 'boolean') {
    return false;
  }
  return true;
}

export function handleJoin(
  state: RoomState,
  event: Extract<InboundEvent, { type: 'player.join' }>,
  ctx: Ctx,
): ReduceResult {
  if (state.players[event.playerId] !== undefined) {
    return noop(state);
  }
  if (Object.keys(state.players).length >= MAX_PLAYERS) {
    return errorResult(state, event.playerId, 'room_full', 'Room is full');
  }

  const wantsPlayer = state.phase === 'LOBBY' && event.asSpectator !== true;
  if (wantsPlayer && state.settings.mode === 'team') {
    const currentTeamPlayers = getActiveLobbyPlayerIds(state.players).length;
    if (currentTeamPlayers >= TEAM_MAX_PLAYERS) {
      return errorResult(
        state,
        event.playerId,
        'invalid_team_size',
        'team mode needs 2, 4, or 6 players',
      );
    }
  }

  const role = wantsPlayer ? 'player' : 'spectator';
  const name = sanitizeName(event.name) || 'Player';
  const avatar = sanitizeAvatar(event.avatar);
  const info: PlayerInfo = {
    name,
    avatar,
    presence: 'connected',
    role,
    joinedAt: ctx.now,
  };

  const isEmptyLobby = state.phase === 'LOBBY' && Object.keys(state.players).length === 0;
  let nextState: RoomState = {
    ...state,
    ...(isEmptyLobby ? { hostId: event.playerId } : {}),
    players: { ...state.players, [event.playerId]: info },
  };
  const events: EmittedEvent[] = [
    {
      type: 'player.joined',
      playerId: event.playerId,
      name,
      avatar,
      role,
      joinedAt: ctx.now,
    },
  ];
  if (isEmptyLobby && state.hostId !== event.playerId) {
    events.push({ type: 'host.changed', hostId: event.playerId });
  }

  if (nextState.phase === 'LOBBY' && nextState.settings.mode === 'team') {
    const hadLobbyTeams = nextState.lobbyTeams !== undefined;
    nextState = syncLobbyTeams(nextState);
    if (nextState.lobbyTeams !== undefined) {
      events.push({
        type: 'teams.updated',
        lobbyTeams: nextState.lobbyTeams,
        ...(nextState.teamLabels !== undefined ? { teamLabels: nextState.teamLabels } : {}),
      });
    } else if (hadLobbyTeams) {
      events.push({ type: 'teams.updated', lobbyTeams: {} });
    }
  }

  return { state: nextState, events, timers: [] };
}

export function handleRename(
  state: RoomState,
  event: Extract<InboundEvent, { type: 'player.rename' }>,
): ReduceResult {
  const player = state.players[event.playerId];
  if (player === undefined) return noop(state);
  if (state.phase !== 'LOBBY') {
    return errorResult(state, event.playerId, 'lobby_only', 'Can only rename in lobby');
  }

  const name = sanitizeName(event.name);
  if (name.length === 0) {
    return errorResult(state, event.playerId, 'invalid_payload', 'Name cannot be empty');
  }

  return {
    state: {
      ...state,
      players: {
        ...state.players,
        [event.playerId]: { ...player, name },
      },
    },
    events: [],
    timers: [],
  };
}

export function handleLeave(
  state: RoomState,
  event: Extract<InboundEvent, { type: 'player.leave' }>,
  ctx: Ctx,
): ReduceResult {
  const player = state.players[event.playerId];
  if (player === undefined) return noop(state);

  const events: EmittedEvent[] = [{ type: 'player.left', playerId: event.playerId }];
  const timers: TimerOp[] = [cancelTimer(graceKey(event.playerId))];

  let nextPlayers: Record<string, PlayerInfo>;
  if (state.phase === 'LOBBY') {
    nextPlayers = {};
    for (const [id, info] of Object.entries(state.players)) {
      if (id !== event.playerId) {
        nextPlayers[id] = info;
      }
    }
  } else {
    nextPlayers = {
      ...state.players,
      [event.playerId]: { ...player, presence: 'abandoned' },
    };
  }

  let hostId = state.hostId;
  if (event.playerId === state.hostId) {
    const nextHost = getNextHostId(nextPlayers, event.playerId);
    if (nextHost !== undefined) {
      hostId = nextHost;
      events.push({ type: 'host.changed', hostId });
    }
  }

  let nextState: RoomState = pruneKickVotes({ ...state, players: nextPlayers, hostId });

  if (nextState.phase === 'LOBBY' && nextState.settings.mode === 'team') {
    const hadLobbyTeams = nextState.lobbyTeams !== undefined;
    nextState = syncLobbyTeams(nextState);
    if (nextState.lobbyTeams !== undefined) {
      events.push({
        type: 'teams.updated',
        lobbyTeams: nextState.lobbyTeams,
        ...(nextState.teamLabels !== undefined ? { teamLabels: nextState.teamLabels } : {}),
      });
    } else if (hadLobbyTeams) {
      events.push({ type: 'teams.updated', lobbyTeams: {} });
    }
  }

  if (nextState.phase === 'ROUND_LIVE' || nextState.phase === 'ROUND_READY') {
    const round = getCurrentRound(nextState);
    if (round !== undefined && round.teams !== undefined && nextState.phase === 'ROUND_LIVE') {
      const teamRes = handleTeamAbandonment(nextState, round, event.playerId, ctx);
      return {
        state: teamRes.state,
        events: [...events, ...teamRes.events],
        timers: [...timers, ...teamRes.timers],
      };
    }

    const pr = round?.players[event.playerId];
    if (round !== undefined && pr !== undefined && pr.status === 'racing') {
      const updatedRound: RoundState = {
        ...round,
        players: {
          ...round.players,
          [event.playerId]: { ...pr, status: 'dnf' },
        },
      };
      nextState = withUpdatedRound(nextState, updatedRound);
      if (nextState.phase === 'ROUND_LIVE' && areAllPlayersFinished(updatedRound)) {
        const settled = settleRound(nextState, updatedRound, ctx);
        return {
          state: settled.state,
          events: [...events, ...settled.events],
          timers: [...timers, ...settled.timers],
        };
      }
    }
  }

  return { state: nextState, events, timers };
}

export function handleSettingsUpdate(
  state: RoomState,
  event: Extract<InboundEvent, { type: 'settings.update' }>,
): ReduceResult {
  if (event.playerId !== state.hostId) {
    return errorResult(state, event.playerId, 'not_host', 'Only host can update settings');
  }
  if (state.phase !== 'LOBBY') {
    return errorResult(state, event.playerId, 'lobby_only', 'Settings can only change in lobby');
  }
  if (!isValidPartialSettings(event.settings)) {
    return errorResult(state, event.playerId, 'invalid_payload', 'Invalid setting value');
  }

  const settings: Settings = { ...state.settings, ...event.settings };
  if (event.settings.mode === 'team') {
    const activeCount = getActiveLobbyPlayerIds(state.players).length;
    if (!isValidTeamPlayerCount(activeCount)) {
      return errorResult(
        state,
        event.playerId,
        'invalid_team_size',
        'team mode needs 2, 4, or 6 players',
      );
    }
  }

  let nextState = syncLobbyTeams({ ...state, settings });
  const events: EmittedEvent[] = [{ type: 'settings.updated', settings }];
  if (nextState.settings.mode === 'team' && nextState.lobbyTeams !== undefined) {
    events.push({
      type: 'teams.updated',
      lobbyTeams: nextState.lobbyTeams,
      ...(nextState.teamLabels !== undefined ? { teamLabels: nextState.teamLabels } : {}),
    });
  } else if (event.settings.mode === 'ffa') {
    nextState = withoutLobbyTeams(nextState);
  }

  return { state: nextState, events, timers: [] };
}

export function handleSeriesStart(
  state: RoomState,
  event: Extract<InboundEvent, { type: 'series.start' }>,
  ctx: Ctx,
): ReduceResult {
  if (event.playerId !== state.hostId) {
    return errorResult(state, event.playerId, 'not_host', 'Only host can start series');
  }
  if (state.phase !== 'LOBBY') {
    return errorResult(state, event.playerId, 'lobby_only', 'Series already started');
  }
  if (countConnectedPlayers(state.players) < MIN_PLAYERS) {
    return errorResult(
      state,
      event.playerId,
      'invalid_payload',
      'At least 1 connected player required',
    );
  }
  const hasReconnecting = Object.values(state.players).some(
    (p) => p.role === 'player' && p.presence === 'reconnecting',
  );
  if (hasReconnecting) {
    return errorResult(
      state,
      event.playerId,
      'invalid_payload',
      'Wait for all players to be connected in the lobby before starting',
    );
  }

  const isTeamMode = state.settings.mode === 'team';
  const activePlayerIds = getActiveLobbyPlayerIds(state.players);
  if (isTeamMode && !isValidTeamPlayerCount(activePlayerIds.length)) {
    return errorResult(
      state,
      event.playerId,
      'invalid_team_size',
      'team mode needs 2, 4, or 6 players',
    );
  }

  const teams = isTeamMode
    ? assignTeamsFromSeed(
        activePlayerIds,
        event.seed,
        state.lobbyTeams,
        state.players,
        state.teamLabels,
      )
    : undefined;

  const round0: RoundState = {
    index: 0,
    commitment: event.commitment,
    startedAt: 0,
    hardEndsAt: 0,
    players: isTeamMode ? {} : createInitialRoundPlayers(state.players),
  };

  const series: SeriesState = {
    seed: event.seed,
    dictVersion: event.dictVersion,
    roundCount: state.settings.rounds,
    current: 0,
    ...(teams !== undefined ? { teams } : {}),
    rounds: [round0],
  };

  const readyEndsAt = ctx.now + READY_COUNTDOWN_MS;
  const events: EmittedEvent[] = [
    {
      type: 'series.started',
      dictVersion: event.dictVersion,
      roundCount: series.roundCount,
      roundIndex: 0,
      readyEndsAt,
    },
  ];
  if (teams !== undefined) {
    events.push({ type: 'teams.assigned', teams });
  }

  return {
    state: { ...state, phase: 'ROUND_READY', series, readyEndsAt },
    events,
    timers: [scheduleTimer(readyEndKey(0), 'ready_end', readyEndsAt, { roundIndex: 0 })],
  };
}

export function handleSkipSettled(
  state: RoomState,
  event: Extract<InboundEvent, { type: 'round.skip_settled' }>,
  ctx: Ctx,
): ReduceResult {
  if (state.phase !== 'ROUND_SETTLED') {
    return noop(state);
  }
  if (event.playerId !== state.hostId) {
    return errorResult(state, event.playerId, 'not_host', 'Only host can skip interstitial');
  }
  return advanceAfterSettled(state, ctx);
}

export function handleSeriesRestart(
  state: RoomState,
  event: Extract<InboundEvent, { type: 'series.restart' }>,
): ReduceResult {
  if (state.phase !== 'SERIES_COMPLETE') {
    return errorResult(state, event.playerId, 'lobby_only', 'Series is not complete yet');
  }
  if (event.playerId !== state.hostId) {
    return errorResult(state, event.playerId, 'not_host', 'Only host can restart the series');
  }
  return restartToLobby(state, state.hostId);
}
