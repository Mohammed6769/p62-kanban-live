# p62-kanban-live

Live collaborative Kanban board with presence and conflict handling, for a truck trading & fleet sales company that tracked trucks in Excel + WhatsApp.

**Status:** the backend, database, web app and Docker setup are built. Not deployed yet (Q-010).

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
Web: http://localhost:8081 (proxies `/api` and `/ws`). API: http://localhost:3000. The protocol is in [CONTRACTS.md](docs/agents/CONTRACTS.md) (C-003).

Sign in on the web app as the first Coordinator. To add a user, open Admin, create an invite and give the link to the user; they set a password through it.

## Variables
Set in `.env` (never committed). Docker Compose builds the API's `DATABASE_URL` from them.

| Name | Used by | Purpose |
|---|---|---|
| `POSTGRES_PASSWORD` | Database, API | Database password; use letters and digits, because it goes into a URL |
| `COORDINATOR_USERNAME`, `COORDINATOR_PASSWORD` | API | First Coordinator, created only when no Coordinator exists |

Outside Compose the API also reads `DATABASE_URL` and `PORT`; tests read `TEST_DATABASE_URL`.

## Environments
Development: local Docker Compose. Live: a Linux VPS, Render or Railway (not chosen yet, Q-010). Screenshots: headless Playwright, written to `docs/design/screens/` by the browser tests.

## Checks
```bash
docker compose run --rm --build test       # type check and API tests (includes a real 30 s offline test)
docker compose run --rm --build web-test   # type check and web unit tests
docker compose -f docker-compose.e2e.yml run --rm --build e2e   # browser tests and screenshots
docker compose -f docker-compose.e2e.yml down
python3 docs/agents/tools/ledger-lint.py   # knowledge ledger
```
