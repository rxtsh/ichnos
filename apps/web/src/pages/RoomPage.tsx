import { useEffect, useMemo, useRef, useState, type SubmitEvent } from 'react';
import { AvatarPicker } from '../components/AvatarPicker.js';
import { Board } from '../components/Board.js';
import { ChatWidget } from '../components/ChatWidget.js';
import { CountdownOverlay } from '../components/CountdownOverlay.js';
import { HintBulb } from '../components/HintBulb.js';
import { Keyboard } from '../components/Keyboard.js';
import { LobbyView } from '../components/LobbyView.js';
import { OpponentsRail } from '../components/OpponentsRail.js';
import { ReactionBar } from '../components/ReactionBar.js';
import { ReactionOverlay } from '../components/ReactionOverlay.js';
import { RoundEndOverlay } from '../components/RoundEndOverlay.js';
import { RoundSettledView } from '../components/RoundSettledView.js';
import { SeriesCompleteView } from '../components/SeriesCompleteView.js';
import { SuddenDeathPopup } from '../components/SuddenDeathPopup.js';
import { TeamTurnBanner } from '../components/TeamTurnBanner.js';
import { WinCelebration } from '../components/WinCelebration.js';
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
  const requestHint = useGameStore((s) => s.requestHint);
  const showToast = useGameStore((s) => s.showToast);
  const handleVisibilityChange = useGameStore((s) => s.handleVisibilityChange);

  const [joinName, setJoinName] = useState(() => loadSavedPlayerName());
  const [now, setNow] = useState(() => Date.now());
  const serverClockOffsetMs = useGameStore((s) => s.serverClockOffsetMs);
  const mobileInputRef = useRef<HTMLInputElement | null>(null);

  const playerNames = useMemo(
    () => new Map(room?.players.map((p) => [p.playerId, p.name]) ?? []),
    [room?.players],
  );

  useEffect(() => {
    if (room === null || room.code !== code) {
      void resumeIfSaved(code);
    }
  }, [code, room, resumeIfSaved]);

  const isTeamMode = room?.settings.mode === 'team';
  useEffect(() => {
    if (room?.phase !== 'ROUND_LIVE') return;
    setNow(Date.now());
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
      if (document.querySelector('[role="dialog"][aria-modal="true"]') !== null) {
        return;
      }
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
        <main className="mx-auto max-w-sm px-4 py-16 text-center">
          <p
            className="font-mono text-[11px] font-semibold tracking-wider uppercase"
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
      <main className="mx-auto max-w-sm px-4 py-12 text-center">
        <p
          className="font-mono text-[11px] font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Joining Room
        </p>
        <p
          className="font-mono-wordmark mt-1 mb-4 text-3xl font-bold tracking-[0.2em]"
          style={{ color: 'var(--accent)' }}
        >
          {code}
        </p>
        <div className="surface-panel p-5">
          <form onSubmit={onJoin} className="flex flex-col gap-3">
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
                className="h-11 min-w-0 flex-1 rounded-[4px] border px-3 text-sm focus:outline-none"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-input)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="submit"
                className="btn-primary h-11 px-4 text-sm focus-visible:outline-2"
              >
                Join
              </button>
              <button
                type="button"
                onClick={onSpectate}
                className="btn-secondary h-11 px-4 text-sm focus-visible:outline-2"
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

  const serverNow = now + serverClockOffsetMs;
  const suddenDeathRemainingMs =
    round?.suddenDeathEndsAt !== undefined
      ? Math.max(0, round.suddenDeathEndsAt - serverNow)
      : null;
  const hardCapRemainingMs =
    round !== undefined && round.hardEndsAt > 0 ? Math.max(0, round.hardEndsAt - serverNow) : null;
  const elapsedMs =
    round !== undefined && round.startedAt > 0
      ? isTeamRound
        ? myTeam?.status === 'solved' && myTeam.solveMs !== undefined
          ? myTeam.solveMs
          : Math.max(0, serverNow - round.startedAt)
        : myRound?.status === 'solved' && myRound.solveMs !== undefined
          ? myRound.solveMs
          : Math.max(0, serverNow - round.startedAt)
      : 0;
  const turnRemainingMs = myTeam !== undefined ? Math.max(0, myTeam.turnEndsAt - serverNow) : 0;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-2 py-2 sm:gap-3 sm:px-4 sm:py-3">
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {isSpectator && room.phase !== 'LOBBY' && (
        <p
          className="mx-auto font-mono text-[11px] font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Spectating
        </p>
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
            <OpponentsRail room={room} />
          </div>

          <div className="order-2 flex w-full flex-col items-center gap-3">
            {/* Plain inline telemetry on page (zero bordered pill clutter) */}
            <div
              data-player-id={room.you.playerId}
              className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 font-mono text-xs tabular-nums"
              style={{ color: 'var(--text-secondary)' }}
            >
              <span>
                Round {(series?.current ?? 0) + 1}/{series?.roundCount ?? 3}
              </span>
              {round?.scoring !== undefined && (
                <span
                  title={`Par: ${Math.round(round.scoring.referenceMs / 1000)}s`}
                  className="font-semibold capitalize"
                  style={{
                    color:
                      round.scoring.tier === 'easy'
                        ? '#2dd4bf'
                        : round.scoring.tier === 'hard'
                          ? '#fb7185'
                          : '#fbbf24',
                  }}
                >
                  {round.scoring.tier}
                </span>
              )}
              <span
                className="font-bold"
                style={{ color: 'var(--text-primary)' }}
                aria-label="Elapsed time"
              >
                ⏱ {formatElapsedMs(elapsedMs)}
              </span>
              {suddenDeathRemainingMs !== null && (
                <span role="status" className="font-bold" style={{ color: 'var(--accent-2)' }}>
                  ⚡ {formatElapsedMs(suddenDeathRemainingMs)}
                </span>
              )}
              {suddenDeathRemainingMs === null &&
                hardCapRemainingMs !== null &&
                hardCapRemainingMs <= 60_000 && (
                  <span role="status" className="font-bold" style={{ color: 'var(--accent-2)' }}>
                    ⏳ {formatElapsedMs(hardCapRemainingMs)} left
                  </span>
                )}
              {!isTeamRound && myRound?.status === 'solved' && (
                <span className="font-semibold" style={{ color: 'var(--accent)' }}>
                  Solved
                </span>
              )}
              {!isTeamRound && myRound?.status === 'exhausted' && (
                <span className="font-semibold" style={{ color: 'var(--text-muted)' }}>
                  No guesses left
                </span>
              )}
              {!isSpectator &&
                !room.settings.hardMode &&
                room.settings.hints !== 'off' &&
                (isTeamRound ? myTeam?.status === 'racing' : myRound?.status === 'racing') && (
                  <HintBulb
                    guessesUsed={ownRows.length}
                    hintText={isTeamRound ? myTeam?.ownHint : myRound?.ownHint}
                    isTeamMode={isTeamRound}
                    {...(isTeamRound && myTeam?.hintUsedBy !== undefined
                      ? {
                          unlockedByName:
                            playerNames.get(myTeam.hintUsedBy) ?? myTeam.hintUsedBy.slice(0, 6),
                        }
                      : {})}
                    onRequestHint={requestHint}
                    onLockedClick={(remaining) => {
                      showToast(`Hint unlocks after 3 guesses (${remaining} more)`);
                    }}
                  />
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
                currentInput={inputLocked ? '' : currentInput}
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
                  className="h-11 min-w-0 flex-1 rounded-[4px] border px-3 text-center font-mono text-base font-bold tracking-[0.25em] uppercase focus:outline-none"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-input)',
                    color: 'var(--text-primary)',
                  }}
                />
                <button
                  type="submit"
                  disabled={currentInput.length !== 5}
                  className="btn-primary h-11 shrink-0 px-4 text-xs"
                >
                  Submit
                </button>
              </form>
            )}

            <div className={`w-full ${useNativeKeyboard ? 'hidden sm:block' : ''}`}>
              <Keyboard
                rows={ownRows}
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

      {room.phase === 'ROUND_SETTLED' && <RoundSettledView room={room} />}

      {room.phase === 'SERIES_COMPLETE' && <SeriesCompleteView room={room} />}

      <div className="mt-1 pb-20 sm:mt-2 sm:pb-16">
        <ReactionBar />
      </div>

      <ReactionOverlay />
      <WinCelebration />
      <RoundEndOverlay />
      <ChatWidget />
    </main>
  );
}
