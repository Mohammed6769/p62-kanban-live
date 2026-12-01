# p62-kanban-live

Live collaborative Kanban board with presence and conflict handling, for a truck trading & fleet sales company that tracked trucks in Excel + WhatsApp.

**Status:** the backend, database and Docker setup are built. The web app is a placeholder.

## Scope
- One workflow of five columns; card fields, labels and roles are described in [BOARD.md](BOARD.md). Source notes: [INTERVIEW.md](INTERVIEW.md).
- Roles: Coordinator, Member, Guest (read-only).
- Live updates without manual refresh, presence, comments, `@mentions`, append-only card history.
- No silent last-write-wins: a conflicting save keeps the user's draft beside the server version. Concurrent moves of one card are rejected. Offline edits are cached and checked on reconnect.
- In-app notifications: `@mentions` (not for Guests), a card entering "Rezervat / Negociere", a due date within 48 hours.
- Manual archive, or automatic 30 days after entering "Vândut & Livrat"; the Coordinator restores.

Open points: [OPEN-QUESTIONS.md](docs/agents/OPEN-QUESTIONS.md).

## Stack
Node.js (v26) + TypeScript, PostgreSQL, React + Vite, WebSocket. Local backing services run in Docker Compose. See [DECISIONS.md](docs/agents/DECISIONS.md).

## Run
```bash
cp .env.example .env    # fill in every value
docker compose up -d --build --wait
```
Web: http://localhost:8081 (proxies `/api` and `/ws`). API: http://localhost:3000. The protocol is in [CONTRACTS.md](docs/agents/CONTRACTS.md) (C-002).

Sign in with `POST /api/auth/login`. To add a user, the Coordinator calls `POST /api/invites` with `{username, role}`; the new user sends the returned token and a password to `POST /api/invites/accept`. The link in `invitePath` has no screen yet.

## Variables
Set in `.env` (never committed). Docker Compose builds the API's `DATABASE_URL` from them.

| Name | Used by | Purpose |
|---|---|---|
| `POSTGRES_PASSWORD` | Database, API | Database password; use letters and digits, because it goes into a URL |
| `COORDINATOR_USERNAME`, `COORDINATOR_PASSWORD` | API | First Coordinator, created only when no Coordinator exists |

Outside Compose the API also reads `DATABASE_URL` and `PORT`; tests read `TEST_DATABASE_URL`.

## Environments
Development: local Docker Compose. Live: a Linux VPS, Render or Railway (not chosen yet, Q-010). Screenshots: headless Playwright (not scaffolded yet).

## Checks
```bash
docker compose run --rm --build test       # type check and API tests (includes a real 30 s offline test)
python3 docs/agents/tools/ledger-lint.py   # knowledge ledger
```
