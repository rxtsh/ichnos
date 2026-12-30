import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { AvatarPicker } from '../components/AvatarPicker.js';
import { HeroPreview } from '../components/HeroPreview.js';
import { Button } from '../components/ui/Button.js';
import { IconArrowRight, IconEye } from '../components/ui/Icons.js';
import { Input } from '../components/ui/Input.js';
import { navigate } from '../lib/router.js';
import { loadSavedPlayerName, useGameStore } from '../store/game-store.js';

const HIGHLIGHTS = [
  { label: 'Players', value: '1–8' },
  { label: 'Reveal', value: 'Instant' },
  { label: 'Tie margin', value: '±0.05' },
] as const;

export function HomePage() {
  const [name, setName] = useState(() => loadSavedPlayerName());
  const [code, setCode] = useState('');
  const room = useGameStore((s) => s.room);
  const toast = useGameStore((s) => s.toast);
  const avatar = useGameStore((s) => s.avatar);
  const setAvatar = useGameStore((s) => s.setAvatar);
  const createRoom = useGameStore((s) => s.createRoom);
  const joinRoom = useGameStore((s) => s.joinRoom);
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
    void createRoom(name.trim() || 'Player', avatar);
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
    <main className="mx-auto grid w-full max-w-5xl items-center gap-12 px-5 py-12 sm:py-16 lg:grid-cols-[1.08fr_0.92fr] lg:gap-14 lg:py-20">
      <div className="mx-auto flex w-full max-w-md flex-col items-center text-center lg:mx-0 lg:items-start lg:text-left">
        <div
          className="mb-4 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold"
          style={{
            borderColor: 'var(--accent-border)',
            backgroundColor: 'var(--accent-soft)',
            color: 'var(--accent)',
          }}
        >
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: 'var(--accent)' }}
            aria-hidden="true"
          />
          Real-time multiplayer word race
        </div>

        <h1
          className="font-display text-5xl leading-[0.96] font-black tracking-[-0.04em] sm:text-6xl"
          style={{ color: 'var(--text-primary)' }}
        >
          Ichnos
        </h1>
        <p
          className="mt-3 max-w-md text-sm leading-relaxed sm:text-[15px]"
          style={{ color: 'var(--text-secondary)' }}
        >
          ἴχνος (<span className="italic">trace</span>) — same hidden five-letter word, same clock.
          Your opponents&apos; color patterns are the only traces you get.
        </p>

        {/* Elevated tactile room entry card */}
        <div className="ui-card relative z-20 mt-7 w-full rounded-2xl p-6 text-left">
          {room !== null && (
            <button
              type="button"
              onClick={() => {
                navigate(`/r/${room.code}`);
              }}
              className="ui-focus mb-4 flex w-full items-center justify-between rounded-lg border px-3.5 py-2.5 text-xs font-semibold transition hover:opacity-90"
              style={{
                borderColor: 'var(--accent-border)',
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
              }}
            >
              <span className="font-mono-num">Active room · {room.code}</span>
              <span className="inline-flex items-center gap-1">
                Return <IconArrowRight size={13} />
              </span>
            </button>
          )}

          {toast !== null && (
            <div
              role="alert"
              className="mb-4 rounded-lg border px-3 py-2 text-xs font-medium"
              style={{
                borderColor: 'var(--danger-border)',
                backgroundColor: 'var(--danger-soft)',
                color: 'var(--danger)',
              }}
            >
              {toast}
            </div>
          )}

          <form onSubmit={onCreate} className="flex flex-col gap-3">
            <label
              htmlFor="home-name"
              className="text-xs font-semibold"
              style={{ color: 'var(--text-secondary)' }}
            >
              Player profile
            </label>
            <div className="flex items-center gap-2">
              <AvatarPicker value={avatar} onChange={setAvatar} />
              <Input
                id="home-name"
                type="text"
                value={name}
                maxLength={20}
                onChange={(e) => {
                  setName(e.target.value);
                }}
                placeholder="Enter your name"
                className="h-10 min-w-0 flex-1 rounded-lg"
              />
            </div>

            <Button type="submit" variant="primary" size="lg" className="mt-1 w-full rounded-xl">
              Create Room
            </Button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1" style={{ backgroundColor: 'var(--border-subtle)' }} />
            <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
              or join with code
            </span>
            <div className="h-px flex-1" style={{ backgroundColor: 'var(--border-subtle)' }} />
          </div>

          <form onSubmit={onJoin} className="flex flex-col gap-2.5">
            <Input
              type="text"
              inputMode="numeric"
              pattern="[0-9]{5}"
              value={code}
              maxLength={5}
              onChange={(e) => {
                setCode(e.target.value.replace(/\D/g, '').slice(0, 5));
              }}
              placeholder="5-digit room code"
              aria-label="5-digit room code"
              className="font-mono-num h-10 w-full rounded-lg text-center tracking-[0.2em]"
            />
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="submit"
                variant="secondary"
                disabled={code.length !== 5}
                className="rounded-xl"
              >
                Join
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={code.length !== 5}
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

        {/* Structured stat strip */}
        <div className="mt-5 grid w-full grid-cols-3 gap-2.5">
          {HIGHLIGHTS.map((h) => (
            <div
              key={h.label}
              className="ui-panel flex flex-col items-center rounded-xl px-3 py-2.5 lg:items-start"
            >
              <span className="text-[10px] font-medium" style={{ color: 'var(--text-muted)' }}>
                {h.label}
              </span>
              <span
                className="font-mono-num mt-0.5 text-xs font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                {h.value}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="w-full">
        <HeroPreview />
      </div>
    </main>
  );
}
