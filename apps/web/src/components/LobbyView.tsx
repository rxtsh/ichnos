import { useState } from 'react';
import type { ProjectedRoomState } from '@ichnos/protocol';
import { useGameStore } from '../store/game-store.js';

export function LobbyView({ room }: { readonly room: ProjectedRoomState }) {
  const updateSettings = useGameStore((s) => s.updateSettings);
  const startSeries = useGameStore((s) => s.startSeries);
  const voteKick = useGameStore((s) => s.voteKick);
  const [copied, setCopied] = useState(false);

  const isHost = room.hostId === room.you.playerId;
  const connectedPlayers = room.players.filter(
    (p) => p.role === 'player' && p.presence === 'connected',
  );
  const hasReconnecting = room.players.some(
    (p) => p.role === 'player' && p.presence === 'reconnecting',
  );
  const canStart = isHost && connectedPlayers.length >= 2 && !hasReconnecting;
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
      <div className="surface-card rounded-2xl p-5 text-center">
        <p
          className="font-mono text-xs tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Room Code
        </p>
        <p
          className="font-mono-wordmark mt-1 text-4xl font-bold tracking-[0.22em]"
          style={{ color: 'var(--accent)' }}
        >
          {room.code}
        </p>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => {
              void copyLink();
            }}
            className="rounded-lg border px-3 py-1.5 text-xs font-medium transition hover:opacity-90 focus-visible:outline-2"
            style={{
              borderColor: 'var(--border-strong)',
              backgroundColor: 'var(--bg-input)',
              color: 'var(--text-primary)',
            }}
          >
            {copied ? 'Copied link ✓' : 'Copy invite link'}
          </button>
          <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {inviteUrl}
          </span>
        </div>
      </div>

      <div className="surface-card rounded-2xl p-4">
        <h2
          className="mb-2.5 font-mono text-xs font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Players ({room.players.length}/8)
        </h2>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {room.players.map((p) => {
            const isSelf = p.playerId === room.you.playerId;
            const eligibleCount = room.players.filter(
              (pl) => pl.playerId !== p.playerId && pl.presence === 'connected',
            ).length;
            const votes = room.kickVotes?.[p.playerId] ?? [];
            const hasVoted = votes.includes(room.you.playerId);
            return (
              <li
                key={p.playerId}
                data-player-id={p.playerId}
                className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-input)',
                }}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-sm"
                    style={{
                      borderColor:
                        p.presence === 'connected' ? 'var(--accent-border)' : 'var(--accent-2)',
                      backgroundColor: 'var(--bg-surface)',
                    }}
                    title={p.presence}
                    aria-hidden="true"
                  >
                    {p.avatar ?? '🐺'}
                  </span>
                  <span className="truncate font-medium" style={{ color: 'var(--text-primary)' }}>
                    {p.name}
                  </span>
                  <span
                    className="font-mono text-[10px] font-bold"
                    style={{ color: 'var(--accent)' }}
                  >
                    {p.playerId === room.hostId ? 'HOST' : p.role === 'spectator' ? 'SPEC' : ''}
                  </span>
                </div>

                {!isSelf && eligibleCount >= 1 && p.presence !== 'abandoned' && (
                  <button
                    type="button"
                    onClick={() => {
                      voteKick(p.playerId);
                    }}
                    className="shrink-0 rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold transition hover:opacity-90"
                    style={{
                      borderColor: hasVoted ? '#ef4444' : 'var(--border-strong)',
                      backgroundColor: hasVoted ? 'rgba(239, 68, 68, 0.16)' : 'transparent',
                      color: hasVoted ? '#f87171' : 'var(--text-muted)',
                    }}
                    title="Vote to kick this player (unanimous)"
                  >
                    {hasVoted
                      ? `Voted ${votes.length}/${eligibleCount}`
                      : votes.length > 0
                        ? `Kick ${votes.length}/${eligibleCount}`
                        : 'Kick'}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="surface-card rounded-2xl p-4">
        <h2
          className="mb-3 font-mono text-xs font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Settings {isHost ? '(Host)' : '(Host only)'}
        </h2>
        <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
          <label className="flex flex-col gap-1">
            <span style={{ color: 'var(--text-secondary)' }}>Rounds</span>
            <select
              disabled={!isHost}
              value={room.settings.rounds}
              onChange={(e) => {
                updateSettings({ rounds: Number(e.target.value) as 1 | 3 | 5 });
              }}
              className="rounded-lg border px-2 py-1.5 disabled:opacity-60"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--bg-input)',
                color: 'var(--text-primary)',
              }}
            >
              <option value={1}>1</option>
              <option value={3}>3</option>
              <option value={5}>5</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span style={{ color: 'var(--text-secondary)' }}>Reveal Delay</span>
            <select
              disabled={!isHost}
              value={room.settings.revealDelayMs}
              onChange={(e) => {
                updateSettings({
                  revealDelayMs: Number(e.target.value) as 0 | 2000 | 4000 | 8000,
                });
              }}
              className="rounded-lg border px-2 py-1.5 disabled:opacity-60"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--bg-input)',
                color: 'var(--text-primary)',
              }}
            >
              <option value={0}>0s</option>
              <option value={2000}>2s</option>
              <option value={4000}>4s</option>
              <option value={8000}>8s</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span style={{ color: 'var(--text-secondary)' }}>Sudden Death</span>
            <select
              disabled={!isHost}
              value={room.settings.suddenDeathS}
              onChange={(e) => {
                const v = e.target.value;
                updateSettings({
                  suddenDeathS: v === 'off' ? 'off' : (Number(v) as 30 | 45 | 60 | 120),
                });
              }}
              className="rounded-lg border px-2 py-1.5 disabled:opacity-60"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--bg-input)',
                color: 'var(--text-primary)',
              }}
            >
              <option value={120}>2m (120s)</option>
              <option value={60}>60s</option>
              <option value={45}>45s</option>
              <option value={30}>30s</option>
              <option value="off">Off</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span style={{ color: 'var(--text-secondary)' }}>Hard Mode</span>
            <button
              type="button"
              disabled={!isHost}
              aria-pressed={room.settings.hardMode}
              onClick={() => {
                updateSettings({ hardMode: !room.settings.hardMode });
              }}
              className="rounded-lg border px-2 py-1.5 font-semibold transition disabled:opacity-60"
              style={{
                borderColor: room.settings.hardMode
                  ? 'var(--accent-border)'
                  : 'var(--border-strong)',
                backgroundColor: room.settings.hardMode ? 'var(--accent-soft)' : 'var(--bg-input)',
                color: room.settings.hardMode ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              {room.settings.hardMode ? 'On' : 'Off'}
            </button>
          </label>
        </div>

        <div className="mt-4">
          <button
            type="button"
            disabled={!canStart}
            onClick={startSeries}
            className="accent-btn w-full rounded-xl px-4 py-2.5 text-sm font-semibold focus-visible:outline-2 disabled:opacity-40"
          >
            {isHost
              ? connectedPlayers.length < 2
                ? 'Waiting for at least 2 players...'
                : hasReconnecting
                  ? 'Waiting for all players in lobby...'
                  : 'Start Game'
              : 'Waiting for host to start...'}
          </button>
        </div>
      </div>
    </div>
  );
}
