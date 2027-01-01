import { HINT_UNLOCK_GUESSES } from '../constants.js';
import { areHintsEnabled, errorResult, getCurrentRound, withUpdatedRound } from '../helpers.js';
import type { Ctx, EmittedEvent, InboundEvent, ReduceResult, RoomState } from '../types.js';

export function handleHintRequest(
  state: RoomState,
  event: Extract<InboundEvent, { type: 'hint.request' }>,
  ctx: Ctx,
): ReduceResult {
  if (state.phase !== 'ROUND_LIVE') {
    return errorResult(state, event.playerId, 'hint_unavailable', 'Round is not live');
  }
  const round = getCurrentRound(state);
  if (round === undefined || event.roundIndex !== round.index) {
    return errorResult(state, event.playerId, 'hint_unavailable', 'Stale round hint request');
  }
  if (!areHintsEnabled(state.settings)) {
    const msg = state.settings.hardMode
      ? 'Hints are disabled in Pro Mode'
      : 'Hints are turned off for this room';
    return errorResult(state, event.playerId, 'hint_unavailable', msg);
  }

  const playerInfo = state.players[event.playerId];
  if (
    playerInfo === undefined ||
    playerInfo.role !== 'player' ||
    playerInfo.presence === 'abandoned'
  ) {
    return errorResult(
      state,
      event.playerId,
      'hint_unavailable',
      'Only active players can use hints',
    );
  }

  if (round.teams !== undefined) {
    const teamDef = state.series?.teams?.find((t) => t.members.includes(event.playerId));
    if (teamDef === undefined) {
      return errorResult(state, event.playerId, 'hint_unavailable', 'Not assigned to a team');
    }
    const team = round.teams[teamDef.teamId];
    if (team.status !== 'racing') {
      return errorResult(
        state,
        event.playerId,
        'hint_unavailable',
        'Team already finished this round',
      );
    }
    if (team.board.length < HINT_UNLOCK_GUESSES) {
      const remaining = HINT_UNLOCK_GUESSES - team.board.length;
      return errorResult(
        state,
        event.playerId,
        'hint_locked',
        `Hint unlocks after ${HINT_UNLOCK_GUESSES} guesses (${remaining} more)`,
      );
    }
    const hint = ctx.hint;
    if (hint === undefined || hint.length === 0) {
      return errorResult(state, event.playerId, 'hint_unavailable', 'Hint unavailable');
    }
    if (team.hintUsed === true) {
      return {
        state,
        events: [
          {
            type: 'hint.revealed',
            roundIndex: round.index,
            playerId: event.playerId,
            teamId: teamDef.teamId,
            usedBy: team.hintUsedBy ?? event.playerId,
            hint,
          },
        ],
        timers: [],
      };
    }

    const updatedRound = {
      ...round,
      teams: {
        ...round.teams,
        [teamDef.teamId]: {
          ...team,
          hintUsed: true,
          hintUsedBy: event.playerId,
        },
      },
    };
    const events: EmittedEvent[] = [
      {
        type: 'hint.revealed',
        roundIndex: round.index,
        playerId: event.playerId,
        teamId: teamDef.teamId,
        usedBy: event.playerId,
        hint,
      },
    ];
    if (state.settings.hints === 'on') {
      events.push({
        type: 'hint.used',
        roundIndex: round.index,
        playerId: event.playerId,
        teamId: teamDef.teamId,
      });
    }
    return { state: withUpdatedRound(state, updatedRound), events, timers: [] };
  }

  const playerRound = round.players[event.playerId];
  if (playerRound === undefined || playerRound.status !== 'racing') {
    return errorResult(state, event.playerId, 'hint_unavailable', 'Already finished this round');
  }
  if (playerRound.rows.length < HINT_UNLOCK_GUESSES) {
    const remaining = HINT_UNLOCK_GUESSES - playerRound.rows.length;
    return errorResult(
      state,
      event.playerId,
      'hint_locked',
      `Hint unlocks after ${HINT_UNLOCK_GUESSES} guesses (${remaining} more)`,
    );
  }
  const hint = ctx.hint;
  if (hint === undefined || hint.length === 0) {
    return errorResult(state, event.playerId, 'hint_unavailable', 'Hint unavailable');
  }
  if (playerRound.hintUsed === true) {
    return {
      state,
      events: [
        {
          type: 'hint.revealed',
          roundIndex: round.index,
          playerId: event.playerId,
          usedBy: event.playerId,
          hint,
        },
      ],
      timers: [],
    };
  }

  const updatedRound = {
    ...round,
    players: {
      ...round.players,
      [event.playerId]: {
        ...playerRound,
        hintUsed: true,
      },
    },
  };
  const events: EmittedEvent[] = [
    {
      type: 'hint.revealed',
      roundIndex: round.index,
      playerId: event.playerId,
      usedBy: event.playerId,
      hint,
    },
  ];
  if (state.settings.hints === 'on') {
    events.push({
      type: 'hint.used',
      roundIndex: round.index,
      playerId: event.playerId,
    });
  }
  return { state: withUpdatedRound(state, updatedRound), events, timers: [] };
}
