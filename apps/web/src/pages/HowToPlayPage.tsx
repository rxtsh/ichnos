import { getPalette } from '../lib/colors.js';
import { navigate } from '../lib/router.js';
import { useGameStore } from '../store/game-store.js';

export function HowToPlayPage() {
  const paletteId = useGameStore((s) => s.paletteId);
  const palette = getPalette(paletteId);

  return (
    <main
      className="mx-auto flex max-w-2xl flex-col gap-5 px-4 py-8 text-sm"
      style={{ color: 'var(--text-secondary)' }}
    >
      <div className="flex items-center justify-between">
        <h1
          className="font-mono-wordmark text-3xl font-bold"
          style={{ color: 'var(--text-primary)' }}
        >
          How to play ichnos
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
          Back
        </button>
      </div>

      <p>
        <strong style={{ color: 'var(--text-primary)' }}>ichnos</strong> (Greek <em>ἴχνος</em>,
        “trace, track”) is a real-time multiplayer word race. Every player in the room races against
        the <strong style={{ color: 'var(--text-primary)' }}>same hidden 5-letter word</strong> and
        the <strong style={{ color: 'var(--text-primary)' }}>same clock</strong>.
      </p>

      <section className="surface-card rounded-2xl p-4">
        <h2
          className="mb-2.5 font-mono text-xs font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Color Traces
        </h2>
        <ul className="space-y-2 text-xs">
          <li className="flex items-center gap-2">
            <span
              className="inline-flex h-6 w-6 items-center justify-center rounded font-bold text-white"
              style={{ backgroundColor: palette.C.hex }}
            >
              C
            </span>
            <span>Exact letter in the exact spot ({palette.C.symbol} symbol in CB overlay).</span>
          </li>
          <li className="flex items-center gap-2">
            <span
              className="inline-flex h-6 w-6 items-center justify-center rounded font-bold text-white"
              style={{ backgroundColor: palette.P.hex }}
            >
              P
            </span>
            <span>
              Letter is in the word, wrong spot ({palette.P.symbol} symbol in CB overlay).
            </span>
          </li>
          <li className="flex items-center gap-2">
            <span
              className="inline-flex h-6 w-6 items-center justify-center rounded font-bold text-white"
              style={{ backgroundColor: palette.A.hex }}
            >
              A
            </span>
            <span>Letter is not in the word ({palette.A.symbol} symbol in CB overlay).</span>
          </li>
        </ul>
        <p className="mt-3 text-xs" style={{ color: 'var(--text-muted)' }}>
          Opponents only ever see your <strong>colors</strong> after the room&apos;s reveal delay
          (default 4s) — never your letters until the round settles.
        </p>
      </section>

      <section className="surface-card rounded-2xl p-4">
        <h2
          className="mb-2 font-mono text-xs font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Scoring & Tiebreaks
        </h2>
        <p className="mb-2 text-xs">
          1st: 10 pts · 2nd: 7 · 3rd: 5 · 4th: 3 · 5th: 2 · 6th+: 1 · DNF: 0.
        </p>
        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
          Solves within <strong>100ms</strong> share a tie bucket (fewer guesses wins inside the
          bucket; equal guesses share placement). Series ties break on cumulative solve time (DNF =
          300s), then total accepted guesses.
        </p>
      </section>

      <section className="surface-card rounded-2xl p-4">
        <h2
          className="mb-2 font-mono text-xs font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Fairness & Commit–Reveal
        </h2>
        <p className="text-xs">
          Ranking uses server receive time minus a clamped RTT credit (min of last 5 pings ÷ 2,
          capped at 150ms). Each round publishes a SHA-256 commitment at start and reveals the word
          + salt at settlement so your browser verifies the word was never changed mid-round.
        </p>
      </section>
    </main>
  );
}
