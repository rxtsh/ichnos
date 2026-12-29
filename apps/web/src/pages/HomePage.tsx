import { useEffect, useState, type SubmitEvent } from 'react';
import { navigate } from '../lib/router.js';
import { useGameStore } from '../store/game-store.js';

export function HomePage() {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const room = useGameStore((s) => s.room);
  const toast = useGameStore((s) => s.toast);
  const createRoom = useGameStore((s) => s.createRoom);
  const joinRoom = useGameStore((s) => s.joinRoom);

  useEffect(() => {
    if (room !== null) {
      navigate(`/r/${room.code}`);
    }
  }, [room]);

  const onCreate = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const clean = name.trim() || 'Player';
    void createRoom(clean);
  };

  const onJoin = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase();
    if (cleanCode.length !== 6) return;
    void joinRoom(cleanCode, name.trim() || 'Player');
  };

  return (
    <main className="mx-auto flex max-w-md flex-col gap-6 px-4 py-12">
      <div className="text-center">
        <h1 className="font-mono-wordmark text-5xl font-bold tracking-tight text-zinc-100">
          ichnos
        </h1>
        <p className="mt-2 text-xs text-zinc-400">
          ἴχνος (trace) — your opponents&apos; color patterns are the traces you follow to the
          hidden word.
        </p>
        <p className="mt-1 text-sm font-medium text-teal-400">Follow the traces. Find the word.</p>
      </div>

      {toast !== null && (
        <div
          role="alert"
          className="rounded-lg border border-amber-800 bg-amber-950/60 px-3 py-2 text-xs text-amber-200"
        >
          {toast}
        </div>
      )}

      <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-5">
        <form onSubmit={onCreate} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-zinc-400">Display name</span>
            <input
              type="text"
              value={name}
              maxLength={20}
              onChange={(e) => {
                setName(e.target.value);
              }}
              placeholder="Your name"
              className="rounded-md border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-teal-500 focus:outline-none"
            />
          </label>
          <button
            type="submit"
            className="w-full rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-500 focus-visible:outline-2 focus-visible:outline-teal-400"
          >
            Create Room
          </button>
        </form>

        <div className="my-4 border-t border-zinc-800" />

        <form onSubmit={onJoin} className="flex gap-2">
          <input
            type="text"
            value={code}
            maxLength={6}
            onChange={(e) => {
              setCode(e.target.value.toUpperCase());
            }}
            placeholder="ROOM CODE"
            aria-label="6-character room code"
            className="min-w-0 flex-1 rounded-md border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm tracking-widest text-zinc-100 uppercase placeholder-zinc-500 focus:border-teal-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={code.trim().length !== 6}
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-2 text-sm font-semibold text-zinc-100 hover:border-teal-500 focus-visible:outline-2 focus-visible:outline-teal-400 disabled:opacity-40"
          >
            Join
          </button>
        </form>
      </div>
    </main>
  );
}
