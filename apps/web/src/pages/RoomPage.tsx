import { useEffect, useMemo, useRef, useState, type SubmitEvent } from 'react';
import { AvatarPicker } from '../components/AvatarPicker.js';
import { Board } from '../components/Board.js';
import { ChatWidget } from '../components/ChatWidget.js';
import { CountdownOverlay } from '../components/CountdownOverlay.js';
import { Keyboard } from '../components/Keyboard.js';
import { LobbyView } from '../components/LobbyView.js';
import { OpponentsRail } from '../components/OpponentsRail.js';
import { ReactionBar } from '../components/ReactionBar.js';
import { ReactionOverlay } from '../components/ReactionOverlay.js';
import { RoundSettledView } from '../components/RoundSettledView.js';
import { SeriesCompleteView } from '../components/SeriesCompleteView.js';
import { SuddenDeathPopup } from '../components/SuddenDeathPopup.js';
import { TeamTurnBanner } from '../components/TeamTurnBanner.js';
import { formatElapsedMs } from '../lib/format-time.js';
import { useGameStore, loadSavedPlayerName } from '../store/game-store.js';

export function RoomPage({ code }: { readonly code: string }) {
  const room = useGameStore((s) => s.room);
  const announcement = useGameStore((s) => s.announcement);
  const currentInput = useGameStore((s) => s.currentInput);
  const pendingGuess = useGameStore((s) => s.pendingGuess);
  const paletteId = useGameStore((s) => s.paletteId);
  const useNativeKeyboard = useGameStore((s) => s.useNativeKeyboard);
  const avatar = useGameStore((s) => s.avatar);
  const autoResuming = useGameStore((s) => s.autoResuming);
  const setAvatar = useGameStore((s) => s.setAvatar);
  const joinRoom = useGameStore((s) => s.joinRoom);
  const resumeIfSaved = useGameStore((s) => s.resumeIfSaved);
  const setInputChar = useGameStore((s) => s.setInputChar);
  const setInput = useGameStore((s) => s.setInput);
  const backspace = useGameStore((s) => s.backspace);
  const submitGuess = useGameStore((s) => s.submitGuess);
  const handleVisibilityChange = useGameStore((s) => s.handleVisibilityChange);

  const [joinName, setJoinName] = useState(() => loadSavedPlayerName());
  const [now, setNow] = useState(() => Date.now());
  const mobileInputRef = useRef<HTMLInputElement | null>(null);

  const playerNames = useMemo(
    () => new Map(room?.players.map((p) => [p.playerId, p.name]) ?? []),
    [room?.players],
  );

  // Automatically resume saved session on page refresh (no re-entering name).
  useEffect(() => {
    if (room === null || room.code !== code) {
      void resumeIfSaved(code);
    }
  }, [code, room, resumeIfSaved]);

  // Tick timer faster in team mode for crisp tenths on turn countdown.
  const isTeamMode = room?.settings.mode === 'team';
  useEffect(() => {
    if (room?.phase !== 'ROUND_LIVE') return;
    const id = window.setInterval(
      () => {
        setNow(Date.now());
      },
      isTeamMode ? 100 : 250,
    );
    return () => {
      clearInterval(id);
    };
  }, [room?.phase, isTeamMode]);

  useEffect(() => {
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [handleVisibilityChange]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target !== null &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Enter') {
        submitGuess();
      } else if (e.key === 'Backspace') {
        backspace();
      } else if (/^[a-zA-Z]$/.test(e.key)) {
        setInputChar(e.key);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [setInputChar, backspace, submitGuess]);

  if (room === null || room.code !== code) {
    if (autoResuming) {
      return (
        <main className="mx-auto max-w-sm px-4 py-16">
          <div className="surface-card rounded-2xl p-6 text-center">
            <p
              className="font-mono text-xs tracking-wider uppercase"
              style={{ color: 'var(--text-muted)' }}
            >
              Rejoining Room
            </p>
            <p
              className="font-mono-wordmark mt-1 text-3xl font-bold tracking-[0.2em]"
              style={{ color: 'var(--accent)' }}
            >
              {code}
            </p>
            <p className="mt-3 text-xs" style={{ color: 'var(--text-secondary)' }}>
              Restoring your session...
            </p>
          </div>
        </main>
      );
    }
    const onJoin = (e: SubmitEvent<HTMLFormElement>) => {
      e.preventDefault();
      void joinRoom(code, joinName.trim() || 'Player', avatar, false);
    };
    const onSpectate = () => {
      void joinRoom(code, joinName.trim() || 'Player', avatar, true);
    };
    return (
      <main className="mx-auto max-w-sm px-4 py-12">
        <div className="surface-card rounded-2xl p-6 text-center">
          <p
            className="font-mono text-xs tracking-wider uppercase"
            style={{ color: 'var(--text-muted)' }}
          >
            Joining Room
          </p>
          <p
            className="font-mono-wordmark mt-1 text-3xl font-bold tracking-[0.2em]"
            style={{ color: 'var(--accent)' }}
          >
            {code}
          </p>
          <form onSubmit={onJoin} className="mt-4 flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <AvatarPicker value={avatar} onChange={setAvatar} />
              <input
                type="text"
                value={joinName}
                maxLength={20}
                onChange={(e) => {
                  setJoinName(e.target.value);
                }}
                placeholder="Enter your display name"
                aria-label="Display name"
                className="h-[42px] min-w-0 flex-1 rounded-lg border px-3 text-sm focus:outline-none"
                style={{
                  borderColor: 'var(--border-strong)',
                  backgroundColor: 'var(--bg-input)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="submit"
                className="accent-btn rounded-xl px-4 py-2.5 text-sm font-semibold focus-visible:outline-2"
              >
                Join
              </button>
              <button
                type="button"
                onClick={onSpectate}
                className="rounded-xl border px-4 py-2.5 text-sm font-semibold transition hover:opacity-90 focus-visible:outline-2"
                style={{
                  borderColor: 'var(--accent-border)',
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent)',
                }}
              >
                Spectate
              </button>
            </div>
          </form>
        </div>
      </main>
    );
  }

  const series = room.series;
  const round = series?.rounds.find((r) => r.index === series.current);
  const myTeamId = room.you.teamId;
  const myTeam =
    round?.teams !== undefined && myTeamId !== undefined ? round.teams[myTeamId] : undefined;
  const myRound = round?.players[room.you.playerId];
  const isTeamRound = round?.teams !== undefined;
  const ownRows = isTeamRound ? (myTeam?.board ?? []) : (myRound?.ownRows ?? []);
  const isSpectator = room.you.role === 'spectator';

  const isMyTurn = isTeamRound
    ? myTeam?.status === 'racing' && myTeam.activePlayerId === room.you.playerId
    : myRound?.status === 'racing';
  const activeTeammateName =
    myTeam !== undefined ? (playerNames.get(myTeam.activePlayerId) ?? 'teammate') : '';
  const turnLockedLabel =
    isTeamRound && !isSpectator && myTeam?.status === 'racing' && !isMyTurn
      ? `waiting for ${activeTeammateName}`
      : undefined;
  const inputLocked = isSpectator || !isMyTurn || pendingGuess !== null;

  const suddenDeathRemainingMs =
    round?.suddenDeathEndsAt !== undefined ? Math.max(0, round.suddenDeathEndsAt - now) : null;
  const elapsedMs =
    round !== undefined && round.startedAt > 0
      ? isTeamRound
        ? myTeam?.status === 'solved' && myTeam.solveMs !== undefined
          ? myTeam.solveMs
          : Math.max(0, now - round.startedAt)
        : myRound?.status === 'solved' && myRound.solveMs !== undefined
          ? myRound.solveMs
          : Math.max(0, now - round.startedAt)
      : 0;
  const turnRemainingMs = myTeam !== undefined ? Math.max(0, myTeam.turnEndsAt - now) : 0;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-2 py-2 sm:gap-3 sm:px-4 sm:py-3">
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {isSpectator && room.phase !== 'LOBBY' && (
        <div
          className="mx-auto rounded-full border px-3 py-1 font-mono text-[11px] font-semibold"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-surface)',
            color: 'var(--text-secondary)',
          }}
        >
          Spectating
        </div>
      )}

      {room.phase === 'LOBBY' && <LobbyView room={room} />}

      {room.phase === 'ROUND_READY' && (
        <CountdownOverlay readyEndsAt={room.readyEndsAt} roundIndex={series?.current ?? 0} />
      )}

      {room.phase === 'ROUND_LIVE' && (
        <div className="grid w-full items-start gap-4 lg:grid-cols-[1fr_minmax(0,490px)_1fr]">
          <SuddenDeathPopup
            endsAt={round?.suddenDeathEndsAt}
            roundIndex={series?.current ?? 0}
            remainingMs={suddenDeathRemainingMs ?? 0}
          />

          <div className="hidden lg:order-1 lg:block" aria-hidden="true" />

          <div className="order-1 w-full lg:order-3 lg:w-[236px] lg:justify-self-end">
            <OpponentsRail room={room} paletteId={paletteId} />
          </div>

          <div className="order-2 flex w-full flex-col items-center gap-3">
            <div
              data-player-id={room.you.playerId}
              className="flex flex-wrap items-center justify-center gap-2 font-mono text-xs"
            >
              <span
                className="rounded-lg border px-2.5 py-1"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-secondary)',
                }}
              >
                Round {(series?.current ?? 0) + 1}/{series?.roundCount ?? 3}
              </span>
              {round?.scoring !== undefined && (
                <span
                  title={`Par: ${Math.round(round.scoring.referenceMs / 1000)}s`}
                  className="rounded-lg border px-2.5 py-1 font-semibold capitalize"
                  style={
                    round.scoring.tier === 'easy'
                      ? {
                          borderColor: 'rgba(20, 184, 166, 0.45)',
                          backgroundColor: 'rgba(20, 184, 166, 0.14)',
                          color: '#2dd4bf',
                        }
                      : round.scoring.tier === 'hard'
                        ? {
                            borderColor: 'rgba(244, 63, 94, 0.45)',
                            backgroundColor: 'rgba(244, 63, 94, 0.14)',
                            color: '#fb7185',
                          }
                        : {
                            borderColor: 'rgba(245, 158, 11, 0.45)',
                            backgroundColor: 'rgba(245, 158, 11, 0.14)',
                            color: '#fbbf24',
                          }
                  }
                >
                  {round.scoring.tier}
                </span>
              )}
              <span
                className="rounded-lg border px-2.5 py-1 font-bold tabular-nums"
                style={{
                  borderColor: 'var(--accent-border)',
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent)',
                }}
                aria-label="Elapsed time"
              >
                ⏱ {formatElapsedMs(elapsedMs)}
              </span>
              {suddenDeathRemainingMs !== null && (
                <span
                  role="status"
                  className="rounded-lg border px-2.5 py-1 font-bold tabular-nums"
                  style={{
                    borderColor: 'color-mix(in srgb, var(--accent-2) 65%, transparent)',
                    backgroundColor: 'color-mix(in srgb, var(--accent-2) 18%, transparent)',
                    color: 'var(--accent-2)',
                  }}
                >
                  ⚡ {formatElapsedMs(suddenDeathRemainingMs)}
                </span>
              )}
              {!isTeamRound && myRound?.status === 'solved' && (
                <span className="font-semibold" style={{ color: 'var(--accent)' }}>
                  Solved! Input locked.
                </span>
              )}
              {!isTeamRound && myRound?.status === 'exhausted' && (
                <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Out of guesses.
                </span>
              )}
            </div>

            {isTeamRound && myTeam !== undefined && !isSpectator && (
              <TeamTurnBanner
                isYourTurn={isMyTurn}
                activeName={activeTeammateName}
                remainingMs={turnRemainingMs}
                status={myTeam.status}
                teamLabel={myTeam.label}
                {...(myTeam.solvedBy !== undefined
                  ? { solvedByName: playerNames.get(myTeam.solvedBy) ?? myTeam.solvedBy }
                  : {})}
              />
            )}

            <div
              onClick={() => {
                if (useNativeKeyboard && !inputLocked) {
                  mobileInputRef.current?.focus();
                }
              }}
              className={useNativeKeyboard && !inputLocked ? 'cursor-text' : undefined}
            >
              <Board
                rows={ownRows}
                currentInput={currentInput}
                pendingWord={pendingGuess?.word ?? null}
                paletteId={paletteId}
                showSubmitter={isTeamRound && !isSpectator}
                playerNames={playerNames}
              />
            </div>

            {useNativeKeyboard && !inputLocked && (
              <form
                onSubmit={(e: SubmitEvent<HTMLFormElement>) => {
                  e.preventDefault();
                  submitGuess();
                  mobileInputRef.current?.focus();
                }}
                className="flex w-full max-w-[320px] items-center gap-2 sm:hidden"
              >
                <input
                  ref={mobileInputRef}
                  type="text"
                  inputMode="text"
                  enterKeyHint="send"
                  autoCapitalize="characters"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  value={currentInput}
                  onChange={(e) => {
                    setInput(e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Backspace' && currentInput.length > 0) {
                      return;
                    }
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      submitGuess();
                      mobileInputRef.current?.focus();
                    }
                  }}
                  placeholder="Type 5 letters..."
                  aria-label="Guess word using mobile keyboard"
                  className="h-11 min-w-0 flex-1 rounded-xl border px-3 text-center font-mono text-base font-bold tracking-[0.25em] uppercase focus:outline-none"
                  style={{
                    borderColor: 'var(--accent-border)',
                    backgroundColor: 'var(--bg-input)',
                    color: 'var(--text-primary)',
                  }}
                />
                <button
                  type="submit"
                  disabled={currentInput.length !== 5}
                  className="accent-btn touch-key h-11 shrink-0 rounded-xl px-4 text-xs font-semibold disabled:opacity-40"
                >
                  Enter
                </button>
              </form>
            )}

            <div className={`w-full ${useNativeKeyboard ? 'hidden sm:block' : ''}`}>
              <Keyboard
                rows={ownRows}
                paletteId={paletteId}
                disabled={inputLocked}
                {...(turnLockedLabel !== undefined ? { lockedLabel: turnLockedLabel } : {})}
                onChar={setInputChar}
                onBackspace={backspace}
                onEnter={submitGuess}
              />
            </div>
          </div>
        </div>
      )}

      {room.phase === 'ROUND_SETTLED' && <RoundSettledView room={room} paletteId={paletteId} />}

      {room.phase === 'SERIES_COMPLETE' && <SeriesCompleteView room={room} />}

      <div className="mt-1 pb-20 sm:mt-2 sm:pb-16">
        <ReactionBar />
      </div>

      <ReactionOverlay />
      <ChatWidget />
    </main>
  );
}
