import { getPalette } from '../lib/colors.js';
import { useGameStore } from '../store/game-store.js';

export function RulesContent() {
  const paletteId = useGameStore((s) => s.paletteId);
  const palette = getPalette(paletteId);

  return (
    <div className="flex flex-col gap-4 text-sm" style={{ color: 'var(--text-secondary)' }}>
      <p>
        <strong style={{ color: 'var(--text-primary)' }}>Ichnos</strong> (Greek <em>ἴχνος</em>,
        “trace, track”) is a real-time multiplayer word race. Every player in the room races against
        the <strong style={{ color: 'var(--text-primary)' }}>same hidden 5-letter word</strong> and
        the <strong style={{ color: 'var(--text-primary)' }}>same clock</strong>.
      </p>

      <section
        className="rounded-xl border p-4"
        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-input)' }}
      >
        <h3
          className="mb-2 font-mono text-xs font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Rooms & Roles
        </h3>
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

      <section
        className="rounded-xl border p-4"
        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-input)' }}
      >
        <h3
          className="mb-2 font-mono text-xs font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Color Traces
        </h3>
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

      <section
        className="rounded-xl border p-4"
        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-input)' }}
      >
        <h3
          className="mb-2 font-mono text-xs font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Match Flow & Host Controls
        </h3>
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

      <section
        className="rounded-xl border p-4"
        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-input)' }}
      >
        <h3
          className="mb-2 font-mono text-xs font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Team Mode (2, 4, or 6 Players)
        </h3>
        <ul className="list-disc space-y-1.5 pl-4 text-xs">
          <li>
            Two teams (<strong>TEAM ■</strong> and <strong>TEAM □</strong>) race in parallel on
            shared 6-guess boards: <strong>1v1</strong> (6 each), <strong>2v2</strong> (3 each), or{' '}
            <strong>3v3</strong> (2 each). <strong>4v4 is FFA-only</strong> (6 does not divide
            evenly).
          </li>
          <li>
            All teammates see the full shared board with letters immediately. Duplicate and
            hard-mode checks apply to the whole team board.
          </li>
          <li>
            Turns rotate within each team and shift by one each round.{' '}
            <strong>Rejected guesses never consume your turn or quota.</strong> Turn timeouts (20s /
            30s / 45s, default 30s) skip to the next teammate while preserving your remaining quota.
          </li>
          <li>
            <strong>Abandonment:</strong> if a teammate disconnects past the 60s grace window, their
            remaining guesses transfer as evenly as possible to teammates (remainder to earliest
            joined).
          </li>
        </ul>
      </section>

      <section
        className="rounded-xl border p-4"
        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-input)' }}
      >
        <h3
          className="mb-2 font-mono text-xs font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Scoring (v3)
        </h3>
        <p className="mb-2 text-xs">
          Every solve scores <strong>0–100</strong>: half from guesses used and half from speed
          against a frozen per-round par time (in team mode, one solve scores for the whole team):
        </p>
        <div
          className="mb-2.5 rounded-lg border px-3 py-2 font-mono text-[11px]"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-elevated)',
            color: 'var(--text-primary)',
          }}
        >
          score = 0.5 × [100 × (7 − guesses) / 6] + 0.5 × [100 / (1 + elapsed / par)]
        </div>
        <ul className="list-disc space-y-1.5 pl-4 text-xs" style={{ color: 'var(--text-muted)' }}>
          <li>
            <strong>FFA par times:</strong> Easy = <strong>75s</strong>, Medium ={' '}
            <strong>90s</strong>, Hard = <strong>120s</strong>.
          </li>
          <li>
            <strong>Team par times:</strong> Easy = <strong>95s</strong>, Medium ={' '}
            <strong>115s</strong>, Hard = <strong>150s</strong>.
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

      <section
        className="rounded-xl border p-4"
        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-input)' }}
      >
        <h3
          className="mb-2 font-mono text-xs font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Fairness & Commit–Reveal
        </h3>
        <p className="text-xs">
          Ranking uses server receive time minus a clamped RTT credit (minimum of the last 5 pings ÷
          2, capped at <strong>150ms</strong>). Each round publishes a SHA-256 commitment at start
          and reveals the word + salt at settlement so the answer can be independently audited as
          unchanged mid-round.
        </p>
      </section>
    </div>
  );
}
