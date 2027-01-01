import { MAX_GUESSES, TEAM_IDS } from '../constants.js';
import {
  checkHardMode,
  evaluateGuess,
  isExactPattern,
  isValidGuessFormat,
  normalizeWord,
} from '../evaluate.js';
import {
  areAllPlayersFinished,
  buildDefaultLobbyTeams,
  clampRttCredit,
  deterministicShuffle,
  errorResult,
  generateTeamLabels,
  getCurrentRound,
  getTeamDefinition,
  isLobbyTeamsValid,
  isValidTeamLabels,
  isValidTeamPlayerCount,
  noop,
  withUpdatedRound,
} from '../helpers.js';
import {
  applyHintPenalty,
  buildRoundScoringConfig,
  calculateScore,
  elapsedMs,
} from '../scoring.js';
import { cancelTimer, scheduleTimer, suddenDeathKey, turnTimeoutKey } from '../timers.js';
import type {
  Ctx,
  EmittedEvent,
  EngineErrorCode,
  GuessRow,
  InboundEvent,
  PlayerId,
  PlayerInfo,
  ReduceResult,
  RoomState,
  RoundState,
  TeamDefinition,
  TeamId,
  TeamQuota,
  TeamRound,
  TeamTurnState,
  TimerOp,
} from '../types.js';
import { settleRound } from './series.js';

function isPlayerActiveOnTeam(
  players: Readonly<Record<PlayerId, PlayerInfo>>,
  playerId: PlayerId,
): boolean {
  const info = players[playerId];
  return info !== undefined && info.role === 'player' && info.presence !== 'abandoned';
}

function isEligibleTurnHolder(
  players: Readonly<Record<PlayerId, PlayerInfo>>,
  quotas: Readonly<Record<PlayerId, TeamQuota>>,
  playerId: PlayerId,
): boolean {
  const quota = quotas[playerId];
  return quota !== undefined && quota.used < quota.cap && isPlayerActiveOnTeam(players, playerId);
}

export function findNextEligibleTurnIndex(
  team: TeamRound,
  players: Readonly<Record<PlayerId, PlayerInfo>>,
  startAfterIndex: number,
): number | undefined {
  const len = team.turnOrder.length;
  if (len === 0) return undefined;
  for (let step = 1; step <= len; step++) {
    const idx = (startAfterIndex + step) % len;
    const pid = team.turnOrder[idx];
    if (pid !== undefined && isEligibleTurnHolder(players, team.quotas, pid)) {
      return idx;
    }
  }
  return undefined;
}

export function buildTeamTurnState(team: TeamRound): TeamTurnState {
  const activePlayerId = team.turnOrder[team.activeTurnIndex] ?? '';
  return {
    teamId: team.teamId,
    activeTurnIndex: team.activeTurnIndex,
    activePlayerId,
    turnEndsAt: team.turnEndsAt,
    status: team.status,
    ...(team.solvedBy !== undefined ? { solvedBy: team.solvedBy } : {}),
    quotas: team.quotas,
  };
}

export function assignTeamsFromSeed(
  playerIds: readonly PlayerId[],
  seed: string,
  existingLobbyTeams?: Readonly<Record<PlayerId, TeamId>>,
  players?: Readonly<Record<PlayerId, PlayerInfo>>,
  teamLabels?: Readonly<Record<TeamId, string>>,
): TeamDefinition[] {
  let teamAMembers: PlayerId[];
  let teamBMembers: PlayerId[];

  if (
    players !== undefined &&
    existingLobbyTeams !== undefined &&
    isLobbyTeamsValid(players, existingLobbyTeams)
  ) {
    teamAMembers = playerIds.filter((id) => existingLobbyTeams[id] === 'team_a');
    teamBMembers = playerIds.filter((id) => existingLobbyTeams[id] === 'team_b');
  } else {
    const shuffled = deterministicShuffle(playerIds, `${seed}:teams`);
    teamAMembers = [];
    teamBMembers = [];
    for (let i = 0; i < shuffled.length; i++) {
      const pid = shuffled[i];
      if (pid === undefined) continue;
      if (i % 2 === 0) teamAMembers.push(pid);
      else teamBMembers.push(pid);
    }
  }

  const labels = isValidTeamLabels(teamLabels) ? teamLabels : generateTeamLabels(seed);

  const buildDef = (teamId: TeamId, members: readonly PlayerId[]): TeamDefinition => {
    const cap = MAX_GUESSES / members.length;
    const caps: Record<PlayerId, number> = {};
    for (const pid of members) {
      caps[pid] = cap;
    }
    const roundOneOrder = deterministicShuffle(members, `${seed}:order:${teamId}`);
    return {
      teamId,
      label: labels[teamId],
      members,
      caps,
      roundOneOrder,
    };
  };

  return [buildDef(TEAM_IDS[0], teamAMembers), buildDef(TEAM_IDS[1], teamBMembers)];
}

