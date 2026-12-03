# AI log

## 2026-12-01 · Backend, database and Docker setup (`feat/backend-core`)

- **Tool:** Claude Code (Claude Sonnet 5.5).
- **Asked:** close Q-009, Q-011 and Q-012, plan the backend, then build it with tests first.
- **Decided by the user:** password sign-in through single-use invites (D-009); the C-001 protocol; 7-day invites and sessions; presence heartbeat 10 s and timeout 25 s; due at the end of the day in Europe/Bucharest, notified once per card and date; automatic archiving and due-soon checks every 5 minutes. C-001 was approved before its full text was written.
- **Produced:** SQL schema, REST and WebSocket API, Docker Compose setup, placeholder web app, integration tests against PostgreSQL.
- **Checks:** the first 47 tests failed against a stub server (login returned 404). Final run in Docker: type check passed, 48/48 tests passed, including a real 30 s offline replay. `docker compose up -d --build --wait` from an empty volume: all three services healthy; sign-in, board and WebSocket worked through the web proxy.
- **Mistakes found and fixed:**
  - A client that disconnected during replay stayed "present". The AI found it while re-reading its code, reproduced it with a failing test, then fixed it.
  - The 30 s test slept about 1 ms too little. The sleep was lengthened; the assertion did not change.
  - The first run against the stub hung; `--test-force-exit` was added.
  - `react` and `react-dom` were not saved by the first install, so the web build failed.
  - Port 8080 was taken by a Windows process; the web service uses 8081.
- **AI choices:** all confirmed by the user, including the final C-001 text.
- **Open:** Q-010 (host), Q-013 (moving delivered cards), Q-016 (password rules, sign-in rate limiting).
- **Human review:** approved

## 2026-12-01 · Frontend DS-001 to DS-007 (`feat/frontend-ui`)

- **Tool:** Claude Code (Claude Sonnet 5.5).
- **Asked:** close Q-013, add DS-007, plan the frontend, then build it with tests first.
- **Decided by the user:** only the Coordinator moves a delivered card out, after confirming (Q-013, C-002); the plan's DS-001 additions (filters, move-out confirmation, Move up and down); the app does not open offline (Q-017); only offline edits sync automatically (Q-018); what overdue means and how filters combine (Q-019, Q-020); a sign-out button (Q-021); column accents (Q-022). DS-007 was marked approved before its mock was written.
- **Produced:** the React web app, the Q-013 backend rule, web unit tests, Playwright tests and screenshots in Docker.
- **Checks:** the new API test failed on the old rule before the fix; the first web unit run failed against stubs (36 of 36 reported entries; `conflict.test.ts` failed while loading, so its 4 tests counted as one), and the first browser run failed against the placeholder page (24 failed, 3 not run). Final run: API 49/49, web unit 39/39, browser 30/30 in Docker (27 planned tests and 3 added to cover offline states and a live role change); type check, build and ledger lint passed.
- **Mistakes found and fixed:**
  - A drop position was counted with the moved card still in the list (caught by a unit test).
  - The Admin "Role" select had no clean accessible name (caught by a browser test).
  - Going offline in the conflict dialog dropped the loaded server version, and Archived and Admin showed a load error. The AI found these on re-reading its code, reproduced them with failing tests, then fixed them.
  - At 360px "Add column" squeezed the column and the invite fields were cramped (found in screenshots).
  - A read-only draft could be discarded without confirmation, mention suggestions were capped at 8 without a request, and one backdrop colour was not a token.
- **Test setup corrections (no assertion changed):** one unit test sent the "lastSeq ahead" error after the replay instead of after `hello`; one browser locator also matched a select option; the drag helper now scrolls the card into view; the screenshot spec was renamed to run first.
- **AI choices to confirm:** UI wording not given by the mocks; "Discard changes" offers Undo; a confirmation before discarding a read-only draft; "Back online" hides after 5 s; reconnect waits grow from 0.5 s to 10 s.
- **Open:** Q-010 (host), Q-016 (password rules, sign-in rate limiting).
- **Human review:** approved

