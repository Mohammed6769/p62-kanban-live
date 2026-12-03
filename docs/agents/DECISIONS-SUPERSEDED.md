# Decisions superseded — p62-kanban-live

<!-- graffino-agentic:begin v1 -->
> Decisions that no longer apply. **Never obeyed**; read only to explain old code or a
> past choice. Each points to the entry that replaced it. `ledger-lint.py --fix`
> keeps this file in sync: superseded entries move here from `DECISIONS.md`, and
> their index lines move here from its index.
<!-- graffino-agentic:end -->

## Index
- D-009 · Password sign-in through single-use invites and server-side sessions · _superseded-by D-010_
- D-010 · Password sign-in through open sign-up or invites, and server-side sessions · _superseded-by D-011_
- D-011 · Workspaces: every sign-up gets its own, invites add people to one, the fleet demo stays in Demo Fleet · _superseded-by D-014_
- D-013 · KanbanRO boards: named boards, a shareable join code that joins as Guest, profile pictures, and a hub after sign-in · _superseded-by D-015_
- D-014 · Workspaces are optional at sign-up, and the .env account is the only site administrator · _superseded-by D-016_

---

## D-009 · Password sign-in through single-use invites and server-side sessions
- **Status:** superseded-by D-010
- **Date:** 2026-12-01
- **Rule:** Users sign in with username or email plus a password set through a single-use invite link. Roles are stored on the server. Sessions are random tokens stored hashed. The first Coordinator is created from `.env`. Invites and sessions last 7 days. Each user has a unique username (used for `@username`) and an optional email.
- **Why:** Sign-in without a secret would let anyone who knows a username act as that user on a public URL.
- **Rejected:** Username or email only, everywhere or for local use only.
- **Evidence:** User approval of the backend plan, 2026-12-01; Q-011
- **Source:** user · confidence high

## D-010 · Password sign-in through open sign-up or invites, and server-side sessions
- **Status:** superseded-by D-011
- **Date:** 2026-12-01
- **Rule:** Anyone can sign up with a username, a display name and a password of at least 8 characters, or set a password through a single-use invite link. Users sign in with username or email plus password. Roles are stored on the server. If `COORDINATOR_USERNAME` and `COORDINATOR_PASSWORD` are set in `.env`, that account is the first Coordinator and every sign-up is a Member; if both are blank, the first sign-up is Coordinator. Accounts without a password (pending invites, demo people) do not count as registered. Sessions are random tokens stored hashed. Invites and sessions last 7 days. Each user has a unique username (used for `@username` and history), a display name and an optional email.
- **Why:** The app is open to any workspace, and a password still keeps one user from acting as another. On a public host, set the `.env` Coordinator so a stranger cannot claim the role.
- **Rejected:** Invite-only accounts (D-009); first sign-up as the only way to create a Coordinator.
- **Evidence:** User approval of the proposal, 2026-12-01; Q-023
- **Source:** user · confidence high
- **Confirmed:** 2026-12-01

## D-011 · Workspaces: every sign-up gets its own, invites add people to one, the fleet demo stays in Demo Fleet
- **Status:** superseded-by D-014
- **Date:** 2026-12-02
- **Rule:** Each board is a workspace, and a user may be in several, with a role in each (`members`). Anyone can sign up with a username, a display name and a password of at least 8 characters; that creates a personal workspace with the columns To Do, In Progress and Done and the labels Bug, Feature, Urgent and Blocked, and the user is its Coordinator. An invite link adds a person to the inviter's workspace with the invited role: a new account sets a password; an account that has one proves it with that password. Users sign in with username or email plus password, with server-side sessions (random tokens stored hashed; sessions and invites last 7 days). The `done` column kind is an ordinary finished column (no Coordinator-only rules, unlike `delivered`). If `COORDINATOR_USERNAME` and `COORDINATOR_PASSWORD` are set in `.env`, that account is created at startup as Coordinator of the Demo Fleet workspace (`slug` `demo-fleet`, the original truck board); both blank means nobody owns it. `SEED_DEMO=true` fills only Demo Fleet, and only while it has never been used. Every HTTP route and WebSocket event acts on one workspace the user belongs to (D-003).
- **Why:** The product serves any team, while the 40-truck dealership data is only for interview demos and must never appear on a new user's board.
- **Rejected:** A single shared board where the first sign-up is Coordinator (D-010); one database per workspace.
- **Evidence:** User approval of the proposal, 2026-12-02; Q-027; `apps/api/migrations/003_workspaces.sql`
- **Source:** user · confidence high

## D-013 · KanbanRO boards: named boards, a shareable join code that joins as Guest, profile pictures, and a hub after sign-in
- **Status:** superseded-by D-015
- **Date:** 2026-12-03
- **Rule:** The product is called KanbanRO. A signed-in user may create any number of boards by giving a name of 2 to 60 characters (default columns, labels, creator is Coordinator); the Coordinator may rename it. Every board has a unique `join_code` (`KRO-XXXX`, uppercase) that the Coordinator may regenerate and that people who can invite may see; any signed-in user who enters it joins as `guest` (idempotent). Members with `can_invite` may change non-Coordinator roles, built-in or custom. Every user may keep one profile picture (PNG, JPEG or WebP, at most 1 MB, stored as a data URL in `users.avatar_url`; initials when none). After sign-in the web app opens the hub at `/workspaces`, which lists the user's boards by name. Sign-up still creates a personal workspace (D-011); the demo trucks stay in Demo Fleet.
- **Why:** Teams of any domain need several named boards and an easy way to bring people in without an invite link.
- **Rejected:** Joining as Member by default (a code may leak); a separate image store or URL (extra service, hotlinking).
- **Evidence:** User request, 2026-12-03; `apps/api/migrations/005_join_codes_avatars.sql`; `apps/api/src/workspaces.ts`; C-007
- **Source:** user · confidence high

## D-014 · Workspaces are optional at sign-up, and the .env account is the only site administrator
- **Status:** superseded-by D-016
- **Date:** 2026-12-03
- **Rule:** Each board is a workspace; a user may be in several or none, with a role in each (`members`). Anyone can sign up with a username, a display name and a password of at least 8 characters, and chooses whether to create a workspace (default yes: columns To Do, In Progress, Done, labels Bug, Feature, Urgent, Blocked, the user is Coordinator). Without one they land on the hub to join with a code or create one. An invite link adds a person to the inviter's workspace with the invited role: a new account sets a password, an existing one proves it. Users sign in with username or email plus password, with server-side sessions (random tokens stored hashed; sessions and invites last 7 days). The `done` column kind is an ordinary finished column. If `COORDINATOR_USERNAME` and `COORDINATOR_PASSWORD` are set, that account is created at startup as Coordinator of Demo Fleet (`slug` `demo-fleet`) and is the only site administrator; an account that already had the name gets that only if the password matches. `SEED_DEMO=true` fills only Demo Fleet, only while never used. The site administrator sees all accounts, workspaces and active invites, sets new passwords (hashes are never sent to a client), changes built-in roles anywhere, and deletes accounts and workspaces by deactivating them: rows, cards and history stay (D-005). Every board route and WebSocket event acts on one workspace the user belongs to (D-003).
- **Why:** People who only join others should not get an empty board, and someone must be able to help locked-out users without every Coordinator gaining power over all accounts.
- **Rejected:** Site administration for every Coordinator (anyone who signs up is one); permanent erasure (breaks append-only history); showing password hashes.
- **Evidence:** User request and answers, 2026-12-03; `apps/api/src/admin.ts`; `apps/api/migrations/006_site_admin.sql`; C-008
- **Source:** user · confidence high
