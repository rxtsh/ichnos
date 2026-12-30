import { MAX_GUESSES } from '../constants.js';
import {
  checkHardMode,
  evaluateGuess,
  isExactPattern,
  isValidGuessFormat,
  normalizeWord,
} from '../evaluate.js';
import {
  areAllPlayersFinished,
  clampRttCredit,
  getCurrentRound,
  withUpdatedRound,
} from '../helpers.js';
import { revealKey, scheduleTimer, suddenDeathKey } from '../timers.js';
import type {
  Ctx,
  EmittedEvent,
  EngineErrorCode,
  GuessRow,
  InboundEvent,
  PlayerRound,
  ReduceResult,
  RoomState,
  RoundState,
  TimerOp,
} from '../types.js';
import { settleRound } from './series.js';

function rejectGuess(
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

export function handleGuessSubmit(
  state: RoomState,
  event: Extract<InboundEvent, { type: 'guess.submit' }>,
  ctx: Ctx,
): ReduceResult {
  if (state.phase !== 'ROUND_LIVE') {
    return rejectGuess(state, event, 'round_not_live');
  }

  const round = getCurrentRound(state);
  if (round === undefined) {
    return rejectGuess(state, event, 'round_not_live');
  }
  if (event.roundIndex !== round.index) {
    return rejectGuess(state, event, 'round_mismatch');
  }

  const playerInfo = state.players[event.playerId];
  const playerRound = round.players[event.playerId];
  if (playerInfo === undefined || playerInfo.role !== 'player' || playerRound === undefined) {
    return rejectGuess(state, event, 'already_finished');
  }
  if (playerInfo.presence === 'abandoned') {
    return rejectGuess(state, event, 'already_finished');
  }
  if (playerRound.status === 'solved' || playerRound.status === 'dnf') {
    return rejectGuess(state, event, 'already_finished');
  }
  if (playerRound.status === 'exhausted' || playerRound.rows.length >= MAX_GUESSES) {
    return rejectGuess(state, event, 'rows_exhausted');
  }

  const word = normalizeWord(event.word);
  if (!isValidGuessFormat(word)) {
    return rejectGuess(state, event, 'bad_length');
  }
  if (ctx.isValidWord !== undefined && !ctx.isValidWord(word)) {
    return rejectGuess(state, event, 'not_in_dict');
  }
  if (playerRound.rows.some((r) => r.word === word)) {
    return rejectGuess(state, event, 'duplicate_guess');
  }
  if (state.settings.hardMode && !checkHardMode(playerRound.rows, word)) {
    return rejectGuess(state, event, 'hard_mode_violation');
  }

  const secret = ctx.secret;
  if (secret === undefined) {
    throw new Error(`handleGuessSubmit requires ctx.secret for round ${round.index}`);
  }

  const pattern = evaluateGuess(secret.word, word);
  const rowIndex = playerRound.rows.length;
  const solved = isExactPattern(pattern);

  let solveMs: number | undefined;
  if (solved) {
    const credit = clampRttCredit(ctx.rttCreditMs);
    solveMs = Math.max(0, ctx.now - credit - round.startedAt);
  }

  const newRow: GuessRow = {
    word,
    pattern,
    receivedAt: ctx.now,
    ...(solveMs !== undefined ? { solveMs } : {}),
  };

  const rows = [...playerRound.rows, newRow];
  const exhausted = !solved && rows.length >= MAX_GUESSES;

  const events: EmittedEvent[] = [
    {
      type: 'guess.accepted',
      playerId: event.playerId,
      roundIndex: round.index,
      guessId: event.guessId,
      row: rowIndex,
      word,
      pattern,
      ...(solveMs !== undefined ? { solveMs } : {}),
    },
  ];
  const timers: TimerOp[] = [];

  let revealedRows = playerRound.revealedRows;
  if (state.settings.revealDelayMs === 0 && revealedRows === rowIndex) {
    revealedRows = rowIndex + 1;
    events.push({
      type: 'pattern.revealed',
      playerId: event.playerId,
      roundIndex: round.index,
      row: rowIndex,
      pattern,
    });
  }

  const updatedPlayerRound: PlayerRound = {
    ...playerRound,
    status: solved ? 'solved' : exhausted ? 'exhausted' : 'racing',
    rows,
    revealedRows,
  };

  let updatedRound: RoundState = {
    ...round,
    players: {
      ...round.players,
      [event.playerId]: updatedPlayerRound,
    },
  };

  if (solved && solveMs !== undefined) {
    events.push({
      type: 'player.solved',
      playerId: event.playerId,
      roundIndex: round.index,
      row: rowIndex,
      solveMs,
    });
  } else if (exhausted) {
    events.push({
      type: 'player.exhausted',
      playerId: event.playerId,
      roundIndex: round.index,
    });
  }

  let nextState = withUpdatedRound(state, updatedRound);

  if (areAllPlayersFinished(updatedRound)) {
    const settled = settleRound(nextState, updatedRound, ctx);
    return {
      state: settled.state,
      events: [...events, ...settled.events],
      timers: [...timers, ...settled.timers],
    };
  }

  // Round remains live: schedule delayed reveal if applicable.
  if (state.settings.revealDelayMs > 0) {
    timers.push(
      scheduleTimer(
        revealKey(round.index, event.playerId, rowIndex),
        'reveal_due',
        ctx.now + state.settings.revealDelayMs,
        { roundIndex: round.index, playerId: event.playerId, row: rowIndex },
      ),
    );
  }

  // Sudden death (default 2m) starts when a player solves OR more than half are out of guesses.
  const totalPlayers = Object.keys(updatedRound.players).length;
  const exhaustedCount = Object.values(updatedRound.players).filter(
    (p) => p.status === 'exhausted',
  ).length;
  const shouldTriggerSuddenDeath = solved || exhaustedCount > totalPlayers / 2;

  if (
    shouldTriggerSuddenDeath &&
    updatedRound.suddenDeathEndsAt === undefined &&
    state.settings.suddenDeathS !== 'off'
  ) {
    const endsAt = ctx.now + state.settings.suddenDeathS * 1_000;
    updatedRound = { ...updatedRound, suddenDeathEndsAt: endsAt };
    nextState = withUpdatedRound(nextState, updatedRound);
    events.push({
      type: 'sudden_death.started',
      roundIndex: round.index,
      endsAt,
    });
    timers.push(
      scheduleTimer(suddenDeathKey(round.index), 'sudden_death_end', endsAt, {
        roundIndex: round.index,
      }),
    );
  }

  return { state: nextState, events, timers };
}
