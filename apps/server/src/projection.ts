import {
  getPlayerTeamId,
  resolveTeamLabel,
  type EmittedEvent,
  type PlayerId,
  type RoomState,
  type RoundState,
  type TeamId,
} from '@ichnos/engine';
import { getHintForWord } from '@ichnos/words';
import type {
  ProjectedPlayerInfo,
  ProjectedPlayerRound,
  ProjectedRoomState,
  ProjectedRoundState,
  ProjectedTeamRound,
  ServerEnvelope,
} from '@ichnos/protocol';

export interface ProjectionRecipient {
  readonly playerId: PlayerId;
  readonly role: 'player' | 'spectator';
}

export interface ProjectStateExtras {
  readonly pingByPlayer?: ReadonlyMap<PlayerId, number>;
  readonly rttCreditMs?: number;
  readonly inactivityExpiresAt?: number;
  readonly getHintForRound?: (roundIndex: number) => string | undefined;
}

function isSameTeam(state: RoomState, recipientId: PlayerId, teamId: TeamId): boolean {
  const recipientTeam = getPlayerTeamId(state, recipientId);
  return recipientTeam !== undefined && recipientTeam === teamId;
}

function maskGuessRows(
  rows: readonly RoundState['players'][string]['rows'][number][],
): readonly RoundState['players'][string]['rows'][number][] {
  return rows.map((row) => ({ ...row, word: '' }));
}

function canViewBoardLetters(
  state: RoomState,
  recipientId: PlayerId,
  boardOwnerId: string,
  isTeamMode: boolean,
): boolean {
  if (isTeamMode) {
    return (
      (boardOwnerId === 'team_a' || boardOwnerId === 'team_b') &&
      isSameTeam(state, recipientId, boardOwnerId)
    );
  }
  return boardOwnerId === recipientId;
}

function projectStandingsFor(
  standings: readonly NonNullable<RoundState['settled']>['standings'][number][],
  recipient: ProjectionRecipient,
  state: RoomState,
  isTeamMode: boolean,
): readonly NonNullable<RoundState['settled']>['standings'][number][] {
  if (state.settings.hints !== 'private') return standings;
  return standings.map((s) => {
    const isOwn = isTeamMode
      ? s.teamId !== undefined && isSameTeam(state, recipient.playerId, s.teamId)
      : s.playerId === recipient.playerId;
    if (isOwn || (s.hintUsed === undefined && s.hintPenalty === undefined)) return s;
    return {
      playerId: s.playerId,
      ...(s.teamId !== undefined ? { teamId: s.teamId } : {}),
      ...(s.solvedBy !== undefined ? { solvedBy: s.solvedBy } : {}),
      ...(s.memberStats !== undefined ? { memberStats: s.memberStats } : {}),
      status: s.status,
      ...(s.failureReason !== undefined ? { failureReason: s.failureReason } : {}),
      ...(s.placement !== undefined ? { placement: s.placement } : {}),
      points: s.points,
      ...(s.guessScore !== undefined ? { guessScore: s.guessScore } : {}),
      ...(s.timeScore !== undefined ? { timeScore: s.timeScore } : {}),
      ...(s.finalScore !== undefined ? { finalScore: s.finalScore } : {}),
      ...(s.rttCreditMs !== undefined ? { rttCreditMs: s.rttCreditMs } : {}),
      ...(s.solveMs !== undefined ? { solveMs: s.solveMs } : {}),
      guessesUsed: s.guessesUsed,
    };
  });
}