export function rotateOrderForRound(
  roundOneOrder: readonly PlayerId[],
  roundIndex: number,
): PlayerId[] {
  const len = roundOneOrder.length;
  if (len === 0) return [];
  const shift = ((roundIndex % len) + len) % len;
  return [...roundOneOrder.slice(shift), ...roundOneOrder.slice(0, shift)];
}

export function transferAbandonedQuota(
  quotas: Readonly<Record<PlayerId, TeamQuota>>,
  members: readonly PlayerId[],
  abandonedId: PlayerId,
  players: Readonly<Record<PlayerId, PlayerInfo>>,
  roundIndex: number,
  teamId: TeamId,
): {
  readonly quotas: Readonly<Record<PlayerId, TeamQuota>>;
  readonly event?: Extract<EmittedEvent, { type: 'quota.transferred' }>;
} {
  const fromQuota = quotas[abandonedId];
  if (fromQuota === undefined) {
    return { quotas };
  }
  const remaining = Math.max(0, fromQuota.cap - fromQuota.used);
  const nextQuotas: Record<PlayerId, TeamQuota> = {
    ...quotas,
    [abandonedId]: { ...fromQuota, cap: fromQuota.used },
  };
  if (remaining <= 0) {
    return { quotas: nextQuotas };
  }

  const recipients = members
    .filter((id) => id !== abandonedId && isPlayerActiveOnTeam(players, id))
    .sort((a, b) => {
      const ja = players[a]?.joinedAt ?? 0;
      const jb = players[b]?.joinedAt ?? 0;
      if (ja !== jb) return ja - jb;
      return a.localeCompare(b);
    });

  if (recipients.length === 0) {
    return { quotas: nextQuotas };
  }

  const base = Math.floor(remaining / recipients.length);
  const extra = remaining % recipients.length;
  const receivedBy: PlayerId[] = [];

  for (let i = 0; i < recipients.length; i++) {
    const rid = recipients[i];
    if (rid === undefined) continue;
    const share = base + (i < extra ? 1 : 0);
    if (share <= 0) continue;
    const prev = nextQuotas[rid];
    if (prev !== undefined) {
      nextQuotas[rid] = { ...prev, cap: prev.cap + share };
      receivedBy.push(rid);
    }
  }

  if (receivedBy.length === 0) {
    return { quotas: nextQuotas };
  }

  return {
    quotas: nextQuotas,
    event: {
      type: 'quota.transferred',
      roundIndex,
      teamId,
      from: abandonedId,
      to: receivedBy,
      amount: remaining,
    },
  };
}

