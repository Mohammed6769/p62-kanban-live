# Architecture — p62-kanban-live

<!-- graffino-agentic:begin v1 -->
> How this repo is built, generated from the code at backfill and kept current by
> whoever changes the structure. The code wins: when this page is wrong, fix it.
<!-- graffino-agentic:end -->

## Overview
Real-time collaborative Kanban application (P62).
A React/Vite SPA communicates with a Node.js + TypeScript backend via REST API and WebSocket.
PostgreSQL stores boards, columns, fractional card order, comments, notifications and the append-only event log. Presence is held in memory.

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
| Frontend SPA | `apps/web` | Screens DS-001 to DS-007. `src/lib` holds the logic without React; `src/workspace.tsx` holds board state, the live connection and drafts. nginx serves it and proxies `/api` and `/ws` | Backend |
| Backend API + WS | `apps/api` | Auth, roles, REST, WebSocket sync, presence, conflict checks, scheduled jobs | PostgreSQL |
| Database | `docker-compose.yml`, `apps/api/migrations` | Persistence, migrations (run at API start); one board per workspace (`members` holds roles); the migrated original board is the Demo Fleet workspace with five columns | Backend |

## Data flow
1. The client signs in over HTTP, loads `GET /api/board` (a snapshot with `lastSeq`) and opens `/ws` with that `lastSeq`.
2. Every change, from HTTP or WebSocket, goes through `actions.ts` and `write.ts`: one transaction locks the board row, reads the user's role, checks the card version, writes, and appends to `event_log` with the next `seq`.
3. After the commit each socket sends the logged events after its own cursor. Replay and live delivery are the same code (`ws.ts`).
4. Every 5 minutes and at start, `jobs.ts` archives cards delivered 30 days ago and sends due-soon notifications.
5. The web client sends changes over HTTP and receives events, presence and notifications over WebSocket. It applies each event once by `seq`, and never replaces a card with an older version.
6. Unsaved card edits are kept in `localStorage` per user. On reconnect, only drafts edited offline are sent, and only if the card version is unchanged.

## State and storage
| What | Where | Owner | Notes |
|---|---|---|---|
| Boards, columns, labels, cards, comments, users | PostgreSQL | Backend | Fractional position keys use `COLLATE "C"` |
| Card history and replay | `event_log` | Backend | Append-only by trigger; kept after a card is deleted |
| Sessions, invites | PostgreSQL | Backend | Only token hashes; passwords are scrypt hashes |
| Session token and card drafts | Browser `localStorage` | Frontend | Drafts are per user; the token is readable by any script on the page |
| Presence | Memory | Backend | Assumes **one** API instance, as does live event delivery |

## Configuration
| Name | Where set | Used by | Notes |
|---|---|---|---|
| `POSTGRES_PASSWORD` | `.env` | Compose | |
| `COORDINATOR_USERNAME`, `COORDINATOR_PASSWORD` | `.env` | Backend | Optional Coordinator of the Demo Fleet workspace |
| `SEED_DEMO` | `.env`, Compose default `true` | Backend | `demo.ts` fills a never-used board through the normal write actions |
| `DATABASE_URL`, `PORT` | Compose environment | Backend | |
| `TEST_DATABASE_URL` | Compose environment or shell | Tests | |
<!-- names only, never values -->

## Build, deploy, runtime
Local services run with `docker compose up` (`D-001`). Node runs the API's TypeScript directly; `tsc` only type-checks. Stack and commands are tracked in [AGENTS.md](../../AGENTS.md).

## Known limitations and deployment notes
From the PR #1 review (2026-12-01); not fixed yet.
- **Database role (follow-up, before live deployment):** the API connects as the PostgreSQL superuser that owns the tables, so it could disable the append-only triggers on `event_log`. Run migrations as the owner and the API as a role with only `SELECT` and `INSERT` on `event_log`.
- **Replay backpressure (follow-up):** WebSocket replay does not wait for slow clients (`ws.ts`, `pump`), so a signed-in client that stops reading can build up server memory.
- **Open sign-up (follow-up, before live deployment):** `POST /api/auth/signup` has no rate limit, and any new account is a Member who can read prices and change cards. On a public host also set `SEED_DEMO=false` for a real board.
- **A proxy in front of nginx (Q-010):** it must not log `/invite/` paths, and it must pass the real client IP, or every user shares one IP in the sign-in limit (C-005). The API must stay unreachable except through the proxy or from localhost.

## Boundaries
- Trust boundary: Browser client → Server HTTP/WebSocket (`D-003` enforces role checks server-side; guests cannot mutate).
- The HTTP and WebSocket protocol is C-005 in [CONTRACTS.md](CONTRACTS.md).
