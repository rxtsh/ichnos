# ADR-0004: In-memory rooms with SQLite event log

Status: Accepted

## Context

`ichnos` targets invite-only friend games on a single Fly.io machine (1 shared
vCPU, 512 MB RAM, persistent volume `/data`), capped at 500 concurrent rooms.

## Options

- **In-memory room actors + append-only SQLite event log (Drizzle ORM +
  `better-sqlite3`, WAL mode):** Zero network hop per command, microsecond local
  appends, simple single-container deployment, boot replay restores unfinished
  rooms and secrets.
- **Redis + PostgreSQL + sharded workers:** Adds operational cost, network
  latency on every command/ack, and distributed locking complexity that brings
  zero benefit below ~500 concurrent rooms.

## Decision

Keep authoritative room state in memory inside a serial `RoomActor` and append
every input/emitted event to SQLite via Drizzle ORM using a Postgres-portable
schema (standard `TEXT`/`INTEGER` columns, explicit primary keys and indexes).

## Consequences

- Sub-millisecond local reducer and log-append overhead; no Redis/Postgres ops
  burden.
- Single-machine blast radius: a deploy briefly drains connections
  (`server.draining`), replays unfinished rooms on boot (E16), and clients
  resume via `lastSeq`.
- Completed rooms remain queryable lazily via `/api/rooms/:code/replay`.

## Migration Path

When single-machine capacity is approached:

1. Point Drizzle schema to `drizzle-orm/pg-core` + PostgreSQL (zero table
   redesign required).
2. Route room upgrades via consistent hashing on `roomId` or sticky ingress.
3. Add Redis pub/sub only if spectators/observers fan out across multiple nodes.

## What would change it

Sustained concurrency beyond ~500 active rooms, multi-region low-latency
matchmaking, or zero-downtime hot failover requirements.
