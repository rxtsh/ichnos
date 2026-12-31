import { PRESENCE_GRACE_MS } from '../constants.js';
import { noop, syncLobbyTeams } from '../helpers.js';
import { cancelTimer, graceKey, scheduleTimer } from '../timers.js';
import type {
  Ctx,
  EmittedEvent,
  InboundEvent,
  PlayerInfo,
  ReduceResult,
  RoomState,
} from '../types.js';
import { pruneKickVotes } from './vote-kick.js';

export function handleDisconnected(
  state: RoomState,
  event: Extract<InboundEvent, { type: 'player.disconnected' }>,
  ctx: Ctx,
): ReduceResult {
  const player = state.players[event.playerId];
  if (player === undefined || player.presence !== 'connected') {
    return noop(state);
  }

  const updated: PlayerInfo = { ...player, presence: 'reconnecting' };
  return {
    state: pruneKickVotes({
      ...state,
      players: { ...state.players, [event.playerId]: updated },
    }),
    events: [
      {
        type: 'player.presence',
        playerId: event.playerId,
        presence: 'reconnecting',
        role: updated.role,
      },
    ],
    timers: [
      scheduleTimer(graceKey(event.playerId), 'grace_expired', ctx.now + PRESENCE_GRACE_MS, {
        playerId: event.playerId,
      }),
    ],
  };
}

export function handleReconnected(
  state: RoomState,
  event: Extract<InboundEvent, { type: 'player.reconnected' }>,
): ReduceResult {
  const player = state.players[event.playerId];
  if (player === undefined || player.presence === 'connected') {
    return noop(state);
  }

  // Mid-series reconnect after abandonment -> spectator; never reclaims host (§6.4).
  // In LOBBY no round is running, so restore the player's prior role (e.g. 'player').
  const role =
    player.presence === 'abandoned' && state.phase !== 'LOBBY' ? 'spectator' : player.role;
  const updated: PlayerInfo = { ...player, presence: 'connected', role };

  let nextState: RoomState = pruneKickVotes({
    ...state,
    players: { ...state.players, [event.playerId]: updated },
  });
  const events: EmittedEvent[] = [
    {
      type: 'player.presence',
      playerId: event.playerId,
      presence: 'connected',
      role,
    },
  ];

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

  return {
    state: nextState,
    events,
    timers: [cancelTimer(graceKey(event.playerId))],
  };
}
