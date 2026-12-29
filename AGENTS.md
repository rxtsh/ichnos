# ICHNOS — Master Build Plan (Canonical)

> **ichnos** (ἴχνος, Greek: "trace, track") — a real-time multiplayer word race.
> Same word. Same clock. Your opponents' colors are the only traces you get.
> Tagline: **"Follow the traces. Find the word."**

This file is the single source of truth for the entire project. Do not deviate
from it without asking. Everything below is binding unless marked OPTIONAL.

---

## 1. Agent operating rules

- Work **one phase at a time** (§14). Create a task-list artifact for the current
  phase before writing code. Never start phase N+1 until every acceptance
  criterion of phase N demonstrably passes (show command output).
- After each phase: run `pnpm typecheck && pnpm lint && pnpm test`, produce a
  walkthrough artifact, and commit with a conventional-commit message
  (`feat(engine): ...`, `test(server): ...`).
- Ask before: adding any dependency not in §4, adding routes/events not in §10,
  or changing any rule in §6–§9.
- `packages/engine` is **pure**: zero runtime dependencies, no I/O, no
  `Date.now()`, no `setTimeout`, no randomness. Clock and secrets arrive via
  `ctx`. All state transitions are `reduce(state, event, ctx)`.
- TypeScript strict everywhere. No `any`, no non-null assertions, no
  `@ts-ignore`. Zod validation at every wire boundary.
- Write the test before the fix. Property tests before feature work in engine.
- **Never send the answer, the salt, or any player's guess letters to anyone
  but that player before `round.settled`.** All outbound frames pass through
  `projectFor()` (§11). The leak test (§15) must stay green at all times.
- Do not add features listed in §3 (non-goals). Do not gold-plate.
- Small modules, no god-components. If a file exceeds ~300 lines, split it.

---

## 2. What "senior quality" means here

Depth over breadth. The showcase is: a pure event-sourced engine with
property-based tests, a single visibility choke point with a leak test,
reconnection/idempotency written by hand (not delegated to Socket.IO), and
honest published load-test numbers. A reviewer should be able to read
`docs/adr/*` and understand every trade-off.

---

## 3. Non-goals (do not build)

Accounts/OAuth, matchmaking, ELO/ratings, tournaments, **cheat detection or
flagging of any kind** (rooms are invite-only among friends — trust is the
model), moderation beyond rate limits, i18n, custom dictionaries, bots,
Redis/multi-instance scaling, native mobile apps, spectator chat commands.

---

## 4. Stack (fixed)

| Layer | Choice |
|---|---|
| Monorepo | pnpm workspaces, TypeScript strict |
| Server | Node 22, Fastify 5, `ws` (raw WebSocket — resync is hand-written) |
| Validation | Zod, shared via `packages/protocol` |
| Web | React 19, Vite, Tailwind v4, Zustand, `motion` (tile flips) |
| Persistence | Drizzle ORM + SQLite (`better-sqlite3`), dev and prod (single machine, persistent volume). Schema kept Postgres-portable; migration path documented, not built |
| Tests | Vitest, fast-check, Playwright, axe-core |
| Load | k6 |
| Logs/metrics | pino (structured, correlation IDs), prom-client |
| Deploy | Single Fly.io machine, one multi-stage Dockerfile, same origin (Fastify serves the SPA — no CORS) |

### Repo layout

```
packages/protocol/   # zod schemas, command/event unions, PROTOCOL_VERSION, error codes
packages/engine/     # PURE reducer, scoring, wordle evaluation, invariants
packages/words/      # answer list, valid guesses, frequency tiers, seed-based selection, commit-reveal
apps/server/         # ws gateway, room actor, scheduler, event log, projection, metrics
apps/web/            # React client
docs/adr/            # decision records (§16)
docs/                # FAIRNESS.md, WORDS.md, LOADTEST.md (generated during phases)
```

---

## 5. Branding & legal guardrails

