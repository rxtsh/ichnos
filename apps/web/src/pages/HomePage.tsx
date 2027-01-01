import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { AvatarPicker } from '../components/AvatarPicker.js';
import { BottomTraceGraphic } from '../components/BottomTraceGraphic.js';
import { HeroPreview } from '../components/HeroPreview.js';
import { navigate } from '../lib/router.js';
import { useGameStore, loadSavedPlayerName } from '../store/game-store.js';

export function HomePage() {
  const [name, setName] = useState(() => loadSavedPlayerName());
  const [code, setCode] = useState('');
  const [uniqueVisitors, setUniqueVisitors] = useState<number | null>(null);
  const room = useGameStore((s) => s.room);
  const avatar = useGameStore((s) => s.avatar);
  const setAvatar = useGameStore((s) => s.setAvatar);
  const createRoom = useGameStore((s) => s.createRoom);
  const joinRoom = useGameStore((s) => s.joinRoom);
  const leaveRoom = useGameStore((s) => s.leaveRoom);

  const prevRoomRef = useRef(room);

  useEffect(() => {
    if (prevRoomRef.current === null && room !== null) {
      navigate(`/r/${room.code}`);
    }
    prevRoomRef.current = room;
  }, [room]);

  useEffect(() => {
    let active = true;
    fetch('/api/visitors', { credentials: 'same-origin' })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as { uniqueVisitors?: number };
      })
      .then((data) => {
        if (!active || typeof data?.uniqueVisitors !== 'number') return;
        setUniqueVisitors(data.uniqueVisitors);
      })
      .catch(() => {
        // ignore transient errors
      });
    return () => {
      active = false;
    };
  }, []);

  const onCreate = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const clean = name.trim() || 'Player';
    void createRoom(clean, avatar);
  };

  const onJoin = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleanCode = code.trim();
    if (!/^\d{5}$/.test(cleanCode)) return;
    void joinRoom(cleanCode, name.trim() || 'Player', avatar, false);
  };

  const onSpectate = () => {
    const cleanCode = code.trim();
    if (!/^\d{5}$/.test(cleanCode)) return;
    void joinRoom(cleanCode, name.trim() || 'Player', avatar, true);
  };

  return (
    <div className="flex flex-1 flex-col">
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center gap-8 px-4 py-6 sm:py-10 lg:grid lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:gap-12 lg:py-10">
        {/* Left hero column */}
        <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
          <p
            className="mb-4 font-mono text-[11px] font-semibold tracking-wider uppercase"
            style={{ color: 'var(--accent)' }}
          >
            Live Word Race · 1–8 Players
          </p>

          <h1
            className="font-mono-wordmark text-5xl font-bold tracking-tight sm:text-6xl"
            style={{ color: 'var(--text-primary)' }}
          >
            Ichnos
          </h1>

          <p
            className="mt-3 max-w-md text-sm leading-relaxed"
            style={{ color: 'var(--text-secondary)' }}
          >
            ἴχνος (<span className="italic">trace</span>) — same hidden word, same clock.
            <br />
            Your opponents&apos; color patterns are the only traces you get.
          </p>

          <p className="mt-2 font-mono text-sm font-semibold" style={{ color: 'var(--accent)' }}>
            Follow the traces. Find the word.
          </p>

          {/* Section label sits outside the box in 11px mono uppercase */}
          <div className="relative z-20 mt-6 w-full max-w-md text-left">
            <p
              className="mb-1.5 font-mono text-[11px] font-semibold tracking-wider uppercase"
              style={{ color: 'var(--text-muted)' }}
            >
              Player Profile
            </p>
            <div className="surface-panel p-4">
              {room !== null && (
                <div className="mb-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigate(`/r/${room.code}`);
                    }}
                    className="btn-secondary flex h-8 min-w-0 flex-1 items-center justify-between gap-2 px-3 text-xs focus-visible:outline-2"
                  >
                    <span className="truncate font-mono">Room {room.code}</span>
                    <span className="shrink-0">Return</span>
                  </button>
                  <button
                    type="button"
                    onClick={leaveRoom}
                    aria-label={`Leave room ${room.code}`}
                    className="btn-quiet h-8 shrink-0 px-2.5 text-xs focus-visible:outline-2"
                    style={{ color: '#f87171' }}
                  >
                    Leave
                  </button>
                </div>
              )}

              <form onSubmit={onCreate} className="flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <AvatarPicker value={avatar} onChange={setAvatar} />
                  <input
                    type="text"
                    value={name}
                    maxLength={20}
                    onChange={(e) => {
                      setName(e.target.value);
                    }}
                    placeholder="Enter your name"
                    aria-label="Callsign"
                    className="h-11 min-w-0 flex-1 rounded-[4px] border px-3 text-sm focus:outline-none"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-input)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>

                <button
                  type="submit"
                  className="btn-primary h-11 w-full px-4 text-sm focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  Create room
                </button>
              </form>

              <div className="my-4 flex items-center gap-3">
                <div className="h-px flex-1" style={{ backgroundColor: 'var(--border-subtle)' }} />
                <span
                  className="font-mono text-[10px] tracking-widest uppercase"
                  style={{ color: 'var(--text-muted)' }}
                >
                  or join
                </span>
                <div className="h-px flex-1" style={{ backgroundColor: 'var(--border-subtle)' }} />
              </div>

              <form onSubmit={onJoin} className="flex flex-col gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{5}"
                  value={code}
                  maxLength={5}
                  onChange={(e) => {
                    setCode(e.target.value.replace(/\D/g, '').slice(0, 5));
                  }}
                  placeholder="5-DIGIT CODE"
                  aria-label="5-digit room code"
                  className="h-11 w-full rounded-[4px] border px-3 text-center font-mono text-sm tracking-[0.25em] focus:outline-none"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-input)',
                    color: 'var(--text-primary)',
                  }}
                />
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="submit"
                    disabled={code.length !== 5}
                    className="btn-secondary h-11 px-4 text-sm focus-visible:outline-2"
                  >
                    Join
                  </button>
                  <button
                    type="button"
                    disabled={code.length !== 5}
                    onClick={onSpectate}
                    className="btn-secondary h-11 px-4 text-sm focus-visible:outline-2"
                  >
                    Spectate
                  </button>
                </div>
              </form>
            </div>
          </div>

          <p className="mt-5 font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
            TIE EPSILON <strong style={{ color: 'var(--text-primary)' }}>±0.05</strong>
            {' · '}REVEAL <strong style={{ color: 'var(--text-primary)' }}>Instant</strong>
            {' · '}FAIRNESS <strong style={{ color: 'var(--text-primary)' }}>SHA-256</strong>
          </p>

          {uniqueVisitors !== null && (
            <p
              className="mt-3 inline-flex items-center gap-2 font-mono text-xs tabular-nums"
              style={{ color: 'var(--text-secondary)' }}
            >
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: 'var(--accent)' }}
              />
              <span>
                <strong style={{ color: 'var(--text-primary)' }}>
                  {uniqueVisitors.toLocaleString()}
                </strong>{' '}
                unique {uniqueVisitors === 1 ? 'player' : 'players'} visited
              </span>
            </p>
          )}
        </div>

        {/* Right connected preview column (desktop only) */}
        <div className="hidden w-full lg:block">
          <HeroPreview />
        </div>
      </main>
      <BottomTraceGraphic />
    </div>
  );
}
