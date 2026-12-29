import { navigate } from '../lib/router.js';

export function HowToPlayPage() {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-5 px-4 py-8 text-sm text-zinc-300">
      <div className="flex items-center justify-between">
        <h1 className="font-mono-wordmark text-3xl font-bold text-zinc-100">How to play ichnos</h1>
        <button
          type="button"
          onClick={() => {
            navigate('/');
          }}
          className="rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-200 hover:border-zinc-500"
        >
          Back
        </button>
      </div>

      <p>
        <strong>ichnos</strong> (Greek <em>ἴχνος</em>, “trace, track”) is a real-time multiplayer
        word race. Every player in the room races against the{' '}
        <strong>same hidden 5-letter word</strong> and the <strong>same clock</strong>.
      </p>

      <section className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
        <h2 className="mb-2 text-xs font-semibold tracking-wider text-zinc-400 uppercase">
          Color Traces
        </h2>
        <ul className="space-y-2 text-xs">
          <li className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded bg-[#0D9488] font-bold text-white">
              C
            </span>
            <span>Exact letter in the exact spot (blue ● in colorblind mode).</span>
          </li>
          <li className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded bg-[#F59E0B] font-bold text-white">
              P
            </span>
            <span>Letter is in the word, wrong spot (orange ▲ in colorblind mode).</span>
          </li>
          <li className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded bg-[#3F3F46] font-bold text-white">
              A
            </span>
            <span>Letter is not in the word (zinc ■ in colorblind mode).</span>
          </li>
        </ul>
        <p className="mt-3 text-xs text-zinc-400">
          Opponents only ever see your <strong>colors</strong> after the room&apos;s reveal delay
          (default 4s) — never your letters until the round settles.
        </p>
      </section>

      <section className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
        <h2 className="mb-2 text-xs font-semibold tracking-wider text-zinc-400 uppercase">
          Scoring & Tiebreaks
        </h2>
        <p className="mb-2 text-xs text-zinc-400">
          1st: 10 pts · 2nd: 7 · 3rd: 5 · 4th: 3 · 5th: 2 · 6th+: 1 · DNF: 0.
        </p>
        <p className="text-xs text-zinc-400">
          Solves within <strong>100ms</strong> share a tie bucket (fewer guesses wins inside the
          bucket; equal guesses share placement). Series ties break on cumulative solve time (DNF =
          300s), then total accepted guesses.
        </p>
      </section>

      <section className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
        <h2 className="mb-2 text-xs font-semibold tracking-wider text-zinc-400 uppercase">
          Fairness & Commit–Reveal
        </h2>
        <p className="text-xs text-zinc-400">
          Ranking uses server receive time minus a clamped RTT credit (min of last 5 pings ÷ 2,
          capped at 150ms). Each round publishes a SHA-256 commitment at start and reveals the word
          + salt at settlement so your browser verifies the word was never changed mid-round.
        </p>
      </section>
    </main>
  );
}
