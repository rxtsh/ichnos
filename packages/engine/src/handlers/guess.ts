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
import {
  applyHintPenalty,
  buildRoundScoringConfig,
  calculateScore,
  elapsedMs,
} from '../scoring.js';
import { scheduleTimer, suddenDeathKey } from '../timers.js';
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
import { handleTeamGuessSubmit } from './team.js';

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

  if (round.teams !== undefined) {
    return handleTeamGuessSubmit(state, round, event, ctx);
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
  let creditApplied: number | undefined;
  let scoreBreakdown: { guessScore: number; timeScore: number; finalScore: number } | undefined;
  let hintPenaltyApplied = 0;
  if (solved) {
    const credit = clampRttCredit(ctx.rttCreditMs);
    creditApplied = credit;
    solveMs = elapsedMs(ctx.now, round.startedAt, credit);
    const scoring =
      round.scoring ??
      buildRoundScoringConfig(
        state.series?.roundCount ?? 3,
        round.index,
        'ffa',
        Object.keys(round.players).length,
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
    const penalized = applyHintPenalty(rawScore, playerRound.hintUsed === true);
    scoreBreakdown = penalized.breakdown;
    hintPenaltyApplied = penalized.hintPenalty;
  }

  const newRow: GuessRow = {
    word,
    pattern,
    receivedAt: ctx.now,
    ...(solveMs !== undefined ? { solveMs } : {}),
    ...(creditApplied !== undefined ? { rttCreditMs: creditApplied } : {}),
    ...(scoreBreakdown !== undefined ? scoreBreakdown : {}),
  };

  const rows = [...playerRound.rows, newRow];
  const exhausted = !solved && rows.length >= MAX_GUESSES;

  // Zero-delay model (TEAM_MODE.md §2): emit pattern.revealed synchronously immediately after guess.accepted.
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
      ...(creditApplied !== undefined ? { rttCreditMs: creditApplied } : {}),
      ...(scoreBreakdown !== undefined ? scoreBreakdown : {}),
    },
    {
      type: 'pattern.revealed',
      playerId: event.playerId,
      roundIndex: round.index,
      row: rowIndex,
      pattern,
    },
  ];
  const timers: TimerOp[] = [];

  const updatedPlayerRound: PlayerRound = {
    ...playerRound,
    status: solved ? 'solved' : exhausted ? 'exhausted' : 'racing',
    rows,
    revealedRows: rows.length,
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
      ...(creditApplied !== undefined ? { rttCreditMs: creditApplied } : {}),
      ...(scoreBreakdown !== undefined ? scoreBreakdown : {}),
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
    const rawEndsAt = ctx.now + state.settings.suddenDeathS * 1_000;
    const endsAt =
      updatedRound.hardEndsAt > 0 ? Math.min(updatedRound.hardEndsAt, rawEndsAt) : rawEndsAt;
    if (endsAt > ctx.now) {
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
  }

  return { state: nextState, events, timers };
}
