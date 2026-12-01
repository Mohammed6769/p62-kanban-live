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
