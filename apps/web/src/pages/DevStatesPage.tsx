import type { ProjectedRoomState } from '@ichnos/protocol';
import { Board } from '../components/Board.js';
import { Keyboard } from '../components/Keyboard.js';
import { OpponentsRail } from '../components/OpponentsRail.js';
import { QuotaPips, TeamTurnBanner } from '../components/TeamTurnBanner.js';
import { useGameStore } from '../store/game-store.js';

const MOCK_ROWS = [
  {
    word: 'SLATE',
    pattern: ['A', 'A', 'P', 'A', 'C'] as const,
    receivedAt: 1000,
    submitterId: 'mara',
  },
  {
    word: 'TRACE',
    pattern: ['A', 'P', 'A', 'A', 'C'] as const,
    receivedAt: 2000,
    submitterId: 'juno_f',
  },
] as const;

const MOCK_NAMES = new Map([
  ['mara', 'mara'],
  ['juno_f', 'juno_f'],
  ['kai', 'kai'],
  ['aria', 'aria'],
]);

const MOCK_ROOM: ProjectedRoomState = {
  roomId: 'dev',
  code: '12345',
  phase: 'ROUND_LIVE',
  hostId: 'juno_f',
  settings: {
    mode: 'team',
    rounds: 3,
    difficulty: 'standard',
    hints: 'on',
    hardMode: false,
    suddenDeathS: 120,
    turnTimeoutS: 30,
  },
  players: [
    {
      playerId: 'juno_f',
      name: 'juno_f',
      presence: 'connected',
      role: 'player',
      joinedAt: 1,
      teamId: 'team_a',
    },
    {
      playerId: 'mara',
      name: 'mara',
      presence: 'connected',
      role: 'player',
      joinedAt: 2,
      teamId: 'team_a',
    },
    {
      playerId: 'kai',
      name: 'kai',
      presence: 'connected',
      role: 'player',
      joinedAt: 3,
      teamId: 'team_b',
    },
    {
      playerId: 'aria',
      name: 'aria',
      presence: 'connected',
      role: 'player',
      joinedAt: 4,
      teamId: 'team_b',
    },
  ],
  you: { playerId: 'juno_f', role: 'player', rttCreditMs: 18, teamId: 'team_a' },
  series: {
    dictVersion: 'dev',
    roundCount: 3,
    current: 0,
    teams: [
      {
        teamId: 'team_a',
        label: 'Slate Ravens',
        members: ['juno_f', 'mara'],
        caps: { juno_f: 3, mara: 3 },
        roundOneOrder: ['mara', 'juno_f'],
      },
      {
        teamId: 'team_b',
        label: 'Amber Foxes',
        members: ['kai', 'aria'],
        caps: { kai: 3, aria: 3 },
        roundOneOrder: ['kai', 'aria'],
      },
    ],
    rounds: [
      {
        index: 0,
        commitment: 'dev',
        startedAt: 0,
        hardEndsAt: 240_000,
        players: {},
        teams: {
          team_a: {
            teamId: 'team_a',
            label: 'Slate Ravens',
            members: ['mara', 'juno_f'],
            status: 'racing',
            revealedPatterns: MOCK_ROWS.map((r) => r.pattern),
            totalRows: 2,
            board: MOCK_ROWS,
            quotas: {
              mara: { cap: 3, used: 1, skipped: 0 },
              juno_f: { cap: 3, used: 1, skipped: 0 },
            },
            turnOrder: ['mara', 'juno_f'],
            activeTurnIndex: 1,
            activePlayerId: 'juno_f',
            turnEndsAt: Date.now() + 24_300,
            points: 0,
          },
          team_b: {
            teamId: 'team_b',
            label: 'Amber Foxes',
            members: ['kai', 'aria'],
            status: 'racing',
            revealedPatterns: [['A', 'P', 'A', 'A', 'A']],
            totalRows: 1,
            quotas: {
              kai: { cap: 3, used: 1, skipped: 0 },
              aria: { cap: 3, used: 0, skipped: 0 },
            },
            turnOrder: ['kai', 'aria'],
            activeTurnIndex: 1,
            activePlayerId: 'aria',
            turnEndsAt: Date.now() + 18_700,
            points: 0,
          },
        },
      },
    ],
  },
  seq: 1,
};

const noop = () => {
  // static gallery
};

export function DevStatesPage() {
  const paletteId = useGameStore((s) => s.paletteId);

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8">
      <div>
        <p className="font-mono text-[11px] uppercase" style={{ color: 'var(--text-muted)' }}>
          /dev/states
        </p>
        <h1
          className="font-mono-wordmark text-2xl font-bold"
          style={{ color: 'var(--text-primary)' }}
        >
          Team Mode Turn States
        </h1>
      </div>

      <section>
        <p
          className="mb-1.5 font-mono text-[11px] font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Turn States
        </p>
        <div className="surface-panel grid gap-4 p-5 sm:grid-cols-2">
          <div className="space-y-2">
            <p className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
              Active turn (your turn)
            </p>
            <TeamTurnBanner
              isYourTurn
              activeName="juno_f"
              remainingMs={24_300}
              status="racing"
              teamLabel="Slate Ravens"
            />
          </div>
          <div className="space-y-2">
            <p className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
              Waiting on teammate
            </p>
            <TeamTurnBanner
              isYourTurn={false}
              activeName="mara"
              remainingMs={16_800}
              status="racing"
              teamLabel="Slate Ravens"
            />
          </div>
          <div className="space-y-2">
            <p className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
              Solved team banner
            </p>
            <TeamTurnBanner
              isYourTurn={false}
              activeName="juno_f"
              remainingMs={0}
              status="solved"
              teamLabel="Slate Ravens"
              solvedByName="juno_f"
            />
          </div>
          <div className="space-y-2">
            <p className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
              Quota pips (ink only)
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <QuotaPips quota={{ cap: 3, used: 0, skipped: 0 }} />
              <QuotaPips quota={{ cap: 3, used: 2, skipped: 0 }} />
              <QuotaPips quota={{ cap: 3, used: 3, skipped: 0 }} />
              <QuotaPips quota={{ cap: 2, used: 1, skipped: 1 }} />
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-[240px_1fr]">
        <OpponentsRail room={MOCK_ROOM} />
        <div className="flex flex-col items-center gap-4">
          <Board
            rows={MOCK_ROWS}
            currentInput="CR"
            pendingWord={null}
            paletteId={paletteId}
            showSubmitter
            playerNames={MOCK_NAMES}
          />
          <Keyboard
            rows={MOCK_ROWS}
            disabled
            lockedLabel="waiting for mara"
            onChar={noop}
            onBackspace={noop}
            onEnter={noop}
          />
        </div>
      </section>
    </main>
  );
}
