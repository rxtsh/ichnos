# Time Fairness (`ichnos`)

Network latency cannot be "solved" on the public internet. This document states
exactly how `ichnos` ranks solves, what it compensates for, and the residual
unfairness that remains.

## Ranking Basis

- **Server receive time only.** Client timestamps drive local animation only and
  are never trusted or used for ranking.
- Commands are processed serially per room inside a single room actor. When a
  solve and a sudden-death timer compete, serial actor order decides (if the
  solve is processed first, it counts).

## RTT Credit Mechanism

1. Every **5 seconds** (`PING_INTERVAL_MS = 5000`), the server sends `ping { t0 }`.
2. The client immediately echoes `pong { t0 }`.
3. Server computes `rtt = now - t0` and stores it in a sliding window of the
   **last 5 valid samples** (`RTT_WINDOW_SIZE = 5`). Non-finite or negative
   samples are ignored.
4. Let `minRtt` be the minimum sample in that window. Taking the minimum rather
   than the mean or median filters out transient GC/OS/Wi-Fi spikes and estimates
   the player's baseline propagation delay (and limits the incentive to game
   latency upward by briefly delaying `pong`).
5. Credit is strictly clamped:

   ```text
   credit = clamp(minRtt / 2, 0, 150ms)
   solveMs = max(0, (receivedAt - credit) - roundStartedAt)
   ```

6. Every player sees other players' ping in the UI, and sees the credit applied
   to their own solves.

## Tie Bucket (100ms)

At settlement, solves within `100ms` of a tie bucket's anchor solve time are
grouped together (`TIE_BUCKET_MS = 100`). Within a bucket, fewer accepted guesses
ranks ahead; equal guess count shares placement and points (competition
ranking).

This absorbs small sub-100ms timing noise (event-loop jitter, minor RTT drift)
so photo-finishes feel fair without flattening meaningful races.

## Residual Unfairness (Honest Accounting)

Even with RTT credit and the 100ms tie bucket, the following remain:

- **High-latency connections (>300ms RTT):** Credit caps at `150ms` (one-way).
  A player with 500ms RTT (250ms one-way) still faces roughly **+100ms** of
  uncompensated one-way disadvantage relative to a co-located player. The cap is
  mandatory to limit spoofing/abuse via artificially delayed `pong` frames.
- **Asymmetric routing:** `minRtt / 2` assumes uplink ≈ downlink. If uplink is
  much slower than downlink (common on residential cable/cellular), credit
  under-compensates; if downlink is slower, it slightly over-compensates.
- **Sudden jitter spikes:** Because `minRtt` tracks the baseline of the last 5
  pings, a one-off packet loss or cellular handoff at the exact instant a player
  presses Enter is **not** compensated by the baseline credit.
- **Round-start delivery skew:** `round.started` is broadcast concurrently, so
  a player with higher one-way latency receives the start signal slightly later.
  Subtracting `minRtt / 2` approximately offsets the client→server guess trip,
  but does **not** compensate for the server→client start trip — leaving up to
  one additional `minRtt / 2` (up to ~150ms for a 300ms-RTT player) of total
  visual-to-receive lag if both directions are counted together.
- **Server-side processing jitter:** Event-loop scheduling and socket read
  batching add small noise (measured in Phase 10 and published in
  `docs/LOADTEST.md`).

Note: `ichnos` assumes invite-only rooms among trusted friends and does **not**
implement cheat detection or latency-spoofing flags (see `AGENTS.md` §3).
