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
          How to play Ichnos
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
        <strong style={{ color: 'var(--text-primary)' }}>Ichnos</strong> (Greek <em>ἴχνος</em>,
        “trace, track”) is a real-time multiplayer word race. Every player in the room races against
        the <strong style={{ color: 'var(--text-primary)' }}>same hidden 5-letter word</strong> and
        the <strong style={{ color: 'var(--text-primary)' }}>same clock</strong>.
      </p>

      <section className="surface-card rounded-2xl p-4">
        <h2
          className="mb-2.5 font-mono text-xs font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Rooms & Roles
        </h2>
        <ul className="list-disc space-y-1.5 pl-4 text-xs">
          <li>
            <strong>1–8 players</strong> per room (solo play allowed) with{' '}
            <strong>5-digit numeric room codes</strong>.
          </li>
          <li>
            Join as a <strong>player</strong> or click <strong>Spectate</strong> to watch live.
            Mid-series joiners automatically enter as spectators and are excluded from scoring and
            round-end conditions.
          </li>
          <li>
            Every room closes automatically after <strong>5 minutes of inactivity</strong> (live
            countdown shown in the lobby).
          </li>
          <li>
            Refreshing the page automatically rejoins your active room without re-entering your
            name. Disconnects give a <strong>60s reconnect grace window</strong>; round timers never
            pause.
          </li>
        </ul>
      </section>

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
            <span>Exact letter in the exact spot.</span>
          </li>
          <li className="flex items-center gap-2">
            <span
              className="inline-flex h-6 w-6 items-center justify-center rounded font-bold text-white"
              style={{ backgroundColor: palette.P.hex }}
            >
              P
            </span>
            <span>Letter is in the word, wrong spot.</span>
          </li>
          <li className="flex items-center gap-2">
            <span
              className="inline-flex h-6 w-6 items-center justify-center rounded font-bold text-white"
              style={{ backgroundColor: palette.A.hex }}
            >
              A
            </span>
            <span>Letter is not in the word.</span>
          </li>
        </ul>
        <p className="mt-3 text-xs" style={{ color: 'var(--text-muted)' }}>
          Opponents and spectators see your <strong>colors instantly</strong> after each accepted
          guess — never your letters until the round settles. Match timelines also show color stamps
          and guess timing only, never other players&apos; guessed words.
        </p>
      </section>

      <section className="surface-card rounded-2xl p-4">
        <h2
          className="mb-2.5 font-mono text-xs font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Match Flow & Host Controls
        </h2>
        <ul className="list-disc space-y-1.5 pl-4 text-xs">
          <li>
            <strong>6 guesses max</strong> per round. Invalid, duplicate, or hard-mode-violating
            guesses burn nothing.
          </li>
          <li>
            Host configures <strong>Rounds</strong> (1, 3, or 5), <strong>Sudden Death</strong>{' '}
            (default 2m / 120s, or 60s, 45s, 30s, off), and <strong>Hard Mode</strong> in the lobby.
          </li>
          <li>
            Each game starts with a quick <strong>3-second countdown</strong>. After a round ends,
            only the host advances to the next round or podium.
          </li>
          <li>
            A round ends when all players finish, when <strong>sudden death</strong> expires
            (triggered by the first solve <em>or</em> more than half of players running out of
            guesses), or at the <strong>240s hard cap</strong>.
          </li>
          <li>
            <strong>Vote kick:</strong> if all other connected players vote to kick an AFK player,
            they are removed from the game.
          </li>
          <li>
            After a series finishes, the host can restart back to the lobby while keeping the
            room&apos;s <strong>match history</strong>.
          </li>
        </ul>
      </section>

      <section className="surface-card rounded-2xl p-4">
        <h2
          className="mb-2.5 font-mono text-xs font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Scoring (v2)
        </h2>
        <p className="mb-2 text-xs">
          Every solve scores <strong>0–100</strong>: half from guesses used and half from speed
          against a frozen per-round par time:
        </p>
        <div
          className="mb-2.5 rounded-lg border px-3 py-2 font-mono text-[11px]"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-input)',
            color: 'var(--text-primary)',
          }}
        >
          score = 0.5 × [100 × (7 − guesses) / 6] + 0.5 × [100 / (1 + elapsed / par)]
        </div>
        <ul className="list-disc space-y-1.5 pl-4 text-xs" style={{ color: 'var(--text-muted)' }}>
          <li>
            <strong>Par times:</strong> Easy = <strong>75s</strong>, Medium = <strong>90s</strong>,
            Hard = <strong>120s</strong> (1 round: medium · 3: easy, medium, medium · 5: easy,
            medium, medium, hard, hard).
          </li>
          <li>
            One fewer guess is worth a flat <strong>+8.33 pts</strong>. At par time, the time score
            is <strong>50.00</strong>.
          </li>
          <li>
            <strong>DNF = 0 pts</strong> (exhausted, cutoff, or abandoned). No partial credit.
          </li>
          <li>
            <strong>Ties & ranking:</strong> scores within <strong>±0.05 pts</strong> share
            placement (competition ranking: 1, 1, 3). Series total is the sum of round scores; ties
            break on cumulative elapsed time (each DNF counts as <strong>300s</strong>), then total
            guesses, then shared victory.
          </li>
        </ul>
      </section>

      <section className="surface-card rounded-2xl p-4">
        <h2
          className="mb-2 font-mono text-xs font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Fairness & Commit–Reveal
        </h2>
        <p className="text-xs">
          Ranking uses server receive time minus a clamped RTT credit (minimum of the last 5 pings ÷
          2, capped at <strong>150ms</strong>). Each round publishes a SHA-256 commitment at start
          and reveals the word + salt at settlement so your browser verifies the answer was never
          changed mid-round.
        </p>
      </section>
    </main>
  );
}
