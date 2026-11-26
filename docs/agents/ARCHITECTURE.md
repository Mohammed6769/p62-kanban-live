# Architecture — p62-kanban-live

<!-- graffino-agentic:begin v1 -->
> How this repo is built, generated from the code at backfill and kept current by
> whoever changes the structure. The code wins: when this page is wrong, fix it.
<!-- graffino-agentic:end -->

## Overview
Real-time collaborative Kanban application (P62).
A React/Vite SPA communicates with a Node.js + TypeScript backend via REST API and WebSocket.
PostgreSQL stores boards, columns, fractional card order, comments, presence/events, and append-only card history.

```text
[React/Vite Browser Client]
   |   ^
   |   |  HTTPS REST API + WebSocket (presence, card sync, reconnect recovery)
   v   |
[Node.js + TypeScript Server]
   |
   v
[PostgreSQL (Docker Compose)]
```

## Parts
| Part | Path | Responsibility | Talks to |
|---|---|---|---|
| Frontend SPA | `apps/web` (planned) | Board UI, drag & drop, live presence, conflict UI | Backend API & WebSocket |
| Backend API + WS | `apps/api` (planned) | Auth, RBAC, REST API, WebSocket sync, conflict check | PostgreSQL |
| Database | `docker-compose.yml` (planned) | Relational persistence, migrations, real seed data | Backend |

## Data flow
1. Client authenticates over HTTPS, loads board state via REST, and opens a WebSocket connection.
2. Client sends board/card mutations with version/sequence metadata; server checks role (`D-003`) and conflict state, persists to PostgreSQL + append-only history, and broadcasts events.
3. On reconnect after network loss, client sends last received event cursor and server replays missed board events.

## State and storage
| What | Where | Owner | Notes |
|---|---|---|---|
| Boards, columns, cards, history | PostgreSQL | Backend | Fractional indexing for card order; append-only history |

## Configuration
| Name | Where set | Used by | Notes |
|---|---|---|---|
| `DATABASE_URL` | `.env` | Backend | PostgreSQL connection string |
| `JWT_SECRET` / `SESSION_SECRET` | `.env` | Backend | Auth signing secret |
<!-- names only, never values -->

## Build, deploy, runtime
Local services run with `docker compose up` (`D-001`). Stack and commands are tracked in [AGENTS.md](../../AGENTS.md).

## Boundaries
- Trust boundary: Browser client → Server HTTP/WebSocket (`D-003` enforces role checks server-side; guests cannot mutate).
- Contracts will be recorded in `docs/agents/CONTRACTS.md` as routes and WebSocket events are designed.