- Name: **ichnos**, lowercase wordmark, monospace font. Repo name `ichnos`.
- Never use "Wordle" in the product name, UI copy, or repo name. Describe it as
  a "real-time multiplayer word race". README may say "inspired by daily
  word-guessing games".
- **Do not copy NYT's palette or trade dress.** Default theme is dark
  (zinc-950 background) with: exact = teal `#0D9488`, present = amber `#F59E0B`,
  absent = zinc-700 `#3F3F46`. Colorblind alternate: blue `#2563EB` /
  orange `#EA580C` plus per-tile symbols (● exact, ▲ present, ■ absent).
- README opens with a two-line etymology note: ἴχνος = trace; opponents' color
  patterns are the traces you follow to the hidden word.
- Do not scrape or embed NYT's word lists. See §6.7 for sourcing rules.

---

## 6. Game rules (binding)

### 6.1 Series
- A game is a **series of exactly N rounds, all played** (no early clinch).
  N ∈ {1, 3, 5}, default **3**.
- 2–8 players per room. Room code: 6 chars Crockford base32 (exclude I, L, O, U).
- Every round uses a different word. Selection is deterministic from a
  32-byte series seed + round index (SHA-256-based PRNG), so log replay
  reconstructs it. No repeats within a series, across tiers.
- Difficulty tiers by round index: 3 rounds → `[easy, medium, medium]`;
  5 → `[easy, medium, medium, hard, hard]`; 1 → `[medium]`.
- Dictionary version is pinned per series and identical for all players.

### 6.2 Round
- 6 guesses max. Standard evaluation (§6.6). Rejected guesses burn nothing.
- Own board: letters + colors, immediately after server acceptance.
- Opponent boards: **colors only, never letters**, published `REVEAL_DELAY_MS`
  (default 4000) after the server accepts that guess.
- A solved player's winning word is never broadcast during the round. Their
  row shows all-exact; letters appear only at settlement.
- Round ends on the **first** of:
  1. every non-spectator player is finished (solved / exhausted / abandoned),
  2. sudden death: `SUDDEN_DEATH_S` (default 45) after the first solve,
  3. hard cap: `ROUND_HARD_CAP_S` = 240.
- Phase flow: `LOBBY → ROUND_READY (3s countdown) → ROUND_LIVE →
  ROUND_SETTLED (8s interstitial, host may skip) → next ROUND_READY |
  SERIES_COMPLETE`.

### 6.3 Scoring
- Placement: sort solves by `solveMs` ASC. Group into shared placements:
  a solver joins the current group iff `solveMs − groupAnchorMs ≤ 100` **and**
  `guessesUsed` equals the group's count; otherwise start a new group
  (anchor = first member). Fewer guesses wins inside a tie bucket.
- Competition ranking: shared placements get identical points; next group's
  placement = (players strictly ahead + 1).

  | Placement | 1 | 2 | 3 | 4 | 5 | 6+ | DNF |
  |---|---|---|---|---|---|---|---|
  | Points | 10 | 7 | 5 | 3 | 2 | 1 | 0 |

- DNF (abandoned, or racing when the round ends) = 0 points, always worse
  than any solve. No partial credit for greens.
- Series ranking: total points DESC → cumulative solve time ASC (each DNF
  round contributes 300s) → total accepted guesses ASC → shared victory.

### 6.4 Presence & roles
- Presence: `connected | reconnecting | abandoned`. Grace = 60s after socket
  loss. Round timers **never pause** for disconnects.
- Grace expiry → `abandoned`: board frozen (rendered dimmed), player counts as
  finished with DNF so rounds can end. Reconnect within grace → full resume.
  Reconnect after abandonment → spectator.
- Joining mid-series → **spectator**: sees patterns with `REVEAL_DELAY_MS +
  10s`, never letters before settlement, may chat/react, cannot guess, excluded
  from round-end conditions and scoring.
- Host migration: on host disconnect+grace expiry, host passes to the
  earliest-joined connected player. Original host does not reclaim.
- Room with zero connected sockets for 10 minutes → destroyed (log retained).

