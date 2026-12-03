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
