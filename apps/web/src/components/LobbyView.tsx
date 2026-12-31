import { useEffect, useState } from 'react';
import { TEAM_LABELS, type ProjectedRoomState, type TeamId } from '@ichnos/protocol';
import { formatElapsedMs } from '../lib/format-time.js';
import { useGameStore } from '../store/game-store.js';
import { MatchHistoryCard } from './MatchHistoryCard.js';
import { ThemedSelect } from './ThemedSelect.js';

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

const TURN_OPTIONS = [20, 30, 45] as const;

export function LobbyView({ room }: { readonly room: ProjectedRoomState }) {
  const updateSettings = useGameStore((s) => s.updateSettings);
  const swapTeams = useGameStore((s) => s.swapTeams);
  const startSeries = useGameStore((s) => s.startSeries);
  const voteKick = useGameStore((s) => s.voteKick);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [swapPick, setSwapPick] = useState<{ playerId: string; teamId: TeamId } | null>(null);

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
  const activePlayerCount = room.players.filter(
    (p) => p.role === 'player' && p.presence !== 'abandoned',
  ).length;
  const hasReconnecting = room.players.some(
    (p) => p.role === 'player' && p.presence === 'reconnecting',
  );
  const isTeamCountValid =
    activePlayerCount === 2 || activePlayerCount === 4 || activePlayerCount === 6;
  const isTeamMode = room.settings.mode === 'team';
  const canStart =
    isHost && connectedPlayers.length >= 1 && !hasReconnecting && (!isTeamMode || isTeamCountValid);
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

  const handleSwapClick = (playerId: string, teamId: TeamId) => {
    if (!isHost || !isTeamMode || !isTeamCountValid) return;
    if (swapPick === null) {
      setSwapPick({ playerId, teamId });
      return;
    }
    if (swapPick.playerId === playerId) {
      setSwapPick(null);
      return;
    }
    if (swapPick.teamId === teamId) {
      setSwapPick({ playerId, teamId });
      return;
    }
    swapTeams(swapPick.playerId, playerId);
    setSwapPick(null);
  };

  const renderPlayerRow = (p: ProjectedRoomState['players'][number]) => {
    const isSelf = p.playerId === room.you.playerId;
    const eligibleCount = room.players.filter(
      (pl) => pl.playerId !== p.playerId && pl.presence === 'connected',
    ).length;
    const votes = room.kickVotes?.[p.playerId] ?? [];
    const hasVoted = votes.includes(room.you.playerId);
    const assignedTeam = p.teamId ?? room.lobbyTeams?.[p.playerId];
    const isSwapSelected = swapPick?.playerId === p.playerId;

    return (
      <li
        key={p.playerId}
        data-player-id={p.playerId}
        className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
        style={{
          borderColor: isSwapSelected ? 'var(--accent)' : 'var(--border-subtle)',
          backgroundColor: isSwapSelected ? 'var(--accent-soft)' : 'var(--bg-input)',
        }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-sm"
            style={{
              borderColor: p.presence === 'connected' ? 'var(--accent-border)' : 'var(--accent-2)',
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
          <span className="font-mono text-[10px] font-bold" style={{ color: 'var(--accent)' }}>
            {p.playerId === room.hostId ? 'HOST' : p.role === 'spectator' ? 'SPEC' : ''}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {isHost && isTeamMode && isTeamCountValid && assignedTeam !== undefined && (
            <button
              type="button"
              onClick={() => {
                handleSwapClick(p.playerId, assignedTeam);
              }}
              className="rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold transition hover:opacity-90"
              style={{
                borderColor: isSwapSelected ? 'var(--accent)' : 'var(--border-strong)',
                color: isSwapSelected ? 'var(--accent)' : 'var(--text-muted)',
              }}
            >
              {isSwapSelected ? 'Picked' : 'Swap'}
            </button>
          )}
          {!isSelf && eligibleCount >= 1 && p.presence !== 'abandoned' && (
            <button
              type="button"
              onClick={() => {
                voteKick(p.playerId);
              }}
              className="rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold transition hover:opacity-90"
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
        </div>
      </li>
    );
  };

  const teamAPlayers = room.players.filter(
    (p) => (p.teamId ?? room.lobbyTeams?.[p.playerId]) === 'team_a' && p.role === 'player',
  );
  const teamBPlayers = room.players.filter(
    (p) => (p.teamId ?? room.lobbyTeams?.[p.playerId]) === 'team_b' && p.role === 'player',
  );
  const spectators = room.players.filter((p) => p.role === 'spectator');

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
          <span
            className="text-center font-mono text-[11px] break-all"
            style={{ color: 'var(--text-muted)' }}
          >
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
          Players ({room.players.length}/{isTeamMode ? 6 : 8})
        </h2>

        {isTeamMode && isTeamCountValid && teamAPlayers.length > 0 && teamBPlayers.length > 0 ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <p
                  className="font-mono text-[11px] font-bold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {TEAM_LABELS.team_a}
                </p>
                <ul className="space-y-1.5">{teamAPlayers.map(renderPlayerRow)}</ul>
              </div>
              <div className="space-y-1.5">
                <p
                  className="font-mono text-[11px] font-bold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {TEAM_LABELS.team_b}
                </p>
                <ul className="space-y-1.5">{teamBPlayers.map(renderPlayerRow)}</ul>
              </div>
            </div>
            {spectators.length > 0 && (
              <div className="border-t pt-2" style={{ borderColor: 'var(--border-subtle)' }}>
                <p className="mb-1.5 font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  Spectators
                </p>
                <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {spectators.map(renderPlayerRow)}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {room.players.map(renderPlayerRow)}
          </ul>
        )}
      </div>

      <div className="surface-card relative z-20 rounded-2xl p-4">
        <h2
          className="mb-3 font-mono text-xs font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Settings {isHost ? '(Host)' : '(Host only)'}
        </h2>

        {/* Mode segmented control */}
        <div className="mb-3 flex flex-col gap-1 text-xs">
          <div className="flex items-center justify-between">
            <span style={{ color: 'var(--text-secondary)' }}>Mode</span>
            {!isTeamCountValid && (
              <span className="font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                team mode needs 2, 4, or 6 players
              </span>
            )}
          </div>
          <div
            className="grid grid-cols-2 gap-1 rounded-lg border p-1"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-input)' }}
          >
            <button
              type="button"
              disabled={!isHost}
              aria-pressed={!isTeamMode}
              onClick={() => {
                setSwapPick(null);
                updateSettings({ mode: 'ffa' });
              }}
              className={`rounded-md py-1.5 font-mono text-xs font-semibold uppercase transition disabled:opacity-55 ${
                !isTeamMode ? 'accent-btn' : ''
              }`}
              style={!isTeamMode ? undefined : { color: 'var(--text-secondary)' }}
            >
              ffa
            </button>
            <button
              type="button"
              disabled={!isHost || !isTeamCountValid}
              aria-pressed={isTeamMode}
              title={!isTeamCountValid ? 'team mode needs 2, 4, or 6 players' : undefined}
              onClick={() => {
                updateSettings({ mode: 'team' });
              }}
              className={`rounded-md py-1.5 font-mono text-xs font-semibold uppercase transition disabled:opacity-40 ${
                isTeamMode ? 'accent-btn' : ''
              }`}
              style={isTeamMode ? undefined : { color: 'var(--text-secondary)' }}
            >
              team
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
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

        {isTeamMode && (
          <div className="mt-3 flex flex-col gap-1 text-xs">
            <span style={{ color: 'var(--text-secondary)' }}>Turn Timer</span>
            <div
              className="grid grid-cols-3 gap-1 rounded-lg border p-1"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-input)' }}
            >
              {TURN_OPTIONS.map((sec) => {
                const active = room.settings.turnTimeoutS === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    disabled={!isHost}
                    aria-pressed={active}
                    onClick={() => {
                      updateSettings({ turnTimeoutS: sec });
                    }}
                    className={`rounded-md py-1.5 font-mono text-xs font-semibold transition disabled:opacity-55 ${
                      active ? 'accent-btn' : ''
                    }`}
                    style={active ? undefined : { color: 'var(--text-secondary)' }}
                  >
                    {sec}s
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="mt-4">
          <button
            type="button"
            disabled={!canStart}
            onClick={startSeries}
            className="accent-btn w-full rounded-xl px-4 py-2.5 text-sm font-semibold focus-visible:outline-2 disabled:opacity-40"
          >
            {isHost
              ? connectedPlayers.length < 1
                ? 'Waiting for at least 1 player...'
                : hasReconnecting
                  ? 'Waiting for all players in lobby...'
                  : isTeamMode && !isTeamCountValid
                    ? 'team mode needs 2, 4, or 6 players'
                    : 'Start Game'
              : 'Waiting for host to start...'}
          </button>
        </div>
      </div>

      <MatchHistoryCard code={room.code} refreshKey={room.phase} />
    </div>
  );
}