### 6.5 Settings (host only, LOBBY only)

| Setting | Values | Default |
|---|---|---|
| rounds | 1 / 3 / 5 | 3 |
| revealDelayMs | 0 / 2000 / 4000 / 8000 | 4000 |
| hardMode | on / off | off |
| suddenDeathS | 30 / 45 / 60 / off | 45 |
| colorblind | on / off | off (per-player display pref, anytime) |

Hard mode (server-enforced): every revealed exact tile must stay in place in
all later guesses; every revealed present letter must appear somewhere in all
later guesses. Violation → rejection, no row burned.

### 6.6 Evaluation algorithm (classic duplicate-letter bug — implement exactly)
Two passes over the guess:
1. Mark exact matches; decrement the answer's remaining letter counts.
2. Left-to-right, for each non-exact tile: mark present iff that letter has
   remaining count > 0, decrementing; else absent.

Required unit vectors (answer, guess → expected):
- `ABIDE`, `SPEED` → `[A, A, P, A, P]`
- `LLAMA`, `ALLOT` → `[P, C, P, A, A]`
- `ERASE`, `EERIE` → `[C, A, P, A, C]`

Plus exhaustive comparison against an independent reference implementation
over the full answer list × 500 sampled guesses.

### 6.7 Words
- `packages/words`: ~2,500 curated common 5-letter answers with frequency
  tiers; ~12,000 valid guesses from a public-domain source (e.g., SCOWL-derived).
- `docs/WORDS.md` must state exact provenance and license of every list.
  No NYT data. Commit the lists to the repo; `dictVersion` = content hash.
- Commit–reveal per round: `commitment = SHA256(word + ":" + salt)`, salt =
  16 random bytes hex. Commitment published at `round.started`; word + salt at
  `round.settled`. Client verifies and renders a "verified ✓" badge.

---

## 7. Time fairness (`docs/FAIRNESS.md`)

- Rank on **server receive time only**. Client timestamps drive animation, never ranking.
- Server sends `ping {t0}` every 5s; client replies `pong {t0}` immediately.
  `rtt = now − t0`. Keep the **minimum of the last 5 samples**.
- `credit = clamp(minRtt / 2, 0, 150ms)` — the clamp is mandatory.
- `solveMs = (receivedAt − credit) − roundStartedAt`.
- UI shows each player's ping, and the credit applied to your own solves.
- `docs/FAIRNESS.md` quantifies residual unfairness honestly. Never claim
  network latency is "solved".

---

## 8. Information design (the core mechanic)

All players share one answer, so a color pattern is one equation in two
unknowns. Common openers (CRANE, SLATE, ADIEU, RAISE) let an observer invert a
pattern into candidate answers for free.

- **Mitigation: fixed reveal delay.** Waiting for information costs race
  position. Delay is a room setting (§6.5).
- Rejected alternative (document in ADR-0003): row-locked reveal — it rewards
  stalling, which is anti-race.
- Explicitly out of scope, stated in README: friends colluding on voice chat,
  second devices, external solvers. Private rooms; trust model; no detection.

---

## 9. Canonical engine contract

