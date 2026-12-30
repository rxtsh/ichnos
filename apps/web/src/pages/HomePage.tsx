import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { AvatarPicker } from '../components/AvatarPicker.js';
import { HeroPreview } from '../components/HeroPreview.js';
import { Button } from '../components/ui/Button.js';
import { IconArrowRight, IconEye } from '../components/ui/Icons.js';
import { Input } from '../components/ui/Input.js';
import { navigate } from '../lib/router.js';
import { loadSavedPlayerName, useGameStore } from '../store/game-store.js';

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
    <main className="mx-auto grid w-full max-w-5xl items-center gap-12 px-5 py-12 sm:py-16 lg:grid-cols-[1.15fr_0.85fr] lg:gap-16 lg:py-24">
      <div className="mx-auto w-full max-w-md lg:mx-0">
        {room !== null && (
          <button
            type="button"
            onClick={() => {
              navigate(`/r/${room.code}`);
            }}
            className="ui-focus mb-6 flex w-full items-center justify-between rounded-md border px-3.5 py-2 text-xs font-semibold transition hover:opacity-90"
            style={{
              borderColor: 'var(--accent-border)',
              backgroundColor: 'var(--accent-soft)',
              color: 'var(--accent)',
            }}
          >
            <span className="font-mono-num">Active room #{room.code}</span>
            <span className="inline-flex items-center gap-1">
              Return <IconArrowRight size={13} />
            </span>
          </button>
        )}

        <h1
          className="font-display text-5xl leading-[0.95] font-black tracking-[-0.04em] sm:text-6xl"
          style={{ color: 'var(--text-primary)' }}
        >
          Ichnos
        </h1>
        <p className="mt-3 text-base leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          Same five-letter word. Same clock. Your opponents&apos; colors are the only traces you
          get.
        </p>

        {toast !== null && (
          <div
            role="alert"
            className="mt-5 rounded-md border px-3 py-2 text-xs font-medium"
            style={{
              borderColor: 'var(--danger-border)',
              backgroundColor: 'var(--danger-soft)',
              color: 'var(--danger)',
            }}
          >
            {toast}
          </div>
        )}

        <form
          onSubmit={onCreate}
          className="relative z-20 mt-8 border-t pt-6"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <label
            htmlFor="home-name"
            className="mb-2 block text-xs font-semibold"
            style={{ color: 'var(--text-secondary)' }}
          >
            Your name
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
              placeholder="Display name"
              className="h-10 min-w-0 flex-1"
            />
          </div>

          <Button type="submit" variant="primary" size="lg" className="mt-3 w-full">
            Create Room
          </Button>
        </form>

        <form
          onSubmit={onJoin}
          className="mt-6 border-t pt-6"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <label
            htmlFor="home-code"
            className="mb-2 block text-xs font-semibold"
            style={{ color: 'var(--text-secondary)' }}
          >
            Join by code
          </label>
          <div className="flex gap-2">
            <Input
              id="home-code"
              type="text"
              inputMode="numeric"
              pattern="[0-9]{5}"
              value={code}
              maxLength={5}
              onChange={(e) => {
                setCode(e.target.value.replace(/\D/g, '').slice(0, 5));
              }}
              placeholder="00000"
              aria-label="5-digit room code"
              className="font-mono-num h-10 min-w-0 flex-1 text-center tracking-[0.22em]"
            />
            <Button type="submit" variant="secondary" disabled={code.length !== 5}>
              Join
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={code.length !== 5}
              onClick={onSpectate}
              className="border"
              style={{ borderColor: 'var(--border-subtle)' }}
              aria-label="Spectate room"
            >
              <IconEye size={15} />
              <span className="hidden sm:inline">Watch</span>
            </Button>
          </div>
        </form>

        <div
          className="font-mono-num mt-8 flex flex-wrap gap-x-5 gap-y-1 text-[11px]"
          style={{ color: 'var(--text-muted)' }}
        >
          <span>1–8 players</span>
          <span>6 guesses</span>
          <span>Instant traces</span>
          <span>No signup</span>
        </div>
      </div>

      <div className="hidden w-full lg:block">
        <HeroPreview />
      </div>
    </main>
  );
}