export function createInitialTeamRounds(
  teamDefs: readonly TeamDefinition[],
  roundIndex: number,
  players: Readonly<Record<PlayerId, PlayerInfo>>,
  startedAt: number,
  turnTimeoutS: number,
): {
  readonly teams: Record<TeamId, TeamRound>;
  readonly events: EmittedEvent[];
  readonly timers: TimerOp[];
} {
  const teams = {} as Record<TeamId, TeamRound>;
  const events: EmittedEvent[] = [];
  const timers: TimerOp[] = [];
  const turnEndsAt = startedAt + turnTimeoutS * 1_000;

  for (const def of teamDefs) {
    let quotas: Readonly<Record<PlayerId, TeamQuota>> = {};
    const initial: Record<PlayerId, TeamQuota> = {};
    for (const pid of def.members) {
      initial[pid] = {
        cap: def.caps[pid] ?? MAX_GUESSES / def.members.length,
        used: 0,
        skipped: 0,
      };
    }
    quotas = initial;

    // Redistribute quota if any member abandoned before this round started.
    for (const pid of def.members) {
      if (!isPlayerActiveOnTeam(players, pid)) {
        const res = transferAbandonedQuota(
          quotas,
          def.members,
          pid,
          players,
          roundIndex,
          def.teamId,
        );
        quotas = res.quotas;
        if (res.event !== undefined) events.push(res.event);
      }
    }

    const turnOrder = rotateOrderForRound(def.roundOneOrder, roundIndex);
    const anyActive = def.members.some((pid) => isPlayerActiveOnTeam(players, pid));
    const draft: TeamRound = {
      teamId: def.teamId,
      board: [],
      revealedRows: 0,
      quotas,
      turnOrder,
      activeTurnIndex: 0,
      turnEndsAt,
      status: anyActive ? 'racing' : 'dnf',
      points: 0,
    };

    if (!anyActive) {
      teams[def.teamId] = draft;
      continue;
    }

    const firstIdx = findNextEligibleTurnIndex(draft, players, turnOrder.length - 1);
    if (firstIdx === undefined) {
      teams[def.teamId] = { ...draft, status: 'exhausted' };
      continue;
    }

    const activePlayerId = turnOrder[firstIdx] ?? '';
    teams[def.teamId] = { ...draft, activeTurnIndex: firstIdx };
    events.push({
      type: 'turn.changed',
      roundIndex,
      teamId: def.teamId,
      activePlayerId,
      activeTurnIndex: firstIdx,
      turnEndsAt,
    });
    timers.push(
      scheduleTimer(turnTimeoutKey(roundIndex, def.teamId), 'turn_timeout', turnEndsAt, {
        roundIndex,
        teamId: def.teamId,
      }),
    );
  }

  return { teams, events, timers };
}

function rejectTeamGuess(
  state: RoomState,
  event: Extract<InboundEvent, { type: 'guess.submit' }>,
  code: EngineErrorCode,
): ReduceResult {
  return {
    state,
    events: [
      {
        type: 'guess.rejected',
        playerId: event.playerId,
        roundIndex: event.roundIndex,
        guessId: event.guessId,
        code,
      },
    ],
    timers: [],
  };
}

