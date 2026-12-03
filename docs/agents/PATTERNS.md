# Patterns — p62-kanban-live

<!-- graffino-agentic:begin v1 -->
> How we build things here. Copy only `approved` entries. `candidate` = seen once or
> not yet confirmed; agents add these freely. Promotion needs the user's OK.
<!-- graffino-agentic:end -->

## Index
- PATTERN-001 · One write path for every board change · candidate
- PATTERN-002 · Integration tests on a throwaway database · candidate
- PATTERN-003 · Web rules live in framework-free modules · candidate
- PATTERN-004 · Browser tests on a throwaway Compose stack · candidate
- PATTERN-005 · Theme is a `data-theme` attribute on `<html>` · candidate
- PATTERN-006 · Every query is scoped by the session's workspace · candidate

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

## PATTERN-003 · Web rules live in framework-free modules
- **Status:** candidate
- **How:** Put rules (permissions, event application, drafts, sync, filters, ordering, reconnect) in `apps/web/src/lib` with no React import, and test them with `node:test`. Screens call them.
- **Example:** `apps/web/src/lib/sync.ts`, `apps/web/test/drafts.test.ts`

## PATTERN-004 · Browser tests on a throwaway Compose stack
- **Status:** candidate
- **How:** Run Playwright through `docker-compose.e2e.yml`: no published ports, database in memory. Each test creates its own users and cards through the API and finds elements by role and name.
- **Example:** `docker-compose.e2e.yml`, `apps/web/e2e/helpers.ts`
## PATTERN-005 · Theme is a `data-theme` attribute on `<html>`
- **Status:** candidate
- **How:** `apps/web/src/lib/theme.ts` decides the theme (stored choice, else `prefers-color-scheme`); `main.tsx` sets `data-theme` before the first render and `tokens.css` overrides the color tokens under `:root[data-theme='dark']`. Components never read the theme.
- **Example:** `apps/web/src/lib/theme.ts`, `apps/web/src/components/ThemeToggle.tsx`

## PATTERN-006 · Every query is scoped by the session's workspace
- **Status:** candidate
- **How:** `sessionUser` resolves the active workspace (`X-Workspace` or `hello.boardId`, else the first membership) and puts `boardId` and the per-workspace `role` on `User`. Writes go through `userWrite` (locks that board row); reads take `user.boardId`; every SQL on `cards`, `columns`, `labels`, `members`, `event_log` filters `board_id`. A new route or action copies this and adds a cross-workspace case to `apps/api/test/workspaces.test.ts`.
- **Example:** `apps/api/src/write.ts`, `apps/api/src/cards.ts`, `apps/api/test/workspaces.test.ts`
