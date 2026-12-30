# ICHNOS — Scoring Specification (v2)

> Supersedes the placement-points table in `AGENTS.md` §6.3.
> Scope: per-round and per-series scoring for private, invite-only rooms.
> Non-goals: global leaderboards, Elo, matchmaking rating, cross-room comparison.

---

## 1. Design intent

Both guess efficiency and solving speed matter. Neither automatically wins.

- Every successful solve scores **0–100**: half from guesses used, half from
  speed against a **frozen per-round benchmark** ("par time").
- Failure scores **0** and always ranks below any solve.
- Scores are **reproducible**: replaying the event log must regenerate every
  score byte-for-byte.
- This is a friendly game among friends. There is no cheat detection. The
  scoring's job is to make the core gamble interesting, not to police players:
  **race blind and fast, or wait for opponents' color traces and solve in fewer
  guesses — but the clock keeps running, and sudden death can bust you.**

### Deviations from the generic scoring doc (binding)

1. **This game has round termination**: sudden death (default 45s after first
   solve) and a hard cap (default 240s), per `AGENTS.md` §6.2. The uploaded
   doc's "no time limit" rule is rejected — unbounded time makes stalling
   dominant and lets one AFK player hang a series forever. See §10.
2. Elapsed time includes the RTT fairness credit (§6).
3. Ties use an epsilon, not exact float equality (§8).
4. Benchmarks are per-tier frozen defaults, not live medians (§5).

---

## 2. Core model

```
finalScore = guessWeight × guessScore + timeWeight × timeScore
           = 0.5 × guessScore + 0.5 × timeScore        (default weights)
```

Both components are normalized to 0–100. Weights must sum to 1.0 and are
frozen per round (§11).

### 2.1 Guess score

```
guessScore = 100 × (7 − guessesUsed) / 6
```

| Guesses | guessScore | Contribution |
| ------- | ---------- | ------------ |
| 1       | 100.00     | 50.00        |
| 2       | 83.33      | 41.67        |
| 3       | 66.67      | 33.33        |
| 4       | 50.00      | 25.00        |
| 5       | 33.33      | 16.67        |
| 6       | 16.67      | 8.33         |
| DNF     | 0          | 0            |

A six-guess solve still scores. One fewer guess is always worth **+8.33 final
points**, flat. Rejected guesses (invalid word, hard-mode violation, duplicate)
burn nothing and count nothing.

### 2.2 Time score

```
timeScore = 100 / (1 + elapsedMs / referenceMs)
```

Smooth, bounded (0, 100], no cliff at par. At par, timeScore = 50.

**Corrected curve property** (the uploaded doc stated this backwards): the
marginal value of saving time is **largest when you are already fast** and
shrinks as you slow down. With par = 90s:

| 30s saved   | timeScore gain |
| ----------- | -------------- |
| 60s → 30s   | +15.0          |
| 120s → 90s  | +7.1           |
| 210s → 180s | +3.3           |

Consequence: among fast solvers, speed dominates the ranking; among slow
solvers, guess count dominates. This is a known, accepted property of the
50/50 hyperbolic model. It is also why round termination (§10) is mandatory.

| Elapsed (par 90s) | timeScore | Contribution |
| ----------------- | --------- | ------------ |
| 30s               | 75.00     | 37.50        |
| 60s               | 60.00     | 30.00        |
| 90s               | 50.00     | 25.00        |
| 120s              | 42.86     | 21.43        |
| 180s              | 33.33     | 16.67        |
| 240s (cap)        | 27.27     | 13.64        |

**Determinism constraint:** this curve uses only `+ − × ÷`. Do not replace it
with `Math.exp`/`Math.pow` decay curves — those are implementation-approximated
in ECMAScript and can differ across engines, breaking log-replay equality.
IEEE-754 basic arithmetic is correctly rounded and reproducible.

---

## 3. Failure taxonomy (all score 0)

| Status      | Meaning                                                    |
| ----------- | ---------------------------------------------------------- |
| `exhausted` | 6 accepted guesses, none correct                           |
| `cutoff`    | still racing when sudden death or hard cap ended the round |
| `abandoned` | presence grace (60s) expired mid-round                     |

- Record `guessesUsed` (accepted guesses) for DNF players — used only for
  series tiebreaks.
- All DNF players share the bottom placement.
- No partial credit for greens. A near-miss is still 0.
- A disconnect that resumes within grace does **not** change status, but the
  clock kept running — the time score reflects the absence. UI must say so
  plainly: _"The clock kept running while you were away."_

---

## 4. Reference time ("par")

### 4.1 v1: frozen tier defaults

At `round.started`, resolve `referenceMs` from the round's difficulty tier and
freeze it into the round state and event log:

