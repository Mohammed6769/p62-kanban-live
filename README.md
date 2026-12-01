# p62-kanban-live

Live collaborative Kanban board with presence and conflict handling, for a truck trading & fleet sales company that tracked trucks in Excel + WhatsApp.

**Status:** the app is not scaffolded yet.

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

## Variables
Planned; set in `.env` (never committed).

| Name | Used by | Purpose |
|---|---|---|
| `DATABASE_URL` | Backend | PostgreSQL connection string |
| `JWT_SECRET` / `SESSION_SECRET` | Backend | Auth signing secret (final name not decided) |

## Environments
Development: local Docker Compose. Live: a Linux VPS, Render or Railway (not chosen yet). Screenshots: headless Playwright (not scaffolded yet).

## Commands
Install, build, run and test commands do not exist yet. Ledger check:

```bash
python3 docs/agents/tools/ledger-lint.py
```
