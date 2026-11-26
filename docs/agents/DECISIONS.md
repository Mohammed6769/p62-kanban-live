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
