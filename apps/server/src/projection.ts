import type { EmittedEvent, PlayerId, RoomState, RoundState } from '@ichnos/engine';
import type {
  ProjectedPlayerInfo,
  ProjectedPlayerRound,
  ProjectedRoomState,
  ProjectedRoundState,
  ServerEnvelope,
} from '@ichnos/protocol';

export interface ProjectionRecipient {
  readonly playerId: PlayerId;
  readonly role: 'player' | 'spectator';
}

export interface ProjectStateExtras {
  readonly pingByPlayer?: ReadonlyMap<PlayerId, number>;
  readonly rttCreditMs?: number;
  readonly spectatorRevealed?: ReadonlyMap<string, number>; // `${roundIndex}:${playerId}` -> count
}

function projectRoundFor(
  round: RoundState,
  recipient: ProjectionRecipient,
  spectatorRevealed: ReadonlyMap<string, number> | undefined,
): ProjectedRoundState {
  const isSettled = round.settled !== undefined;
  const players: Record<PlayerId, ProjectedPlayerRound> = {};

  for (const [playerId, pr] of Object.entries(round.players)) {
    const isOwner = playerId === recipient.playerId;
    const specKey = `${round.index}:${playerId}`;
    const publicRevealedCount =
      isSettled || isOwner
        ? pr.rows.length
        : recipient.role === 'spectator'
          ? Math.min(pr.revealedRows, spectatorRevealed?.get(specKey) ?? 0)
          : pr.revealedRows;

    const revealedPatterns = pr.rows.slice(0, publicRevealedCount).map((r) => r.pattern);

    const lastSolveMs = pr.status === 'solved' ? pr.rows[pr.rows.length - 1]?.solveMs : undefined;

    players[playerId] = {
      status: pr.status,
      revealedPatterns,
      totalRows: pr.rows.length,
      ...(isOwner || isSettled ? { ownRows: pr.rows } : {}),
      ...(lastSolveMs !== undefined ? { solveMs: lastSolveMs } : {}),
      ...(isSettled && pr.placement !== undefined ? { placement: pr.placement } : {}),
      points: isSettled ? pr.points : 0,
    };
  }

  const settledBoards: Record<PlayerId, RoundState['players'][string]['rows']> = {};
  if (isSettled) {
    for (const [playerId, pr] of Object.entries(round.players)) {
      settledBoards[playerId] = pr.rows;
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
    players,
    ...(round.settled !== undefined
      ? {
          settled: {
            word: round.settled.word,
            salt: round.settled.salt,
            standings: round.settled.standings,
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
    return {
      playerId,
      name: info.name,
      ...(info.avatar !== undefined ? { avatar: info.avatar } : {}),
      presence: info.presence,
      role: info.role,
      joinedAt: info.joinedAt,
      ...(pingMs !== undefined ? { pingMs } : {}),
    };
  });

  const me = state.players[recipient.playerId];
  return {
    roomId: state.roomId,
    code: state.code,
    phase: state.phase,
    hostId: state.hostId,
    settings: state.settings,
    players,
    you: {
      playerId: recipient.playerId,
      role: me?.role ?? recipient.role,
      rttCreditMs: extras.rttCreditMs ?? 0,
    },
    ...(state.series !== undefined
      ? {
          series: {
            dictVersion: state.series.dictVersion,
            roundCount: state.series.roundCount,
            current: state.series.current,
            rounds: state.series.rounds.map((r) =>
              projectRoundFor(r, recipient, extras.spectatorRevealed),
            ),
            ...(state.series.finalStandings !== undefined
              ? { finalStandings: state.series.finalStandings }
              : {}),
          },
        }
      : {}),
    ...(state.readyEndsAt !== undefined ? { readyEndsAt: state.readyEndsAt } : {}),
    ...(state.kickVotes !== undefined ? { kickVotes: state.kickVotes } : {}),
    seq: state.seq,
  };
}

/**
 * Single visibility choke point (§11).
 * EVERY outbound domain event frame MUST pass through this function.
 * Returns null if the event must NOT be sent to the recipient.
 */
export function projectFor(
  event: EmittedEvent,
  recipient: ProjectionRecipient,
  state: RoomState,
  seq: number,
  options: { readonly allowSpectatorPatternReveal?: boolean } = {},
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
      // Never emitted to any client.
      return null;

    case 'guess.accepted':
      if (recipient.playerId !== event.playerId) return null;
      return wrap('guess.accepted', {
        roundIndex: event.roundIndex,
        guessId: event.guessId,
        row: event.row,
        word: event.word,
        pattern: event.pattern,
        ...(event.solveMs !== undefined ? { solveMs: event.solveMs } : {}),
      });

    case 'guess.rejected':
      if (recipient.playerId !== event.playerId) return null;
      return wrap('guess.rejected', {
        roundIndex: event.roundIndex,
        guessId: event.guessId,
        code: event.code,
      });

    case 'error':
      if (recipient.playerId !== event.playerId) return null;
      return wrap('error', {
        code: event.code,
        message: event.message,
        retryable: false,
      });

    case 'pattern.revealed':
      // Spectators wait REVEAL_DELAY_MS + 10s (re-sent with allowSpectatorPatternReveal: true).
      if (recipient.role === 'spectator' && options.allowSpectatorPatternReveal !== true) {
        return null;
      }
      // Explicitly omit any word/letters field even if accidentally attached.
      return wrap('pattern.revealed', {
        playerId: event.playerId,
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
      });

    case 'round.started':
      return wrap('round.started', {
        roundIndex: event.roundIndex,
        commitment: event.commitment,
        startedAt: event.startedAt,
        hardEndsAt: event.hardEndsAt,
      });

    case 'round.settled':
      return wrap('round.settled', {
        roundIndex: event.roundIndex,
        word: event.word,
        salt: event.salt,
        standings: event.standings,
        boards: event.boards,
        settledEndsAt: event.settledEndsAt,
      });

    case 'player.joined':
    case 'player.left':
    case 'player.presence':
    case 'host.changed':
    case 'settings.updated':
    case 'series.started':
    case 'round.ready':
    case 'series.restarted':
    case 'vote_kick.updated':
    case 'player.kicked':
    case 'player.exhausted':
    case 'sudden_death.started':
    case 'series.completed': {
      const { type, ...rest } = event;
      return wrap(type, rest);
    }
  }
}
