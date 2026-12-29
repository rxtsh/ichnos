# ADR-0001: Server-authoritative event log

Status: Accepted

## Context

`ichnos` is a real-time multiplayer word race where all players race against the
same hidden word and clock. Two constraints dominate the architecture:

1. **Secrecy before settlement:** No client may ever learn the answer, the salt,
   or another player's guess letters before `round.settled`.
2. **Deterministic ranking & recovery:** Photo-finishes (100ms tie buckets) and
   mid-round reconnects require one agreed order of events.

## Options

- **Server-authoritative event log** (single room actor reducing commands into
  appended domain events; outbound frames projected per recipient).
- **CRDT / peer-synced state:** Cannot hold a hidden secret from peers without
  external trusted computation; merges conflict with strict serial sudden-death
  ordering.
- **Client-authoritative timestamps/state:** Trivial to spoof and impossible to
  reconcile consistently across network jitter.

## Decision

Adopt a **server-authoritative, event-sourced room actor**. All state transitions
execute through the pure reducer `reduce(state, event, ctx)` in
`packages/engine`. Answers and salts never enter `RoomState`; they arrive via
`ctx.secret` and are recorded only in `internal.round.secret` log entries that
`projectFor()` never emits.

## Consequences

- Strong structural secrecy: a snapshot cannot leak the answer by construction.
- Deterministic replay: replaying the log reproduces state byte-for-byte
  (verified over 20,000 fast-check event streams).
- Every command incurs one serial actor turn + one SQLite append on the host.
- Room throughput is bounded by a single Node event loop per machine.

## What would change it

Horizontal scaling beyond ~500 concurrent rooms per machine or multi-region
active/active rooms would require partitioning rooms across nodes with a shared
durable log (e.g., Postgres) and a message bus.
