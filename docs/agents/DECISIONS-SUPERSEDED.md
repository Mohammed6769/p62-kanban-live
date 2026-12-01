# Decisions superseded — p62-kanban-live

<!-- graffino-agentic:begin v1 -->
> Decisions that no longer apply. **Never obeyed**; read only to explain old code or a
> past choice. Each points to the entry that replaced it. `ledger-lint.py --fix`
> keeps this file in sync: superseded entries move here from `DECISIONS.md`, and
> their index lines move here from its index.
<!-- graffino-agentic:end -->

## Index
- D-009 · Password sign-in through single-use invites and server-side sessions · _superseded-by D-010_

---

## D-009 · Password sign-in through single-use invites and server-side sessions
- **Status:** superseded-by D-010
- **Date:** 2026-12-01
- **Rule:** Users sign in with username or email plus a password set through a single-use invite link. Roles are stored on the server. Sessions are random tokens stored hashed. The first Coordinator is created from `.env`. Invites and sessions last 7 days. Each user has a unique username (used for `@username`) and an optional email.
- **Why:** Sign-in without a secret would let anyone who knows a username act as that user on a public URL.
- **Rejected:** Username or email only, everywhere or for local use only.
- **Evidence:** User approval of the backend plan, 2026-12-01; Q-011
- **Source:** user · confidence high
