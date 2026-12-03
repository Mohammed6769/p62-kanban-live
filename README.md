# p62-kanban-live

Live collaborative Kanban board with presence and conflict handling, for a truck trading & fleet sales company that tracked trucks in Excel + WhatsApp.

**Status:** the backend, database, web app and Docker setup are built. Not deployed yet (Q-010).

## Scope
- A new board has five columns and four labels, all editable; card fields and roles are described in [BOARD.md](BOARD.md). Source notes: [INTERVIEW.md](INTERVIEW.md).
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
Web: http://localhost:8081 (proxies `/api` and `/ws`). API: http://localhost:3000. The protocol is in [CONTRACTS.md](docs/agents/CONTRACTS.md) (C-005).

Sign in as the `.env` Coordinator (it owns the Demo Fleet workspace with the 40-truck demo data and is a site administrator at `/site-admin`, like the optional `SITE_ADMIN_USERNAME` account), or choose "Create an account": a workspace of your own is optional, and you can join one with its code. To invite someone, open Admin (Coordinator) or Invite (Member) and give them the link; they set a password through it, or enter their current one if they already have an account. Switch workspaces with the Boards button.

In the never-used Demo Fleet workspace only, Compose adds demo trucks, comments and labels (`SEED_DEMO`, on by default). The demo people have no password. Deleted demo cards do not come back. `docker compose down -v` erases all data, and the next start seeds again.

## Variables
Set in `.env` (never committed). Docker Compose builds the API's `DATABASE_URL` from them.

| Name | Used by | Purpose |
|---|---|---|
| `POSTGRES_PASSWORD` | Database, API | Database password; use letters and digits, because it goes into a URL |
| `COORDINATOR_USERNAME`, `COORDINATOR_PASSWORD` | API | Optional Coordinator of the Demo Fleet workspace, created at startup. Set both or neither; set them on a public host |
| `SITE_ADMIN_USERNAME`, `SITE_ADMIN_PASSWORD` | API | Optional dedicated site administrator (`/site-admin`), created at startup with no board; the name may contain single spaces. Set both or neither |
| `SEED_DEMO` | API | Demo data in the never-used Demo Fleet workspace; Compose default `true` |

Outside Compose the API also reads `DATABASE_URL` and `PORT`; tests read `TEST_DATABASE_URL`.

## Deploy on Render (one Node Web Service)
`npm run build` builds the web app into `apps/web/dist`; the API (Node 26 runs the TypeScript directly, no compile step) serves it with a fallback to `index.html` for client routes, next to `/api/*`, `/ws` and `/health`. The root `.npmrc` keeps dev dependencies (Vite) installed under `NODE_ENV=production`.

| Setting | Value |
|---|---|
| Runtime | Node 26 (`engines`); a Render PostgreSQL database in the same region |
| Build Command | `npm ci && npm run build` |
| Start Command | `npm start` |
| Health Check Path | `/health` |

Environment variables: `DATABASE_URL` (the database's Internal URL; for an external URL append `?sslmode=require`), `NODE_ENV=production`, `COORDINATOR_USERNAME`, `COORDINATOR_PASSWORD` (at least 8 characters), optionally `SITE_ADMIN_USERNAME` and `SITE_ADMIN_PASSWORD` (enter them only in Render), `SEED_DEMO=true`. Render sets `PORT`; the server listens on `PORT`, else 3000. Migrations run at startup.

## Environments
Development: local Docker Compose. Live: Render as above (Q-010 still records the host choice). Screenshots: headless Playwright, written to `docs/design/screens/` by the browser tests.

## Checks
```bash
docker compose run --rm --build test       # type check and API tests (includes a real 30 s offline test)
docker compose run --rm --build web-test   # type check and web unit tests
docker compose -f docker-compose.e2e.yml run --rm --build e2e   # browser tests and screenshots
docker compose -f docker-compose.e2e.yml down
python3 docs/agents/tools/ledger-lint.py   # knowledge ledger
```