## 2026-12-01 · Q-016 hardening, CI and PR #1 review fixes (`feat/frontend-ui`)

- **Tool:** Claude Code (Claude Sonnet 5.5), with three read-only review sub-agents (performance, security, concurrency and reliability).
- **Asked:** close Q-016, run the tests in CI, review PR #1, then fix findings 1-5 and 7-9 with regression tests.
- **Decided by the user:** at least 8 characters for a new password; 5 failed sign-ins in 15 minutes per IP and login (Q-016); C-003 supersedes C-002; findings 6 and 10 stay as notes in ARCHITECTURE.md.
- **Produced:** the in-memory sign-in limit and `X-Real-IP` in nginx; a CI job for type check, API tests and web unit tests beside the ledger lint; these fixes:
  1. A save conflict no longer stores a broken draft, and broken stored drafts are ignored.
  2. The conflict screen marks "Changed" only on the side that changed the field.
  3. nginx does not log `/invite/` and sends `Referrer-Policy: no-referrer` there.
  4. Accepting an invite takes the board lock and never replaces an existing password.
  5. Invalid or unauthenticated WebSocket messages no longer reset the silence timeout.
  7. Archive and delete send the version shown when the confirmation opened.
  8. A reconnect during a draft sync runs the sync again.
  9. Older notification and archived-card responses no longer overwrite newer data.
- **Checks:** the new tests failed before the code (sign-in limit: type check; API review fixes: 4 of 4; web review fixes: the test file failed to load). Final run: type check and build passed, API 58/58, web unit 49/49, browser 30/30, ledger lint passed with two file-size warnings. In a real nginx container an invite request sent the header and left no token in the logs.
- **Test limits:** the screen wiring for fixes 1, 7, 8 and 9 has no component test; their rules are tested in `src/lib`.
- **Open:** Q-010 (host); review findings 6 (database role) and 10 (replay backpressure).
- **Human review:** approved

## 2026-12-01 · Open sign-up, board labels, column deletion and demo data (`main`)

- **Tool:** Claude Code (Claude Sonnet 5.5).
- **Asked:** make the app open and customizable while keeping the truck dealership scenario: sign-up and Member invites, user-managed labels, deletable columns and labels, demo seed data. PR #1 was merged first, at the user's choice.
- **Decided by the user:** D-010 supersedes D-009, with an optional `.env` Coordinator (Q-023); a Member invites Members or Guests (Q-024); only the Coordinator deletes labels (Q-025); any column but the last active one can be deleted, once empty (Q-026); commit on `main`.
- **Produced:** migration 002, sign-up, Member invites, label API and UI, column deletion, `demo.ts` with 9 trucks, C-004.
- **AI choices to confirm:** no seed script existed, so one was written; checklists are `☐`/`☑` lines in descriptions; "Export" was read as the Export label (there is no export feature); labels are stored as ids, so a rename changes no card; deleting a label gives each affected card a new version and a history entry; label edits have no version check (the last save wins); a role change cancels invite links that would become too powerful; demo moves into "Vândut & Livrat" are recorded as System; UI wording and four new label colors. `INTERVIEW.md` is unchanged.
- **Checks:** the new web tests failed before the web code; the new API tests were written first but run only after the API code. Changed assertion, following D-010: a Member's Coordinator invite (not any invite) is refused. Browser tests now send label ids. Final run: type check and build passed, API 70/70, web unit 57/57, browser 33/33 in Docker, ledger lint passed with two file-size warnings. The first browser run had 2 failures (the Guest message on `/admin` had changed and was restored; two elements shared one accessible name).
- **Open:** Q-010 (host); no sign-up rate limit; review findings 6 and 10.
- **Human review:** approved

## 2026-12-01 · Demo seed expanded to 40 trucks (`feat/demo-seed-40-trucks`)

