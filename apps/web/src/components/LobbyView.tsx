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
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 py-2">
      {/* Room code card */}
      <div className="ui-card rounded-2xl p-6 text-center">
        <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
          Room Code
        </p>
        <p
          className="font-mono-num mt-1 text-4xl font-bold tracking-[0.2em] sm:text-5xl"
          style={{ color: 'var(--accent)' }}
        >
          {room.code}
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
          <Button
            variant="secondary"
            size="sm"
            className="rounded-lg"
            onClick={() => {
              void copyLink();
            }}
          >
            {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
            <span>{copied ? 'Copied invite link' : 'Copy invite link'}</span>
          </Button>
          <span className="font-mono-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {inviteUrl}
          </span>
        </div>

        {remainingCloseMs !== null && (
          <div className="mt-4 flex justify-center">
            <span
              className="font-mono-num inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium"
              style={{
                borderColor: closingCritical
                  ? 'var(--danger-border)'
                  : closingSoon
                    ? 'var(--accent-2-border)'
                    : 'var(--border-subtle)',
                backgroundColor: closingCritical
                  ? 'var(--danger-soft)'
                  : closingSoon
                    ? 'var(--accent-2-soft)'
                    : 'var(--bg-inset)',
                color: closingCritical
                  ? 'var(--danger)'
                  : closingSoon
                    ? 'var(--accent-2)'
                    : 'var(--text-secondary)',
              }}
              aria-live="off"
            >
              <IconClock size={12} />
              Closes in {formatElapsedMs(remainingCloseMs)} if inactive
            </span>
          </div>
        )}
      </div>

      {/* Players card */}
      <div className="ui-card rounded-2xl p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
            Players
          </h2>
          <span className="font-mono-num text-xs" style={{ color: 'var(--text-muted)' }}>
            {room.players.length}/8
          </span>
        </div>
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
                className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-inset)',
                }}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-base"
                    style={{
                      borderColor:
                        p.presence === 'connected'
                          ? 'var(--accent-border)'
                          : 'var(--accent-2-border)',
                      backgroundColor: 'var(--bg-panel)',
                    }}
                    title={p.presence}
                    aria-hidden="true"
                  >
                    {p.avatar ?? '🐺'}
                  </span>
                  <div className="min-w-0">
                    <p
                      className="truncate text-sm font-semibold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {p.name}
                    </p>
                    <div className="flex items-center gap-1.5">
                      {p.playerId === room.hostId && (
                        <span
                          className="font-mono-num text-[10px] font-bold"
                          style={{ color: 'var(--accent)' }}
                        >
                          HOST
                        </span>
                      )}
                      {p.role === 'spectator' && (
                        <span
                          className="font-mono-num text-[10px] font-semibold"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          SPECTATOR
                        </span>
                      )}
                      {p.presence !== 'connected' && (
                        <span className="text-[10px]" style={{ color: 'var(--accent-2)' }}>
                          {p.presence}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {!isSelf && eligibleCount >= 1 && p.presence !== 'abandoned' && (
                  <button
                    type="button"
                    onClick={() => {
                      voteKick(p.playerId);
                    }}
                    className="ui-focus font-mono-num shrink-0 rounded-md border px-2 py-1 text-[10px] font-semibold transition hover:opacity-90"
                    style={{
                      borderColor: hasVoted ? 'var(--danger-border)' : 'var(--border-strong)',
                      backgroundColor: hasVoted ? 'var(--danger-soft)' : 'var(--bg-panel)',
                      color: hasVoted ? 'var(--danger)' : 'var(--text-muted)',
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

      {/* Settings card */}
      <div className="ui-card relative z-20 rounded-2xl p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
            Settings
          </h2>
          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
            {isHost ? 'Host controls' : 'Host only'}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
          <div className="flex flex-col gap-1.5">
            <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>
              Rounds
            </span>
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

          <div className="flex flex-col gap-1.5">
            <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>
              Sudden Death
            </span>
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

          <div className="flex flex-col gap-1.5">
            <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>
              Hard Mode
            </span>
            <button
              type="button"
              disabled={!isHost}
              aria-pressed={room.settings.hardMode}
              onClick={() => {
                updateSettings({ hardMode: !room.settings.hardMode });
              }}
              className="ui-focus h-9 rounded-md border text-xs font-semibold transition disabled:opacity-50"
              style={{
                borderColor: room.settings.hardMode ? 'var(--accent)' : 'var(--border-strong)',
                backgroundColor: room.settings.hardMode ? 'var(--accent-soft)' : 'var(--bg-inset)',
                color: room.settings.hardMode ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              {room.settings.hardMode ? 'On' : 'Off'}
            </button>
          </div>
        </div>

        <div className="mt-5">
          <Button
            variant="primary"
            size="lg"
            disabled={!canStart}
            onClick={startSeries}
            className="w-full rounded-xl"
          >
            {isHost
              ? connectedPlayers.length < 1
                ? 'Waiting for at least 1 player...'
                : hasReconnecting
                  ? 'Waiting for all players in lobby...'
                  : 'Start Game'
              : 'Waiting for host to start...'}
          </Button>
        </div>
      </div>

      <MatchHistoryCard code={room.code} refreshKey={room.phase} />
    </div>
  );
}
