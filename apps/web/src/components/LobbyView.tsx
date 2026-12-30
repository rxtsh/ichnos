import { useEffect, useState } from 'react';
import type { ProjectedRoomState } from '@ichnos/protocol';
import { formatElapsedMs } from '../lib/format-time.js';
import { useGameStore } from '../store/game-store.js';
import { MatchHistoryCard } from './MatchHistoryCard.js';
import { ThemedSelect } from './ThemedSelect.js';

const ROUND_OPTIONS = [
  { value: 1 as const, label: '1 round' },
  { value: 3 as const, label: '3 rounds' },
  { value: 5 as const, label: '5 rounds' },
];

const REVEAL_DELAY_OPTIONS = [
  { value: 0 as const, label: '0s (instant)' },
  { value: 2000 as const, label: '2s' },
  { value: 4000 as const, label: '4s' },
  { value: 8000 as const, label: '8s' },
];

const SUDDEN_DEATH_OPTIONS = [
  { value: 120 as const, label: '2m (120s)' },
  { value: 60 as const, label: '60s' },
  { value: 45 as const, label: '45s' },
  { value: 30 as const, label: '30s' },
  { value: 'off' as const, label: 'Off' },
];

export function LobbyView({ room }: { readonly room: ProjectedRoomState }) {
  const updateSettings = useGameStore((s) => s.updateSettings);
  const startSeries = useGameStore((s) => s.startSeries);
  const voteKick = useGameStore((s) => s.voteKick);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(Date.now());
    }, 1_000);
    return () => {
      clearInterval(id);
    };
  }, []);

  const isHost = room.hostId === room.you.playerId;
  const remainingCloseMs =
    room.inactivityExpiresAt !== undefined ? Math.max(0, room.inactivityExpiresAt - now) : null;
  const closingSoon = remainingCloseMs !== null && remainingCloseMs < 60_000;
  const closingCritical = remainingCloseMs !== null && remainingCloseMs < 15_000;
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
        {remainingCloseMs !== null && (
          <div className="mt-3 flex justify-center">
            <span
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-semibold"
              style={{
                borderColor: closingCritical
                  ? 'rgba(239, 68, 68, 0.6)'
                  : closingSoon
                    ? 'rgba(245, 158, 11, 0.55)'
                    : 'var(--border-subtle)',
                backgroundColor: closingCritical
                  ? 'rgba(239, 68, 68, 0.14)'
                  : closingSoon
                    ? 'rgba(245, 158, 11, 0.12)'
                    : 'var(--bg-input)',
                color: closingCritical
                  ? '#f87171'
                  : closingSoon
                    ? '#fbbf24'
                    : 'var(--text-secondary)',
              }}
              aria-live="off"
            >
              <span aria-hidden="true">⏱</span>
              Room closes in {formatElapsedMs(remainingCloseMs)} if inactive
            </span>
          </div>
        )}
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

      <div className="surface-card relative z-20 rounded-2xl p-4">
        <h2
          className="mb-3 font-mono text-xs font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Settings {isHost ? '(Host)' : '(Host only)'}
        </h2>
        <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
          <div className="flex flex-col gap-1">
            <span style={{ color: 'var(--text-secondary)' }}>Rounds</span>
            <ThemedSelect
              ariaLabel="Rounds"
              disabled={!isHost}
              value={room.settings.rounds}
              options={ROUND_OPTIONS}
              onChange={(rounds) => {
                updateSettings({ rounds });
              }}
            />
          </div>

          <div className="flex flex-col gap-1">
            <span style={{ color: 'var(--text-secondary)' }}>Reveal Delay</span>
            <ThemedSelect
              ariaLabel="Reveal Delay"
              disabled={!isHost}
              value={room.settings.revealDelayMs}
              options={REVEAL_DELAY_OPTIONS}
              onChange={(revealDelayMs) => {
                updateSettings({ revealDelayMs });
              }}
            />
          </div>

          <div className="flex flex-col gap-1">
            <span style={{ color: 'var(--text-secondary)' }}>Sudden Death</span>
            <ThemedSelect
              ariaLabel="Sudden Death"
              disabled={!isHost}
              value={room.settings.suddenDeathS}
              options={SUDDEN_DEATH_OPTIONS}
              onChange={(suddenDeathS) => {
                updateSettings({ suddenDeathS });
              }}
            />
          </div>

          <div className="flex flex-col gap-1">
            <span style={{ color: 'var(--text-secondary)' }}>Hard Mode</span>
            <button
              type="button"
              disabled={!isHost}
              aria-pressed={room.settings.hardMode}
              onClick={() => {
                updateSettings({ hardMode: !room.settings.hardMode });
              }}
              className="rounded-lg border px-2 py-2 font-semibold transition disabled:opacity-55"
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
          </div>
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

      {/* Past match history stored for this room */}
      <MatchHistoryCard code={room.code} refreshKey={room.phase} />
    </div>
  );
}