function projectRoundFor(
  round: RoundState,
  recipient: ProjectionRecipient,
  state: RoomState,
  extras: ProjectStateExtras,
): ProjectedRoundState {
  const isSettled = round.settled !== undefined;
  const isTeamMode = round.teams !== undefined;
  const players: Record<PlayerId, ProjectedPlayerRound> = {};
  const roundHint = extras.getHintForRound?.(round.index);

  for (const [playerId, pr] of Object.entries(round.players)) {
    const isOwner = playerId === recipient.playerId;
    const revealedPatterns = pr.rows.map((r) => r.pattern);

    const lastRow = pr.rows[pr.rows.length - 1];
    const lastSolveMs = pr.status === 'solved' ? lastRow?.solveMs : undefined;
    const guessScore = pr.guessScore ?? lastRow?.guessScore;
    const timeScore = pr.timeScore ?? lastRow?.timeScore;
    const finalScore = pr.finalScore ?? lastRow?.finalScore;
    const rttCredit = pr.rttCreditMs ?? lastRow?.rttCreditMs;
    const showHintUsed = pr.hintUsed === true && (isOwner || state.settings.hints === 'on');

    players[playerId] = {
      status: pr.status,
      revealedPatterns,
      totalRows: pr.rows.length,
      ...(isOwner ? { ownRows: pr.rows } : {}),
      ...(showHintUsed ? { hintUsed: true } : {}),
      ...(isOwner && pr.hintUsed === true && roundHint !== undefined ? { ownHint: roundHint } : {}),
      ...(isOwner && pr.hintPenalty !== undefined && pr.hintPenalty > 0
        ? { hintPenalty: pr.hintPenalty }
        : {}),
      ...(lastSolveMs !== undefined ? { solveMs: lastSolveMs } : {}),
      ...(isOwner && rttCredit !== undefined ? { rttCreditMs: rttCredit } : {}),
      ...(isSettled && guessScore !== undefined ? { guessScore } : {}),
      ...(isSettled && timeScore !== undefined ? { timeScore } : {}),
      ...(isSettled && finalScore !== undefined ? { finalScore } : {}),
      ...(isSettled && pr.placement !== undefined ? { placement: pr.placement } : {}),
      points: isSettled ? pr.points : 0,
    };
  }

  let teams: Record<TeamId, ProjectedTeamRound> | undefined;
  if (round.teams !== undefined) {
    teams = {} as Record<TeamId, ProjectedTeamRound>;
    for (const [teamId, team] of Object.entries(round.teams) as [
      TeamId,
      NonNullable<RoundState['teams']>[TeamId],
    ][]) {
      const sameTeam = isSameTeam(state, recipient.playerId, teamId);
      const lastRow = team.board[team.board.length - 1];
      const solveMs = team.status === 'solved' ? lastRow?.solveMs : undefined;
      const guessScore = team.guessScore ?? lastRow?.guessScore;
      const timeScore = team.timeScore ?? lastRow?.timeScore;
      const finalScore = team.finalScore ?? lastRow?.finalScore;
      const rttCredit = team.rttCreditMs ?? lastRow?.rttCreditMs;
      const showHintUsed = team.hintUsed === true && (sameTeam || state.settings.hints === 'on');

      teams[teamId] = {
        teamId,
        label: resolveTeamLabel(state, teamId),
        members: team.turnOrder,
        status: team.status,
        revealedPatterns: team.board.map((r) => r.pattern),
        totalRows: team.board.length,
        ...(sameTeam ? { board: team.board } : {}),
        ...(showHintUsed ? { hintUsed: true } : {}),
        ...(sameTeam && team.hintUsedBy !== undefined ? { hintUsedBy: team.hintUsedBy } : {}),
        ...(sameTeam && team.hintUsed === true && roundHint !== undefined
          ? { ownHint: roundHint }
          : {}),
        ...(sameTeam && team.hintPenalty !== undefined && team.hintPenalty > 0
          ? { hintPenalty: team.hintPenalty }
          : {}),
        quotas: team.quotas,
        turnOrder: team.turnOrder,
        activeTurnIndex: team.activeTurnIndex,
        activePlayerId: team.turnOrder[team.activeTurnIndex] ?? '',
        turnEndsAt: team.turnEndsAt,
        ...(team.solvedBy !== undefined ? { solvedBy: team.solvedBy } : {}),
        ...(solveMs !== undefined ? { solveMs } : {}),
        ...(sameTeam && rttCredit !== undefined ? { rttCreditMs: rttCredit } : {}),
        ...(isSettled && guessScore !== undefined ? { guessScore } : {}),
        ...(isSettled && timeScore !== undefined ? { timeScore } : {}),
        ...(isSettled && finalScore !== undefined ? { finalScore } : {}),
        ...(isSettled && team.placement !== undefined ? { placement: team.placement } : {}),
        points: isSettled ? team.points : 0,
      };
    }
  }

  const settledBoards: Record<string, readonly RoundState['players'][string]['rows'][number][]> =
    {};
  if (isSettled) {
    if (round.teams !== undefined) {
      for (const [teamId, team] of Object.entries(round.teams)) {
        settledBoards[teamId] = isSameTeam(state, recipient.playerId, teamId as TeamId)
          ? team.board
          : maskGuessRows(team.board);
      }
    } else {
      for (const [playerId, pr] of Object.entries(round.players)) {
        settledBoards[playerId] =
          playerId === recipient.playerId ? pr.rows : maskGuessRows(pr.rows);
      }
    }
  }

  return {
    index: round.index,
    commitment: round.commitment,
    startedAt: round.startedAt,
    hardEndsAt: round.hardEndsAt,
    ...(round.suddenDeathEndsAt !== undefined
      ? { suddenDeathEndsAt: round.suddenDeathEndsAt }
      : {}),
    ...(round.scoring !== undefined ? { scoring: round.scoring } : {}),
    players,
    ...(teams !== undefined ? { teams } : {}),
    ...(round.settled !== undefined
      ? {
          settled: {
            word: round.settled.word,
            salt: round.settled.salt,
            ...(getHintForWord(round.settled.word) !== undefined
              ? { meaning: getHintForWord(round.settled.word) }
              : {}),
            standings: projectStandingsFor(round.settled.standings, recipient, state, isTeamMode),
            boards: settledBoards,
          },
        }
      : {}),
  };
}

