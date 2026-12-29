# ADR-0003: Fixed reveal delay

Status: Accepted

## Context

Because every player in an `ichnos` room shares the same target word, an
opponent's color pattern is one equation in two unknowns. Common openers
(`CRANE`, `SLATE`, `ADIEU`, `RAISE`) let a fast observer invert an opponent's
colors into candidate answers immediately for free.

## Options

- **Fixed reveal delay (`REVEAL_DELAY_MS`, default 4000ms):** Publish each
  accepted row's color pattern only after a fixed timer expires. Waiting for
  information costs race position.
- **Row-locked reveal:** Only show an opponent's row N after you have submitted
  your own row N. **Rejected** because it rewards stalling on a guess to wait
  for everyone else to submit — directly anti-race.
- **Immediate reveal:** Maximizes spectator excitement but lets trailing players
  harvest openers effortlessly.
- **No opponent colors until settlement:** Eliminates the signature mechanic of
  following opponents' traces.

## Decision

Publish opponent color patterns (never letters) after a configurable fixed
`revealDelayMs` ∈ `{0, 2000, 4000, 8000}` (default `4000`). Spectators receive
patterns after `revealDelayMs + 10s`.

## Consequences

- Preserves the core race tension: submit fast to lead, or pause to read traces.
- Requires deterministic `timer.reveal_due` scheduling and cancellation on
  settlement (edge case E4).
- Private voice-chat collusion or external solvers remain explicitly out of
  scope under the trusted-friends room model.

## What would change it

If playtesting shows `4000ms` feels either too slow in 2-player races or too
leaky in 8-player lobbies, the default can shift among `{2000, 4000, 8000}`
without changing the mechanism.