export function handleTeamGuessSubmit(
  state: RoomState,
  round: RoundState,
  event: Extract<InboundEvent, { type: 'guess.submit' }>,
  ctx: Ctx,
): ReduceResult {
  const teams = round.teams;
  if (teams === undefined) {
    return rejectTeamGuess(state, event, 'round_not_live');
  }

  const teamDef = state.series?.teams?.find((t) => t.members.includes(event.playerId));
  const playerInfo = state.players[event.playerId];
  if (teamDef === undefined || playerInfo === undefined || playerInfo.role !== 'player') {
    return rejectTeamGuess(state, event, 'already_finished');
  }
  if (playerInfo.presence === 'abandoned') {
    return rejectTeamGuess(state, event, 'already_finished');
  }

  const team = teams[teamDef.teamId];
  if (team.status !== 'racing') {
    return rejectTeamGuess(
      state,
      event,
      team.status === 'exhausted' ? 'rows_exhausted' : 'already_finished',
    );
  }

  const quota = team.quotas[event.playerId];
  if (quota === undefined) {
    return rejectTeamGuess(state, event, 'already_finished');
  }

  const activePlayerId = team.turnOrder[team.activeTurnIndex];
  if (activePlayerId !== event.playerId) {
    return rejectTeamGuess(
      state,
      event,
      quota.used >= quota.cap ? 'quota_exhausted' : 'not_your_turn',
    );
  }
  if (quota.used >= quota.cap) {
    return rejectTeamGuess(state, event, 'quota_exhausted');
  }
  if (team.board.length >= MAX_GUESSES) {
    return rejectTeamGuess(state, event, 'rows_exhausted');
  }

  const word = normalizeWord(event.word);
  if (!isValidGuessFormat(word)) {
    return rejectTeamGuess(state, event, 'bad_length');
  }
  if (ctx.isValidWord !== undefined && !ctx.isValidWord(word)) {
    return rejectTeamGuess(state, event, 'not_in_dict');
  }
  if (team.board.some((r) => r.word === word)) {
    return rejectTeamGuess(state, event, 'duplicate_guess');
  }
  if (state.settings.hardMode && !checkHardMode(team.board, word)) {
    return rejectTeamGuess(state, event, 'hard_mode_violation');
  }

  const secret = ctx.secret;
  if (secret === undefined) {
    throw new Error(`handleTeamGuessSubmit requires ctx.secret for round ${round.index}`);
  }

  const pattern = evaluateGuess(secret.word, word);
  const rowIndex = team.board.length;
  const solved = isExactPattern(pattern);

  let solveMs: number | undefined;
  let creditApplied: number | undefined;
  let scoreBreakdown: { guessScore: number; timeScore: number; finalScore: number } | undefined;
  let hintPenaltyApplied = 0;
  if (solved) {
    const credit = clampRttCredit(ctx.rttCreditMs);
    creditApplied = credit;
    solveMs = elapsedMs(ctx.now, round.startedAt, credit);
    const totalPlayers = state.series?.teams?.reduce((acc, t) => acc + t.members.length, 0) ?? 2;
    const scoring =
      round.scoring ??
      buildRoundScoringConfig(
        state.series?.roundCount ?? 3,
        round.index,
        'team',
        totalPlayers,
        state.settings.hardMode,
        state.settings.difficulty,
      );
    const rawScore = calculateScore(
      rowIndex + 1,
      solveMs,
      scoring.referenceMs,
      scoring.guessWeight,
      scoring.timeWeight,
    );
    const penalized = applyHintPenalty(rawScore, team.hintUsed === true);
    scoreBreakdown = penalized.breakdown;
    hintPenaltyApplied = penalized.hintPenalty;
  }

  const newRow: GuessRow = {
    word,
    pattern,
    receivedAt: ctx.now,
    submitterId: event.playerId,
    ...(solveMs !== undefined ? { solveMs } : {}),
    ...(creditApplied !== undefined ? { rttCreditMs: creditApplied } : {}),
    ...(scoreBreakdown !== undefined ? scoreBreakdown : {}),
  };

  const board = [...team.board, newRow];
  const updatedQuota: TeamQuota = { ...quota, used: quota.used + 1 };
  const nextQuotas: Readonly<Record<PlayerId, TeamQuota>> = {
    ...team.quotas,
    [event.playerId]: updatedQuota,
  };

  const candidateTeam: TeamRound = {
    ...team,
    board,
    revealedRows: board.length,
    quotas: nextQuotas,
  };

  const nextTurnIdx =
    solved || board.length >= MAX_GUESSES
      ? undefined
      : findNextEligibleTurnIndex(candidateTeam, state.players, team.activeTurnIndex);

  const exhausted = !solved && (board.length >= MAX_GUESSES || nextTurnIdx === undefined);
  const nextTurnEndsAt =
    !solved && !exhausted ? ctx.now + state.settings.turnTimeoutS * 1_000 : team.turnEndsAt;

  const updatedTeam: TeamRound = {
    ...candidateTeam,
    status: solved ? 'solved' : exhausted ? 'exhausted' : 'racing',
    activeTurnIndex: nextTurnIdx ?? team.activeTurnIndex,
    turnEndsAt: nextTurnEndsAt,
    ...(solved ? { solvedBy: event.playerId } : {}),
    ...(creditApplied !== undefined ? { rttCreditMs: creditApplied } : {}),
    ...(scoreBreakdown !== undefined
      ? {
          points: scoreBreakdown.finalScore,
          guessScore: scoreBreakdown.guessScore,
          timeScore: scoreBreakdown.timeScore,
          finalScore: scoreBreakdown.finalScore,
          ...(hintPenaltyApplied > 0 ? { hintPenalty: hintPenaltyApplied } : {}),
        }
      : {}),
  };

  const events: EmittedEvent[] = [
    {
      type: 'guess.accepted',
      playerId: event.playerId,
      teamId: teamDef.teamId,
      submitterId: event.playerId,
      rowIndex,
      quotaUsed: updatedQuota.used,
      turnState: buildTeamTurnState(updatedTeam),
      roundIndex: round.index,
      guessId: event.guessId,
      row: rowIndex,
      word,
      pattern,
      ...(solveMs !== undefined ? { solveMs } : {}),
      ...(creditApplied !== undefined ? { rttCreditMs: creditApplied } : {}),
      ...(scoreBreakdown !== undefined ? scoreBreakdown : {}),
    },
    {
      type: 'pattern.revealed',
      playerId: event.playerId,
      teamId: teamDef.teamId,
      roundIndex: round.index,
      row: rowIndex,
      pattern,
    },
  ];
  const timers: TimerOp[] = [];

  if (solved && solveMs !== undefined) {
    events.push({
      type: 'team.solved',
      teamId: teamDef.teamId,
      solvedBy: event.playerId,
      roundIndex: round.index,
      row: rowIndex,
      solveMs,
      ...(creditApplied !== undefined ? { rttCreditMs: creditApplied } : {}),
      ...(scoreBreakdown !== undefined ? scoreBreakdown : {}),
    });
    timers.push(cancelTimer(turnTimeoutKey(round.index, teamDef.teamId)));
  } else if (exhausted) {
    events.push({
      type: 'team.exhausted',
      teamId: teamDef.teamId,
      roundIndex: round.index,
    });
    timers.push(cancelTimer(turnTimeoutKey(round.index, teamDef.teamId)));
  } else if (nextTurnIdx !== undefined) {
    const nextPlayerId = updatedTeam.turnOrder[nextTurnIdx] ?? '';
    events.push({
      type: 'turn.changed',
      roundIndex: round.index,
      teamId: teamDef.teamId,
      activePlayerId: nextPlayerId,
      activeTurnIndex: nextTurnIdx,
      turnEndsAt: nextTurnEndsAt,
    });
    timers.push(
      scheduleTimer(turnTimeoutKey(round.index, teamDef.teamId), 'turn_timeout', nextTurnEndsAt, {
        roundIndex: round.index,
        teamId: teamDef.teamId,
      }),
    );
  }

  let updatedRound: RoundState = {
    ...round,
    teams: { ...teams, [teamDef.teamId]: updatedTeam },
  };
  let nextState = withUpdatedRound(state, updatedRound);

  if (areAllPlayersFinished(updatedRound)) {
    const settled = settleRound(nextState, updatedRound, ctx);
    return {
      state: settled.state,
      events: [...events, ...settled.events],
      timers: [...timers, ...settled.timers],
    };
  }

  const allTeams = Object.values(updatedRound.teams ?? {});
  const exhaustedCount = allTeams.filter((t) => t.status === 'exhausted').length;
  const shouldTriggerSuddenDeath = solved || exhaustedCount > allTeams.length / 2;

  if (
    shouldTriggerSuddenDeath &&
    updatedRound.suddenDeathEndsAt === undefined &&
    state.settings.suddenDeathS !== 'off'
  ) {
    const rawEndsAt = ctx.now + state.settings.suddenDeathS * 1_000;
    const endsAt =
      updatedRound.hardEndsAt > 0 ? Math.min(updatedRound.hardEndsAt, rawEndsAt) : rawEndsAt;
    if (endsAt > ctx.now) {
      updatedRound = { ...updatedRound, suddenDeathEndsAt: endsAt };
      nextState = withUpdatedRound(nextState, updatedRound);
      events.push({ type: 'sudden_death.started', roundIndex: round.index, endsAt });
      timers.push(
        scheduleTimer(suddenDeathKey(round.index), 'sudden_death_end', endsAt, {
          roundIndex: round.index,
        }),
      );
    }
  }

  return { state: nextState, events, timers };
}

