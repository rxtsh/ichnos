# Ichnos

**ἴχνος** — Greek for *trace*: the mark left behind that lets you find what's hidden.

### Follow the traces. Find the word.

[![CI](https://img.shields.io/github/actions/workflow/status/USER/ichnos/ci.yml)](#)
[![License](https://img.shields.io/badge/license-MIT-blue)](#)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6)](#)

**[Live demo](#)** · **[Scoring](docs/SCORING.md)** · **[Team mode](docs/TEAM_MODE.md)** · **[Resilience](docs/RESILIENCE.md)**

<!-- screenshot: 2v2 mid-round — shared board, turn banner, quota pips, opponent rail -->

A real-time word race for private rooms. Everyone gets the same hidden word at
the same moment. You see your own letters; every other board is **colors only**
until the round settles.

---

## The problem this is built around

Because the answer is shared, a color pattern is one equation with two
unknowns — and most players open with CRANE, SLATE, or ADIEU. Assume the opener
and you can invert an opponent's first row into candidate answers without
spending a guess.

The first design hid information behind a reveal delay. That worked, but it
made the game about waiting.

**Ichnos now makes *actions* the scarce resource instead.** Every trace
publishes instantly — opponents and spectators alike. In team mode you get a
fixed number of guesses and you take them in turn. Information is free; the
ability to act on it is rationed.

---

## Team mode

The headline mode. Two teams, one word, **one shared board per team**.

Teammates see each other's letters live. Opponents see only colors. You have
six guesses between you and you spend them in rotation — so the question isn't
"can I solve it" but "do I burn a guess on information, or trust my teammate's
read and close it out?"

### Equal chances, enforced

| Format | Players | Shared pool | Guesses each | Rotation |
|---|---|---|---|---|
| **1v1** | 2 | 6 | 6 | single member |
| **2v2** | 4 | 6 | **3** | yes |
| **3v3** | 6 | 6 | **2** | yes |
| 4v4 | 8 | — | *unsupported* | 6 ÷ 4 = 1.5 |

Quotas must divide the pool exactly. Rather than give two players three guesses
and two players one — or inflate the pool and break the six-guess tension —
**4v4 is race-mode only.** The constraint is documented, not papered over.

Turn order is seeded and **rotates by one each round**, so nobody always opens.

### Turn rules

| Event | Effect |
|---|---|
| Accepted guess | quota consumed, turn advances |
| **Rejected guess** | **no advance, no quota lost** — a typo never costs your turn |
| Turn timeout (30s default) | turn passes, **quota preserved** |
| Reconnect before timeout | keeps the turn, remaining time unchanged |
| Out-of-turn submit | rejected, nothing consumed |

Teams race **in parallel**. Turn order is internal to each team; there's no
global sequence and no waiting on the other side.

### The one exception to equal caps

If a teammate abandons (60s grace expired), their **remaining quota transfers**
to the teammates still connected, split as evenly as possible. A short-handed
team stays playable instead of freezing on an absent player's turn. Every
transfer is logged as `quota.transferred` and shown in the UI.

### One visibility policy, not a second game

Team mode isn't a fork of the engine. It's a relationship matrix evaluated in
a single function:

| Relationship | Letters | Colors | Delay |
|---|---|---|---|
| Self | immediate | immediate | 0 |
| Teammate | immediate | immediate | 0 |
| Opponent | at settlement | immediate | 0 |
| Spectator | at settlement | immediate | 0 |

Race mode is the degenerate case: no teammates. Same reducer, same secret
store, same commit-reveal, same event log.

---

## Scoring

Every solve scores **0–100**. Half from guess efficiency, half from speed
against a **par time frozen at round start**. Failure scores zero.

```
guessScore = 100 × (7 − guessesUsed) / 6
timeScore  = 100 / (1 + elapsedMs / parMs)
finalScore = 0.5 × guessScore + 0.5 × timeScore
```

One fewer guess is always worth **+8.33 points**, flat. Time is smooth and
bounded — solving exactly at par gives 50 time points, faster gives more, no
cliff anywhere.

**Par times** (frozen per round, same for everyone):

| Tier | Race | Team |
|---|---|---|
| easy | 75s | 95s |
| medium | 90s | 115s |
| hard | 120s | 150s |

Team par is higher because turn rotation adds elapsed time. Modes never share
a benchmark.

### Neither factor automatically wins

Par 90s:

| Player | Guesses | Time | Guess | Time | **Final** |
|---|---|---|---|---|---|
| Alice | 3 | 60s | 66.67 | 60.00 | **63.33** |
| Bob | 4 | 30s | 50.00 | 75.00 | **62.50** |
| Charlie | 3 | 90s | 66.67 | 50.00 | **58.33** |

Bob was twice as fast as Alice but used one more guess — Alice edges it by
0.83. That tension is the whole design.

In team mode the **team** is the score subject: one board, one solve, one
score. `solvedBy` is recorded, but per-member contribution is a display stat,
never scored.

**Series:** fixed 3 rounds, all played, summed to a max of 300. Tiebreak:
total elapsed → total guesses. A DNF costs ~55+ points and is usually
unrecoverable. Finishing matters.

---

## Fairness

Four mechanisms, all measurable:

**1. Latency credit.** Ranking uses server receive time only, minus a
bounded credit so high ping doesn't cost you:

```
minRtt    = min(last 5 ping samples)        // min is hardest to inflate
credit    = clamp(minRtt / 2, 0, 150ms)     // the clamp is mandatory
elapsedMs = max(1, receivedAt − credit − roundStartedAt)
```

The cap prevents pong-stalling from farming credit. Residual unfairness is
~±75ms and is quantified in [FAIRNESS.md](docs/FAIRNESS.md) — not claimed solved.

**2. Tie epsilon.** Scores within **0.05** share placement (competition
ranking). Exact float equality would let network jitter pick winners.

**3. Commit–reveal.** Before each round the server publishes
`SHA256(word + ":" + salt)`; the salt is revealed at settlement. The client
verifies and shows `verified ✓`. Proof the word wasn't swapped mid-game.

**4. Replay-deterministic math.** The scoring curve uses only `+ − × ÷`.
No `Math.exp` or `Math.pow` — those are implementation-approximated in
ECMAScript and can differ across engines, which would break byte-for-byte
log replay. IEEE-754 basic arithmetic is correctly rounded and reproducible.

Par, weights, epsilon, and `scoringVersion` are frozen into the round, so
replaying the log regenerates every historical score exactly.

---

## Engineering

- **Pure event-sourced engine.** `reduce(state, event, ctx)` with zero I/O and
  an injected clock. Property-tested over generated streams including
  duplicates, out-of-order delivery, and disconnects. Log replay reproduces
  state byte-for-byte.
- **One visibility choke point.** Every outbound frame passes through
  `projectFor()`. A CI leak test subscribes cross-team and spectator sniffers
  to a full series and asserts no answer, salt, or out-of-team letter escapes
  before settlement.
- **Reconnection written by hand.** Per-room monotonic sequence numbers,
  replay-or-snapshot resume, idempotent command dedupe. Covers Wi-Fi→cellular
  handoff, iOS backgrounding, zombie half-open sockets, and mid-round deploys.
- **The lost-ack case.** If your winning guess lands but the ack drops, the
  retry returns the *original* timestamp, score, **and turn state**. A
  disconnect never costs you time, and never gifts you time.
- **Secrets outside the state tree.** The answer and salt live in a server-only
  store, never in `RoomState`. A snapshot structurally cannot leak.

---

## Stack

TypeScript monorepo · **Vite + React 19** · **Fastify 5 + `ws`** · Zod 4 ·
Drizzle + SQLite · Vitest 4 + fast-check + Playwright · k6 · Fly.io

No Next.js — the realtime surface is client-rendered from a socket, so SSR
buys nothing here and a custom server would forfeit Vercel anyway. Reasoning
in [ADR-0005](docs/adr/0005-why-not-nextjs.md). Raw `ws` over Socket.IO so
resync is owned code, not a library feature
([ADR-0002](docs/adr/0002-raw-ws-over-socketio.md)).

---

## Docs

[Scoring](docs/SCORING.md) · [Team mode](docs/TEAM_MODE.md) ·
[Fairness](docs/FAIRNESS.md) · [Resilience](docs/RESILIENCE.md) ·
[UI spec](docs/UI.md)

**ADRs:** [0001 Event log](docs/adr/0001-server-authoritative-event-log.md) ·
[0002 Raw WS](docs/adr/0002-raw-ws-over-socketio.md) ·
[0003 Scarcity model](docs/adr/0003-scarcity-model.md) ·
[0004 Rooms + SQLite](docs/adr/0004-in-memory-rooms-sqlite-log.md) ·
[0005 Why not Next.js](docs/adr/0005-why-not-nextjs.md)

---

## Limitations

Private rooms among friends — no cheat detection, and voice-chat collusion is
explicitly out of scope. Zero-delay race mode is more stall-prone than the
delayed design; sudden death (45s) and a hard cap (240s) bound it, and the
tradeoff is documented rather than hidden. Single instance; Redis fan-out and
Postgres are the next step. Latency fairness is bounded, not solved.