export function projectStateFor(
  state: RoomState,
  recipient: ProjectionRecipient,
  extras: ProjectStateExtras = {},
): ProjectedRoomState {
  const players: ProjectedPlayerInfo[] = Object.entries(state.players).map(([playerId, info]) => {
    const pingMs = extras.pingByPlayer?.get(playerId);
    const teamId = getPlayerTeamId(state, playerId);
    return {
      playerId,
      name: info.name,
      ...(info.avatar !== undefined ? { avatar: info.avatar } : {}),
      presence: info.presence,
      role: info.role,
      joinedAt: info.joinedAt,
      ...(pingMs !== undefined ? { pingMs } : {}),
      ...(teamId !== undefined ? { teamId } : {}),
    };
  });

  const me = state.players[recipient.playerId];
  const myTeamId = getPlayerTeamId(state, recipient.playerId);
  return {
    roomId: state.roomId,
    code: state.code,
    phase: state.phase,
    hostId: state.hostId,
    settings: state.settings,
    players,
    ...(state.lobbyTeams !== undefined ? { lobbyTeams: state.lobbyTeams } : {}),
    ...(state.teamLabels !== undefined ? { teamLabels: state.teamLabels } : {}),
    you: {
      playerId: recipient.playerId,
      role: me?.role ?? recipient.role,
      rttCreditMs: extras.rttCreditMs ?? 0,
      ...(myTeamId !== undefined ? { teamId: myTeamId } : {}),
    },
    ...(state.series !== undefined
      ? {
          series: {
            dictVersion: state.series.dictVersion,
            roundCount: state.series.roundCount,
            current: state.series.current,
            ...(state.series.teams !== undefined ? { teams: state.series.teams } : {}),
            rounds: state.series.rounds.map((r) => projectRoundFor(r, recipient, state, extras)),
            ...(state.series.finalStandings !== undefined
              ? { finalStandings: state.series.finalStandings }
              : {}),
          },
        }
      : {}),
    ...(state.readyEndsAt !== undefined ? { readyEndsAt: state.readyEndsAt } : {}),
    ...(state.kickVotes !== undefined ? { kickVotes: state.kickVotes } : {}),
    ...(extras.inactivityExpiresAt !== undefined
      ? { inactivityExpiresAt: extras.inactivityExpiresAt }
      : {}),
    seq: state.seq,
  };
}

/**
 * Single visibility choke point (§11 / TEAM_MODE.md §6).
 * EVERY outbound domain event frame MUST pass through this function.
 * Zero letters outside the submitting team (or owner in FFA) before round.settled.
 * Zero delay for colors (opponents and spectators).
 */
