import { useEffect, useState, type SubmitEvent } from 'react';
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
import { Button } from '../components/ui/Button.js';
import { IconClock, IconEye, IconZap } from '../components/ui/Icons.js';
import { Input } from '../components/ui/Input.js';
import { formatElapsedMs } from '../lib/format-time.js';
import { loadSavedPlayerName, useGameStore } from '../store/game-store.js';

export function RoomPage({ code }: { readonly code: string }) {
  const room = useGameStore((s) => s.room);
  const toast = useGameStore((s) => s.toast);
  const clearToast = useGameStore((s) => s.clearToast);
  const announcement = useGameStore((s) => s.announcement);
  const currentInput = useGameStore((s) => s.currentInput);
  const pendingGuess = useGameStore((s) => s.pendingGuess);
  const paletteId = useGameStore((s) => s.paletteId);
  const avatar = useGameStore((s) => s.avatar);
  const autoResuming = useGameStore((s) => s.autoResuming);
  const setAvatar = useGameStore((s) => s.setAvatar);
  const joinRoom = useGameStore((s) => s.joinRoom);
  const resumeIfSaved = useGameStore((s) => s.resumeIfSaved);
  const setInputChar = useGameStore((s) => s.setInputChar);
  const backspace = useGameStore((s) => s.backspace);
  const submitGuess = useGameStore((s) => s.submitGuess);
  const handleVisibilityChange = useGameStore((s) => s.handleVisibilityChange);

  const [joinName, setJoinName] = useState(() => loadSavedPlayerName());
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (room === null || room.code !== code) {
      void resumeIfSaved(code);
    }
  }, [code, room, resumeIfSaved]);

  useEffect(() => {
    if (room?.phase !== 'ROUND_LIVE') return;
    const id = window.setInterval(() => {
      setNow(Date.now());
    }, 250);
    return () => {
      clearInterval(id);
    };
  }, [room?.phase]);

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

  useEffect(() => {
    if (toast === null) return;
    const id = window.setTimeout(clearToast, 3_000);
    return () => {
      clearTimeout(id);
    };
  }, [toast, clearToast]);

  if (room === null || room.code !== code) {
    if (autoResuming) {
      return (
        <main className="mx-auto max-w-sm px-4 py-16">
          <div className="ui-card rounded-2xl p-6 text-center">
            <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              Rejoining Room
            </p>
            <p
              className="font-mono-num mt-1 text-3xl font-bold tracking-[0.2em]"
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
      <main className="mx-auto max-w-sm px-4 py-14">
        <div className="ui-card rounded-2xl p-6 text-center">
          <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            Joining Room
          </p>
          <p
            className="font-mono-num mt-1 text-3xl font-bold tracking-[0.2em]"
            style={{ color: 'var(--accent)' }}
          >
            {code}
          </p>

          <form onSubmit={onJoin} className="relative z-20 mt-5 flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <AvatarPicker value={avatar} onChange={setAvatar} />
              <Input
                type="text"
                value={joinName}
                maxLength={20}
                onChange={(e) => {
                  setJoinName(e.target.value);
                }}
                placeholder="Enter your display name"
                aria-label="Display name"
                className="h-10 min-w-0 flex-1 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button type="submit" variant="primary" size="md" className="rounded-xl">
                Join
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={onSpectate}
                className="rounded-xl"
                style={{
                  borderColor: 'var(--accent-border)',
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent)',
                }}
              >
                <IconEye size={15} />
                Spectate
              </Button>
            </div>
          </form>
        </div>
      </main>
    );
  }

  const series = room.series;
  const round = series?.rounds.find((r) => r.index === series.current);
  const myRound = round?.players[room.you.playerId];
  const ownRows = myRound?.ownRows ?? [];
  const isSpectator = room.you.role === 'spectator';
  const inputLocked = isSpectator || myRound?.status !== 'racing' || pendingGuess !== null;

  const suddenDeathRemainingMs =
    round?.suddenDeathEndsAt !== undefined ? Math.max(0, round.suddenDeathEndsAt - now) : null;
  const elapsedMs =
    round !== undefined && round.startedAt > 0
      ? myRound?.status === 'solved' && myRound.solveMs !== undefined
        ? myRound.solveMs
        : Math.max(0, now - round.startedAt)
      : 0;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-3 py-4 sm:px-5">
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {toast !== null && (
        <div
          role="alert"
          className="mx-auto rounded-xl border px-4 py-1.5 text-xs font-semibold"
          style={{
            borderColor: 'var(--accent-2-border)',
            backgroundColor: 'var(--accent-2-soft)',
            color: 'var(--accent-2)',
          }}
        >
          {toast}
        </div>
      )}

      {isSpectator && room.phase !== 'LOBBY' && (
        <div
          className="ui-panel mx-auto inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-medium"
          style={{ color: 'var(--text-secondary)' }}
        >
          <IconEye size={13} />
          Spectating
        </div>
      )}

      {room.phase === 'LOBBY' && <LobbyView room={room} />}

      {room.phase === 'ROUND_READY' && (
        <CountdownOverlay readyEndsAt={room.readyEndsAt} roundIndex={series?.current ?? 0} />
      )}

      {room.phase === 'ROUND_LIVE' && (
        <div className="grid w-full items-start gap-5 lg:grid-cols-[1fr_minmax(0,500px)_1fr]">
          <SuddenDeathPopup
            endsAt={round?.suddenDeathEndsAt}
            roundIndex={series?.current ?? 0}
            remainingMs={suddenDeathRemainingMs ?? 0}
          />

          {/* Empty left spacer on desktop so the game stays strictly centered */}
          <div className="hidden lg:order-1 lg:block" aria-hidden="true" />

          <div className="order-1 w-full lg:order-3 lg:w-[228px] lg:justify-self-end">
            <OpponentsRail room={room} paletteId={paletteId} />
          </div>

          <div className="order-2 flex w-full flex-col items-center gap-4">
            {/* Structured round status pills */}
            <div
              data-player-id={room.you.playerId}
              className="flex flex-wrap items-center justify-center gap-2 text-xs"
            >
              <span
                className="ui-panel font-mono-num rounded-lg px-3 py-1.5 font-semibold"
                style={{ color: 'var(--text-secondary)' }}
              >
                Round {(series?.current ?? 0) + 1}/{series?.roundCount ?? 3}
              </span>

              {round?.scoring !== undefined && (
                <span
                  title={`Par: ${Math.round(round.scoring.referenceMs / 1000)}s`}
                  className="font-display rounded-lg border px-3 py-1.5 font-bold capitalize"
                  style={
                    round.scoring.tier === 'easy'
                      ? {
                          borderColor: 'rgba(13, 148, 136, 0.42)',
                          backgroundColor: 'rgba(13, 148, 136, 0.13)',
                          color: '#0d9488',
                        }
                      : round.scoring.tier === 'hard'
                        ? {
                            borderColor: 'var(--danger-border)',
                            backgroundColor: 'var(--danger-soft)',
                            color: 'var(--danger)',
                          }
                        : {
                            borderColor: 'var(--accent-2-border)',
                            backgroundColor: 'var(--accent-2-soft)',
                            color: 'var(--accent-2)',
                          }
                  }
                >
                  {round.scoring.tier}
                </span>
              )}

              <span
                className="font-mono-num inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-bold"
                style={{
                  borderColor: 'var(--accent-border)',
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent)',
                }}
                aria-label="Elapsed time"
              >
                <IconClock size={13} />
                {formatElapsedMs(elapsedMs)}
              </span>

              {suddenDeathRemainingMs !== null && (
                <span
                  role="status"
                  className="font-mono-num inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-bold"
                  style={{
                    borderColor: 'var(--accent-2-border)',
                    backgroundColor: 'var(--accent-2-soft)',
                    color: 'var(--accent-2)',
                  }}
                >
                  <IconZap size={13} />
                  {formatElapsedMs(suddenDeathRemainingMs)}
                </span>
              )}

              {myRound?.status === 'solved' && (
                <span className="font-semibold" style={{ color: 'var(--accent)' }}>
                  Solved! Input locked.
                </span>
              )}
              {myRound?.status === 'exhausted' && (
                <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Out of guesses.
                </span>
              )}
            </div>

            <Board
              rows={ownRows}
              currentInput={currentInput}
              pendingWord={pendingGuess?.word ?? null}
              paletteId={paletteId}
            />

            <Keyboard
              rows={ownRows}
              paletteId={paletteId}
              disabled={inputLocked}
              onChar={setInputChar}
              onBackspace={backspace}
              onEnter={submitGuess}
            />
          </div>
        </div>
      )}

      {room.phase === 'ROUND_SETTLED' && <RoundSettledView room={room} paletteId={paletteId} />}

      {room.phase === 'SERIES_COMPLETE' && <SeriesCompleteView room={room} />}

      <div className="mt-3 pb-16">
        <ReactionBar />
      </div>

      <ReactionOverlay />
      <ChatWidget />
    </main>
  );
}
