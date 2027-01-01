import { READY_COUNTDOWN_MS, TEAM_IDS } from '../constants.js';
import {
  createInitialRoundPlayers,
  getCurrentRound,
  getPublicBoards,
  noop,
  syncLobbyTeams,
  withUpdatedRound,
} from '../helpers.js';
import {
  computeRoundStandings,
  computeSeriesStandings,
  computeTeamRoundStandings,
  computeTeamSeriesStandings,
} from '../scoring.js';
import { cancelAllRoundTimers, readyEndKey, scheduleTimer, settledEndKey } from '../timers.js';
import type {
  Ctx,
  EmittedEvent,
  PlayerId,
  PlayerRound,
  ReduceResult,
  RoomState,
  RoundState,
  SeriesState,
  TeamId,
  TeamRound,
} from '../types.js';

export function settleRound(state: RoomState, round: RoundState, ctx: Ctx): ReduceResult {
  if (round.settled !== undefined || state.series === undefined) {
    return noop(state);
  }
  const secret = ctx.secret;
  if (secret === undefined) {
    throw new Error(`settleRound requires ctx.secret for round ${round.index}`);
  }

  const standings =
    round.teams !== undefined
      ? computeTeamRoundStandings(round.teams, round.scoring)
      : computeRoundStandings(round.players, round.scoring, state.players);
  const standingById = new Map(standings.map((s) => [s.playerId, s]));

  let settledRound: RoundState;
  if (round.teams !== undefined) {
    const settledTeams = {} as Record<TeamId, TeamRound>;
    for (const [teamId, team] of Object.entries(round.teams) as [TeamId, TeamRound][]) {
      const standing = standingById.get(teamId);
      settledTeams[teamId] = {
        ...team,
        status: team.status === 'racing' ? 'dnf' : team.status,
        revealedRows: team.board.length,
        ...(standing?.placement !== undefined ? { placement: standing.placement } : {}),
        points: standing?.finalScore ?? standing?.points ?? 0,
        ...(standing?.guessScore !== undefined ? { guessScore: standing.guessScore } : {}),
        ...(standing?.timeScore !== undefined ? { timeScore: standing.timeScore } : {}),
        ...(standing?.finalScore !== undefined ? { finalScore: standing.finalScore } : {}),
        ...(standing?.rttCreditMs !== undefined ? { rttCreditMs: standing.rttCreditMs } : {}),
        ...(standing?.hintPenalty !== undefined ? { hintPenalty: standing.hintPenalty } : {}),
      };
    }
    settledRound = {
      ...round,
      teams: settledTeams,
      settled: {
        word: secret.word.trim().toUpperCase(),
        salt: secret.salt,
        standings,
      },
    };
  } else {
    const settledPlayers: Record<PlayerId, PlayerRound> = {};
    for (const [playerId, pr] of Object.entries(round.players)) {
      const standing = standingById.get(playerId);
      settledPlayers[playerId] = {
        status: pr.status === 'racing' ? 'dnf' : pr.status,
        rows: pr.rows,
        revealedRows: pr.rows.length,
        ...(pr.hintUsed === true ? { hintUsed: true } : {}),
        ...(standing?.hintPenalty !== undefined ? { hintPenalty: standing.hintPenalty } : {}),
        ...(standing?.placement !== undefined ? { placement: standing.placement } : {}),
        points: standing?.finalScore ?? standing?.points ?? 0,
        ...(standing?.guessScore !== undefined ? { guessScore: standing.guessScore } : {}),
        ...(standing?.timeScore !== undefined ? { timeScore: standing.timeScore } : {}),
        ...(standing?.finalScore !== undefined ? { finalScore: standing.finalScore } : {}),
        ...(standing?.rttCreditMs !== undefined ? { rttCreditMs: standing.rttCreditMs } : {}),
      };
    }
    settledRound = {
      ...round,
      players: settledPlayers,
      settled: {
        word: secret.word.trim().toUpperCase(),
        salt: secret.salt,
        standings,
      },
    };
  }

  const settledEndsAt = ctx.now;
  // Cancel hard cap, sudden death, and any active team turn timers.
  const timers = cancelAllRoundTimers(round);

  const events: EmittedEvent[] = [
    {
      type: 'round.settled',
      roundIndex: round.index,
      word: settledRound.settled?.word ?? '',
      salt: settledRound.settled?.salt ?? '',
      standings,
      boards: getPublicBoards(settledRound),
      settledEndsAt,
    },
  ];

  const nextState: RoomState = {
    ...withUpdatedRound(state, settledRound),
    phase: 'ROUND_SETTLED',
  };

  return { state: nextState, events, timers };
}