export function handleTurnTimeout(
  state: RoomState,
  event: Extract<InboundEvent, { type: 'timer.turn_timeout' }>,
  ctx: Ctx,
): ReduceResult {
  if (state.phase !== 'ROUND_LIVE') return noop(state);
  const round = getCurrentRound(state);
  const team = round?.teams?.[event.teamId];
  if (round === undefined || round.teams === undefined || team === undefined) return noop(state);
  if (team.status !== 'racing') return noop(state);
  // Guard against a stale timer firing after a guess already rotated the turn.
  if (ctx.now < team.turnEndsAt) return noop(state);

  const skippedPlayerId = team.turnOrder[team.activeTurnIndex];
  if (skippedPlayerId === undefined) return noop(state);

  const prevQuota = team.quotas[skippedPlayerId];
  const nextQuotas: Readonly<Record<PlayerId, TeamQuota>> =
    prevQuota !== undefined
      ? { ...team.quotas, [skippedPlayerId]: { ...prevQuota, skipped: prevQuota.skipped + 1 } }
      : team.quotas;

  const events: EmittedEvent[] = [
    {
      type: 'turn.skipped',
      roundIndex: round.index,
      teamId: event.teamId,
      playerId: skippedPlayerId,
      reason: 'timeout',
    },
  ];
  const timers: TimerOp[] = [];

  const draft: TeamRound = { ...team, quotas: nextQuotas };
  const nextIdx = findNextEligibleTurnIndex(draft, state.players, team.activeTurnIndex);
  if (nextIdx === undefined) {
    const exhaustedTeam: TeamRound = { ...draft, status: 'exhausted' };
    const updatedRound: RoundState = {
      ...round,
      teams: { ...round.teams, [event.teamId]: exhaustedTeam },
    };
    const nextState = withUpdatedRound(state, updatedRound);
    events.push({ type: 'team.exhausted', teamId: event.teamId, roundIndex: round.index });
    timers.push(cancelTimer(turnTimeoutKey(round.index, event.teamId)));
    if (areAllPlayersFinished(updatedRound)) {
      const settled = settleRound(nextState, updatedRound, ctx);
      return {
        state: settled.state,
        events: [...events, ...settled.events],
        timers: [...timers, ...settled.timers],
      };
    }
    return { state: nextState, events, timers };
  }

  const nextEndsAt = ctx.now + state.settings.turnTimeoutS * 1_000;
  const nextPlayerId = draft.turnOrder[nextIdx] ?? '';
  const updatedTeam: TeamRound = {
    ...draft,
    activeTurnIndex: nextIdx,
    turnEndsAt: nextEndsAt,
  };
  const updatedRound: RoundState = {
    ...round,
    teams: { ...round.teams, [event.teamId]: updatedTeam },
  };
  events.push({
    type: 'turn.changed',
    roundIndex: round.index,
    teamId: event.teamId,
    activePlayerId: nextPlayerId,
    activeTurnIndex: nextIdx,
    turnEndsAt: nextEndsAt,
  });
  timers.push(
    scheduleTimer(turnTimeoutKey(round.index, event.teamId), 'turn_timeout', nextEndsAt, {
      roundIndex: round.index,
      teamId: event.teamId,
    }),
  );

  return { state: withUpdatedRound(state, updatedRound), events, timers };
}

