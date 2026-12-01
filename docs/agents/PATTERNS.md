# Patterns — p62-kanban-live

<!-- graffino-agentic:begin v1 -->
> How we build things here. Copy only `approved` entries. `candidate` = seen once or
> not yet confirmed; agents add these freely. Promotion needs the user's OK.
<!-- graffino-agentic:end -->

## Index
- PATTERN-001 · One write path for every board change · candidate
- PATTERN-002 · Integration tests on a throwaway database · candidate

---

## PATTERN-001 · One write path for every board change
- **Status:** candidate
- **How:** Register the change in `actions.ts` with a zod schema and run it through `userWrite`; HTTP and WebSocket both call it. Inside, the board is locked, the role is current, and `emit` appends the event. Publish only after the commit.
- **Example:** `apps/api/src/actions.ts`, `apps/api/src/write.ts`
- **Confirmed:** 2026-12-01

## PATTERN-002 · Integration tests on a throwaway database
- **Status:** candidate
- **How:** Each test file calls `startApp()`: a new PostgreSQL database, a real server on a free port, dropped afterwards. No database mocks.
- **Example:** `apps/api/test/helpers.ts`
- **Confirmed:** 2026-12-01

