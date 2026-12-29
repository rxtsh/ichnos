import { useState } from 'react';
import type { ProjectedRoomState } from '@ichnos/protocol';
import { navigate } from '../lib/router.js';
import { buildShareText, downloadShareCardPng } from '../lib/share.js';

interface SeriesCompleteViewProps {
  readonly room: ProjectedRoomState;
  readonly colorblind: boolean;
}

export function SeriesCompleteView({ room, colorblind }: SeriesCompleteViewProps) {
  const [copied, setCopied] = useState(false);
  const series = room.series;
  const standings = series?.finalStandings ?? [];
  const nameById = new Map(room.players.map((p) => [p.playerId, p.name]));

  const copyShare = async () => {
    try {
      await navigator.clipboard.writeText(buildShareText(room, colorblind));
      setCopied(true);
      setTimeout(() => {
        setCopied(false);
      }, 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 rounded-xl border border-zinc-800 bg-zinc-900/80 p-5">
      <div className="text-center">
        <p className="text-xs tracking-wider text-zinc-400 uppercase">Series Complete</p>
        <h1 className="font-mono-wordmark mt-1 text-3xl font-bold text-zinc-100">
          Final Standings
        </h1>
      </div>

      <div className="space-y-2">
        {standings.map((s) => (
          <div
            key={s.playerId}
            className={`flex items-center justify-between rounded-lg border px-4 py-3 text-sm ${
              s.rank === 1 ? 'border-teal-500/70 bg-teal-950/30' : 'border-zinc-800 bg-zinc-950'
            }`}
          >
            <div className="flex items-center gap-3">
              <span className="w-7 font-mono text-base font-bold text-teal-400">#{s.rank}</span>
              <span className="font-semibold text-zinc-100">
                {nameById.get(s.playerId) ?? s.playerId}
              </span>
            </div>
            <div className="flex items-center gap-4 font-mono text-xs text-zinc-300">
              <span>{(s.totalSolveMs / 1000).toFixed(2)}s</span>
              <span>{s.totalGuesses} g</span>
              <span className="w-16 text-right text-sm font-bold text-teal-400">
                {s.totalPoints} pts
              </span>
            </div>
          </div>
        ))}
      </div>

      {series !== undefined && (
        <div className="flex flex-wrap justify-center gap-2 border-t border-zinc-800 pt-3">
          {series.rounds.map((r) => (
            <span
              key={r.index}
              className="rounded-md border border-zinc-800 bg-zinc-950 px-2.5 py-1 font-mono text-xs text-zinc-200"
            >
              R{r.index + 1}: <strong className="text-teal-400">{r.settled?.word ?? '—'}</strong>
            </span>
          ))}
        </div>
      )}

      <div className="flex flex-wrap justify-center gap-2 pt-2">
        <button
          type="button"
          onClick={() => {
            void copyShare();
          }}
          className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-500 focus-visible:outline-2 focus-visible:outline-teal-400"
        >
          {copied ? 'Copied emoji grid ✓' : 'Share text (spoiler-free)'}
        </button>
        <button
          type="button"
          onClick={() => {
            downloadShareCardPng(room, colorblind);
          }}
          className="rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-2 text-xs font-semibold text-zinc-100 hover:border-zinc-500 focus-visible:outline-2 focus-visible:outline-teal-400"
        >
          Download PNG card
        </button>
        <button
          type="button"
          onClick={() => {
            navigate(`/r/${room.code}/replay`);
          }}
          className="rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-2 text-xs font-semibold text-zinc-100 hover:border-zinc-500 focus-visible:outline-2 focus-visible:outline-teal-400"
        >
          Open Replay
        </button>
      </div>
    </div>
  );
}