export function handleTeamAbandonment(
  state: RoomState,
  round: RoundState,
  abandonedId: PlayerId,
  ctx: Ctx,
): { readonly state: RoomState; readonly events: EmittedEvent[]; readonly timers: TimerOp[] } {
  const teams = round.teams;
  const teamDef = state.series?.teams?.find((t) => t.members.includes(abandonedId));
  if (teams === undefined || teamDef === undefined) {
    return { state, events: [], timers: [] };
  }
  const team = teams[teamDef.teamId];
  if (team.status !== 'racing') {
    return { state, events: [], timers: [] };
  }

  const events: EmittedEvent[] = [];
  const timers: TimerOp[] = [];

  const transfer = transferAbandonedQuota(
    team.quotas,
    teamDef.members,
    abandonedId,
    state.players,
    round.index,
    teamDef.teamId,
  );
  if (transfer.event !== undefined) events.push(transfer.event);

  const anyActive = teamDef.members.some((id) => isPlayerActiveOnTeam(state.players, id));
  let updatedTeam: TeamRound = { ...team, quotas: transfer.quotas };

  if (!anyActive) {
    updatedTeam = { ...updatedTeam, status: 'dnf' };
    timers.push(cancelTimer(turnTimeoutKey(round.index, teamDef.teamId)));
  } else if (team.turnOrder[team.activeTurnIndex] === abandonedId) {
    const nextIdx = findNextEligibleTurnIndex(updatedTeam, state.players, team.activeTurnIndex);
    if (nextIdx === undefined) {
      updatedTeam = { ...updatedTeam, status: 'exhausted' };
      events.push({ type: 'team.exhausted', teamId: teamDef.teamId, roundIndex: round.index });
      timers.push(cancelTimer(turnTimeoutKey(round.index, teamDef.teamId)));
    } else {
      const nextEndsAt = ctx.now + state.settings.turnTimeoutS * 1_000;
      updatedTeam = { ...updatedTeam, activeTurnIndex: nextIdx, turnEndsAt: nextEndsAt };
      events.push({
        type: 'turn.changed',
        roundIndex: round.index,
        teamId: teamDef.teamId,
        activePlayerId: updatedTeam.turnOrder[nextIdx] ?? '',
        activeTurnIndex: nextIdx,
        turnEndsAt: nextEndsAt,
      });
      timers.push(
        scheduleTimer(turnTimeoutKey(round.index, teamDef.teamId), 'turn_timeout', nextEndsAt, {
          roundIndex: round.index,
          teamId: teamDef.teamId,
        }),
      );
    }
  }

  const updatedRound: RoundState = {
    ...round,
    teams: { ...teams, [teamDef.teamId]: updatedTeam },
  };
  const nextState = withUpdatedRound(state, updatedRound);

  if (areAllPlayersFinished(updatedRound)) {
    const settled = settleRound(nextState, updatedRound, ctx);
    return {
      state: settled.state,
      events: [...events, ...settled.events],
      timers: [...timers, ...settled.timers],
    };
  }

  return { state: nextState, events, timers };
}