export function projectFor(
  event: EmittedEvent,
  recipient: ProjectionRecipient,
  state: RoomState,
  seq: number,
): ServerEnvelope | null {
  const wrap = (type: string, payload: unknown): ServerEnvelope => ({
    v: 1,
    seq,
    roomId: state.roomId,
    type,
    payload,
  });

  switch (event.type) {
    case 'internal.round.secret':
      return null;

    case 'guess.accepted': {
      // Team mode: visible to everyone on the submitting team, hidden from opponents & spectators.
      if (event.teamId !== undefined) {
        if (!isSameTeam(state, recipient.playerId, event.teamId)) return null;
      } else if (recipient.playerId !== event.playerId) {
        return null;
      }
      return wrap('guess.accepted', {
        roundIndex: event.roundIndex,
        guessId: event.guessId,
        row: event.row,
        word: event.word,
        pattern: event.pattern,
        ...(event.teamId !== undefined ? { teamId: event.teamId } : {}),
        ...(event.submitterId !== undefined ? { submitterId: event.submitterId } : {}),
        ...(event.rowIndex !== undefined ? { rowIndex: event.rowIndex } : {}),
        ...(event.quotaUsed !== undefined ? { quotaUsed: event.quotaUsed } : {}),
        ...(event.turnState !== undefined ? { turnState: event.turnState } : {}),
        ...(event.solveMs !== undefined ? { solveMs: event.solveMs } : {}),
        ...(event.rttCreditMs !== undefined ? { rttCreditMs: event.rttCreditMs } : {}),
        ...(event.guessScore !== undefined ? { guessScore: event.guessScore } : {}),
        ...(event.timeScore !== undefined ? { timeScore: event.timeScore } : {}),
        ...(event.finalScore !== undefined ? { finalScore: event.finalScore } : {}),
      });
    }

    case 'guess.rejected':
      if (recipient.playerId !== event.playerId) return null;
      return wrap('guess.rejected', {
        roundIndex: event.roundIndex,
        guessId: event.guessId,
        code: event.code,
      });

    case 'hint.revealed':
      if (event.teamId !== undefined) {
        if (!isSameTeam(state, recipient.playerId, event.teamId)) return null;
      } else if (recipient.playerId !== event.playerId) {
        return null;
      }
      return wrap('hint.revealed', {
        roundIndex: event.roundIndex,
        playerId: event.playerId,
        ...(event.teamId !== undefined ? { teamId: event.teamId } : {}),
        usedBy: event.usedBy,
        hint: event.hint,
      });

    case 'hint.used':
      if (state.settings.hints !== 'on') return null;
      return wrap('hint.used', {
        roundIndex: event.roundIndex,
        playerId: event.playerId,
        ...(event.teamId !== undefined ? { teamId: event.teamId } : {}),
      });

    case 'error':
      if (recipient.playerId !== event.playerId) return null;
      return wrap('error', {
        code: event.code,
        message: event.message,
        retryable: false,
      });

    case 'pattern.revealed':
      // Zero-delay colors for everyone (opponents and spectators), never letters.
      return wrap('pattern.revealed', {
        playerId: event.playerId,
        ...(event.teamId !== undefined ? { teamId: event.teamId } : {}),
        roundIndex: event.roundIndex,
        row: event.row,
        pattern: event.pattern,
      });

    case 'player.solved':
      return wrap('player.solved', {
        playerId: event.playerId,
        roundIndex: event.roundIndex,
        row: event.row,
        solveMs: event.solveMs,
        ...(event.rttCreditMs !== undefined ? { rttCreditMs: event.rttCreditMs } : {}),
        ...(event.guessScore !== undefined ? { guessScore: event.guessScore } : {}),
        ...(event.timeScore !== undefined ? { timeScore: event.timeScore } : {}),
        ...(event.finalScore !== undefined ? { finalScore: event.finalScore } : {}),
      });

    case 'team.solved':
      return wrap('team.solved', {
        teamId: event.teamId,
        solvedBy: event.solvedBy,
        roundIndex: event.roundIndex,
        row: event.row,
        solveMs: event.solveMs,
        ...(event.rttCreditMs !== undefined ? { rttCreditMs: event.rttCreditMs } : {}),
        ...(event.guessScore !== undefined ? { guessScore: event.guessScore } : {}),
        ...(event.timeScore !== undefined ? { timeScore: event.timeScore } : {}),
        ...(event.finalScore !== undefined ? { finalScore: event.finalScore } : {}),
      });

    case 'round.started':
      return wrap('round.started', {
        roundIndex: event.roundIndex,
        commitment: event.commitment,
        startedAt: event.startedAt,
        hardEndsAt: event.hardEndsAt,
        ...(event.scoring !== undefined ? { scoring: event.scoring } : {}),
      });

    case 'round.settled': {
      const isTeamMode = state.series?.teams !== undefined;
      const projectedBoards: Record<
        string,
        readonly RoundState['players'][string]['rows'][number][]
      > = {};
      for (const [boardOwnerId, rows] of Object.entries(event.boards)) {
        projectedBoards[boardOwnerId] = canViewBoardLetters(
          state,
          recipient.playerId,
          boardOwnerId,
          isTeamMode,
        )
          ? rows
          : maskGuessRows(rows);
      }
      const meaning = getHintForWord(event.word);
      return wrap('round.settled', {
        roundIndex: event.roundIndex,
        word: event.word,
        salt: event.salt,
        ...(meaning !== undefined ? { meaning } : {}),
        standings: projectStandingsFor(event.standings, recipient, state, isTeamMode),
        boards: projectedBoards,
        settledEndsAt: event.settledEndsAt,
      });
    }

    case 'player.joined':
    case 'player.left':
    case 'player.presence':
    case 'host.changed':
    case 'settings.updated':
    case 'teams.updated':
    case 'teams.assigned':
    case 'series.started':
    case 'round.ready':
    case 'series.restarted':
    case 'vote_kick.updated':
    case 'player.kicked':
    case 'turn.changed':
    case 'turn.skipped':
    case 'quota.transferred':
    case 'player.exhausted':
    case 'team.exhausted':
    case 'sudden_death.started':
    case 'series.completed': {
      const { type, ...rest } = event;
      return wrap(type, rest);
    }
  }
}
