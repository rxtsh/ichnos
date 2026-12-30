import {
  ALLOWED_REVEAL_DELAYS,
  ALLOWED_ROUNDS,
  ALLOWED_SUDDEN_DEATH_S,
  MAX_PLAYERS,
  MIN_PLAYERS,
  READY_COUNTDOWN_MS,
} from '../constants.js';
import {
  areAllPlayersFinished,
  countConnectedPlayers,
  createInitialRoundPlayers,
  errorResult,
  getCurrentRound,
  getNextHostId,
  noop,
  sanitizeAvatar,
  sanitizeName,
  withUpdatedRound,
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
import { pruneKickVotes } from './vote-kick.js';

function isValidPartialSettings(partial: Partial<Settings>): boolean {
  if (partial.rounds !== undefined && !ALLOWED_ROUNDS.includes(partial.rounds)) {
    return false;
  }
  if (
    partial.revealDelayMs !== undefined &&
    !ALLOWED_REVEAL_DELAYS.includes(partial.revealDelayMs)
  ) {
    return false;
  }
  if (
    partial.suddenDeathS !== undefined &&
    !ALLOWED_SUDDEN_DEATH_S.includes(partial.suddenDeathS)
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

  const role = state.phase === 'LOBBY' && event.asSpectator !== true ? 'player' : 'spectator';
  const name = sanitizeName(event.name) || 'Player';
  const avatar = sanitizeAvatar(event.avatar);
  const info: PlayerInfo = {
    name,
    avatar,
    presence: 'connected',
    role,
    joinedAt: ctx.now,
  };

  return {
    state: {
      ...state,
      players: { ...state.players, [event.playerId]: info },
    },
    events: [
      {
        type: 'player.joined',
        playerId: event.playerId,
        name,
        avatar,
        role,
        joinedAt: ctx.now,
      },
    ],
    timers: [],
  };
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

  if (nextState.phase === 'ROUND_LIVE' || nextState.phase === 'ROUND_READY') {
    const round = getCurrentRound(nextState);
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
  return {
    state: { ...state, settings },
    events: [{ type: 'settings.updated', settings }],
    timers: [],
  };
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

  const round0: RoundState = {
    index: 0,
    commitment: event.commitment,
    startedAt: 0,
    hardEndsAt: 0,
    players: createInitialRoundPlayers(state.players),
  };

  const series: SeriesState = {
    seed: event.seed,
    dictVersion: event.dictVersion,
    roundCount: state.settings.rounds,
    current: 0,
    rounds: [round0],
  };

  const readyEndsAt = ctx.now + READY_COUNTDOWN_MS;
  return {
    state: { ...state, phase: 'ROUND_READY', series, readyEndsAt },
    events: [
      {
        type: 'series.started',
        dictVersion: event.dictVersion,
        roundCount: series.roundCount,
        roundIndex: 0,
        readyEndsAt,
      },
    ],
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
