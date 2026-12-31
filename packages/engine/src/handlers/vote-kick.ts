import { errorResult, noop } from '../helpers.js';
import type { Ctx, InboundEvent, PlayerId, ReduceResult, RoomState } from '../types.js';
import { handleLeave } from './lobby.js';

export function getEligibleKickVoters(state: RoomState, targetPlayerId: PlayerId): PlayerId[] {
  return Object.entries(state.players)
    .filter(([id, info]) => {
      if (id === targetPlayerId) return false;
      if (info.presence !== 'connected') return false;
      if (state.phase !== 'LOBBY' && info.role !== 'player') return false;
      return true;
    })
    .map(([id]) => id);
}

export function pruneKickVotes(state: RoomState): RoomState {
  if (state.kickVotes === undefined) return state;
  const next: Record<PlayerId, readonly PlayerId[]> = {};
  let hasAny = false;

  for (const [targetId, voters] of Object.entries(state.kickVotes)) {
    const target = state.players[targetId];
    if (target === undefined || target.presence === 'abandoned') continue;
    const eligible = new Set(getEligibleKickVoters(state, targetId));
    const kept = voters.filter((v) => eligible.has(v));
    if (kept.length > 0) {
      next[targetId] = kept;
      hasAny = true;
    }
  }

  if (!hasAny) {
    return {
      roomId: state.roomId,
      code: state.code,
      phase: state.phase,
      hostId: state.hostId,
      settings: state.settings,
      players: state.players,
      ...(state.lobbyTeams !== undefined ? { lobbyTeams: state.lobbyTeams } : {}),
      ...(state.teamLabels !== undefined ? { teamLabels: state.teamLabels } : {}),
      ...(state.series !== undefined ? { series: state.series } : {}),
      ...(state.readyEndsAt !== undefined ? { readyEndsAt: state.readyEndsAt } : {}),
      seq: state.seq,
    };
  }
  return { ...state, kickVotes: next };
}

export function handleVoteKickCast(
  state: RoomState,
  event: Extract<InboundEvent, { type: 'vote_kick.cast' }>,
  ctx: Ctx,
): ReduceResult {
  if (state.phase === 'SERIES_COMPLETE') {
    return noop(state);
  }
  if (event.playerId === event.targetPlayerId) {
    return errorResult(state, event.playerId, 'invalid_payload', 'Cannot vote to kick yourself');
  }
  const target = state.players[event.targetPlayerId];
  const voter = state.players[event.playerId];
  if (target === undefined || target.presence === 'abandoned' || voter === undefined) {
    return noop(state);
  }
  const eligible = getEligibleKickVoters(state, event.targetPlayerId);
  if (eligible.length === 0 || !eligible.includes(event.playerId)) {
    return errorResult(state, event.playerId, 'invalid_payload', 'Not eligible to vote');
  }

  const existing = state.kickVotes?.[event.targetPlayerId] ?? [];
  const nextSet = new Set(existing.filter((v) => eligible.includes(v)));
  nextSet.add(event.playerId);
  const votes = [...nextSet];

  // Unanimous vote among all other eligible connected players -> kick target immediately.
  if (eligible.every((id) => nextSet.has(id))) {
    const leftRes = handleLeave(
      state,
      { type: 'player.leave', playerId: event.targetPlayerId },
      ctx,
    );
    const cleaned = pruneKickVotes(leftRes.state);
    return {
      state: cleaned,
      events: [{ type: 'player.kicked', playerId: event.targetPlayerId }, ...leftRes.events],
      timers: leftRes.timers,
    };
  }

  const kickVotes = { ...(state.kickVotes ?? {}), [event.targetPlayerId]: votes };
  return {
    state: { ...state, kickVotes },
    events: [
      {
        type: 'vote_kick.updated',
        targetPlayerId: event.targetPlayerId,
        votes,
        required: eligible.length,
      },
    ],
    timers: [],
  };
}
