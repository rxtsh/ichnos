import { useEffect, useState } from 'react';
import { navigate } from '../lib/router.js';

interface ReplayEvent {
  readonly seq: number;
  readonly kind: string;
  readonly data: {
    readonly type?: string;
    readonly [key: string]: unknown;
  };
  readonly createdAt: number;
}

export function ReplayPage({ code }: { readonly code: string }) {
  const [events, setEvents] = useState<readonly ReplayEvent[]>([]);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/rooms/${code}/replay`)
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(res.status === 409 ? 'Series not complete yet.' : 'Replay not found.');
        }
        return (await res.json()) as { events: ReplayEvent[] };
      })
      .then((data) => {
        if (!active) return;
        setEvents(data.events);
        setIndex(Math.max(0, data.events.length - 1));
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load replay.');
      });
    return () => {
      active = false;
    };
  }, [code]);

  const current = events[index];

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-8">
      <div className="flex items-center justify-between">
        <h1
          className="font-mono-wordmark text-2xl font-bold"
          style={{ color: 'var(--text-primary)' }}
        >
          Replay · {code}
        </h1>
        <button
          type="button"
          onClick={() => {
            navigate('/');
          }}
          className="rounded-lg border px-3 py-1.5 text-xs font-medium transition hover:opacity-90"
          style={{
            borderColor: 'var(--border-strong)',
            backgroundColor: 'var(--bg-surface)',
            color: 'var(--text-primary)',
          }}
        >
          Back home
        </button>
      </div>

      {error !== null ? (
        <div
          className="surface-card rounded-2xl p-6 text-center text-sm"
          style={{ color: 'var(--text-muted)' }}
        >
          {error}
        </div>
      ) : events.length === 0 ? (
        <div
          className="surface-card rounded-2xl p-6 text-center text-sm"
          style={{ color: 'var(--text-muted)' }}
        >
          Loading replay events...
        </div>
      ) : (
        <div className="surface-card rounded-2xl p-4">
          <div
            className="mb-3 flex items-center justify-between text-xs"
            style={{ color: 'var(--text-muted)' }}
          >
            <span>
              Event {index + 1} / {events.length}
            </span>
            <span className="font-mono">seq {current?.seq ?? 0}</span>
          </div>

          <input
            type="range"
            min={0}
            max={Math.max(0, events.length - 1)}
            value={index}
            onChange={(e) => {
              setIndex(Number(e.target.value));
            }}
            aria-label="Replay event scrubber"
            className="w-full"
            style={{ accentColor: 'var(--accent)' }}
          />

          <pre
            className="mt-4 max-h-96 overflow-auto rounded-xl border p-3 font-mono text-xs"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-input)',
              color: 'var(--text-primary)',
            }}
          >
            {JSON.stringify(current, null, 2)}
          </pre>
        </div>
      )}
    </main>
  );
}
