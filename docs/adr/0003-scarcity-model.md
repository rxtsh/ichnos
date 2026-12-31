# ADR-0003: Zero-delay traces & scarcity model (turn quotas)

Status: Accepted (supersedes fixed reveal delay)

## Context

Because every player in an `ichnos` room shares the same hidden 5-letter word,
an opponent's color pattern is one equation in two unknowns. Common openers
(`CRANE`, `SLATE`, `ADIEU`, `RAISE`) let a fast observer invert an opponent's
colors into candidate answers immediately.

Originally, `ichnos` mitigated this with a fixed reveal delay
(`REVEAL_DELAY_MS`, default `4000ms`; spectator `+10s`) scheduled via
`timer.reveal_due`.

## Options

- **Fixed reveal delay (superseded):** Delayed every opponent's row behind a
  timer. Preserved race tension, but slowed feedback, added reveal timer
  complexity/jitter, and made live spectating feel sluggish.
- **Row-locked reveal:** Reveal row N only after submitting row N. **Rejected**
  because it rewards stalling — directly anti-race.
- **Zero-delay traces + turn quotas (team mode):** Publish all color patterns
  instantly (`0ms`) to opponents and spectators while hiding letters outside
  the submitting team until settlement. In team mode, ration actions instead of
  information: each team shares a pool of 6 guesses divided evenly across
  members (`1v1`: 6 each, `2v2`: 3 each, `3v3`: 2 each) with strict turn order.

## Decision

1. Remove `REVEAL_DELAY_MS`, the spectator extra delay, `timer.reveal_due`, and
   all reveal scheduling across engine, protocol, server, and client.
2. Emit `pattern.revealed` synchronously in the same `reduce()` pass as
   `guess.accepted` (`revealedRows` always equals `rows.length` / `board.length`).
3. In **Team Mode** (`mode: 'team'`), use **turn quotas** (action scarcity) to
   restore strategic tension: teams race in parallel, turns rotate per round
   from the series seed, rejected guesses never consume a turn or quota, and
   `projectFor()` enforces zero letters outside the submitting team before
   `round.settled`.
4. Keep **FFA** (`mode: 'ffa'`) real-time without turns to preserve its race
   identity.

## Consequences

- Zero artificial delay for opponents and spectators; simpler scheduler with no
  reveal timers to cancel or jitter-measure.
- **Honest tradeoff:** Zero-delay FFA is more stall-prone than delayed FFA
  because watching opponents' openers costs no timer delay. Sudden death, the
  240s hard cap, and the time-score curve remain the counterweights. If
  playtesting shows stalling dominates FFA, tuning levers are raising
  `timeWeight` for `ffa`, shortening FFA sudden death to `30s`, or lowering
  FFA par times — without reintroducing a reveal delay or adding turns to FFA.
- Private voice-chat collusion and external solvers remain out of scope under
  the trusted-friends room model.
