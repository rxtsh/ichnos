import { handleGuessSubmit } from './handlers/guess.js';
import { handleHintRequest } from './handlers/hint.js';
import {
  handleJoin,
  handleLeave,
  handleRename,
  handleSeriesRestart,
  handleSeriesStart,
  handleSettingsUpdate,
  handleSkipSettled,
} from './handlers/lobby.js';
import { handleDisconnected, handleReconnected } from './handlers/presence.js';
import { handleTeamsSwap, handleTurnTimeout } from './handlers/team.js';
import {
  handleGraceExpired,
  handleReadyEnd,
  handleRoundEndTimer,
  handleSettledEnd,
} from './handlers/timers.js';
import { handleVoteKickCast } from './handlers/vote-kick.js';
import type { Ctx, DomainEvent, ReduceResult, RoomState } from './types.js';

export function reduce(state: RoomState, event: DomainEvent, ctx: Ctx): ReduceResult {
  switch (event.type) {
    case 'player.join':
      return handleJoin(state, event, ctx);
    case 'player.leave':
      return handleLeave(state, event, ctx);
    case 'player.disconnected':
      return handleDisconnected(state, event, ctx);
    case 'player.reconnected':
      return handleReconnected(state, event);
    case 'player.rename':
      return handleRename(state, event);
    case 'settings.update':
      return handleSettingsUpdate(state, event);
    case 'teams.swap':
      return handleTeamsSwap(state, event);
    case 'series.start':
      return handleSeriesStart(state, event, ctx);
    case 'guess.submit':
      return handleGuessSubmit(state, event, ctx);
    case 'hint.request':
      return handleHintRequest(state, event, ctx);
    case 'round.skip_settled':
      return handleSkipSettled(state, event, ctx);
    case 'series.restart':
      return handleSeriesRestart(state, event);
    case 'vote_kick.cast':
      return handleVoteKickCast(state, event, ctx);
    case 'timer.ready_end':
      return handleReadyEnd(state, ctx);
    case 'timer.turn_timeout':
      return handleTurnTimeout(state, event, ctx);
    case 'timer.sudden_death_end':
      return handleRoundEndTimer(state, ctx);
    case 'timer.hard_cap':
      return handleRoundEndTimer(state, ctx);
    case 'timer.settled_end':
      return handleSettledEnd(state);
    case 'timer.grace_expired':
      return handleGraceExpired(state, event, ctx);
  }
}
