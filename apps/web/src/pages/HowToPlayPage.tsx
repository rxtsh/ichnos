import { Button } from '../components/ui/Button.js';
import { IconArrowLeft } from '../components/ui/Icons.js';
import { getPalette } from '../lib/colors.js';
import { navigate } from '../lib/router.js';
import { useGameStore } from '../store/game-store.js';

export function HowToPlayPage() {
  const paletteId = useGameStore((s) => s.paletteId);
  const palette = getPalette(paletteId);

  return (
    <main
      className="mx-auto flex max-w-2xl flex-col gap-8 px-5 py-10 text-sm leading-relaxed"
      style={{ color: 'var(--text-secondary)' }}
    >
      <div
        className="flex items-end justify-between border-b pb-5"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div>
          <h1
            className="font-display text-3xl font-black tracking-[-0.03em]"
            style={{ color: 'var(--text-primary)' }}
          >
            Rules
          </h1>
          <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
            Ichnos (Greek <em>ἴχνος</em>, &ldquo;trace&rdquo;) — real-time multiplayer word race
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            navigate('/');
          }}
        >
          <IconArrowLeft size={14} />
          Back
        </Button>
      </div>

      <section className="space-y-3">
        <h2 className="font-display text-base font-bold" style={{ color: 'var(--text-primary)' }}>
          Color Traces
        </h2>
        <ul className="space-y-2.5 text-xs">
          <li className="flex items-center gap-3">
            <span
              className="tile-letter inline-flex h-7 w-7 items-center justify-center rounded-[3px] text-xs text-white"
              style={{ backgroundColor: palette.C.hex }}
            >
              C
            </span>
            <span>Exact letter in the exact spot.</span>
          </li>
          <li className="flex items-center gap-3">
            <span
              className="tile-letter inline-flex h-7 w-7 items-center justify-center rounded-[3px] text-xs text-white"
              style={{ backgroundColor: palette.P.hex }}
            >
              P
            </span>
            <span>Letter is in the word, wrong spot.</span>
          </li>
          <li className="flex items-center gap-3">
            <span
              className="tile-letter inline-flex h-7 w-7 items-center justify-center rounded-[3px] text-xs text-white"
              style={{ backgroundColor: palette.A.hex }}
            >
              A
            </span>
            <span>Letter is not in the word.</span>
          </li>
        </ul>
        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
          Opponents and spectators see your colors instantly after each accepted guess — never your
          letters until the round settles. Match timelines also show color stamps and guess timing
          only, never other players&apos; guessed words.
        </p>
      </section>

      <section className="space-y-2 border-t pt-6" style={{ borderColor: 'var(--border-subtle)' }}>
        <h2 className="font-display text-base font-bold" style={{ color: 'var(--text-primary)' }}>
          Rooms & Roles
        </h2>
        <ul className="list-disc space-y-1.5 pl-4 text-xs">
          <li>
            <strong>1–8 players</strong> per room (solo play allowed) with{' '}
            <strong>5-digit numeric room codes</strong>.
          </li>
          <li>
            Join as a <strong>player</strong> or click <strong>Watch / Spectate</strong> to view
            live. Mid-series joiners enter as spectators and are excluded from scoring and round-end
            conditions.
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

      <section className="space-y-2 border-t pt-6" style={{ borderColor: 'var(--border-subtle)' }}>
        <h2 className="font-display text-base font-bold" style={{ color: 'var(--text-primary)' }}>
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
            only the host advances to the next round or final standings.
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

      <section className="space-y-3 border-t pt-6" style={{ borderColor: 'var(--border-subtle)' }}>
        <h2 className="font-display text-base font-bold" style={{ color: 'var(--text-primary)' }}>
          Scoring
        </h2>
        <p className="text-xs">
          Every solve scores <strong>0–100</strong>: half from guesses used and half from speed
          against a frozen per-round par time.
        </p>
        <div
          className="font-mono-num rounded-md border px-3.5 py-2.5 text-[11px]"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-inset)',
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

      <section className="space-y-2 border-t pt-6" style={{ borderColor: 'var(--border-subtle)' }}>
        <h2 className="font-display text-base font-bold" style={{ color: 'var(--text-primary)' }}>
          Fairness
        </h2>
        <p className="text-xs">
          Ranking uses server receive time minus a clamped RTT credit (minimum of the last 5 pings ÷
          2, capped at <strong>150ms</strong>). Each round publishes a SHA-256 commitment at start
          and reveals the word + salt at settlement so outcomes cannot be changed mid-round.
        </p>
      </section>
    </main>
  );
}