```ts
// packages/engine — pure, deterministic
type Tile = 'C' | 'P' | 'A';                 // exact | present | absent
type Pattern = readonly [Tile, Tile, Tile, Tile, Tile];

type Phase = 'LOBBY' | 'ROUND_READY' | 'ROUND_LIVE' | 'ROUND_SETTLED' | 'SERIES_COMPLETE';
type Presence = 'connected' | 'reconnecting' | 'abandoned';
type RoundStatus = 'racing' | 'solved' | 'exhausted' | 'dnf';

interface GuessRow { word: string; pattern: Pattern; receivedAt: number; solveMs?: number }

interface PlayerRound {
  status: RoundStatus;
  rows: GuessRow[];          // guess words: visible ONLY to owner until settlement
  revealedRows: number;      // how many rows' patterns are public
  placement?: number; points: number;
}

interface RoundState {
  index: number;
  commitment: string;        // public
  startedAt: number; hardEndsAt: number; suddenDeathEndsAt?: number;
  players: Record<PlayerId, PlayerRound>;
  settled?: { word: string; salt: string; standings: Standing[] };
}

interface RoomState {
  roomId: string; code: string; phase: Phase; hostId: PlayerId;
  settings: Settings;
  players: Record<PlayerId, { name: string; presence: Presence; role: 'player' | 'spectator'; joinedAt: number }>;
  series?: { seed: string; dictVersion: string; roundCount: number; current: number; rounds: RoundState[] };
  seq: number;               // last assigned log index
}

interface Ctx {
  now: number;                              // injected clock
  secret?: { word: string; salt: string };  // server-only, for the live round
}

type ReduceResult = {
  state: RoomState;
  events: DomainEvent[];   // actor assigns seq, appends to log, fans out via projectFor
  timers: TimerOp[];       // schedule/cancel; fired timers re-enter as events
};

function reduce(state: RoomState, event: DomainEvent, ctx: Ctx): ReduceResult;
```

**Hard architectural rule:** the answer and salt **never enter `RoomState`**.
They live in a server-only secret store inside the room actor, rebuilt on boot
from `internal.*` log events (which `projectFor` never emits). A snapshot
therefore structurally cannot leak the answer.

Timer events (all flow through `reduce` as normal events → deterministic tests):
`timer.ready_end`, `timer.reveal_due {playerId,row}`, `timer.sudden_death_end`,
`timer.hard_cap`, `timer.settled_end`, `timer.grace_expired {playerId}`.

---

## 10. Wire protocol

**Endpoint:** `GET /ws`, subprotocol `ichnos.v1`. Same origin. Identity via
signed httpOnly cookie (`ichnos_sid`); per-room `resumeToken` (HMAC of
roomId+playerId) issued on join.

**Envelopes**
- server→client: `{ v: 1, seq, roomId, type, payload }` — `seq` = per-room
  monotonic log index, stable across reconnects.
- client→server: `{ v: 1, cmdId, type, payload }` — `cmdId` = client UUID.

### Commands
| Type | Payload | Notes |
|---|---|---|
| `room.create` | `{name}` | creator becomes host; private `room.created` with code, playerId, resumeToken, snapshot |
| `room.join` | `{code, name}` | mid-series → spectator with notice |
| `room.leave` | `{}` | |
| `player.rename` | `{name}` | lobby only, ≤20 chars |
| `settings.update` | partial settings | host + lobby only |
| `series.start` | `{}` | host; ≥2 connected non-spectators |
| `guess.submit` | `{roundIndex, guessId, word}` | roundIndex guards stale submissions |
| `chat.send` | `{text}` | ≤200 chars |
| `reaction.send` | `{emoji, targetPlayerId?}` | fixed set: 🔥 👏 😂 😱 💀 ❤️ |
| `resume` | `{roomId, resumeToken, lastSeq}` | |
| `request_snapshot` | `{}` | |
| `pong` | `{t0}` | |

### Events (visibility is binding)
| Event | Visibility | Payload notes |
|---|---|---|
| `snapshot` | private | projected full state + seq |
| `room.created` | private | code, resumeToken, snapshot |
| `player.joined` / `player.left` / `player.presence` | room | |
| `host.changed` / `settings.updated` | room | |
| `series.started` | room | dictVersion, roundCount |
| `round.started` | room | roundIndex, commitment, startedAt, hardEndsAt — **no word** |
| `guess.accepted` | **owner only** | letters + pattern + row + solveMs? |
| `guess.rejected` | **owner only** | code (§10 errors) |
| `pattern.revealed` | room | playerId, row, pattern — **no letters** |
| `player.solved` | room | row, solveMs, placement — **no letters** |
| `player.exhausted` | room | |
| `sudden_death.started` | room | endsAt |
| `round.settled` | room | word, salt, all boards (letters now public), standings |
| `series.completed` | room | final standings, all words |
| `chat.message` / `reaction.burst` | room | burst = `{emoji, count, targetPlayerId?}` |
| `replay` | private | events after lastSeq |
| `server.draining` | room | reconnectAfterMs |
| `ping` | private | t0 |
| `error` | private | code, message, retryable |
| `internal.*` | **never emitted** | e.g. `internal.round.secret {word, salt}` — log only |

