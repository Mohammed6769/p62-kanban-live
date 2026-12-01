# AGENTS.md — p62-kanban-live

<!-- graffino-agentic:begin v1 -->
## How we work here

**Before any work:** `git fetch --all --prune`, then `git pull --ff-only`. Stop on a
non-fast-forward or on uncommitted changes you did not make.

**Always load** (indexes; open the entry, or its topic file, before you rely on it):
`docs/agents/DECISIONS.md`, `docs/agents/PATTERNS.md`,
`docs/agents/CONTRACTS.md`, `docs/agents/OPEN-QUESTIONS.md`, `CONTEXT.md`.

**Load on demand:**

| When | Load |
|---|---|
| You rely on an entry | the entry, or its topic file under `docs/agents/<kind>/` |
| Structural work | `docs/agents/ARCHITECTURE.md` |
| Old code or a past decision needs explaining | `docs/agents/DECISIONS-SUPERSEDED.md`, `PATTERNS-SUPERSEDED.md` (never obeyed) |
| UI work | `docs/design/DESIGN.md`, `docs/design/registry.yaml` |

**Flow:** a change to more than a few lines, or one with a design choice, starts with
`/plan`. The approved plan runs with `/build`. Small fixes go straight to build, with
tests first where tests exist.

### The gate
Ask yourself: **does this change something already approved?**
- **Do, then report:** add a `candidate` pattern; add or answer an open question
  (only with an answer the user gave); write a `Proposed answer` the evidence
  supports (the question stays `investigating` until the user confirms it); fix a
  typo, link or moved path; code that follows the approved entries.
- **Propose and wait:** change, supersede or delete an `approved` pattern or
  decision; promote `candidate → approved`; add a decision; code that contradicts an
  entry. Use this shape, then stop:

```text
PROPOSAL: <add-decision | change | supersede | promote | delete>
- Existing: <ID and what it says, or "none">
- Proposed: <the new rule>
- Why now: <what changed>
- Impact: <files that follow the old rule>
- If approved: <old ID> → superseded-by <new ID> (kept, not deleted)
```
Before you propose, check `docs/agents/REJECTED.md`: never re-propose a rejected item
without new evidence. A rejected proposal is added there with the reason.

### Hard rules
- Build only from `approved` entries. Unanswered means out of scope: record a Q-,
  never invent a value, a requirement or a behaviour.
- Add nothing nobody asked for. Note it as a suggestion instead.
- Build the smallest change that meets the approved criteria, reusing existing code.
  A new abstraction, dependency, configuration option, extension point or broad
  refactor needs a concrete reason today. Never at the cost of tests or error handling.
- Tests first where the repo has tests. Never change what an existing test asserts
  to make code pass; an assertion you think is wrong goes to the user.
- Never write a secret, token, password or personal data into a file, commit or log.
- Never push, tag, release, or deploy without the user's go for that action.
- When you cite past work, label the intent: **replicate** (only for an `approved`
  pattern) or **for awareness only**. History is not a template.
- The code wins over any document. When they disagree, say so and fix the document.
- Report honestly: a failed check is reported with its output; a skipped step is
  named with its reason.

### Ledger rules
- IDs are one sequence per kind in this repo: `D-`, `PATTERN-`, `C-`, `Q-`. Never renumber.
- A provided contract (C-) lives here only; consumers link to it. Changing one is a
  PROPOSAL, and the plan names the consumer files too.
- Superseded entries stay (`status: superseded-by <ID>`) so old code stays explainable.
  Their index lines live in `DECISIONS-SUPERSEDED.md` / `PATTERNS-SUPERSEDED.md`, not
  in the always-loaded indexes; the lint (`--fix`) moves them.
- After any ledger change: `python3 docs/agents/tools/ledger-lint.py --fix` (next free
  ID: `--next D`). It must pass.
- **Confirmed:** when the user confirms an entry in a plan, set `- **Confirmed:** <date>`
  on it. Any edit to an entry removes its Confirmed line.
- A new reusable practice becomes a `candidate` pattern in the same session.
- A settled constraint becomes a decision PROPOSAL in the same session.
<!-- graffino-agentic:end -->

## 1. What this repo is
P62 live collaborative Kanban board with real-time presence and conflict handling.
Built for a real team to manage boards, columns, cards, `@mentions`, and append-only history.
Deployed on a public HTTPS URL; local development runs with Docker Compose.

## 2. Stack and commands
Node.js (v26) + TypeScript + PostgreSQL (Docker) + React/Vite + WebSocket.

```bash
python3 docs/agents/tools/ledger-lint.py   # verify knowledge ledger
npm install                                   # workspaces: apps/api, apps/web
cp .env.example .env                          # then fill in every value
docker compose up -d --build --wait           # db, api :3000, web :8081
npm run typecheck && npm run build
docker compose run --rm --build test          # type check + API tests against PostgreSQL
docker compose run --rm --build web-test      # type check + web unit tests
# browser tests on a throwaway stack; also rewrites docs/design/screens/ (light + dark, 1440px + 360px)
docker compose -f docker-compose.e2e.yml run --rm --build e2e
docker compose -f docker-compose.e2e.yml down
# on the host: TEST_DATABASE_URL=<PostgreSQL URL allowed to create databases> npm test
# lint: none configured
```

## 3. Layout
- `apps/api` — Node.js API (REST + WebSocket), SQL migrations, tests
- `apps/web` — React/Vite app: `src/lib` (logic), `src/screens`, `src/components`, unit tests in `test/`, Playwright in `e2e/`
- `docs/agents/` — knowledge ledger, architecture, and `ledger-lint.py`
- `docs/design/` — UI tokens, guardrails, screen registry (`DS-`), mocks, and screenshots
- `.claude/` — `/plan` and `/build` skills and planner/builder agents

## 4. Rules for this repo
- Store secrets and credentials only in `.env`; never commit `.env`.
- Run databases and local backing services inside Docker Compose (`D-001`).
- Verify role permissions (`coordonator`, `membru`, `invitat`) on the server for every HTTP route and WebSocket event (`D-003`).

## 5. Release
- Base branch is `main`; all changes land via feature branches and pull requests (`Mohammed6769` merges).
- Deploy to a public HTTPS URL; never push, tag, or deploy without explicit user approval.

## 6. Definition of done
- `python3 docs/agents/tools/ledger-lint.py` passes.
- Automated test suite passes (tests written first).
- Build and TypeScript type-check pass.
- UI changes include light and dark screenshots compared with `docs/design/DESIGN.md`.
- New practices recorded as candidate patterns; open points recorded as `Q-` entries.
