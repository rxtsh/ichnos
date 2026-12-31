# `ichnos`

> ἴχνος (_íchnos_, Greek: "trace, track") — your opponents' color patterns are the traces you follow to the hidden word.
>
> **Follow the traces. Find the word.**

![Node 22](https://img.shields.io/badge/node-22-0D9488?style=flat-square)
![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-0D9488?style=flat-square)
![Protocol v1](https://img.shields.io/badge/ws-ichnos.v1-F59E0B?style=flat-square)

Because every player in a room races against the **same hidden 5-letter word**,
publishing an opponent's color pattern leaks information immediately: a common
opener turns a row of tiles into an equation that fast observers can invert into
candidate answers. `ichnos` is a real-time multiplayer word race (inspired by
daily word-guessing games) engineered around that exact constraint — fixed
reveal delays, a single visibility choke point (`projectFor()`), a pure
event-sourced engine, hand-written WebSocket resync, and commit–reveal
integrity.

## Architecture

```mermaid
flowchart LR
  C["Web Client (React 19 + Zustand + motion)"] -- "WS ichnos.v1" --> GW["WsGateway (ws + Zod + signed cookie)"]
  GW --> RA["RoomActor (serial queue per room)"]
  RA --> EN["Pure Engine reduce(state, event, ctx)"]
  RA --> SC["RoomScheduler (TimerOp executor)"]
  SC -- "timer.* events" --> RA
  RA --> LOG["EventLog (Drizzle + SQLite WAL)"]
  RA --> PF["projectFor() visibility choke point"]
  PF -- "owner letters / room colors only" --> GW
```

### Repository Layout

- `packages/engine` — pure, zero-dependency reducer, two-pass evaluator, scoring, series state machine, property tests (20,000 generated streams)
- `packages/words` — 2,479 curated tiered answers & 10,011 valid guesses (zero NYT data), SHA-256 `DICT_VERSION`, deterministic PRNG selection, commit–reveal, RTT credit math
- `packages/protocol` — Zod schemas for all wire envelopes, commands, events, `PROTOCOL_VERSION = 1`, `SUBPROTOCOL = 'ichnos.v1'`, error codes
- `apps/server` — Fastify 5 + raw `ws`, room actor, SQLite event log, `projectFor()`, rate limits, `/metrics`, `/api/rooms/:code/summary`, `/api/rooms/:code/replay`, `/og/:code.svg`, SIGTERM drain, boot replay
- `apps/web` — mobile-first dark UI (`zinc-950`, teal `#0D9488`, amber `#F59E0B`, zinc `#3F3F46`; colorblind blue `#2563EB` / orange `#EA580C` + `●▲■` symbols), staggered tile flips, reconnect banner, replay scrubber, share cards

## Protocol Summary

- **Endpoint:** `GET /ws` with subprotocol `ichnos.v1`, same origin. Signed `httpOnly` cookie `ichnos_sid` + per-room HMAC `resumeToken`.
- **Envelopes:**
  - client→server: `{ v: 1, cmdId, type, payload }`
  - server→client: `{ v: 1, seq, roomId, type, payload }`
- **Resync & idempotency:** client persists `lastSeq` (`ichnos:lastSeq:<roomId>`), sends `resume` on reconnect (`replay` if log covers it, else `snapshot`), requests `snapshot` on seq gaps, and server dedupes the last 64 `cmdId`s per player.
- **Rate limits:** guesses `1/s`, chat `5/10s`, reactions `10/s` (coalesced into 250ms `reaction.burst`), joins `10/min/IP`, max 8 players/room, max 500 rooms/instance.
- **Hard secrecy invariant:** `word` and `salt` never enter `RoomState`. Every outbound frame passes through `projectFor()`, verified continuously by `apps/server/test/leak.test.ts`.

## Fairness & Commit–Reveal

- Ranked strictly on **server receive time** minus a clamped RTT credit:
  `credit = clamp(min(last 5 RTT samples) / 2, 0, 150ms)`.
- `100ms` tie buckets reward fewer guesses; equal guesses share competition
  ranking and points (`10 / 7 / 5 / 3 / 2 / 1 / 0`).
- Every round commits `SHA256(word + ":" + salt)` on `round.started` and
  reveals `word` + `salt` on `round.settled`; clients verify locally using Web
  Crypto and show a **verified ✓** badge.
- Full residual unfairness analysis: [docs/FAIRNESS.md](./docs/FAIRNESS.md).

## Information Model & Zero-Delay FFA Tradeoff

All opponent and spectator color patterns are published with **zero delay**
(`0ms`), while guess letters remain hidden outside the submitting team until
`round.settled`. In **Team Mode** (`1v1`, `2v2`, `3v3`), turn quotas ration
actions instead of information (shared 6-guess board, seeded round-to-round
rotation, rejected guesses never burn a turn). **Honest tradeoff:** zero-delay
FFA is more stall-prone because watching opponents' openers costs no timer
delay; sudden death, the 240s hard cap, and the time-score curve counterweight
it (see [ADR-0003](./docs/adr/0003-scarcity-model.md)).

## Threat Model (Explicit Scope)

`ichnos` is designed for **private, invite-only rooms among trusted friends**.
It does **not** attempt to detect voice-chat collusion, second devices, or
external solvers, and includes zero cheat detection or flagging by design.

## Measured Load Test (500 Sockets / 62 Rooms)

Measured via `load/run-ws-bench.mjs` (Node 22, loopback, `:memory:` SQLite —
see [docs/LOADTEST.md](./docs/LOADTEST.md) for caveats and `load/ichnos.k6.js`
for k6 runs):

| Metric                                 | p50      | p95      | p99      | Max      |
| -------------------------------------- | -------- | -------- | -------- | -------- |
| Guess ack (496 simultaneous burst)     | 97.48 ms | 98.32 ms | 98.40 ms | 98.42 ms |
| Reveal jitter (2000ms delay, 62 rooms) | 57 ms    | 104 ms   | 105 ms   | 105 ms   |

Memory (server + 500 clients in one process): `156.7 MB` → `174.4 MB` RSS.

## Known Limitations & What I'd Do Next

- Single-machine in-memory rooms + SQLite WAL (migration path to Postgres + Redis pub/sub documented in ADR-0004).
- OpenTelemetry distributed spans not yet wired.
- QR code image rendering omitted to stay within the fixed dependency set (one-click invite link copy provided instead).
- Automated Playwright/axe-core browser suite and live Fly.io deployment require installing Chromium/`flyctl` credentials in the target CI/deploy environment.

## Quickstart

```bash
pnpm install
pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && pnpm build
```

Run server + web in development:

```bash
# Terminal 1 (server on :3000)
node apps/server/dist/index.js

# Terminal 2 (web dev server on :5173, proxies /ws & /api to :3000)
pnpm --filter @ichnos/web dev
```

## Documentation & ADRs

- [Word lists & provenance](./docs/WORDS.md)
- [Time fairness & residual unfairness](./docs/FAIRNESS.md)
- [Load test report](./docs/LOADTEST.md)
- [ADR-0001: Server-authoritative event log](./docs/adr/0001-server-authoritative-event-log.md)
- [ADR-0002: Raw WebSocket over Socket.IO](./docs/adr/0002-raw-ws-over-socketio.md)
- [ADR-0003: Zero-delay traces & scarcity model (turn quotas)](./docs/adr/0003-scarcity-model.md)
- [ADR-0004: In-memory rooms with SQLite event log](./docs/adr/0004-in-memory-rooms-sqlite-log.md)