### Resync & idempotency (hand-written — this is the showcase)
1. Client persists `lastSeq` per room (`ichnos:lastSeq:<roomId>`).
2. On open: `resume`. Server: retained log covers lastSeq → `replay`; else `snapshot`.
3. Client detects seq gaps → `request_snapshot`.
4. Server dedupes `cmdId` per player (retain last 64 with their responses).
   A retried `guess.submit` returns the original result; **never burns a second row**.
5. Commands processed **serially per room** (single actor, queued).
6. Backpressure: `bufferedAmount` over threshold → drop `reaction.burst` first,
   then chat; **never** drop `guess.*`, `round.*`, `series.*`, `snapshot`, `replay`.

### Rate limits (server-enforced)
Guesses 1/s · chat 5 per 10s · reactions 10/s (coalesced into `reaction.burst`
over 250ms windows) · joins 10/min/IP · max 8 players, max 500 rooms/instance.

### Error codes
`bad_length, not_in_dict, duplicate_guess, hard_mode_violation, round_not_live,
round_mismatch, rows_exhausted, already_finished, not_host, lobby_only,
rate_limited, room_full, room_not_found, invalid_payload, protocol_version`.

### HTTP
`GET /healthz` · `GET /metrics` (bearer token) · `GET /api/rooms/:code/summary`
(public: player count, phase — for link unfurls) · static SPA + `/r/:code`
meta-tag injection (OG image with room code).

---

## 11. Server architecture

```
ws gateway → room actor (serial queue per room)
                ├─ reduce(state, event, ctx) → {state, events, timers}
                ├─ scheduler: executes TimerOps; fired timers re-enter as events
                ├─ event log: append-only, SQLite, seq assigned here
                └─ fan-out: EVERY frame through projectFor(event, recipient, state)
```

- `projectFor()` is the **single visibility choke point**. No other code path
  may send frames. It strips: answer/salt pre-settlement, other players' guess
  words pre-settlement, all `internal.*`.
- Authoritative state in memory; on boot, replay logs of unfinished series
  (including `internal.*` to rebuild secrets). Finished rooms load lazily for replay view.
- Graceful deploy: SIGTERM → `server.draining` to all sockets → stop accepting
  → flush log → exit. Clients reconnect with backoff and resume.
- pino structured logs with `roomId` + `cmdId` correlation. prom-client:
  `rooms_active`, `sockets_connected`, `guess_ack_seconds` (histogram),
  `reveal_jitter_seconds`, `reducer_duration_seconds`, `log_append_seconds`.
- OTel spans: documented as next step, not built.

---

## 12. Client spec

**Routes:** `/` (create/join) · `/r/:code` (lobby → race → standings) ·
`/r/:code/replay` (post-series scrubber) · `/how-to-play`.

**Mobile-first layout (390×844 reference):** opponents rail on top — each
opponent is a pure-color 6×5 grid (~70×60px), name, ping, row count, solved
badge; horizontally scrollable for 8 players. Your interactive board below.
On-screen keyboard bottom. Chat in a swipe-up sheet. Desktop: opponents left,
board center, chat right.

**Required behaviors**
- Physical + on-screen keyboard; Enter submits, Backspace deletes; full
  keyboard navigation of every interactive element.
- Tile flip stagger ~250ms; complete `prefers-reduced-motion` path.
- ARIA live region announces **your own** row results only, never opponents'.
- Colorblind palette + symbol overlay (§5).
- Optimistic tile fill, cleanly rolled back on `guess.rejected`.
- Reconnect banner: `connecting → reconnecting → resynced (n events) → failed`.
  `visibilitychange` triggers socket health check + resume (mobile backgrounding).
