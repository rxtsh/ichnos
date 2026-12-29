# ADR-0004: In-memory rooms with SQLite event log

Status: Proposed

## Context

`ichnos` targets a single Fly.io machine with a persistent volume for invite-only friend rooms (max 500 rooms/instance).

## Options

- In-memory room actors + append-only SQLite event log (Drizzle ORM + `better-sqlite3`)
- Redis + PostgreSQL multi-instance architecture

## Decision

TODO (complete during implementation).

## Consequences

TODO.

## What would change it

TODO.
