# ADR-0002: Raw WebSocket over Socket.IO

Status: Accepted

## Context

Reconnection, monotonic sequence replay, idempotent command retries, and
priority backpressure dropping are core reliability mechanics in `ichnos`.

## Options

- **Raw `ws` with hand-written protocol (`ichnos.v1`)**: explicit JSON
  envelopes validated by Zod, per-room `seq`, `lastSeq` resume, 64-entry `cmdId`
  dedupe ring, and explicit `bufferedAmount` drop thresholds.
- **Socket.IO**: abstracts reconnection, rooms, and fallbacks behind a larger
  wire protocol and runtime, hiding the exact resync semantics this project
  aims to own and demonstrate.

## Decision

Use raw `ws` on `GET /ws` with subprotocol `ichnos.v1` and implement resync,
replay, gap detection, idempotency, and backpressure explicitly.

## Consequences

- Minimal wire overhead and zero framework magic in reconnect paths.
- Clear failure modes: sequence gaps trigger `request_snapshot`, retried
  `cmdId`s return cached owner frames without burning a second row.
- Client and server must maintain Zod schemas and envelope versioning together
  (centralized in `packages/protocol`).

## What would change it

If corporate firewall environments forced HTTP long-polling fallbacks or if a
future platform required built-in pub/sub adapters across many worker nodes,
re-evaluating a managed transport or adapter layer would make sense.
