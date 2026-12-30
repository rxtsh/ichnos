import { useState } from 'react';
import type { ProjectedRoomState } from '@ichnos/protocol';
import type { PaletteId } from '../lib/colors.js';
import { navigate } from '../lib/router.js';
import { buildShareText, downloadShareCardPng } from '../lib/share.js';
import { useGameStore } from '../store/game-store.js';

interface SeriesCompleteViewProps {
  readonly room: ProjectedRoomState;
  readonly paletteId: PaletteId;
}

export function SeriesCompleteView({ room, paletteId }: SeriesCompleteViewProps) {
  const restartSeries = useGameStore((s) => s.restartSeries);
  const [copied, setCopied] = useState(false);
  const isHost = room.hostId === room.you.playerId;
  const series = room.series;
  const standings = series?.finalStandings ?? [];
  const nameById = new Map(room.players.map((p) => [p.playerId, p.name]));
  const avatarById = new Map(room.players.map((p) => [p.playerId, p.avatar ?? '🐺']));

  const copyShare = async () => {
    try {
      await navigator.clipboard.writeText(buildShareText(room, paletteId));
      setCopied(true);
      setTimeout(() => {
        setCopied(false);
      }, 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="surface-card mx-auto flex w-full max-w-2xl flex-col gap-4 rounded-2xl p-6">
      <div className="text-center">
        <p
          className="font-mono text-xs tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Series Complete
        </p>
        <h1
          className="font-mono-wordmark mt-1 text-3xl font-bold"
          style={{ color: 'var(--text-primary)' }}
        >
          Final Standings
        </h1>
      </div>

      <div className="space-y-2">
        {standings.map((s) => (
          <div
            key={s.playerId}
            className="flex items-center justify-between rounded-xl border px-4 py-3 text-sm"
            style={{
              borderColor: s.rank === 1 ? 'var(--accent-border)' : 'var(--border-subtle)',
              backgroundColor: s.rank === 1 ? 'var(--accent-soft)' : 'var(--bg-input)',
            }}
          >
            <div className="flex items-center gap-3">
              <span
                className="w-7 font-mono text-base font-bold"
                style={{ color: 'var(--accent)' }}
              >
                #{s.rank}
              </span>
              <span aria-hidden="true" className="text-lg leading-none">
                {avatarById.get(s.playerId) ?? '🐺'}
              </span>
              <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                {nameById.get(s.playerId) ?? s.playerId}
              </span>
            </div>
            <div
              className="flex items-center gap-4 font-mono text-xs"
              style={{ color: 'var(--text-secondary)' }}
            >
              <span>{(s.totalSolveMs / 1000).toFixed(2)}s</span>
              <span>{s.totalGuesses} g</span>
              <span
                className="w-16 text-right text-sm font-bold"
                style={{ color: 'var(--accent)' }}
              >
                {s.totalPoints} pts
              </span>
            </div>
          </div>
        ))}
      </div>

      {series !== undefined && (
        <div
          className="flex flex-wrap justify-center gap-2 border-t pt-3"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          {series.rounds.map((r) => (
            <span
              key={r.index}
              className="rounded-lg border px-2.5 py-1 font-mono text-xs"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-input)',
                color: 'var(--text-secondary)',
              }}
            >
              R{r.index + 1}:{' '}
              <strong style={{ color: 'var(--accent)' }}>{r.settled?.word ?? '—'}</strong>
            </span>
          ))}
        </div>
      )}

      <div className="flex flex-wrap justify-center gap-2 pt-2">
        {isHost ? (
          <button
            type="button"
            onClick={restartSeries}
            className="accent-btn rounded-xl px-4 py-2 text-xs font-semibold focus-visible:outline-2"
          >
            Back to Lobby (New Game)
          </button>
        ) : (
          <span
            className="flex items-center rounded-xl border px-3 py-2 text-xs"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-input)',
              color: 'var(--text-muted)',
            }}
          >
            Waiting for host to restart...
          </span>
        )}
        <button
          type="button"
          onClick={() => {
            void copyShare();
          }}
          className="rounded-xl border px-4 py-2 text-xs font-semibold transition hover:opacity-90 focus-visible:outline-2"
          style={{
            borderColor: 'var(--border-strong)',
            backgroundColor: 'var(--bg-input)',
            color: 'var(--text-primary)',
          }}
        >
          {copied ? 'Copied emoji grid ✓' : 'Share text (spoiler-free)'}
        </button>
        <button
          type="button"
          onClick={() => {
            downloadShareCardPng(room, paletteId);
          }}
          className="rounded-xl border px-4 py-2 text-xs font-semibold transition hover:opacity-90 focus-visible:outline-2"
          style={{
            borderColor: 'var(--border-strong)',
            backgroundColor: 'var(--bg-input)',
            color: 'var(--text-primary)',
          }}
        >
          Download PNG card
        </button>
        <button
          type="button"
          onClick={() => {
            navigate(`/r/${room.code}/replay`);
          }}
          className="rounded-xl border px-4 py-2 text-xs font-semibold transition hover:opacity-90 focus-visible:outline-2"
          style={{
            borderColor: 'var(--border-strong)',
            backgroundColor: 'var(--bg-input)',
            color: 'var(--text-primary)',
          }}
        >
          Open Replay
        </button>
      </div>
    </div>
  );
}