| Tier   | referenceMs (provisional) |
| ------ | ------------------------- |
| easy   | 75,000                    |
| medium | 90,000                    |
| hard   | 120,000                   |

- Same value for every player in the round. Never recalculated mid-round.
- Current round's results never feed its own benchmark.
- `referenceSource: "tier_default"` recorded with the round.
- Values are tuning defaults, not permanent rules. Change → bump
  `scoringVersion`; never retroactively rescore completed rounds.

### 4.2 Why not live medians (yet)

With ~2,500 answers and private friend rooms, a 100-sample puzzle-specific
median will effectively never trigger — it would be dead code. Tier defaults
are honest and sufficient. If real usage data ever exists, the upgrade path is:
puzzle median (≥100 valid solves, ≤1 result per player per puzzle) → mode
median → tier default. Mode key must include `hardMode`. Exclude DNF and
abandoned results. Beware the feedback loop: stalling inflates medians → par
rises → time gets cheaper → more stalling. Cap par growth if this is ever built.

### 4.3 Comparability

Scores are comparable **across rounds within a series** (each round frozen at
its tier's par). Cross-room comparison is explicitly a non-goal; room settings
(reveal delay, sudden death) differ and are not normalized.

---

## 5. Elapsed time

### 5.1 Clocks

- Use a **monotonic server clock** (`performance.now()` / `hrtime`), never wall
  clock — NTP steps must not warp scores. Store integer milliseconds.
- One authoritative `roundStartedAt` per round: server-confirmed start after
  the shared countdown, not any client's render time.

### 5.2 Solve timestamp

- `receivedAt` = server arrival time of the `guess.submit` command, assigned
  **before validation**, used only if the guess is accepted. Validation cost
  must not penalize the player.
- Client-submitted timestamps, elapsed values, references, and scores are
  never trusted.

### 5.3 RTT fairness credit

```
minRtt  = min(last 5 app-level ping samples)     // 0 if no samples yet
credit  = clamp(minRtt / 2, 0, 150)              // cap is mandatory
elapsedMs = max(1, receivedAt − credit − roundStartedAt)
```

- The clamp prevents pong-stalling from farming credit.
- `minRtt` persists across reconnects within the session (it's a network-path
  property); in-flight samples are discarded on reconnect.
- The `max(1, …)` clamp satisfies the positive-elapsed validation even for
  sub-millisecond credited solves.
- Residual unfairness (~±75ms) is documented in `docs/FAIRNESS.md`. Do not
  claim latency is solved.

### 5.4 Disconnects never rewrite history

- A lost ack is recovered by idempotent retry (`cmdId`/`guessId`): the server
  returns the **original** `receivedAt` and score. A disconnect must not cost
  the player time, and must not gift them time either.
- Round timers never pause for disconnects (see `AGENTS.md` §13).
- If the round settled while the player was away, replay/snapshot carries the
  original result unchanged.

### 5.5 Late joins

Mid-series joiners are spectators (game spec §6.4): no personal start time,
no score, excluded from standings.

---

## 6. Worked examples (par = 90s)

### 6.1 A round

| Player  | Guesses      | Elapsed | guessScore | timeScore | finalScore |
| ------- | ------------ | ------- | ---------- | --------- | ---------- |
| Alice   | 3            | 60s     | 66.67      | 60.00     | **63.33**  |
| Bob     | 4            | 30s     | 50.00      | 75.00     | **62.50**  |
| Charlie | 3            | 90s     | 66.67      | 50.00     | **58.33**  |
| Dana    | DNF (cutoff) | —       | 0          | 0         | **0.00**   |

Alice wins: Bob's 30s speed advantage nearly, but not quite, offsets one extra
guess. Neither component dominates.

### 6.2 The intended gamble

- **A** races blind: 4 guesses @ 75s → 25.00 + 27.27 = **52.27**
- **B** waits for A's delayed traces, then solves: 3 guesses @ 95s →
  33.33 + 24.32 = **57.65** ✅ B wins by 5.38
- **B'** waits, but the traces don't crack it within sudden death → **DNF = 0** ❌

Waiting is a **gamble, not a dominant strategy**: +8.33 guess points against
~3 time points lost, with a 45s sudden-death cliff and a 0-point bust. This
risk/reward is the game. §10 explains the bounds and tuning levers.

### 6.3 A tie (epsilon in action)

- 3 guesses @ 60.000s → 63.3333
- 4 guesses @ 27.391s → 63.3334

Difference 0.0001 ≤ 0.05 → **shared placement**. Exact float equality would
have picked a winner from network noise.

---

## 7. Round ranking and ties

1. Sort solves by **unrounded** `finalScore` DESC.
2. Group into shared placements: a player joins the current group iff
   `finalScore ≥ groupAnchorScore − TIE_EPSILON` (0.05). Otherwise start a new
   group (anchor = first member). Competition ranking ("1224"): next group's
   placement = players strictly ahead + 1.
3. Within a tie group, display order is guesses ASC then elapsed ASC —
   **presentation only**, placement is shared.
4. All DNF players share the bottom placement.
5. Never rank on rounded display values. Round to 2 decimals only at
   presentation, via one shared formatter.

The uploaded doc's exact-equality tiebreak ladder is replaced by the epsilon:
inside 0.05 points, players are tied, full stop.

---

## 8. Series scoring

- `seriesScore = Σ round finalScores` across all N rounds (3 rounds → max 300).
  All rounds count; no dropped worst round.
- Series ranking:
  1. `seriesScore` DESC (same 0.05 epsilon → shared victory)
  2. total elapsed ASC — each DNF round contributes **300,000ms** (tiebreak
     penalty only, exceeds the hard cap)
  3. total accepted guesses ASC
  4. shared victory
- A DNF costs ~55+ points and is usually unrecoverable in a 3-round series.
  That is intended: finishing matters. The UI must not imply a disconnect
  paused anything.

---

## 9. What is persisted (event-sourced)

Round-level (in `round.started` / round state):

```json
{
  "roundIndex": 1,
  "tier": "medium",
  "referenceMs": 90000,
  "referenceSource": "tier_default",
  "guessWeight": 0.5,
  "timeWeight": 0.5,
  "tieEpsilon": 0.05,
  "scoringVersion": 2
}
```

Per player per round (in `guess.accepted` / `player.solved` / settle events):

```json
{
  "playerId": "p_123",
  "status": "solved",
  "guessesUsed": 3,
  "receivedAt": 1834567,
  "rttCreditMs": 42,
  "elapsedMs": 60000,
  "guessScore": 66.66666666666667,
  "timeScore": 60,
  "finalScore": 63.333333333333336,
  "placement": 1
}
```

- Store full double precision. Round only for display.
- Scores are public-safe (they reveal only guess count and time, already
  public via row count and `solveMs`). They never contain letters.
- `scoringVersion` + frozen config make every historical score reproducible
  from the log alone.

---

## 10. Stalling: bounded, risky, intended

Because one fewer guess is worth a flat +8.33 while time gets cheap at long
durations, waiting for traces can pay (§6.2). The game bounds this three ways:

1. **Sudden death (45s after first solve):** waiting only works if the traces
   actually crack the word fast. Otherwise: DNF = 0.
2. **Hard cap (240s):** nobody can stall a round indefinitely.
3. **Reveal delay (4s default):** information arrives late, eating the
   sudden-death window.

If playtests show waiting dominates anyway, tuning levers (version the change):

- raise `timeWeight` to 0.6
- shorten sudden death to 30s
- lower tier reference times

Do **not** remove the caps or switch to a steeper transcendental curve
(§2.2 determinism).

---

## 11. Configuration

```ts
export const SCORING_CONFIG = {
  scoringVersion: 2,
  maxGuesses: 6,
  guessWeight: 0.5,
  timeWeight: 0.5, // must sum to 1.0
  tieEpsilon: 0.05,
  referenceMsByTier: { easy: 75_000, medium: 90_000, hard: 120_000 },
  rttCreditCapMs: 150,
  minElapsedMs: 1,
  dnfSeriesElapsedMs: 300_000,
} as const;
```

Any change to formulas, weights, epsilon, or references → bump
`scoringVersion`. Completed rounds are never rescored.

---

## 12. Reference implementation (pure, `packages/engine`)

```ts
export interface ScoreBreakdown {
  guessScore: number;
  timeScore: number;
  finalScore: number;
}

export function rttCreditMs(minRttMs: number): number {
  if (!Number.isFinite(minRttMs) || minRttMs <= 0) return 0;
  return Math.min(minRttMs / 2, 150);
}

export function elapsedMs(receivedAt: number, roundStartedAt: number, creditMs: number): number {
  return Math.max(1, receivedAt - creditMs - roundStartedAt);
}

export function calculateScore(
  guessesUsed: number,
  elapsed: number,
  referenceMs: number,
  guessWeight = 0.5,
  timeWeight = 0.5,
): ScoreBreakdown {
  if (!Number.isInteger(guessesUsed) || guessesUsed < 1 || guessesUsed > 6)
    throw new RangeError('guessesUsed must be an integer in 1..6');
  if (!Number.isFinite(elapsed) || elapsed < 1)
    throw new RangeError('elapsed must be a finite number >= 1');
  if (!Number.isFinite(referenceMs) || referenceMs <= 0)
    throw new RangeError('referenceMs must be finite and positive');
  if (guessWeight + timeWeight !== 1) throw new RangeError('weights must sum to 1');

  const guessScore = (100 * (7 - guessesUsed)) / 6;
  const timeScore = 100 / (1 + elapsed / referenceMs);
  const finalScore = guessScore * guessWeight + timeScore * timeWeight;
  return { guessScore, timeScore, finalScore };
}

export const DNF_SCORE: ScoreBreakdown = { guessScore: 0, timeScore: 0, finalScore: 0 };

export function sharesPlacement(a: number, b: number, eps = 0.05): boolean {
  return Math.abs(a - b) <= eps;
}
```

Operation order is fixed as written. Multiplication by 0.5 is exact in
binary floating point; with default weights the final score introduces no
additional rounding beyond the two components.

---

## 13. Acceptance tests

Reference = 90,000ms unless stated.

| Case             | Guesses                           | Elapsed | Expected (guess / time / final)  |
| ---------------- | --------------------------------- | ------- | -------------------------------- |
| 1g at par        | 1                                 | 90,000  | 100 / 50 / 75.00                 |
| 3g at par        | 3                                 | 90,000  | 66.67 / 50 / 58.33               |
| 6g at par        | 6                                 | 90,000  | 16.67 / 50 / 33.33               |
| 3g at half par   | 3                                 | 45,000  | 66.67 / 66.67 / 66.67            |
| 3g at double par | 3                                 | 180,000 | 66.67 / 33.33 / 50.00            |
| 6g at hard cap   | 6                                 | 240,000 | 16.67 / 27.27 / 21.97            |
| DNF (any status) | —                                 | —       | 0 / 0 / 0                        |
| Epsilon tie      | 4 @ 27,391 vs 3 @ 60,000          |         | Δfinal ≤ 0.05 → shared placement |
| Credit cap       | minRtt 1,000ms                    |         | credit = 150, not 500            |
| Elapsed clamp    | receivedAt − credit − start = −40 |         | elapsed = 1                      |
| No RTT samples   | minRtt undefined                  |         | credit = 0                       |

**Invariants (property-test with fast-check):**

- Fixed guesses + reference: shorter elapsed never scores lower.
- Fixed elapsed + reference: fewer guesses never scores lower.
- `elapsed === reference` → timeScore exactly 50; below → >50; above → <50.
- `0 < timeScore ≤ 100` for all valid inputs; every solve finalScore > 0;
  every DNF finalScore = 0.
- All players in a round share one frozen reference, weights, epsilon, version.
- Changing one player's result never changes another's score or the benchmark.
- Ranking uses unrounded scores; epsilon groups use competition ranking.
- **Log replay reproduces every stored score byte-for-byte.**
- Idempotent retry after disconnect returns the original `receivedAt`,
  elapsed, and score — never recomputed with a new timestamp.
- Series totals equal the sum of round scores; DNF contributes 300,000ms to
  the elapsed tiebreak only.

---

## 14. UI requirements

- Show par per round: **"Par: 90s"** — makes the benchmark legible.
- Settle screen: per-player breakdown bar (guess half | time half) with both
  component values. The tradeoff must be visible, not mysterious.
- Own result shows the RTT credit applied.
- DNF after disconnect: _"The clock kept running while you were away."_
- Series screen: cumulative score, per-round breakdown, tiebreak explanation
  on shared victories.
- Round scores to 2 decimals everywhere; never display raw doubles.

---

## 15. Agent implementation instruction

Implement this spec in the existing Ichnos project. First inspect the engine
reducer, round lifecycle, event log, and presence/RTT modules. Then:

1. Add `calculateScore`, `elapsedMs`, `rttCreditMs`, `DNF_SCORE`,
   `sharesPlacement` to `packages/engine` (pure, no I/O, division-only).
2. Freeze `referenceMs` + weights + epsilon + `scoringVersion` into round state
   at `round.started`; record them in the event.
3. Compute scores inside the reducer on solve and on DNF transitions; include
   components in the emitted events (§9). Update `AGENTS.md` §6.3 to reference
   this file instead of the placement-points table.
4. Rank rounds with the epsilon grouping (§7); aggregate series per §8.
5. Wire the idempotency cache so retried winning guesses return original
   timestamps and scores (§5.4).
6. Add all §13 acceptance tests and property invariants before wiring UI.
7. Persist full precision; round only in the shared display formatter.

Do not add leaderboards, Elo, matchmaking, or cheat detection. Do not
recalculate completed rounds. Do not use transcendental functions in scoring.