- New opponent row → subtle pulse; solve → badge + short celebration.
- Sudden-death banner with countdown; your ping always visible; credit shown
  on your own results.
- `round.settled`: flip all boards to reveal letters + solve-time timeline +
  commit-reveal "verified ✓" badge.
- `series.completed`: podium, spoiler-free share text (emoji grid of own
  results), downloadable PNG share card (client canvas), replay scrubber.
- No signup. Anonymous session from a room link; QR code on lobby screen.

---

## 13. Edge cases (binding — test each one)

| # | Case | Required behavior |
|---|---|---|
| E1 | Duplicate / invalid / hard-mode-violating guess | rejected, no row burned |
| E2 | 6th guess solves | `solved`, not exhausted |
| E3 | Solve arrives exactly at sudden-death expiry | serial actor order decides; processed before timer event → counts |
| E4 | Pending reveal timers at settlement | cancel all; `round.settled` reveals everything |
| E5 | Retry same `cmdId` ×5 | exactly one row consumed, identical responses |
| E6 | Stale `roundIndex` in `guess.submit` | `round_mismatch` |
| E7 | Two solves ≤100ms apart, equal guesses | shared placement, competition ranking |
| E8 | All players abandon mid-round | round settles immediately, all DNF; series continues; empty-room TTL applies |
| E9 | Reconnect during ROUND_SETTLED | snapshot includes settled boards (letters public) |
| E10 | Client seq gap | `request_snapshot`, no silent divergence |
| E11 | Guess during ROUND_READY | `round_not_live` |
| E12 | Host leaves mid-series | migration per §6.4; no reclaim on return |
| E13 | Join mid-series | spectator; excluded from end conditions |
| E14 | Solved player keeps typing | input locked; chat/reactions still allowed |
| E15 | SIGTERM mid-round | drain → reconnect → resume with correct boards |
| E16 | Server restart mid-series | log replay restores state + secrets exactly |

---

## 14. Phases (execute in order; gates are mandatory)

**Phase 0 — Scaffold.** Monorepo, strict TS, ESLint+Prettier, Vitest, CI
(GitHub Actions: typecheck/lint/test/build), Dockerfile stub, `/healthz`,
README stub with §5 header block, `docs/adr/` skeletons.
*Gate:* CI green on a trivial engine test.

**Phase 1 — Pure engine.** §6 rules, §6.6 evaluation, §9 contract, scoring,
presence, series logic.
*Gate:* §6.6 vectors pass; fast-check properties (§15) hold over 10k generated
event streams including duplicates, out-of-order, disconnects.

**Phase 2 — Words & fairness.** Lists + tiers + provenance doc, seeded
selection, commit-reveal, RTT credit module (pure, unit-tested).
*Gate:* no repeats within series; tiers match schedule; commitment verifies;
`docs/WORDS.md` complete.

**Phase 3 — Gateway & rooms.** WS, cookies, actor, create/join/leave, host
migration, rate limits, `projectFor`, event log.
*Gate:* two CLI clients complete a lobby handshake; **leak test green**.

**Phase 4 — Single round E2E.** Submit → validate → accept → delayed reveal →
solve → sudden death → settle. Minimal web board.
*Gate:* Playwright, 3 browser contexts, full round; opponents see colors only;
reveal delay measured within ±150ms; sudden death fires.

**Phase 5 — Reconnection & idempotency.** Resume/replay/snapshot, cmdId dedupe,
grace timers, backpressure, visibilitychange handling.
*Gate:* E5, E9, E10, E15 pass; Playwright kills a socket mid-round and resumes
with the correct board; backgrounded mobile viewport recovers.

**Phase 6 — Series.** N rounds, standings, interstitials, tiebreaks, spectators.
*Gate:* full 3-round Playwright series with a forced tie → shared placement +
correct series tiebreak; E7, E12, E13 pass.