export function advanceAfterSettled(state: RoomState, ctx: Ctx): ReduceResult {
  if (state.phase !== 'ROUND_SETTLED' || state.series === undefined) {
    return noop(state);
  }

  const currentRound = getCurrentRound(state);
  if (currentRound === undefined) {
    return noop(state);
  }

  const nextIndex = state.series.current + 1;
  if (nextIndex >= state.series.roundCount) {
    const isTeamMode = state.series.teams !== undefined;
    const finalStandings = isTeamMode
      ? computeTeamSeriesStandings(state.series.rounds, TEAM_IDS)
      : computeSeriesStandings(state.series.rounds, Object.keys(currentRound.players));
    const words = state.series.rounds.map((r) => r.settled?.word ?? '');

    const series: SeriesState = {
      ...state.series,
      finalStandings,
    };

    return {
      state: { ...state, phase: 'SERIES_COMPLETE', series },
      events: [{ type: 'series.completed', finalStandings, words }],
      timers: [{ op: 'cancel', key: settledEndKey(currentRound.index) }],
    };
  }

  const isTeamMode = state.series.teams !== undefined;
  const nextCommitment = ctx.nextCommitment ?? '';
  const nextRound: RoundState = {
    index: nextIndex,
    commitment: nextCommitment,
    startedAt: 0,
    hardEndsAt: 0,
    players: isTeamMode ? {} : createInitialRoundPlayers(state.players),
  };

  const series: SeriesState = {
    ...state.series,
    current: nextIndex,
    rounds: [...state.series.rounds, nextRound],
  };

  const readyEndsAt = ctx.now + READY_COUNTDOWN_MS;
  return {
    state: { ...state, phase: 'ROUND_READY', series, readyEndsAt },
    events: [{ type: 'round.ready', roundIndex: nextIndex, readyEndsAt }],
    timers: [
      { op: 'cancel', key: settledEndKey(currentRound.index) },
      scheduleTimer(readyEndKey(nextIndex), 'ready_end', readyEndsAt, { roundIndex: nextIndex }),
    ],
  };
}

export function restartToLobby(state: RoomState, hostId: string): ReduceResult {
  if (state.phase !== 'SERIES_COMPLETE') {
    return noop(state);
  }
  const nextPlayers: Record<PlayerId, RoomState['players'][string]> = {};
  for (const [id, info] of Object.entries(state.players)) {
    if (info.presence === 'abandoned') continue;
    nextPlayers[id] = {
      ...info,
      role: 'player',
    };
  }
  const nextHost =
    nextPlayers[hostId] !== undefined ? hostId : (Object.keys(nextPlayers)[0] ?? hostId);
  const draftState: RoomState = {
    roomId: state.roomId,
    code: state.code,
    phase: 'LOBBY',
    hostId: nextHost,
    settings: state.settings,
    players: nextPlayers,
    ...(state.lobbyTeams !== undefined ? { lobbyTeams: state.lobbyTeams } : {}),
    ...(state.teamLabels !== undefined ? { teamLabels: state.teamLabels } : {}),
    seq: state.seq,
  };
  const nextState = syncLobbyTeams(draftState);
  return {
    state: nextState,
    events: [
      {
        type: 'series.restarted',
        hostId: nextHost,
        players: nextPlayers,
        settings: nextState.settings,
        ...(nextState.lobbyTeams !== undefined ? { lobbyTeams: nextState.lobbyTeams } : {}),
        ...(nextState.teamLabels !== undefined ? { teamLabels: nextState.teamLabels } : {}),
      },
    ],
    timers: [],
  };
}
