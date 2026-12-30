import { useEffect, useState } from 'react';
import type { ProjectedRoomState } from '@ichnos/protocol';
import { formatElapsedMs } from '../lib/format-time.js';
import { useGameStore } from '../store/game-store.js';
import { MatchHistoryCard } from './MatchHistoryCard.js';
import { ThemedSelect } from './ThemedSelect.js';
import { Button } from './ui/Button.js';
import { IconCheck, IconClock, IconCopy } from './ui/Icons.js';

const ROUND_OPTIONS = [
  { value: 1 as const, label: '1 round' },
  { value: 3 as const, label: '3 rounds' },
  { value: 5 as const, label: '5 rounds' },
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
  const canStart = isHost && connectedPlayers.length >= 1 && !hasReconnecting;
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
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 py-4">
      {/* Room code masthead */}
      <div
        className="flex flex-wrap items-end justify-between gap-4 border-b pb-5"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div>
          <p className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            Room code
          </p>
          <p
            className="font-mono-num mt-1 text-4xl font-bold tracking-[0.16em] sm:text-5xl"
            style={{ color: 'var(--text-primary)' }}
          >
            {room.code}
          </p>
        </div>

        <div className="flex flex-col items-start gap-2 sm:items-end">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              void copyLink();
            }}
          >
            {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
            <span>{copied ? 'Link copied' : 'Copy invite link'}</span>
          </Button>
          {remainingCloseMs !== null && (
            <span
              className="font-mono-num inline-flex items-center gap-1.5 text-[11px]"
              style={{
                color: closingCritical
                  ? 'var(--danger)'
                  : closingSoon
                    ? 'var(--accent-2)'
                    : 'var(--text-muted)',
              }}
              aria-live="off"
            >
              <IconClock size={12} />
              Closes in {formatElapsedMs(remainingCloseMs)} if idle
            </span>
          )}
        </div>
      </div>

      {/* Two-column editorial lobby body */}
      <div className="grid gap-8 md:grid-cols-[1.15fr_0.85fr]">
        {/* Players roster */}
        <section>
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="font-display text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              Players
            </h2>
            <span className="font-mono-num text-xs" style={{ color: 'var(--text-muted)' }}>
              {room.players.length}/8
            </span>
          </div>
          <ul
            className="divide-y border-t border-b"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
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
                  className="flex items-center justify-between gap-2 py-2.5 text-sm"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="shrink-0 text-lg leading-none" aria-hidden="true">
                      {p.avatar ?? '🐺'}
                    </span>
                    <span
                      className="truncate font-medium"
                      style={{
                        color:
                          p.presence === 'connected' ? 'var(--text-primary)' : 'var(--text-muted)',
                      }}
                    >
                      {p.name}
                    </span>
                    {p.playerId === room.hostId && (
                      <span
                        className="font-mono-num rounded px-1.5 py-0.5 text-[10px] font-semibold"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          color: 'var(--accent)',
                        }}
                      >
                        Host
                      </span>
                    )}
                    {p.role === 'spectator' && (
                      <span
                        className="font-mono-num rounded px-1.5 py-0.5 text-[10px] font-semibold"
                        style={{
                          backgroundColor: 'var(--bg-inset)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        Spectator
                      </span>
                    )}
                    {p.presence !== 'connected' && (
                      <span className="text-[11px]" style={{ color: 'var(--accent-2)' }}>
                        {p.presence}
                      </span>
                    )}
                  </div>

                  {!isSelf && eligibleCount >= 1 && p.presence !== 'abandoned' && (
                    <button
                      type="button"
                      onClick={() => {
                        voteKick(p.playerId);
                      }}
                      className="ui-focus shrink-0 text-[11px] font-semibold underline-offset-2 hover:underline"
                      style={{ color: hasVoted ? 'var(--danger)' : 'var(--text-muted)' }}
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
        </section>

        {/* Match settings + start */}
        <section className="relative z-20 flex flex-col gap-4">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              Settings
            </h2>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {isHost ? 'Host controls' : 'Host only'}
            </span>
          </div>

          <div
            className="divide-y border-t border-b text-xs"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between gap-4 py-2.5">
              <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>
                Rounds
              </span>
              <div className="w-32">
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
            </div>

            <div className="flex items-center justify-between gap-4 py-2.5">
              <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>
                Sudden death
              </span>
              <div className="w-32">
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
            </div>

            <div className="flex items-center justify-between gap-4 py-2.5">
              <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>
                Hard mode
              </span>
              <button
                type="button"
                disabled={!isHost}
                aria-pressed={room.settings.hardMode}
                onClick={() => {
                  updateSettings({ hardMode: !room.settings.hardMode });
                }}
                className="ui-focus h-9 w-32 rounded-md border text-xs font-semibold transition disabled:opacity-50"
                style={{
                  borderColor: room.settings.hardMode ? 'var(--accent)' : 'var(--border-strong)',
                  backgroundColor: room.settings.hardMode
                    ? 'var(--accent-soft)'
                    : 'var(--bg-panel)',
                  color: room.settings.hardMode ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                {room.settings.hardMode ? 'On' : 'Off'}
              </button>
            </div>
          </div>

          <Button
            variant="primary"
            size="lg"
            disabled={!canStart}
            onClick={startSeries}
            className="w-full"
          >
            {isHost
              ? connectedPlayers.length < 1
                ? 'Waiting for players...'
                : hasReconnecting
                  ? 'Waiting for reconnect...'
                  : 'Start Game'
              : 'Waiting for host...'}
          </Button>
        </section>
      </div>

      <MatchHistoryCard code={room.code} refreshKey={room.phase} />
    </div>
  );
}