**Phase 7 — Client polish.** Opponents rail, animations, a11y, colorblind mode,
share cards, replay scrubber, how-to-play.
*Gate:* axe-core zero critical violations on all routes at 390×844 and
1440×900; a full keyboard-only series completes; screen-reader pass documented.

**Phase 8 — Chat & reactions.** Sheet UI, limits, coalescing.
*Gate:* 50 reactions in 1s → one burst event; limits enforced server-side.

**Phase 9 — Ops.** Metrics, drain, boot replay, Fly deploy, OG meta.
*Gate:* E15, E16 pass against the deployed instance; `/metrics` live.

**Phase 10 — Load test & docs.** k6: 500 concurrent sockets, ~60 rooms.
*Gate:* `docs/LOADTEST.md` with real p50/p95/p99 guess-ack latency, reveal
jitter, memory; README complete (§16). Never fabricate numbers.

---

## 15. Testing requirements

**Property tests (fast-check, engine):**
- accepted rows ≤ 6; accepted guess words unique per player-round
- a round cannot settle twice; phase transitions are legal
- solved ⇒ last row all-C; exhausted ⇒ 6 rows, none all-C
- placements follow competition ranking; points match the table for any player count
- series totals = sum of round points; DNF contributes 300s
- **log replay reproduces state byte-for-byte** (including secrets rebuild)
- no event sequence (incl. disconnects, duplicates, out-of-order) yields invalid state

**Leak test (server):** a sniffer client subscribes to every broadcast for a
full multi-round series and asserts no frame contains the answer, the salt,
or any opponent's guess letters before `round.settled`. Runs in CI.

**E2E (Playwright):** the phase gates above, plus E1–E16 coverage.
**A11y:** axe-core in CI; manual screen-reader pass documented in Phase 7.
**Load (k6):** thresholds p95 guess-ack < 100ms, p99 < 250ms at target load on
the reference machine; record actuals either way.

---

## 16. Documentation deliverables

**ADRs** (context / options / decision / consequences / what would change it):
1. `0001-server-authoritative-event-log.md` — vs CRDT / client-authoritative
2. `0002-raw-ws-over-socketio.md` — owning resync as the showcase
3. `0003-reveal-delay.md` — opener inversion; why row-locking was rejected
4. `0004-in-memory-rooms-sqlite-log.md` — why not Redis/Postgres/sharding yet; migration path

**README** (the portfolio piece — the app is the evidence):
- Header: `ichnos` wordmark, etymology line, tagline, badge row, deployed demo link
- Screenshot/GIF of the opponents rail at the top
- The opening paragraph leads with the **color-leak problem**, not the stack
- Mermaid architecture diagram; protocol summary; fairness section with
  measured numbers; threat model incl. explicit trusted-friends scope
- Load-test graphs; "Known limitations / what I'd do next" (Redis fan-out,
  Postgres, OTel, matchmaking)
- Local dev quickstart (`pnpm i && pnpm dev`), test commands, ADR links

Also: `docs/FAIRNESS.md`, `docs/WORDS.md`, `docs/LOADTEST.md`.

---

## 17. Constants

| Name | Value |
|---|---|
| PROTOCOL_VERSION / subprotocol | `1` / `ichnos.v1` |
| READY countdown | 3s |
| SETTLED interstitial | 8s (host skippable) |
| ROUND_HARD_CAP | 240s |
| SUDDEN_DEATH default | 45s |
| REVEAL_DELAY default | 4000ms |
| Spectator extra delay | +10s |
| Presence grace | 60s |
| Empty-room TTL | 10min |
| Tie bucket | 100ms |
| RTT credit cap | 150ms |
| Ping interval / RTT window | 5s / min of last 5 |
| DNF series-time penalty | 300s |
| cmdId cache | 64 per player |
| Reaction coalesce window | 250ms |
| Players / room | 2–8 |
| Max rooms / instance | 500 |

---

## 18. Definition of done (every phase)

Tests green · typecheck clean · lint clean · leak test green (from Phase 3) ·
walkthrough artifact produced · conventional commit · no §3 features snuck in ·
no numbers published that weren't measured.
