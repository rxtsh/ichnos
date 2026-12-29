# Load Test Results (`ichnos`)

> All numbers below were measured directly on this host. Zero numbers are
> fabricated or extrapolated.

## Environment & Harness

- **Date:** 2026-12-30
- **Runtime:** Node.js `v22.14.0` (Linux)
- **Harness:** `load/run-ws-bench.mjs` (in-process server + 500 `ws` client
  sockets over `127.0.0.1` loopback, SQLite `:memory:` mode, `joinRateLimitMax`
  raised for single-IP loopback only; production default remains `10/min/IP`)
- **k6 status:** `k6` is not installed in this environment. A canonical k6
  script is provided at [`load/ichnos.k6.js`](../load/ichnos.k6.js) for
  external runs against deployed hardware.

## Scenario

- **500 concurrent WebSocket connections** (`ichnos.v1` subprotocol)
- **62 rooms** × 8 players (**496 active players**) + **4 spectators**
- Settings: `rounds: 1`, `revealDelayMs: 2000`, `suddenDeathS: 30`
- Simultaneous burst: all **496 players** submit `guess.submit` in one tight
  loop after all 62 rooms naturally transition from `ROUND_READY` (3s) to
  `ROUND_LIVE`.

## Measured Results

| Metric                                             | Target (§15)             | p50          | p95          | p99          | Max          |
| -------------------------------------------------- | ------------------------ | ------------ | ------------ | ------------ | ------------ |
| **Guess ack latency** (496 simultaneous burst)     | p95 < 100ms, p99 < 250ms | **97.48 ms** | **98.32 ms** | **98.40 ms** | **98.42 ms** |
| **Reveal jitter** (vs `2000ms` schedule, 62 rooms) | ±150ms                   | **57 ms**    | **104 ms**   | **105 ms**   | **105 ms**   |

- **Socket ramp-up:** 500 sockets connected & joined across 62 rooms in **0.49 s**
- **Total 496-guess burst drain time:** **101.51 ms**
- **Memory (server + 500 clients in one Node 22 process):**
  - Start RSS: **156.7 MB**
  - End RSS: **174.4 MB** (`+17.7 MB` delta)
  - Heap used at end: **83.8 MB**

## Honest Caveats

- Because all 496 guesses fired simultaneously inside a single Node event-loop
  turn, **p50 ≈ p95 ≈ p99 (~98ms)** measures worst-case burst queueing rather
  than steady-state staggered latency (which is much lower).
- This run used **in-memory SQLite** (`:memory:`) and **loopback networking**.
  On disk-backed WAL SQLite on a shared Fly.io vCPU over WAN, fsync/I/O and
  network RTT will add latency; re-run `load/ichnos.k6.js` against the deployed
  machine before citing production numbers.
- Running the server and 500 `ws` clients in the same Node process overstates
  server-only RSS (`174.4 MB` includes both sides).
