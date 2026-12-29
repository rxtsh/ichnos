# `ichnos`

> ἴχνος (_íchnos_, Greek: "trace, track") — your opponents' color patterns are the traces you follow to the hidden word.
>
> **Follow the traces. Find the word.**

A real-time multiplayer word race inspired by daily word-guessing games. Same word. Same clock. Your opponents' colors are the only traces you get.

## Status

Scaffolding in progress — see [AGENTS.md](./AGENTS.md) for the canonical build plan and phase gates.

## Architecture Decision Records

- [ADR-0001: Server-authoritative event log](./docs/adr/0001-server-authoritative-event-log.md)
- [ADR-0002: Raw WebSocket over Socket.IO](./docs/adr/0002-raw-ws-over-socketio.md)
- [ADR-0003: Fixed reveal delay](./docs/adr/0003-reveal-delay.md)
- [ADR-0004: In-memory rooms with SQLite event log](./docs/adr/0004-in-memory-rooms-sqlite-log.md)

## Development

```bash
pnpm install
pnpm typecheck && pnpm lint && pnpm test && pnpm build
```
