# Decisions — p62-kanban-live

<!-- graffino-agentic:begin v1 -->
> Constraints the code must obey. Status: `approved` (obey) · `proposed` (do not
> build on it) · `superseded-by <ID>` (kept to explain old code).
> Adding or changing an entry needs the user's OK (AGENTS.md → The gate).
<!-- graffino-agentic:end -->

## Index
- D-001 · Run database and local backing services in Docker Compose
- D-002 · Use Node.js, TypeScript, PostgreSQL, React/Vite, and WebSocket
- D-003 · Enforce role permissions on the server for every HTTP route and WebSocket event
- D-005 · Persist data and append-only card history in PostgreSQL
- D-006 · WebSocket sync with sequence-number event replay
- D-007 · Fractional indexing for card order
- D-008 · Detect conflicts, keep the draft, show both versions
- D-010 · Password sign-in through open sign-up or invites, and server-side sessions

---

## D-001 · Run database and local backing services in Docker Compose
- **Status:** approved
- **Date:** 2026-11-26
- **Rule:** Run PostgreSQL and any local backing services through `docker compose up`.
- **Why:** Required by the project spec so anyone can start the full environment locally in minutes.
- **Rejected:** Local native PostgreSQL install only. Harder to reproduce across machines.
- **Evidence:** AGENTS.md:94
- **Source:** user · confidence high
- **Confirmed:** 2026-11-26

## D-002 · Use Node.js, TypeScript, PostgreSQL, React/Vite, and WebSocket
- **Status:** approved
- **Date:** 2026-11-26
- **Rule:** Build the backend in Node.js + TypeScript with PostgreSQL and WebSocket, and the frontend in React + Vite + TypeScript.
- **Why:** Node.js v26 is installed locally and TypeScript keeps types and WebSocket contracts aligned across client and server.
- **Rejected:** Next.js with separate WebSocket server. Extra framework overhead for a real-time SPA.
- **Evidence:** AGENTS.md:83
- **Source:** user · confidence high
- **Confirmed:** 2026-11-26

## D-003 · Enforce role permissions on the server for every HTTP route and WebSocket event
- **Status:** approved
- **Date:** 2026-11-26
- **Rule:** Validate user identity and role permissions server-side on every HTTP endpoint and every incoming WebSocket message.
- **Why:** Guests (`invitat`) must never mutate or move cards over WebSocket, even with crafted client messages.
- **Rejected:** UI-only button hiding. Easily bypassed directly via WebSocket or API calls.
- **Evidence:** AGENTS.md:95
- **Source:** docs · confidence high
- **Confirmed:** 2026-11-26

## D-005 · Persist data and append-only card history in PostgreSQL
- **Status:** approved
- **Date:** 2026-12-01
- **Rule:** Persist application data, including append-only card history, in PostgreSQL.
- **Why:** Relational persistence for the board and its history.
- **Evidence:** User request, 2026-12-01; ARCHITECTURE.md → State and storage
- **Source:** user · confidence high
- **Confirmed:** 2026-12-01

## D-006 · WebSocket sync with sequence-number event replay
- **Status:** approved
- **Date:** 2026-12-01
- **Rule:** Send live updates over WebSocket. Board events carry a sequence number; on reconnect the client sends the last one received and the server replays the missed events.
- **Why:** No manual refresh, and no missed events after a disconnect.
- **Evidence:** User request, 2026-12-01; ARCHITECTURE.md → Data flow; INTERVIEW.md → Dealbreakers
- **Source:** user · confidence high
- **Confirmed:** 2026-12-01

## D-007 · Fractional indexing for card order
- **Status:** approved
- **Date:** 2026-12-01
- **Rule:** Order cards within a column with fractional index keys.
- **Why:** A move can be saved without renumbering the other cards.
- **Evidence:** User request, 2026-12-01; ARCHITECTURE.md → State and storage
- **Source:** user · confidence high
- **Confirmed:** 2026-12-01

## D-008 · Detect conflicts, keep the draft, show both versions
- **Status:** approved
- **Date:** 2026-12-01
- **Rule:** Keep one version number per card and check it on every save, so edits to different fields from the same version also conflict. On a stale version, do not overwrite: alert the user, keep their draft, show it beside the server version, and let them keep one or merge manually. Reject a concurrent move of the same card with a clear message. Run the same check on cached offline edits at reconnect.
- **Why:** Silent data loss is a dealbreaker.
- **Evidence:** User request, 2026-12-01; INTERVIEW.md → Simultaneous edits and conflicts; Q-002
- **Source:** user · confidence high
- **Confirmed:** 2026-12-01

## D-010 · Password sign-in through open sign-up or invites, and server-side sessions
- **Status:** approved
- **Date:** 2026-12-01
- **Rule:** Anyone can sign up with a username, a display name and a password of at least 8 characters, or set a password through a single-use invite link. Users sign in with username or email plus password. Roles are stored on the server. If `COORDINATOR_USERNAME` and `COORDINATOR_PASSWORD` are set in `.env`, that account is the first Coordinator and every sign-up is a Member; if both are blank, the first sign-up is Coordinator. Accounts without a password (pending invites, demo people) do not count as registered. Sessions are random tokens stored hashed. Invites and sessions last 7 days. Each user has a unique username (used for `@username` and history), a display name and an optional email.
- **Why:** The app is open to any workspace, and a password still keeps one user from acting as another. On a public host, set the `.env` Coordinator so a stranger cannot claim the role.
- **Rejected:** Invite-only accounts (D-009); first sign-up as the only way to create a Coordinator.
- **Evidence:** User approval of the proposal, 2026-12-01; Q-023
- **Source:** user · confidence high
- **Confirmed:** 2026-12-01
