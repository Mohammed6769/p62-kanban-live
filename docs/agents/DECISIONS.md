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
- D-012 · Custom roles per workspace: a custom role sits on top of Member, with eight permission flags the server enforces
- D-015 · KanbanRO boards, join codes and avatars; nobody grants more permissions than they hold
- D-016 · Optional workspaces; two .env site administrators with their own /site-admin page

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

## D-012 · Custom roles per workspace: a custom role sits on top of Member, with eight permission flags the server enforces
- **Status:** approved
- **Date:** 2026-12-03
- **Rule:** The Coordinator of a workspace may create custom roles (`workspace_roles`: name, badge color, eight boolean permissions `can_create_cards`, `can_move_cards`, `can_edit_cards`, `can_delete_or_archive_cards`, `can_manage_labels`, `can_manage_columns`, `can_comment`, `can_invite`) and assign any built-in or custom role to a member (`members.custom_role_id`). Built-in roles stay as they are. A custom-role holder keeps `members.role = 'member'`, and the server reads the flags from the database on every HTTP route and WebSocket message (D-003). Deleting a role returns its members to plain Member. Moving into the delivered column and changing delivered cards stay Coordinator-only; a custom role holding a flag may do the actions a built-in Member never could (delete, restore, label delete, columns) only through that flag.
- **Why:** Teams need roles between Member and Guest without changing the three built-in roles.
- **Rejected:** Inviting straight into a custom role (invites carry built-in roles only); a flag to unlock the delivered column.
- **Evidence:** User request, 2026-12-03; `apps/api/migrations/004_custom_roles.sql`; `apps/api/src/permissions.ts`; C-006
- **Source:** user · confidence high
- **Confirmed:** 2026-12-03

## D-015 · KanbanRO boards, join codes and avatars; nobody grants more permissions than they hold
- **Status:** approved
- **Date:** 2026-12-03
- **Rule:** The product is called KanbanRO. A signed-in user may create any number of boards by giving a name of 2 to 60 characters (default columns, labels, creator is Coordinator); the Coordinator may rename it. Every board has a unique `join_code` (`KRO-XXXX`, uppercase) that the Coordinator may regenerate and that people who can invite may see; any signed-in user who enters it joins as `guest` (idempotent). Members with `can_invite` may change non-Coordinator roles, built-in or custom. Nobody but the Coordinator may give, by invite or role change, to themselves or others, a role with more permissions than their own; the delete/archive, label and column flags of a custom role count as more than the same flag of a built-in Member, because they also allow delete, restore, label delete and column changes. An invite works only while its creator may still grant that role, and accepting one never changes a role already held in that workspace. Every user may keep one profile picture (PNG, JPEG or WebP, at most 1 MB, stored as a data URL in `users.avatar_url`; initials when none). After sign-in the web app opens the hub at `/workspaces`, which lists the user's boards by name. A workspace at sign-up is optional (D-014); the demo trucks stay in Demo Fleet.
- **Why:** A Member could give themselves every permission through a custom role (Q-029).
- **Rejected:** Comparing the eight flags only (misses what a custom role's flags add); letting only the Coordinator assign roles (removes what people who can invite were given).
- **Evidence:** User request, 2026-12-03; `apps/api/src/permissions.ts` (`mayGrant`); `apps/api/test/security.test.ts`; C-009
- **Source:** user · confidence high
- **Confirmed:** 2026-12-03

## D-016 · Optional workspaces; two .env site administrators with their own /site-admin page
- **Status:** approved
- **Date:** 2026-12-03
- **Rule:** Each board is a workspace; a user may be in several or none, with a role in each (`members`). Anyone can sign up with a username, a display name and a password of at least 8 characters, and chooses whether to create a workspace (default yes: columns To Do, In Progress, Done, labels Bug, Feature, Urgent, Blocked, the user is Coordinator). Without one they land on the hub to join with a code or create one. An invite link adds a person to the inviter's workspace with the invited role: a new account sets a password, an existing one proves it. Users sign in with username or email plus password, with server-side sessions (random tokens stored hashed; sessions and invites last 7 days). The `done` column kind is an ordinary finished column. If `COORDINATOR_USERNAME` and `COORDINATOR_PASSWORD` are set, that account is created at startup as Coordinator of Demo Fleet (`slug` `demo-fleet`) and is a site administrator. If `SITE_ADMIN_USERNAME` and `SITE_ADMIN_PASSWORD` are set, that account is created without a workspace and is a site administrator too; its name may contain single spaces, which sign-up and invites never allow. These two are the only site administrators; an account that already had either name gets that only if the password matches, and startup never changes an existing password. Credentials live only in the environment. The site view is its own page, `/site-admin`, with `/api/site-admin/*`; `/admin` is per workspace. `SEED_DEMO=true` fills only Demo Fleet, only while never used. The site administrator sees all accounts, workspaces and active invites, sets new passwords (hashes are never sent to a client), changes built-in roles anywhere, and deletes accounts and workspaces by deactivating them: rows, cards and history stay (D-005). Every board route and WebSocket event acts on one workspace the user belongs to (D-003).
- **Why:** The owner wants a dedicated administrator separate from board coordination, and a page Coordinators do not see.
- **Rejected:** Hardcoding the administrator's name or password in source (anyone reading the repository would control the site).
- **Evidence:** User request, 2026-12-03; `apps/api/src/auth.ts` (`ensureAdmins`); `apps/web/src/screens/SitePage.tsx`; C-010
- **Source:** user · confidence high
- **Confirmed:** 2026-12-03
