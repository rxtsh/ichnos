import { useState } from 'react';
import type { ProjectedRoomState } from '@ichnos/protocol';
import { useGameStore } from '../store/game-store.js';

export function LobbyView({ room }: { readonly room: ProjectedRoomState }) {
  const updateSettings = useGameStore((s) => s.updateSettings);
  const startSeries = useGameStore((s) => s.startSeries);
  const [copied, setCopied] = useState(false);

  const isHost = room.hostId === room.you.playerId;
  const connectedPlayers = room.players.filter(
    (p) => p.role === 'player' && p.presence === 'connected',
  );
  const inviteUrl = `${window.location.origin}/r/${room.code}`;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => {
        setCopied(false);
      }, 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 text-center">
        <p className="text-xs tracking-wider text-zinc-400 uppercase">Room Code</p>
        <p className="font-mono-wordmark mt-1 text-4xl font-bold tracking-[0.2em] text-teal-400">
          {room.code}
        </p>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => {
              void copyLink();
            }}
            className="rounded-md border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-teal-500 focus-visible:outline-2 focus-visible:outline-teal-400"
          >
            {copied ? 'Copied link ✓' : 'Copy invite link'}
          </button>
          <span className="font-mono text-[11px] text-zinc-500">{inviteUrl}</span>
        </div>
      </div>

      <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
        <h2 className="mb-2 text-xs font-semibold tracking-wider text-zinc-400 uppercase">
          Players ({room.players.length}/8)
        </h2>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {room.players.map((p) => (
            <li
              key={p.playerId}
              className="flex items-center justify-between rounded-md border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-xs"
            >
              <span className="truncate font-medium text-zinc-100">{p.name}</span>
              <span className="ml-1 font-mono text-[10px] text-teal-400">
                {p.playerId === room.hostId ? 'HOST' : p.role === 'spectator' ? 'SPEC' : ''}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
        <h2 className="mb-3 text-xs font-semibold tracking-wider text-zinc-400 uppercase">
          Settings {isHost ? '(Host)' : '(Host only)'}
        </h2>
        <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
          <label className="flex flex-col gap-1">
            <span className="text-zinc-400">Rounds</span>
            <select
              disabled={!isHost}
              value={room.settings.rounds}
              onChange={(e) => {
                updateSettings({ rounds: Number(e.target.value) as 1 | 3 | 5 });
              }}
              className="rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-zinc-100 disabled:opacity-60"
            >
              <option value={1}>1</option>
              <option value={3}>3</option>
              <option value={5}>5</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-zinc-400">Reveal Delay</span>
            <select
              disabled={!isHost}
              value={room.settings.revealDelayMs}
              onChange={(e) => {
                updateSettings({
                  revealDelayMs: Number(e.target.value) as 0 | 2000 | 4000 | 8000,
                });
              }}
              className="rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-zinc-100 disabled:opacity-60"
            >
              <option value={0}>0s</option>
              <option value={2000}>2s</option>
              <option value={4000}>4s</option>
              <option value={8000}>8s</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-zinc-400">Sudden Death</span>
            <select
              disabled={!isHost}
              value={room.settings.suddenDeathS}
              onChange={(e) => {
                const v = e.target.value;
                updateSettings({
                  suddenDeathS: v === 'off' ? 'off' : (Number(v) as 30 | 45 | 60),
                });
              }}
              className="rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-zinc-100 disabled:opacity-60"
            >
              <option value={30}>30s</option>
              <option value={45}>45s</option>
              <option value={60}>60s</option>
              <option value="off">Off</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-zinc-400">Hard Mode</span>
            <button
              type="button"
              disabled={!isHost}
              aria-pressed={room.settings.hardMode}
              onClick={() => {
                updateSettings({ hardMode: !room.settings.hardMode });
              }}
              className={`rounded-md border px-2 py-1.5 font-medium disabled:opacity-60 ${
                room.settings.hardMode
                  ? 'border-teal-500 bg-teal-950/60 text-teal-200'
                  : 'border-zinc-700 bg-zinc-950 text-zinc-300'
              }`}
            >
              {room.settings.hardMode ? 'On' : 'Off'}
            </button>
          </label>
        </div>

        <div className="mt-4">
          <button
            type="button"
            disabled={!isHost || connectedPlayers.length < 2}
            onClick={startSeries}
            className="w-full rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-500 focus-visible:outline-2 focus-visible:outline-teal-400 disabled:opacity-40"
          >
            {isHost
              ? connectedPlayers.length < 2
                ? 'Waiting for at least 2 players...'
                : 'Start Series'
              : 'Waiting for host to start...'}
          </button>
        </div>
      </div>
    </div>
  );
}
