import { TEAM_LABELS, type ProjectedRoomState, type TeamId } from '@ichnos/protocol';
import { tileCssVars } from '../lib/colors.js';
import { useGameStore } from '../store/game-store.js';

interface RoundSettledViewProps {
  readonly room: ProjectedRoomState;
}

export function RoundSettledView({ room }: RoundSettledViewProps) {
  const skipSettled = useGameStore((s) => s.skipSettled);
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

  const subjectLabel = (id: string, teamId?: TeamId) => {
    const resolvedTeamId: TeamId | undefined =
      teamId ?? (id === 'team_a' || id === 'team_b' ? id : undefined);
    if (resolvedTeamId !== undefined) {
      const raw =
        series.teams?.find((t) => t.teamId === resolvedTeamId)?.label ??
        room.teamLabels?.[resolvedTeamId] ??
        TEAM_LABELS[resolvedTeamId];
      if (raw === 'TEAM ■') return TEAM_LABELS.team_a;
      if (raw === 'TEAM □') return TEAM_LABELS.team_b;
      return raw;
    }
    return nameById.get(id) ?? id;
  };

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-3">
      <p
        className="font-mono text-[11px] font-semibold tracking-wider uppercase"
        style={{ color: 'var(--text-muted)' }}
      >
        Round {round.index + 1} of {series.roundCount} Settled
        {round.scoring !== undefined
          ? ` · Par ${Math.round(round.scoring.referenceMs / 1000)}s`
          : ''}
      </p>

      <div className="surface-panel flex flex-col gap-4 p-5">
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b pb-3"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <p
            className="font-mono-wordmark text-3xl font-bold tracking-[0.2em]"
            style={{ color: 'var(--accent)' }}
          >
            {settled.word}
          </p>

          {isHost ? (
            <button
              type="button"
              onClick={skipSettled}
              className="btn-primary h-11 px-4 text-xs focus-visible:outline-2"
            >
              {round.index + 1 < series.roundCount ? 'Next round' : 'View podium'}
            </button>
          ) : (
            <span className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
              Waiting for host...
            </span>
          )}
        </div>

        {/* Flat inset standings rows (zero nested bordered boxes) */}
        <div className="space-y-2">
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
            const isAbandoned = s.failureReason === 'abandoned';
            const solvedByName =
              s.solvedBy !== undefined ? (nameById.get(s.solvedBy) ?? s.solvedBy) : undefined;
            return (
              <div
                key={s.playerId}
                className="surface-inset flex flex-col gap-1.5 px-3 py-2.5 text-xs"
                style={{
                  outline: isMe ? '1px solid var(--border-hover)' : undefined,
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-6 font-mono font-bold"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {s.placement !== undefined ? `#${s.placement}` : '—'}
                    </span>
                    {s.teamId === undefined && (
                      <span aria-hidden="true" className="text-base leading-none">
                        {avatarById.get(s.playerId) ?? '🐺'}
                      </span>
                    )}
                    <span className="font-mono font-bold" style={{ color: 'var(--text-primary)' }}>
                      {subjectLabel(s.playerId, s.teamId)}
                    </span>
                    {solvedByName !== undefined && (
                      <span className="font-mono text-[11px]" style={{ color: 'var(--accent)' }}>
                        solved by {solvedByName}
                      </span>
                    )}
                    {s.hintPenalty !== undefined && s.hintPenalty > 0 && (
                      <span className="font-mono text-[10px]" style={{ color: '#f59e0b' }}>
                        (-{s.hintPenalty} hint)
                      </span>
                    )}
                    {isMe && s.rttCreditMs !== undefined && s.rttCreditMs > 0 && (
                      <span className="font-mono text-[10px]" style={{ color: 'var(--accent)' }}>
                        (-{Math.round(s.rttCreditMs)}ms credit)
                      </span>
                    )}
                  </div>
                  <div
                    className="flex items-center gap-3 font-mono"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <span>
                      {s.solveMs !== undefined
                        ? `${(s.solveMs / 1000).toFixed(2)}s`
                        : `DNF${s.failureReason !== undefined ? ` (${s.failureReason})` : ''}`}
                    </span>
                    <span>{s.guessesUsed}/6</span>
                    <span className="w-16 text-right font-bold" style={{ color: 'var(--accent)' }}>
                      {finalScore.toFixed(2)}
                    </span>
                  </div>
                </div>

                {s.status === 'solved' ? (
                  <div className="flex items-center gap-2">
                    <div
                      className="flex h-2 flex-1 overflow-hidden rounded-[2px]"
                      style={{ backgroundColor: 'var(--bg-surface)' }}
                      aria-label={`Guess contribution ${guessContrib.toFixed(2)}, time contribution ${timeContrib.toFixed(2)}`}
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
                    <span
                      className="shrink-0 font-mono text-[10px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      G {guessContrib.toFixed(2)} · T {timeContrib.toFixed(2)}
                    </span>
                  </div>
                ) : isAbandoned ? (
                  <p className="text-[11px] italic" style={{ color: 'var(--text-muted)' }}>
                    The clock kept running while you were away.
                  </p>
                ) : null}

                {s.memberStats !== undefined && (
                  <div
                    className="mt-1 flex flex-wrap gap-2 border-t pt-1.5 font-mono text-[10px]"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                  >
                    {Object.entries(s.memberStats).map(([pid, stats]) => (
                      <span key={pid}>
                        {nameById.get(pid) ?? pid.slice(0, 6)}: {stats.guessesContributed}g
                        {stats.turnsSkipped > 0 ? ` · ${stats.turnsSkipped} skipped` : ''}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* All boards revealed with flat value-ramp insets */}
        <div
          className={`grid gap-3 ${isTeamMode ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4'}`}
        >
          {settled.standings.map((s) => {
            const rows = settled.boards[s.playerId] ?? [];
            const showLetters = isTeamMode
              ? s.teamId !== undefined && room.you.teamId === s.teamId
              : s.playerId === room.you.playerId;
            return (
              <div key={s.playerId} className="surface-inset p-3 text-center">
                <p
                  className="mb-1.5 truncate font-mono text-xs font-bold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {s.teamId === undefined && (
                    <span aria-hidden="true" className="mr-1">
                      {avatarById.get(s.playerId) ?? '🐺'}
                    </span>
                  )}
                  {subjectLabel(s.playerId, s.teamId)}
                </p>
                <div className="mx-auto flex w-fit flex-col gap-0.5">
                  {rows.map((row, rIdx) => (
                    <div key={rIdx} className="flex items-center gap-1.5">
                      {isTeamMode && (
                        <span
                          className="w-12 truncate text-right font-mono text-[10px]"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {row.submitterId !== undefined
                            ? (nameById.get(row.submitterId) ?? row.submitterId.slice(0, 6))
                            : ''}
                        </span>
                      )}
                      <div className="flex gap-0.5">
                        {row.pattern.map((tile, cIdx) => {
                          const ts = tileCssVars(tile);
                          const ch = showLetters ? (row.word[cIdx] ?? '') : '';
                          return (
                            <span
                              key={cIdx}
                              style={{ backgroundColor: ts.bg, color: ts.fg }}
                              className="flex h-6 w-6 items-center justify-center rounded-[2px] font-mono text-[11px] font-bold"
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
      </div>
    </div>
  );
}