export function handleTeamsSwap(
  state: RoomState,
  event: Extract<InboundEvent, { type: 'teams.swap' }>,
): ReduceResult {
  if (event.playerId !== state.hostId) {
    return errorResult(state, event.playerId, 'not_host', 'Only host can swap teams');
  }
  if (state.phase !== 'LOBBY') {
    return errorResult(state, event.playerId, 'teams_locked', 'Teams are locked after game start');
  }
  if (state.settings.mode !== 'team') {
    return errorResult(state, event.playerId, 'invalid_team_size', 'Switch to team mode first');
  }

  const base = isLobbyTeamsValid(state.players, state.lobbyTeams)
    ? { ...state.lobbyTeams }
    : buildDefaultLobbyTeams(state.players);
  if (base === undefined || !isValidTeamPlayerCount(Object.keys(base).length)) {
    return errorResult(
      state,
      event.playerId,
      'invalid_team_size',
      'team mode needs 2, 4, or 6 players',
    );
  }

  const teamA = base[event.playerA];
  const teamB = base[event.playerB];
  if (teamA === undefined || teamB === undefined || teamA === teamB) {
    return errorResult(
      state,
      event.playerId,
      'invalid_payload',
      'Select one player from each team',
    );
  }

  const nextLobbyTeams: Record<PlayerId, TeamId> = {
    ...base,
    [event.playerA]: teamB,
    [event.playerB]: teamA,
  };

  const nextTeamLabels = isValidTeamLabels(state.teamLabels)
    ? state.teamLabels
    : generateTeamLabels(`${state.roomId}:${state.code}:${state.seq}`);

  return {
    state: { ...state, lobbyTeams: nextLobbyTeams, teamLabels: nextTeamLabels },
    events: [{ type: 'teams.updated', lobbyTeams: nextLobbyTeams, teamLabels: nextTeamLabels }],
    timers: [],
  };
}

export { getTeamDefinition };
