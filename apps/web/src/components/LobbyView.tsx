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

const DIFFICULTY_OPTIONS = [
  { value: 'standard' as const, label: 'Standard' },
  { value: 'easy' as const, label: 'Easy' },
  { value: 'medium' as const, label: 'Medium' },
  { value: 'hard' as const, label: 'Hard' },
];

const HINTS_OPTIONS = [
  { value: 'on' as const, label: 'On (-10 pts)' },
  { value: 'private' as const, label: 'Private (-10)' },
  { value: 'off' as const, label: 'Off' },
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
  const serverClockOffsetMs = useGameStore((s) => s.serverClockOffsetMs);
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
    room.inactivityExpiresAt !== undefined
      ? Math.max(0, room.inactivityExpiresAt - (now + serverClockOffsetMs))
      : null;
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
  const abandonedCount = room.players.filter((p) => p.presence === 'abandoned').length;
  const canStart =
    isHost && connectedPlayers.length >= 1 && !hasReconnecting && (!isTeamMode || isTeamCountValid);
  const inviteUrl = `${window.location.origin}/r/${room.code}`;

  useEffect(() => {
    if (swapPick === null) return;
    if (!isTeamMode || !isTeamCountValid || !isHost) {
      setSwapPick(null);
      return;
    }
    const player = room.players.find((p) => p.playerId === swapPick.playerId);
    const currentTeam = player?.teamId ?? room.lobbyTeams?.[swapPick.playerId];
    if (player === undefined || player.role !== 'player' || currentTeam !== swapPick.teamId) {
      setSwapPick(null);
    }
  }, [isHost, isTeamCountValid, isTeamMode, room.lobbyTeams, room.players, swapPick]);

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
        className="surface-inset flex items-center justify-between gap-2 px-3 py-2 text-xs"
        style={{
          outline: isSwapSelected ? '1px solid var(--border-hover)' : undefined,
        }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 text-sm" title={p.presence} aria-hidden="true">
            {p.avatar ?? '🐺'}
          </span>
          <span className="truncate font-medium" style={{ color: 'var(--text-primary)' }}>
            {p.name}
          </span>
          <span className="font-mono text-[10px] font-bold" style={{ color: 'var(--accent)' }}>
            {p.playerId === room.hostId ? 'HOST' : p.role === 'spectator' ? 'SPEC' : ''}
          </span>
          {p.presence === 'reconnecting' && (
            <span className="font-mono text-[10px]" style={{ color: '#fbbf24' }}>
              reconnecting
            </span>
          )}
          {p.presence === 'abandoned' && (
            <span className="font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
              away
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {isHost && isTeamMode && isTeamCountValid && assignedTeam !== undefined && (
            <button
              type="button"
              onClick={() => {
                handleSwapClick(p.playerId, assignedTeam);
              }}
              className="btn-quiet h-8 px-2 font-mono text-[10px]"
              style={{ color: isSwapSelected ? 'var(--accent)' : 'var(--text-muted)' }}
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
              className="btn-quiet h-8 px-2 font-mono text-[10px]"
              style={{ color: hasVoted ? '#f87171' : 'var(--text-muted)' }}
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
    (p) =>
      (p.teamId ?? room.lobbyTeams?.[p.playerId]) === 'team_a' &&
      p.role === 'player' &&
      p.presence !== 'abandoned',
  );
  const teamBPlayers = room.players.filter(
    (p) =>
      (p.teamId ?? room.lobbyTeams?.[p.playerId]) === 'team_b' &&
      p.role === 'player' &&
      p.presence !== 'abandoned',
  );
  const spectators = room.players.filter((p) => p.role === 'spectator');
  const teamsFullyMapped =
    isTeamMode &&
    isTeamCountValid &&
    teamAPlayers.length > 0 &&
    teamBPlayers.length > 0 &&
    teamAPlayers.length + teamBPlayers.length === activePlayerCount;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      {/* Unwrapped room code block sitting directly on page */}
      <div className="py-2 text-center">
        <p
          className="font-mono text-[11px] font-semibold tracking-wider uppercase"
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
        <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              void copyLink();
            }}
            className="btn-secondary h-8 px-3 text-xs focus-visible:outline-2"
          >
            {copied ? 'Copied' : 'Copy link'}
          </button>
          <span
            className="text-center font-mono text-[11px] break-all"
            style={{ color: 'var(--text-muted)' }}
          >
            {inviteUrl}
          </span>
        </div>
        {remainingCloseMs !== null && (
          <p
            className="mt-2.5 font-mono text-[11px]"
            style={{
              color: closingCritical ? '#f87171' : closingSoon ? '#fbbf24' : 'var(--text-muted)',
            }}
            aria-live="off"
          >
            Closes in {formatElapsedMs(remainingCloseMs)} if inactive
          </p>
        )}
      </div>

      {/* Section label outside Players panel (surface #1) */}
      <div>
        <h2
          className="mb-1.5 font-mono text-[11px] font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Players ({activePlayerCount}/{isTeamMode ? 6 : 8})
          {spectators.length > 0 ? ` · ${spectators.length} spec` : ''}
          {abandonedCount > 0 ? ` · ${abandonedCount} away` : ''}
        </h2>
        <div className="surface-panel p-5">
          {teamsFullyMapped ? (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <p
                    className="truncate font-mono text-[11px] font-bold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {room.teamLabels?.team_a ?? TEAM_LABELS.team_a}
                  </p>
                  <ul className="space-y-1.5">{teamAPlayers.map(renderPlayerRow)}</ul>
                </div>
                <div className="space-y-1.5">
                  <p
                    className="truncate font-mono text-[11px] font-bold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {room.teamLabels?.team_b ?? TEAM_LABELS.team_b}
                  </p>
                  <ul className="space-y-1.5">{teamBPlayers.map(renderPlayerRow)}</ul>
                </div>
              </div>
              {spectators.length > 0 && (
                <div className="border-t pt-2" style={{ borderColor: 'var(--border-subtle)' }}>
                  <p
                    className="mb-1.5 font-mono text-[10px]"
                    style={{ color: 'var(--text-muted)' }}
                  >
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
      </div>

      {/* Section label outside Settings panel (surface #2) */}
      <div>
        <h2
          className="mb-1.5 font-mono text-[11px] font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Settings {isHost ? '(Host)' : '(Host only)'}
        </h2>
        <div className="surface-panel relative z-20 p-5">
          {/* Mode segmented control (secondary outline; only Start game is filled primary) */}
          <div className="mb-3 flex flex-col gap-1 text-xs">
            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--text-secondary)' }}>Mode</span>
              {!isTeamCountValid && (
                <span className="font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  needs 2, 4, or 6 players (have {activePlayerCount})
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={!isHost}
                aria-pressed={!isTeamMode}
                data-active={!isTeamMode}
                onClick={() => {
                  setSwapPick(null);
                  updateSettings({ mode: 'ffa' });
                }}
                className="btn-secondary h-8 font-mono text-xs uppercase"
              >
                ffa
              </button>
              <button
                type="button"
                disabled={!isHost || !isTeamCountValid}
                aria-pressed={isTeamMode}
                data-active={isTeamMode}
                title={!isTeamCountValid ? 'team mode needs 2, 4, or 6 players' : undefined}
                onClick={() => {
                  updateSettings({ mode: 'team' });
                }}
                className="btn-secondary h-8 font-mono text-xs uppercase"
              >
                team
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-5">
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
              <span style={{ color: 'var(--text-secondary)' }}>Difficulty</span>
              <ThemedSelect
                ariaLabel="Difficulty"
                disabled={!isHost}
                value={room.settings.difficulty}
                options={DIFFICULTY_OPTIONS}
                onChange={(difficulty) => {
                  updateSettings({ difficulty });
                }}
              />
            </div>

            <div className="flex flex-col gap-1">
              <span style={{ color: 'var(--text-secondary)' }}>Hints</span>
              <ThemedSelect
                ariaLabel="Hints"
                disabled={!isHost || room.settings.hardMode}
                value={room.settings.hardMode ? 'off' : room.settings.hints}
                options={HINTS_OPTIONS}
                onChange={(hints) => {
                  updateSettings({ hints });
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

            <div className="col-span-2 flex flex-col gap-1 sm:col-span-1">
              <span style={{ color: 'var(--text-secondary)' }}>Pro Mode</span>
              <button
                type="button"
                disabled={!isHost}
                aria-pressed={room.settings.hardMode}
                data-active={room.settings.hardMode}
                onClick={() => {
                  updateSettings({ hardMode: !room.settings.hardMode });
                }}
                className="btn-secondary h-8 px-2 text-xs"
              >
                {room.settings.hardMode ? 'On' : 'Off'}
              </button>
            </div>
          </div>
          {room.settings.hardMode && (
            <p className="mt-2 font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
              Hints are automatically disabled in Pro Mode.
            </p>
          )}

          {isTeamMode && (
            <div className="mt-3 flex flex-col gap-1 text-xs">
              <span style={{ color: 'var(--text-secondary)' }}>Turn Timer</span>
              <div className="grid grid-cols-3 gap-1.5">
                {TURN_OPTIONS.map((sec) => {
                  const active = room.settings.turnTimeoutS === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      disabled={!isHost}
                      aria-pressed={active}
                      data-active={active}
                      onClick={() => {
                        updateSettings({ turnTimeoutS: sec });
                      }}
                      className="btn-secondary h-8 font-mono text-xs"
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
              className="btn-primary h-11 w-full px-4 text-sm focus-visible:outline-2"
            >
              {isHost
                ? connectedPlayers.length < 1
                  ? 'Waiting'
                  : hasReconnecting
                    ? 'Waiting for reconnect'
                    : isTeamMode && !isTeamCountValid
                      ? 'Invalid size'
                      : 'Start game'
                : 'Waiting'}
            </button>
            {isHost && isTeamMode && !isTeamCountValid && (
              <p
                className="mt-2 text-center font-mono text-[11px]"
                style={{ color: 'var(--text-muted)' }}
              >
                team mode needs 2, 4, or 6 players
              </p>
            )}
          </div>
        </div>
      </div>

      <MatchHistoryCard code={room.code} refreshKey={room.phase} />
    </div>
  );
}
