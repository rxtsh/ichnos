import { ROUND_HARD_CAP_MS } from '../constants.js';
import {
  areAllPlayersFinished,
  getCurrentRound,
  getNextHostId,
  noop,
  syncLobbyTeams,
  withUpdatedRound,
} from '../helpers.js';
import { buildRoundScoringConfig } from '../scoring.js';
import { hardCapKey, scheduleTimer } from '../timers.js';
import type {
  Ctx,
  EmittedEvent,
  InboundEvent,
  ReduceResult,
  RoomState,
  RoundState,
  TimerOp,
} from '../types.js';
import { settleRound } from './series.js';
import { createInitialTeamRounds, handleTeamAbandonment, handleTurnTimeout } from './team.js';
import { pruneKickVotes } from './vote-kick.js';

export function handleReadyEnd(state: RoomState, ctx: Ctx): ReduceResult {
  if (state.phase !== 'ROUND_READY') {
    return noop(state);
  }
  const round = getCurrentRound(state);
  if (round === undefined) {
    return noop(state);
  }

  const secret = ctx.secret;
  if (secret === undefined) {
    throw new Error(`handleReadyEnd requires ctx.secret for round ${round.index}`);
  }

  const startedAt = ctx.now;
  const hardEndsAt = startedAt + ROUND_HARD_CAP_MS;
  const teamDefs = state.series?.teams;
  const isTeamMode = teamDefs !== undefined;
  const participantCount = isTeamMode
    ? teamDefs.reduce((sum, t) => sum + t.members.length, 0)
    : Object.keys(round.players).length;

  const scoring =
    state.series !== undefined
      ? buildRoundScoringConfig(
          state.series.roundCount,
          round.index,
          isTeamMode ? 'team' : 'ffa',
          participantCount,
          state.settings.hardMode,
          state.settings.difficulty,
        )
      : buildRoundScoringConfig(
          3,
          round.index,
          'ffa',
          2,
          state.settings.hardMode,
          state.settings.difficulty,
        );

  let liveRound: RoundState = {
    ...round,
    startedAt,
    hardEndsAt,
    scoring,
  };

  const events: EmittedEvent[] = [
    {
      type: 'internal.round.secret',
      roundIndex: round.index,
      word: secret.word.trim().toUpperCase(),
      salt: secret.salt,
    },
    {
      type: 'round.started',
      roundIndex: round.index,
      commitment: round.commitment,
      startedAt,
      hardEndsAt,
      scoring,
    },
  ];
  const timers: TimerOp[] = [];

  if (teamDefs !== undefined) {
    const teamInit = createInitialTeamRounds(
      teamDefs,
      round.index,
      state.players,
      startedAt,
      state.settings.turnTimeoutS,
    );
    liveRound = { ...liveRound, teams: teamInit.teams };
    events.push(...teamInit.events);
    timers.push(...teamInit.timers);
  }

  const updatedLive = withUpdatedRound(state, liveRound);
  const liveState: RoomState = {
    roomId: updatedLive.roomId,
    code: updatedLive.code,
    phase: 'ROUND_LIVE',
    hostId: updatedLive.hostId,
    settings: updatedLive.settings,
    players: updatedLive.players,
    ...(updatedLive.lobbyTeams !== undefined ? { lobbyTeams: updatedLive.lobbyTeams } : {}),
    ...(updatedLive.teamLabels !== undefined ? { teamLabels: updatedLive.teamLabels } : {}),
    ...(updatedLive.series !== undefined ? { series: updatedLive.series } : {}),
    ...(updatedLive.kickVotes !== undefined ? { kickVotes: updatedLive.kickVotes } : {}),
    seq: updatedLive.seq,
  };

  // E8 / T7 edge case: if everyone abandoned during ROUND_READY, settle immediately.
  if (areAllPlayersFinished(liveRound)) {
    const settled = settleRound(liveState, liveRound, ctx);
    return {
      state: settled.state,
      events: [...events, ...settled.events],
      timers: settled.timers,
    };
  }

  return {
    state: liveState,
    events,
    timers: [
      scheduleTimer(hardCapKey(round.index), 'hard_cap', hardEndsAt, { roundIndex: round.index }),
      ...timers,
    ],
  };
}

export function handleRoundEndTimer(state: RoomState, ctx: Ctx): ReduceResult {
  if (state.phase !== 'ROUND_LIVE') {
    return noop(state);
  }
  const round = getCurrentRound(state);
  if (round === undefined) {
    return noop(state);
  }
  return settleRound(state, round, ctx);
}

export function handleSettledEnd(state: RoomState): ReduceResult {
  // Rounds never auto-advance; only host round.skip_settled proceeds.
  return noop(state);
}

export function handleGraceExpired(
  state: RoomState,
  event: Extract<InboundEvent, { type: 'timer.grace_expired' }>,
  ctx: Ctx,
): ReduceResult {
  const player = state.players[event.playerId];
  if (player === undefined || player.presence !== 'reconnecting') {
    return noop(state);
  }

  const nextPlayers = {
    ...state.players,
    [event.playerId]: { ...player, presence: 'abandoned' as const },
  };

  const events: EmittedEvent[] = [
    {
      type: 'player.presence',
      playerId: event.playerId,
      presence: 'abandoned',
      role: player.role,
    },
  ];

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
        timers: teamRes.timers,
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
          timers: settled.timers,
        };
      }
    }
  }

  return { state: nextState, events, timers: [] };
}

export { handleTurnTimeout };
