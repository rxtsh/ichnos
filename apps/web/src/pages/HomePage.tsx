import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { AvatarPicker } from '../components/AvatarPicker.js';
import { BottomTraceGraphic } from '../components/BottomTraceGraphic.js';
import { HeroPreview } from '../components/HeroPreview.js';
import { navigate } from '../lib/router.js';
import { useGameStore, loadSavedPlayerName } from '../store/game-store.js';

const HIGHLIGHTS = [
  { label: 'TIE EPSILON', value: '±0.05' },
  { label: 'REVEAL', value: 'Instant' },
  { label: 'FAIRNESS', value: 'SHA-256' },
] as const;

export function HomePage() {
  const [name, setName] = useState(() => loadSavedPlayerName());
  const [code, setCode] = useState('');
  const room = useGameStore((s) => s.room);
  const avatar = useGameStore((s) => s.avatar);
  const setAvatar = useGameStore((s) => s.setAvatar);
  const createRoom = useGameStore((s) => s.createRoom);
  const joinRoom = useGameStore((s) => s.joinRoom);
  const leaveRoom = useGameStore((s) => s.leaveRoom);

  const prevRoomRef = useRef(room);

  useEffect(() => {
    // Redirect only when a room is newly created/joined — not when returning home via the logo.
    if (prevRoomRef.current === null && room !== null) {
      navigate(`/r/${room.code}`);
    }
    prevRoomRef.current = room;
  }, [room]);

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
          <div
            className="mb-4 inline-flex items-center gap-2 rounded-full border px-3 py-1 font-mono text-[11px] font-semibold tracking-wider uppercase"
            style={{
              borderColor: 'var(--accent-border)',
              backgroundColor: 'var(--accent-soft)',
              color: 'var(--accent)',
            }}
          >
            <span
              className="h-1.5 w-1.5 rounded-full animate-pulse"
              style={{ backgroundColor: 'var(--accent)' }}
              aria-hidden="true"
            />
            Live Word Race · 1–8 Players
          </div>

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

          {/* Action card */}
          <div className="surface-card relative z-20 mt-6 w-full max-w-md rounded-2xl p-5">
            {room !== null && (
              <div className="mb-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigate(`/r/${room.code}`);
                  }}
                  className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition hover:opacity-90 focus-visible:outline-2"
                  style={{
                    borderColor: 'var(--accent-border)',
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent)',
                  }}
                >
                  <span className="truncate">Active room: {room.code}</span>
                  <span className="shrink-0">Return →</span>
                </button>
                <button
                  type="button"
                  onClick={leaveRoom}
                  aria-label={`Leave room ${room.code}`}
                  className="shrink-0 rounded-xl border px-3 py-2 text-xs font-semibold transition hover:opacity-90 focus-visible:outline-2"
                  style={{
                    borderColor: 'rgba(239, 68, 68, 0.45)',
                    backgroundColor: 'rgba(239, 68, 68, 0.12)',
                    color: '#f87171',
                  }}
                >
                  Leave
                </button>
              </div>
            )}

            <form onSubmit={onCreate} className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5 text-left text-xs">
                <span
                  className="font-mono text-[11px] font-semibold tracking-wider uppercase"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Player Profile
                </span>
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
                    className="h-[42px] min-w-0 flex-1 rounded-lg border px-3 text-sm transition focus:outline-none"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--bg-input)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
              </div>

              <button
                type="submit"
                className="accent-btn w-full rounded-xl px-4 py-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                Create Room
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
                className="w-full rounded-lg border px-3 py-2.5 text-center font-mono text-sm tracking-[0.25em] transition focus:outline-none"
                style={{
                  borderColor: 'var(--border-strong)',
                  backgroundColor: 'var(--bg-input)',
                  color: 'var(--text-primary)',
                }}
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="submit"
                  disabled={code.length !== 5}
                  className="rounded-xl border px-4 py-2.5 text-sm font-semibold transition hover:opacity-90 focus-visible:outline-2 disabled:opacity-40"
                  style={{
                    borderColor: 'var(--border-strong)',
                    backgroundColor: 'var(--bg-input)',
                    color: 'var(--text-primary)',
                  }}
                >
                  Join
                </button>
                <button
                  type="button"
                  disabled={code.length !== 5}
                  onClick={onSpectate}
                  className="rounded-xl border px-4 py-2.5 text-sm font-semibold transition hover:opacity-90 focus-visible:outline-2 disabled:opacity-40"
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

          {/* Minimal gaming telemetry strip */}
          <div className="mt-5 flex flex-wrap justify-center gap-2 lg:justify-start">
            {HIGHLIGHTS.map((h) => (
              <div
                key={h.label}
                className="flex items-center gap-2 rounded-lg border px-2.5 py-1.5 font-mono text-[11px]"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface)',
                }}
              >
                <span style={{ color: 'var(--text-muted)' }}>{h.label}</span>
                <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                  {h.value}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Right floating preview column (desktop only) */}
        <div className="hidden w-full lg:block">
          <HeroPreview />
        </div>
      </main>
      <BottomTraceGraphic />
    </div>
  );
}