- **Tool:** Claude Code (Claude Sonnet 5.5).
- **Asked:** finish the demo seed after a Docker Desktop crash: 40 trucks over all 5 columns with labels, due dates, assignments, checklists and 25-35 comments; no `//` comments; tests pass; PR to `main`; rebuild the stack so the data loads at http://localhost:8081.
- **Produced:** `demo.ts` with 40 trucks and 33 Romanian comments; seed-only `createdAt` / event time so history is spread over past weeks and in time order; delivered cards keep at least 3 history entries.
- **Checks:** the extended demo test failed first on three points (a test helper used a missing token; 4 comments had no Romanian marker; delivered cards had too little history and comments were ordered before moves), all fixed in code or seed data, no existing assertion changed. Final run: type check and build passed, API 71/71, web unit 57/57, ledger lint passed with two file-size warnings. Browser tests were not run.
- **Human review:** approved

## 2026-12-02 · UI polish and Dark / Light toggle (`feat/ui-polish-theme-toggle`)

- **Tool:** Claude Code (Claude Sonnet 5.5).
- **Asked:** expand the demo seed to 40 trucks (already merged in PR #3, checked, not redone); polish the card, column header, label and modal design; add a persisted Dark / Light toggle; improve small screens; no `//` comments; all tests pass; PR, merge, rebuild the stack.
- **Produced:** `lib/theme.ts` and `ThemeToggle` (header of Board, Admin and Archived; saved in `localStorage` as `p62.theme`; the system preference decides until a choice is made); cards with a hover lift and a red (overdue) or amber (due soon) left edge; bolder bordered label chips; column count pills; dialog backdrop, padding, slide-in and input focus ring; smaller-screen header wrap. Colors are unchanged. DESIGN.md notes the toggle. PATTERN-005 (candidate).
- **AI choices to confirm:** the sign-in and sign-up screens have no toggle (they follow the system or the saved choice); "priority" is shown as overdue / due soon only, since labels are user-defined.
- **Checks:** theme unit tests written first. Type check and build passed, API 71/71, web unit 60/60, browser 34/34 in Docker (new theme test), screenshots regenerated and viewed (light and dark, 1440 and 360 px), no `//` comments in `apps/api` or `apps/web`.
- **Human review:** approved

## 2026-12-02 · Board summary strip, ghost "Add column", card checklist and price (`feat/board-summary-checklist-pills`)

- **Tool:** Claude Code (Claude Sonnet 5.5).
- **Asked:** a dashed ghost "+ Add column" at the end of a smoothly scrolling board; a KPI strip (active, ready for sale, overdue as a filter toggle, portfolio value in EUR); checklist progress and a minimum-price badge on the card face. PR #3 log entry marked approved.
- **Produced:** `lib/summary.ts` (checklist count, price parsing, totals), `SummaryStrip` and `CardFacts` in `Board.tsx`, styles, one browser test. No API, permission or decision change.
- **AI choices to confirm:** the price is read from the description text ("Minimum price … EUR"), since there is no price field; every role sees it, because Guests may read the description (Q answer, 2026-12-01); "active" and the portfolio value exclude delivered and archived cards and ignore the current filters; "ready" uses the column kind, not its name; the strip shows how many cards have a price.
- **Checks:** summary unit tests written first. Type check and build passed, API 71/71, web unit 64/64, browser 35/35 in Docker; screenshots regenerated and viewed; no `//` comments in `apps/api` or `apps/web`.
- **Human review:** approved


## 2026-12-02 · Fleet-themed sign-in and sign-up showcase (`feat/auth-fleet-showcase`)

- **Tool:** Claude Code (Claude Sonnet 5.5).
- **Asked:** redesign the sign-in and sign-up screens for a heavy-truck dealership and fleet Kanban: split-screen showcase, dark industrial look, inline SVG truck emblem, live-style pipeline preview (Achiziție, Service & RAR, Gata de vânzare, Livrat); keep inputs, labels, keyboard use and tests; no `//` comments; tests pass; PR, merge, rebuild.
- **Produced:** `AuthShowcase` (decorative, `aria-hidden`), a two-column / stacked `Panel` for Sign in, Sign up and Accept invite, a red hint when the password is under 8 characters, fade-in on screen change (motion-safe). No API, permission or decision change.
- **AI choices to confirm:** the showcase stays dark in both themes (the form side follows the theme); the pipeline counts are sample numbers, not live data; the Accept invite screen uses the same layout.
- **Checks:** type check passed, web unit 64/64, browser 35/35 in Docker, screenshots regenerated and viewed (light and dark, 1440 and 360 px), no `//` comments in `apps/web`. No new tests: existing auth tests cover the unchanged behavior.
- **Human review:** approved

## 2026-12-02 · Multi-workspace Kanban with an isolated Demo Fleet (`feat/multi-workspace`)

- **Tool:** Claude Code (Claude Sonnet 5.5).
- **Asked:** a general-purpose "P62 Board" sign-in showcase; a clean personal workspace for every sign-up; the 40-truck dataset only in a dedicated demo workspace; a summary strip that adapts to any board; tests, ledger, PR, merge, rebuild.
- **Produced:** migration `003_workspaces.sql` (`members`, `boards.slug`, the original board becomes Demo Fleet, `invites` carry board and role, `users.role` removed, `done` column kind); every API query, the WebSocket hub, replay, presence, jobs and notifications scoped to one workspace (`X-Workspace` header, `hello.boardId`); `GET /api/workspaces`; sign-up creates a workspace (To Do, In Progress, Done; Bug, Feature, Urgent, Blocked); invites add a person to the inviter's workspace, and existing accounts accept with their password (sign-in limit applies); the `.env` Coordinator owns Demo Fleet; demo seed only fills Demo Fleet; web workspace switcher, adaptive summary strip (Active, Done, Overdue, Portfolio only when priced cards exist), general workflow showcase. D-011 supersedes D-010, C-005 supersedes C-004, Q-027 records the answer (Q-023 pointed to it).
- **AI choices to confirm:** a person added by invite to a workspace gets no personal workspace of their own; an unknown or foreign `X-Workspace` is `forbidden`, never a silent fallback; `Done` counts cards in `done` or `delivered` columns and those cards are never overdue; Portfolio keeps the "Minimum price … EUR" description rule.
- **Assertions changed (approved with D-011):** API `open-workspace.test.ts` (sign-up role is Coordinator; "first sign-up is Coordinator" became "every sign-up has a workspace of its own"; the demo test uses the `.env` Coordinator instead of a first sign-up) and web `summary.test.ts` (`ready` became `done`).
- **Checks:** type check and build passed, API 80/80 (9 new), web unit 67/67 (3 new), browser 38/38 in Docker (3 new; one offline Admin test and one screenshot test each failed once and passed on rerun, no code change), screenshots regenerated and viewed (light and dark, 1440 and 360 px), ledger lint passed with two file-size warnings, no `//` comments in `apps/api` or `apps/web`.
- **Human review:** approved

## 2026-12-03 · Color swatch picker for labels (`feat/color-swatch-picker`)

- **Tool:** Claude Code (Claude Sonnet 5.5).
- **Asked:** replace the text-only color dropdown in the label manager with a visual swatch picker.
- **Produced:** `ColorSelect` in `LabelManager.tsx` is now a `radiogroup` of round `radio` buttons (`aria-label` = color name, `aria-checked`, arrow-key navigation, checkmark and ring on the selected one) filled with the label badge colors; used for create and edit label. No role color picker exists. Color values and API payloads are unchanged.
- **AI choices to confirm:** the browser test `open-workspace.spec.ts` changed how it picks a color (click a radio instead of `selectOption`); its assertions are unchanged.
- **Checks:** type check passed, web unit 67/67, browser 38/38 in Docker, screenshots regenerated and viewed (light and dark), no `//` comments in `apps/web`. No ledger change.
- **Human review:** approved

## 2026-12-03 · Workspace custom roles managed by the Coordinator (`feat/custom-roles`)

- **Tool:** Claude Code (Claude Sonnet 5.5).
- **Asked:** custom roles per workspace with a name, badge color and eight permission flags, enforced on the server; Coordinator-only role endpoints; assign built-in or custom roles in Admin; a Roles & Permissions section with the swatch picker; role badge in the header and the team list; tests; ledger; PR, merge, rebuild.
- **Produced:** migration `004_custom_roles.sql` (`workspace_roles`, `members.custom_role_id`, delete sets it null); `permissions.ts` with flags, `requirePermission` and `requireElevated`; checks in cards, columns, labels, comments and invites (HTTP and WebSocket share them); `roles.ts` and `GET/POST/PATCH/DELETE /api/roles`; `PATCH /api/users/:id/role` also takes `customRoleId`; `user` carries `permissions` and `customRole`; web `Roles` component, role badge in the Board header and Users table, UI permission helpers take the user. D-012 and C-006 (supersedes C-005) added.
- **AI choices to confirm:** a custom role holder is stored as `member` with the flags on top; custom roles may delete, restore, delete labels and manage columns only through their flag; `can_delete_or_archive_cards` covers archive, restore and delete; delivered cards and the delivered column stay Coordinator-only; invites cannot grant a custom role; role changes are not broadcast, so another user's open page updates on reload or on the next Admin or board load.
- **Checks:** type check passed, API 91/91 (10 new), web unit 71/71 (4 new), browser 40/40 in Docker (2 new), screenshots regenerated and viewed, no `//` comments in `apps/api` or `apps/web`. No existing assertion changed.
- **Human review:** approved

## 2026-12-03 · Admin page visual upgrade (`feat/admin-redesign`)

- **Tool:** Claude Code (Claude Sonnet 5.5).
- **Asked:** a centered 1140px Admin container with a subtitle; a horizontal invite bar; a roles builder with a live badge preview, permission tiles and role cards; a team table with initials avatars, role badges and inline controls; tests, PR, merge, rebuild web.
- **Produced:** web only (`Admin.tsx`, `Roles.tsx`, `app.css`); no API, permission, decision or contract change. Controls, labels and accessibility names are kept. Existing custom roles are now cards (badge, member count, active-permission pills, Edit and Delete); the editor opens with Edit.
- **AI choices to confirm:** no deactivate or remove control, because no API or rule exists (recorded as Q-028); the role editor is collapsed until Edit, so my own browser test `custom-roles.spec.ts` (written last session) now clicks Edit and Delete role from the card header, with the same assertions; the preview pill is `aria-hidden`; on narrow screens table rows become stacked blocks.
- **Checks:** type check and build passed, web unit 71/71, browser 40/40 in Docker, screenshots regenerated and viewed (light, dark, 1440 and 360 px), no `//` comments in `apps/web`, ledger lint passed.
- **Human review:** approved


## 2026-12-03 · KanbanRO: named boards, hub, join codes, avatars (`feat/kanbanro-hub`)

- **Tool:** Claude Code (Claude Sonnet 5.5).
- **Asked:** rebrand to KanbanRO; named boards with `POST /api/workspaces` and rename; Demo Fleet isolation; split-screen board hub at `/workspaces`; board name in the header; adaptive KPI strip; `join_code` with join, copy and regenerate; profile avatars; Admin for people who can invite; tests; ledger; PR, merge, rebuild.
- **Produced:** migration `005_join_codes_avatars.sql` (`boards.join_code` backfilled, `users.avatar_url`); `workspaces.ts` routes (`POST/GET/PATCH /api/workspaces…`, `join`, `join-code/regenerate`, `PUT/DELETE /api/me/avatar`); `GET /api/roles/assignable`; role changes open to `can_invite` (not for Coordinators); web `Hub`, `Profile`, `Avatar`, Admin join-code bar and rename, avatars on header, cards, comments and team table, KanbanRO brand, EUR amounts count for the summary strip. D-013 added; C-007 supersedes C-006.
- **AI choices to confirm:** sign-up still creates a personal workspace (D-011 untouched), and sign-up and invite links still open the board while sign-in opens the hub; a joined user is a Guest; avatars are data URLs in the database; the workspace switcher dropdown was removed in favor of the hub; `GET /api/roles` stays Coordinator-only (an existing test asserts it) so `can_invite` users read `GET /api/roles/assignable`; the join code is shown only to people who can invite; D-013 and C-007 were added from this request without a separate PROPOSAL step.
- **Existing tests edited:** `auth.spec.ts` and `workspaces.spec.ts` (new landing on the hub, brand name, switcher replaced by the Boards button). No other assertion changed.
- **Checks:** type check passed, API 99 tests, web unit 75, browser 46 in Docker, screenshots regenerated (incl. DS-007-hub), no `//` comments in `apps/api` or `apps/web`, ledger lint run below.
- **Human review:** approved

## 2026-12-03 · Board header spread layout (`feat/topbar-layout`)

- **Tool:** Claude Code (Claude Sonnet 5.5).
- **Asked:** a full-width Board header with balanced spacing and the board name as a pill on the right edge.
- **Produced:** web only (`Board.tsx`, `app.css`): brand and Boards on the left, actions grouped in the middle, board name pill on the right; wraps on narrow screens. Labels and selectors unchanged; no API, decision or contract change.
- **AI choices to confirm:** the layout applies to the Board header only (Admin and Archived keep `.topbar`); on mobile the actions row drops below and the pill stays on the right.
- **Checks:** see PR; no `//` comments in `apps/web`.
- **Human review:** approved

## 2026-12-03 · Single Node Web Service on Render (`feat/render-deploy`)

- **Tool:** Claude Code (Claude Sonnet 5.5).
- **Asked:** make the app deploy as one Node Web Service: root build, API serving the built web app with SPA fallback, root `npm start`, Render settings in the README.
- **Produced:** `apps/api/src/static.ts` and a `webDir` option in `server.ts` (`main.ts` turns it on when `apps/web/dist` exists); root `start` script; root `.npmrc` (`include=dev`); README section; `static.test.ts`. No ledger change.
- **AI choices to confirm:** there is no compile step because Node 26 runs the `.ts` sources (as the Docker image does), so `npm start` runs `node apps/api/src/main.ts`; `.npmrc` `include=dev` so `npm ci` still installs Vite when Render sets `NODE_ENV=production`; the static handler serves only GET and HEAD outside `/api`, `/ws`, `/health`, and unknown files with an extension are 404; `PORT` empty falls back to 3000. Not changed: behind Render the sign-in limit sees the proxy address unless `X-Real-IP` is set, so attempts are counted per login name across all clients.
- **Checks:** see PR; no `//` comments in `apps/api` or `apps/web`.
- **Human review:** approved

## 2026-12-03 · Fix: static 404 and a premature merge (`fix/static-404`)

- **Tool:** Claude Code (Claude Sonnet 5.5).
- **What happened:** PR #13 was merged while its test and CI run had failed, because my command chained the merge after the check watch without stopping on failure. The failing test was `static.test.ts`: a missing file such as `/missing.js` fell through to the API and got 401.
- **Produced:** the static handler now answers 404 itself for missing files and paths outside the web folder. No assertion changed.
- **Checks:** see PR.
- **Human review:** approved

## 2026-12-03 · Guest cannot move a card over WebSocket (`test/guest-ws-move`)

- **Tool:** Claude Code (Claude Sonnet 5.5).
- **Asked:** an integration test showing a `guest` (`invitat`) cannot move a card via WebSocket.
- **Produced:** `apps/api/test/guest-move.test.ts`: a cross-column move and a reorder are refused with `forbidden`, cards and stored tables stay unchanged, and the same message succeeds for the Coordinator. No product code changed; the server already enforced this (D-003).
- **Checks:** see PR; no `//` comments in `apps/api` or `apps/web`.
- **Human review:** approved

## 2026-12-03 · 30 s disconnect recovery in the browser (`test/reconnect-30s`)

- **Tool:** Claude Code (Claude Sonnet 5.5).
- **Asked:** an automated test of two clients where Client B is disconnected for 30 s while Client A changes the board, and B recovers every change in order without a refresh.
- **Produced:** `apps/web/e2e/reconnect.spec.ts`: B goes offline for a real 30 s; A's side creates a card, moves a card and adds a comment; B shows none of it while offline, then reconnects on its own, shows all three, receives the events once with consecutive sequence numbers, and is never reloaded. No product code changed. The API-level 30 s replay test already existed in `replay.test.ts`.
- **AI choices to confirm:** the disconnect is the browser going offline and back online (Playwright `setOffline`), not a server outage; Client A's changes are sent through the API with A's session while A's page shows them.
- **Checks:** see PR; no `//` comments in `apps/api` or `apps/web`.
- **Human review:** approved

## 2026-12-03 · Two-browser concurrent edit and archive conflicts (`test/two-browser-conflicts`)

- **Tool:** Claude Code (Claude Sonnet 5.5).
- **Asked:** a browser test with two signed-in clients editing the same card field at once, and moving a card another user has just archived.
- **Produced:** `apps/web/e2e/two-clients.spec.ts`: the second save gets 409 `conflict`, both texts are shown, nothing is preselected or overwritten, and a manual merge reaches both browsers (D-008); moving a just-archived card gets 409 `card_archived`, shows "This card is archived.", and the card stays archived in its column. No product code changed.
- **AI choices to confirm:** to make the archive race deterministic, the test holds Client B's incoming WebSocket board events so B still shows the card; the request and the server's refusal are real. Also fixed a 1 ms timer flake in `reconnect.spec.ts` (the wait is now 30,050 ms; the 30,000 ms assertion is unchanged).
- **Seen, not fixed:** `states.spec.ts` "offline on Archived cards and Admin" failed once in a full run ("Could not load users." shown after going offline), then passed 20 of 20 repeats alone. Likely cause, not verified: a user-list reload still in flight when Admin goes offline.
- **Checks:** see PR; no `//` comments in `apps/api` or `apps/web`.
- **Human review:** approved

## 2026-12-03 · Security test suite (`test/security-suite`)

- **Tool:** Claude Code (Claude Sonnet 5.5).
- **Asked:** a security suite: unauthenticated and forged or expired sessions, cross-workspace isolation, role escalation, append-only history, and HTML/script payload safety.
- **Produced:** `apps/api/test/security.test.ts` and `apps/web/e2e/xss.spec.ts` (payloads render as text and do not run). No product code changed.
- **Found, not fixed:** a Member (or any non-Coordinator with `can_invite`) can assign themselves a custom role with more permissions (200). D-013 allows it, so it is recorded as Q-029 with a proposed rule, and kept as a `todo` test.
- **AI choices to confirm:** the tests follow D-012 and D-013, so a Member inviting `member`/`guest` and changing non-Coordinator roles is not treated as Coordinator-only; the browser test was added because API tests cannot show that a payload does not run.
- **Checks:** see PR; no `//` comments in `apps/api` or `apps/web`.
- **Human review:** approved

## 2026-12-03 · Optional workspace at sign-up and site administration (`feat/site-admin-optional-workspace`)

- **Tool:** Claude Code (Claude Sonnet 5.5).
- **Asked:** a minimalist `/admin` with all users, workspaces and invites, password status and reset, role changes and deletion; an optional workspace at sign-up; tests; PR.
- **Decided by the user:** site administration belongs to the `.env` account only; deletion deactivates and keeps history.
- **Produced:** migration `006_site_admin.sql`; `admin.ts` and `/api/admin/*`; accounts without a workspace; sign-up choice and optional name; `SiteAdmin` (tab on `/admin`), flat admin sections; D-014 (supersedes D-011), C-008 (supersedes C-007), README and `.env.example`.
- **AI choices to confirm:** password hashes are not sent, only "hashed" or "not set"; an existing account with the `.env` name becomes administrator only if the password matches; deleted usernames stay taken; the only Coordinator of a shared workspace cannot be deleted; admin role changes use built-in roles; `/accept-invite` shows the hub with the join-code form.
- **Found and fixed:** a browser test showed the hub's join form being remounted when boards loaded, which wiped typed input.
- **Not changed:** Q-029 (self-escalation through custom roles) is still open.
- **Checks:** see PR; no `//` comments in `apps/api` or `apps/web`.
- **Human review:** approved

## 2026-12-03 · Close the privilege escalation, Q-029 (`fix/q-029-escalation`)

- **Tool:** Claude Code (Claude Sonnet 5.5).
- **Asked:** stop anyone assigning or inviting a role with more permissions than their own, or raising their role by accepting an invite; security tests; resolve Q-029.
- **Produced:** `mayGrant`/`requireGrant` in `permissions.ts`, used by invite, invite acceptance and role change; replacing a pending invite now clears a custom role; five new tests and the former `todo` in `security.test.ts` (written first, 5 failed before the fix); D-015 (supersedes D-013), C-009 (supersedes C-008), Q-029 answered.
- **AI choices to confirm:** a custom role's delete/archive, label and column flags count as more than a built-in Member's, so a Member cannot hand them out; an invite is refused at acceptance when its creator may no longer grant that role; changing one's own role within one's permissions, and lowering the role of someone with more permissions (not the Coordinator), remain allowed. The web Admin page is unchanged: a refused choice shows the server's message.
- **Checks:** see PR; no `//` comments in `apps/api` or `apps/web`.
- **Human review:** approved

## 2026-12-03 · Dedicated site administrator and `/site-admin` (`feat/dedicated-site-admin`)

- **Tool:** Claude Code (Claude Sonnet 5.5).
- **Asked:** a dedicated site-administrator account with a given name (with a space) and password, seeded at startup; the site view on its own `/site-admin` route with 403 for others; Q-029 fixed; tests, docs, PR.
- **Done differently:** the name and password are not in the repository (AGENTS.md hard rule). The account is seeded from `SITE_ADMIN_USERNAME` and `SITE_ADMIN_PASSWORD`; the requested values were written only to the local, ignored `.env`.
- **Produced:** `ensureAdmins` (replaces `ensureCoordinator`); API routes renamed `/api/admin/*` → `/api/site-admin/*`; `/site-admin` page, removed from `/admin`; compose variables; DS-008; D-016 (supersedes D-014), C-010 (supersedes C-009). Q-029 was already fixed (D-015); its tests pass unchanged.
- **Existing tests edited:** route paths and the site view's location changed in `site-admin.test.ts`, `security.test.ts`, `site-admin.spec.ts` and the screenshot spec, because the request moved them.
- **AI choices to confirm:** spaces are allowed only in the dedicated administrator's name; an existing password is never overwritten; a non-administrator opening `/site-admin` sees a refusal message (the 403 is on the API).
- **Found and fixed:** the intermittent `states.spec.ts` offline Admin failure recorded earlier recurred: a user-list refresh failing because the browser went offline showed "Could not load users.". Admin now ignores a failure while offline (it reloads on reconnect).
- **Checks:** see PR; no `//` comments in `apps/api` or `apps/web`.
- **Human review:** approved
