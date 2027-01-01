import { motion, useReducedMotion } from 'motion/react';
import { type ProjectedRoomState } from '@ichnos/protocol';
import { tileCssVars } from '../lib/colors.js';
import { formatFailureReason, formatHumanDuration, formatOrdinal } from '../lib/format-time.js';
import { computeOverallStandings, resolveSubjectLabel } from '../lib/standings.js';
import { useGameStore } from '../store/game-store.js';

interface RoundSettledViewProps {
  readonly room: ProjectedRoomState;
}

function GuessDots({ used, solved }: { readonly used: number; readonly solved: boolean }) {
  return (
    <span className="inline-flex items-center gap-1" aria-hidden="true">
      {Array.from({ length: 6 }).map((_, idx) => {
        const filled = idx < used;
        const isLastSolved = solved && idx === used - 1;
        return (
          <span
            key={idx}
            className="h-2.5 w-2.5 rounded-[2px]"
            style={{
              backgroundColor: isLastSolved
                ? 'var(--tile-c)'
                : filled
                  ? 'var(--text-secondary)'
                  : 'var(--bg-surface)',
            }}
          />
        );
      })}
    </span>
  );
}

export function RoundSettledView({ room }: RoundSettledViewProps) {
  const skipSettled = useGameStore((s) => s.skipSettled);
  const reduceMotion = useReducedMotion() === true;
  const series = room.series;
  const round = series?.rounds.find((r) => r.index === series.current);
  const settled = round?.settled;
  const isHost = room.hostId === room.you.playerId;

  if (round === undefined || settled === undefined || series === undefined) {
    return null;
  }

  const nameById = new Map(room.players.map((p) => [p.playerId, p.name]));
  const avatarById = new Map(room.players.map((p) => [p.playerId, p.avatar ?? '🐺']));
  const isTeamMode = round.teams !== undefined;
  const overallStandings = computeOverallStandings(room);
  const isFinalRound = round.index + 1 >= series.roundCount;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 py-2">
      {/* Header card: revealed word + next round action */}
      <section className="surface-panel flex flex-col gap-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p
              className="font-mono text-xs font-semibold tracking-wider uppercase"
              style={{ color: 'var(--text-muted)' }}
            >
              Round {round.index + 1} of {series.roundCount} finished
            </p>
            {round.scoring !== undefined && (
              <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
                Difficulty: <span className="capitalize">{round.scoring.tier}</span> · Target time:{' '}
                {formatHumanDuration(round.scoring.referenceMs)}
              </p>
            )}
          </div>

          {isHost ? (
            <button
              type="button"
              onClick={skipSettled}
              className="btn-primary h-11 px-5 text-sm focus-visible:outline-2"
            >
              {isFinalRound ? 'View final standings' : 'Start next round'}
            </button>
          ) : (
            <span className="text-sm font-medium" style={{ color: 'var(--text-muted)' }}>
              Waiting for the host to continue...
            </span>
          )}
        </div>

        <div
          className="flex flex-col items-center gap-3 border-t pt-5"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <p
            className="text-xs font-medium tracking-wider uppercase"
            style={{ color: 'var(--text-muted)' }}
          >
            The hidden word was
          </p>
          <div className="flex gap-2" aria-label={`Hidden word: ${settled.word}`}>
            {Array.from(settled.word).map((letter, idx) => (
              <motion.span
                key={`${round.index}-${idx}`}
                initial={reduceMotion ? false : { rotateX: 90, opacity: 0, y: 6 }}
                animate={{ rotateX: 0, opacity: 1, y: 0 }}
                transition={
                  reduceMotion
                    ? { duration: 0 }
                    : { delay: idx * 0.07, duration: 0.34, ease: 'easeOut' }
                }
                className="flex h-12 w-12 items-center justify-center rounded-[4px] font-mono text-2xl font-bold sm:h-14 sm:w-14 sm:text-3xl"
                style={{ backgroundColor: 'var(--tile-c)', color: 'var(--tile-c-fg)' }}
              >
                {letter}
              </motion.span>
            ))}
          </div>

          {settled.meaning !== undefined && settled.meaning.length > 0 && (
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={
                reduceMotion ? { duration: 0 } : { delay: 0.38, duration: 0.35, ease: 'easeOut' }
              }
              className="surface-inset mt-1 flex w-full max-w-lg items-start gap-3 border px-4 py-3 text-left"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
                className="mt-0.5 shrink-0"
                style={{ color: 'var(--accent)' }}
              >
                <path
                  d="M2 5.5A2.5 2.5 0 0 1 4.5 3H11v18H4.5A2.5 2.5 0 0 1 2 18.5v-13ZM22 5.5A2.5 2.5 0 0 0 19.5 3H13v18h6.5a2.5 2.5 0 0 0 2.5-2.5v-13Z"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
              </svg>
              <div className="min-w-0">
                <p
                  className="font-mono text-[10px] font-bold tracking-wider uppercase"
                  style={{ color: 'var(--accent)' }}
                >
                  Word meaning
                </p>
                <p
                  className="mt-0.5 text-sm leading-relaxed sm:text-base"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {settled.meaning}
                </p>
              </div>
            </motion.div>
          )}
        </div>
      </section>

      {/* This round results */}
      <section>
        <h2
          className="mb-2 font-mono text-xs font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          This round results
        </h2>
        <div className="space-y-2.5">
          {settled.standings.map((s) => {
            const isMe =
              s.teamId !== undefined
                ? room.you.teamId === s.teamId
                : s.playerId === room.you.playerId;
            const finalScore = s.finalScore ?? s.points;
            const guessWeight = round.scoring?.guessWeight ?? 0.5;
            const timeWeight = round.scoring?.timeWeight ?? 0.5;
            const guessContrib = (s.guessScore ?? 0) * guessWeight;
            const timeContrib = (s.timeScore ?? 0) * timeWeight;
            const solvedByName =
              s.solvedBy !== undefined ? (nameById.get(s.solvedBy) ?? s.solvedBy) : undefined;
            const isSolved = s.status === 'solved';

            return (
              <div
                key={s.playerId}
                className="surface-panel flex flex-col gap-3 p-4 sm:p-5"
                style={{
                  borderColor: isMe ? 'var(--border-hover)' : 'var(--border-subtle)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="flex h-9 min-w-11 items-center justify-center rounded-[4px] px-2 font-mono text-sm font-bold"
                      style={{
                        backgroundColor: s.placement === 1 ? 'var(--tile-c)' : 'var(--bg-input)',
                        color: s.placement === 1 ? 'var(--tile-c-fg)' : 'var(--text-secondary)',
                      }}
                    >
                      {s.placement !== undefined ? formatOrdinal(s.placement) : '—'}
                    </span>
                    {s.teamId === undefined && (
                      <span aria-hidden="true" className="text-xl leading-none">
                        {avatarById.get(s.playerId) ?? '🐺'}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p
                        className="truncate text-base font-semibold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {resolveSubjectLabel(room, s.playerId, s.teamId)}
                        {isMe ? ' (You)' : ''}
                      </p>
                      <p className="text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
                        {isSolved && s.solveMs !== undefined
                          ? `Solved in ${formatHumanDuration(s.solveMs)}${
                              solvedByName !== undefined ? ` by ${solvedByName}` : ''
                            }`
                          : `Did not finish — ${formatFailureReason(s.failureReason)}`}
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <p
                      className="font-mono text-lg font-bold tabular-nums"
                      style={{ color: isSolved ? 'var(--accent)' : 'var(--text-muted)' }}
                    >
                      {finalScore.toFixed(2)} points
                    </p>
                    <div className="mt-1 flex items-center justify-end gap-2">
                      <GuessDots used={s.guessesUsed} solved={isSolved} />
                      <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                        {s.guessesUsed} of 6 guesses
                      </span>
                    </div>
                  </div>
                </div>

                {isSolved && (
                  <div
                    className="flex flex-col gap-1.5 border-t pt-3"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div
                      className="flex h-2.5 w-full overflow-hidden rounded-[3px]"
                      style={{ backgroundColor: 'var(--bg-input)' }}
                    >
                      <div
                        style={{
                          width: `${Math.min(100, guessContrib)}%`,
                          backgroundColor: 'var(--tile-c)',
                        }}
                      />
                      <div
                        style={{
                          width: `${Math.min(100, timeContrib)}%`,
                          backgroundColor: 'var(--tile-p)',
                        }}
                      />
                    </div>
                    <div
                      className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <span>Guess score: {guessContrib.toFixed(2)}</span>
                      <span>Speed score: {timeContrib.toFixed(2)}</span>
                      {s.hintPenalty !== undefined && s.hintPenalty > 0 && (
                        <span style={{ color: '#f59e0b' }}>
                          Hint penalty: −{s.hintPenalty} points
                        </span>
                      )}
                      {isMe && s.rttCreditMs !== undefined && s.rttCreditMs > 0 && (
                        <span style={{ color: 'var(--accent)' }}>
                          Connection speed bonus: −{Math.round(s.rttCreditMs)} milliseconds
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {s.memberStats !== undefined && (
                  <div
                    className="flex flex-wrap gap-x-4 gap-y-1 border-t pt-2.5 text-xs"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                  >
                    {Object.entries(s.memberStats).map(([pid, stats]) => {
                      const guessWord = stats.guessesContributed === 1 ? 'guess' : 'guesses';
                      const skipWord = stats.turnsSkipped === 1 ? 'turn skipped' : 'turns skipped';
                      return (
                        <span key={pid}>
                          {nameById.get(pid) ?? pid.slice(0, 6)}: {stats.guessesContributed}{' '}
                          {guessWord}
                          {stats.turnsSkipped > 0 ? ` (${stats.turnsSkipped} ${skipWord})` : ''}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Overall match standings after this round */}
      {overallStandings.length > 0 && series.roundCount > 1 && (
        <section>
          <h2
            className="mb-2 font-mono text-xs font-semibold tracking-wider uppercase"
            style={{ color: 'var(--text-muted)' }}
          >
            Overall standings after round {round.index + 1} of {series.roundCount}
          </h2>
          <div className="surface-panel space-y-2 p-4 sm:p-5">
            {overallStandings.map((row) => {
              const isMe =
                row.teamId !== undefined
                  ? room.you.teamId === row.teamId
                  : row.id === room.you.playerId;
              return (
                <div
                  key={row.id}
                  className="surface-inset flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  style={{
                    outline: isMe ? '1px solid var(--border-hover)' : undefined,
                  }}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="w-10 font-mono text-sm font-bold"
                      style={{ color: row.rank === 1 ? 'var(--accent)' : 'var(--text-secondary)' }}
                    >
                      {formatOrdinal(row.rank)}
                    </span>
                    {row.avatar.length > 0 && (
                      <span aria-hidden="true" className="text-lg leading-none">
                        {row.avatar}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p
                        className="truncate text-sm font-semibold sm:text-base"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {row.label}
                        {isMe ? ' (You)' : ''}
                      </p>
                      <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                        Solved {row.wordsSolved} of {row.roundsPlayed}{' '}
                        {row.roundsPlayed === 1 ? 'round' : 'rounds'} · Total time{' '}
                        {formatHumanDuration(row.totalTimeMs)} · Average {row.avgGuesses.toFixed(1)}{' '}
                        guesses
                      </p>
                    </div>
                  </div>
                  <p
                    className="font-mono text-base font-bold tabular-nums"
                    style={{ color: 'var(--accent)' }}
                  >
                    {row.totalPoints.toFixed(2)} points
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Color traces for this round */}
      <section>
        <h2
          className="mb-2 font-mono text-xs font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Boards from this round
        </h2>
        <div
          className={`grid gap-3 ${isTeamMode ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4'}`}
        >
          {settled.standings.map((s) => {
            const rows = settled.boards[s.playerId] ?? [];
            const showLetters = isTeamMode
              ? s.teamId !== undefined && room.you.teamId === s.teamId
              : s.playerId === room.you.playerId;
            return (
              <div key={s.playerId} className="surface-panel p-4 text-center">
                <p
                  className="mb-2 truncate text-sm font-semibold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {s.teamId === undefined && (
                    <span aria-hidden="true" className="mr-1.5">
                      {avatarById.get(s.playerId) ?? '🐺'}
                    </span>
                  )}
                  {resolveSubjectLabel(room, s.playerId, s.teamId)}
                </p>
                <div className="mx-auto flex w-fit flex-col gap-1">
                  {rows.map((row, rIdx) => (
                    <div key={rIdx} className="flex items-center gap-1.5">
                      {isTeamMode && (
                        <span
                          className="w-14 truncate text-right text-[11px]"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {row.submitterId !== undefined
                            ? (nameById.get(row.submitterId) ?? row.submitterId.slice(0, 6))
                            : ''}
                        </span>
                      )}
                      <div className="flex gap-1">
                        {row.pattern.map((tile, cIdx) => {
                          const ts = tileCssVars(tile);
                          const ch = showLetters ? (row.word[cIdx] ?? '') : '';
                          return (
                            <span
                              key={cIdx}
                              style={{ backgroundColor: ts.bg, color: ts.fg }}
                              className="flex h-7 w-7 items-center justify-center rounded-[3px] font-mono text-xs font-bold"
                            >
                              {ch}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
