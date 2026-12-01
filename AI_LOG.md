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
