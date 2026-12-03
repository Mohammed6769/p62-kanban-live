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
