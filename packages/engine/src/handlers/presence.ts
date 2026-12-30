import { PRESENCE_GRACE_MS } from '../constants.js';
import { noop } from '../helpers.js';
import { cancelTimer, graceKey, scheduleTimer } from '../timers.js';
import type { Ctx, InboundEvent, PlayerInfo, ReduceResult, RoomState } from '../types.js';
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

  // Reconnect after abandonment -> spectator; never reclaims host (§6.4).
  const role = player.presence === 'abandoned' ? 'spectator' : player.role;
  const updated: PlayerInfo = { ...player, presence: 'connected', role };

  return {
    state: pruneKickVotes({
      ...state,
      players: { ...state.players, [event.playerId]: updated },
    }),
    events: [
      {
        type: 'player.presence',
        playerId: event.playerId,
        presence: 'connected',
        role,
      },
    ],
    timers: [cancelTimer(graceKey(event.playerId))],
  };
}
