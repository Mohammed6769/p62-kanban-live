# Open questions — p62-kanban-live

<!-- graffino-agentic:begin v1 -->
> Unknowns. Work that depends on an open question is out of scope until it is
> answered. Only the user answers; an agent never answers by guessing. An agent may
> write a `Proposed answer` the evidence supports; the question stays
> `investigating` until the user confirms it.
> Answered entries stay, with the answer and date, and usually become a D- or PATTERN-.
<!-- graffino-agentic:end -->

## Index
- Q-001 · Which real team, columns, and workflow does P62 model? · _answered_
- Q-002 · Which simultaneous-edit conflict resolution rule does the team want? · _answered_
- Q-003 · What exact permissions do Coordinator, Member, and Guest have per action? · _answered_
- Q-004 · Which HTTPS hosting provider and UI screenshot command will we use? · _answered_
- Q-005 · How do card moves and the "Vândut & Livrat" approval work? · _answered_
- Q-006 · When exactly is a card archived? · _answered_
- Q-007 · Who gets each notification, and when is a due date "near"? · _answered_
- Q-008 · How far does offline support go? · _answered_
- Q-009 · What can happen to a card after it is in "Vândut & Livrat"? · _answered_
- Q-010 · Which live host do we use?
- Q-011 · How do users sign in and accept an invitation? · _answered_
- Q-012 · When is a notification marked read? · _answered_
- Q-013 · Can a delivered card be moved back to an active column? · _answered_
- Q-014 · What are the presence timings? · _answered_
- Q-015 · When is a date-only due date due, and how often is it checked? · _answered_
- Q-016 · What password and sign-in protection rules apply? · _answered_
- Q-017 · Must the app open while offline? · _answered_
- Q-018 · Which drafts sync automatically on reconnect? · _answered_
- Q-019 · When is a card overdue in the filter? · _answered_
- Q-020 · How do Board filters combine? · _answered_
- Q-021 · Is there a sign-out control? · _answered_
- Q-022 · Which accent do columns without a fixed kind use? · _answered_
- Q-023 · Can people sign up themselves, and who is the first Coordinator? · _answered_
- Q-024 · Which roles may a Member invite? · _answered_
- Q-025 · Who manages board labels? · _answered_
- Q-026 · Can columns be deleted? · _answered_
- Q-027 · Does every sign-up share one board, or get its own workspace? · _answered_
- Q-028 · Should the Coordinator be able to deactivate or remove a workspace member?
- Q-029 · May a person who can invite give themselves or others more permissions than they have? · _answered_

---

## Q-001 · Which real team, columns, and workflow does P62 model?
- **Status:** answered
- **Blocks:** nothing
- **Who answers:** Mohammed6769 (after interviewing the real team coordinator)
- **Proposed answer:**
- **Answer:** (2026-12-01) Truck trading & fleet sales company, previously on Excel + WhatsApp. Five columns, in order: see BOARD.md. Only the Coordinator adds, renames or reorders them.
- **Recorded as:** BOARD.md, INTERVIEW.md
- **Confirmed:** 2026-12-01

## Q-002 · Which simultaneous-edit conflict resolution rule does the team want?
- **Status:** answered
- **Blocks:** nothing (the rule's decision entry still needs approval before building)
- **Who answers:** Mohammed6769 (after interviewing the real team coordinator)
- **Proposed answer:**
- **Answer:** (2026-12-01) No silent last-write-wins. Version check; the second save raises a conflict alert that keeps the user's draft beside the server version, to choose one or merge manually. Concurrent moves of one card are rejected with a clear message. Offline edits are cached and conflict-checked on reconnect. One version per card.
- **Recorded as:** INTERVIEW.md; D-008
- **Confirmed:** 2026-12-01

## Q-003 · What exact permissions do Coordinator, Member, and Guest have per action?
- **Status:** answered
- **Blocks:** nothing
- **Who answers:** Mohammed6769 (after interviewing the real team coordinator)
- **Proposed answer:**
- **Answer:** (2026-12-01) With the role summaries in BOARD.md: Members can comment and archive. Only the Coordinator restores cards. Guests see history and archived cards (read-only), and the description including price. The Coordinator invites users and assigns roles on an admin / invite screen.
- **Recorded as:** BOARD.md, CONTEXT.md
- **Confirmed:** 2026-12-01

## Q-004 · Which HTTPS hosting provider and UI screenshot command will we use?
- **Status:** answered
- **Blocks:** nothing
- **Who answers:** Mohammed6769
- **Proposed answer:**
- **Answer:** (2026-12-01) Local Docker Compose for development; a standard Linux VPS, Render or Railway for live deploy; headless Playwright for screenshots. The choice of live host is Q-010.
- **Recorded as:** D-001; this entry (screenshot command not scaffolded yet)
- **Confirmed:** 2026-12-01

## Q-005 · How do card moves and the "Vândut & Livrat" approval work?
- **Status:** answered
- **Blocks:** nothing
- **Who answers:** Mohammed6769 (with the team coordinator)
- **Question:** Which columns are "active"? Can cards skip columns or move backwards, including out of "Vândut & Livrat"? How is approval requested, granted or refused, and can a delivered card still be edited?
- **Proposed answer:**
- **Answer:** (2026-12-01) The first four columns are active; "Vândut & Livrat" is final. Cards move freely between active columns. Moving into "Vândut & Livrat" requires the Coordinator role. Delivered cards stay editable only by the Coordinator.
- **Recorded as:** BOARD.md, CONTEXT.md
- **Confirmed:** 2026-12-01

## Q-006 · When exactly is a card archived?
- **Status:** answered
- **Blocks:** nothing
- **Who answers:** Mohammed6769 (with the team coordinator)
- **Question:** Is archiving after 30 days automatic? What starts the 30 days? Can the Coordinator also archive earlier or from other columns? Where does a restored card go?
- **Proposed answer:**
- **Answer:** (2026-12-01) Archiving is manual by a Coordinator or Member, or automatic 30 days after a card enters "Vândut & Livrat". Restored cards return to "Gata de vânzare".
- **Recorded as:** BOARD.md, CONTEXT.md
- **Confirmed:** 2026-12-01

## Q-007 · Who gets each notification, and when is a due date "near"?
- **Status:** answered
- **Blocks:** nothing
- **Who answers:** Mohammed6769 (with the team coordinator)
- **Question:** Who is notified when a card enters "Rezervat / Negociere" or nears its due date? Are Guests excluded from those too? How long before the due date?
- **Proposed answer:**
- **Answer:** (2026-12-01) An @mention notifies the mentioned user. A card entering "Rezervat / Negociere" notifies the Coordinator. A due date is near within 48 hours and notifies the assignee and the Coordinator.
- **Recorded as:** BOARD.md
- **Confirmed:** 2026-12-01

## Q-008 · How far does offline support go?
- **Status:** answered
- **Blocks:** nothing
- **Who answers:** Mohammed6769 (with the team coordinator)
- **Question:** Does it cover only edits, or also moves, new cards and comments? Must cached changes survive a page reload or browser restart?
- **Proposed answer:**
- **Answer:** (2026-12-01) Unsaved card edits are cached in localStorage, survive a reload, and are conflict-checked and synced on reconnect.
- **Recorded as:** BOARD.md; D-008
- **Confirmed:** 2026-12-01

## Q-009 · What can happen to a card after it is in "Vândut & Livrat"?
- **Status:** answered
- **Blocks:** nothing
- **Who answers:** Mohammed6769
- **Question:** Can a Member comment on or manually archive a delivered card? Can the Coordinator move it back to an active column? (Restoring an archived card to "Gata de vânzare" is already answered.)
- **Proposed answer:**
- **Answer:** (2026-12-01) Delivered cards ("Vândut & Livrat") allow comments by Members and the Coordinator; archiving and editing delivered cards is Coordinator-only.
- **Recorded as:** BOARD.md, CONTEXT.md; moves out of the final column are Q-013
- **Confirmed:** 2026-12-01

## Q-010 · Which live host do we use?
- **Status:** open
- **Blocks:** Live HTTPS deployment
- **Who answers:** Mohammed6769
- **Question:** A Linux VPS, Render or Railway?
- **Proposed answer:**
- **Answer:**
- **Recorded as:**
- **Confirmed:** 2026-12-01

## Q-011 · How do users sign in and accept an invitation?
- **Status:** answered
- **Blocks:** nothing
- **Who answers:** Mohammed6769
- **Question:** How is an invitation delivered and accepted, how do users sign in, and how is the first Coordinator created?
- **Proposed answer:**
- **Answer:** (2026-12-01) Simple email/username + role login with a session token, plus a Coordinator invite link/form that creates a user with the assigned role, so multi-user roles are easy to test locally and live.
- **Recorded as:** this entry
- **Confirmed:** 2026-12-01

## Q-012 · When is a notification marked read?
- **Status:** answered
- **Blocks:** nothing
- **Who answers:** Mohammed6769
- **Question:** Does the badge clear when the bell is opened, when an item is selected, or by an explicit action?
- **Proposed answer:**
- **Answer:** (2026-12-01) Notifications are marked read individually on click, or with a "Mark all read" button.
- **Recorded as:** BOARD.md
- **Confirmed:** 2026-12-01

## Q-013 · Can a delivered card be moved back to an active column?
- **Status:** answered
- **Blocks:** nothing
- **Who answers:** Mohammed6769
- **Question:** Can the Coordinator move a delivered card back to an active column? (Restoring an archived card to "Gata de vânzare" is already answered.)
- **Proposed answer:**
- **Answer:** (2026-12-01) Yes, for the Coordinator only, and the move requires confirmation.
- **Recorded as:** BOARD.md, CONTEXT.md, docs/design/mocks/DS-001.md, C-002
- **Confirmed:** 2026-12-01

## Q-014 · What are the presence timings?
- **Status:** answered
- **Blocks:** nothing
- **Who answers:** Mohammed6769
- **Question:** Heartbeat interval and presence timeout?
- **Proposed answer:**
- **Answer:** (2026-12-01) Heartbeat every 10 s; timeout after 25 s.
- **Recorded as:** this entry
- **Confirmed:** 2026-12-01

## Q-015 · When is a date-only due date due, and how often is it checked?
- **Status:** answered
- **Blocks:** nothing
- **Who answers:** Mohammed6769
- **Question:** Deadline time, time zone, repeat rule and check interval; are the automatic jobs in the backend scope?
- **Proposed answer:**
- **Answer:** (2026-12-01) End of the due day, Europe/Bucharest. The due-soon notification is sent once per card and due date. Checks run every 5 minutes. Automatic 30-day archiving and due-soon notifications are in scope and share that check.
- **Recorded as:** this entry
- **Confirmed:** 2026-12-01

## Q-016 · What password and sign-in protection rules apply?
- **Status:** answered
- **Blocks:** nothing
- **Who answers:** Mohammed6769
- **Question:** Is there a minimum password length or other rule, and should failed sign-ins be limited? Today any password of 1 to 200 characters is accepted and attempts are not limited.
- **Proposed answer:**
- **Answer:** (2026-12-01) A new password needs at least 8 characters. Sign-in is limited in memory per IP and username pair: after 5 failures in 15 minutes, attempts get 429 until the window ends; a successful sign-in clears the count. nginx passes the client IP in X-Real-IP. Existing shorter passwords still sign in.
- **Recorded as:** C-003
- **Confirmed:** 2026-12-01

## Q-017 · Must the app open while offline?
- **Status:** answered
- **Blocks:** nothing
- **Who answers:** Mohammed6769
- **Question:** Must the app open while offline?
- **Proposed answer:**
- **Answer:** (2026-12-01) No. Drafts survive a reload; loading the page needs a connection.
- **Recorded as:** docs/design/mocks/README.md
- **Confirmed:** 2026-12-01

## Q-018 · Which drafts sync automatically on reconnect?
- **Status:** answered
- **Blocks:** nothing
- **Who answers:** Mohammed6769
- **Question:** Which drafts sync automatically on reconnect?
- **Proposed answer:**
- **Answer:** (2026-12-01) Only those edited offline, even if the card is closed, with a notice for conflicts. Drafts edited only online wait for Save.
- **Recorded as:** docs/design/mocks/DS-002.md
- **Confirmed:** 2026-12-01

## Q-019 · When is a card overdue in the filter?
- **Status:** answered
- **Blocks:** nothing
- **Who answers:** Mohammed6769
- **Question:** When is a card overdue in the filter?
- **Proposed answer:**
- **Answer:** (2026-12-01) When its due day has ended in Europe/Bucharest and it is not delivered.
- **Recorded as:** docs/design/mocks/DS-001.md
- **Confirmed:** 2026-12-01

## Q-020 · How do Board filters combine?
- **Status:** answered
- **Blocks:** nothing
- **Who answers:** Mohammed6769
- **Question:** How do Board filters combine?
- **Proposed answer:**
- **Answer:** (2026-12-01) Different filters must all match; any selected label can match. Guests do not see "Mine".
- **Recorded as:** docs/design/mocks/DS-001.md
- **Confirmed:** 2026-12-01

## Q-021 · Is there a sign-out control?
- **Status:** answered
- **Blocks:** nothing
- **Who answers:** Mohammed6769
- **Question:** Is there a sign-out control?
- **Proposed answer:**
- **Answer:** (2026-12-01) Yes, a Board header button. Drafts are stored per user and stay on the device.
- **Recorded as:** docs/design/mocks/DS-001.md
- **Confirmed:** 2026-12-01

## Q-022 · Which accent do columns without a fixed kind use?
- **Status:** answered
- **Blocks:** nothing
- **Who answers:** Mohammed6769
- **Question:** Which accent do columns without a fixed kind use?
- **Proposed answer:**
- **Answer:** (2026-12-01) The first two match their original names; a renamed first or second column and new columns get a neutral color.
- **Recorded as:** docs/design/mocks/DS-001.md
- **Confirmed:** 2026-12-01

## Q-023 · Can people sign up themselves, and who is the first Coordinator?
- **Status:** answered
- **Blocks:** nothing
- **Who answers:** Mohammed6769
- **Question:** Should accounts stay invite-only, and how does the first Coordinator exist with open sign-up?
- **Proposed answer:**
- **Answer:** (2026-12-01) Open sign-up beside invites. The `.env` Coordinator is optional: if set, all sign-ups are Members; if blank, the first sign-up is Coordinator. The display name appears in the header, Admin and people lists; @mentions and history keep usernames. Demo people have no password and do not count as registered.
- **Recorded as:** D-010, C-004; the first-Coordinator rule is replaced by Q-027 (D-011, C-005)
- **Confirmed:** 2026-12-01

## Q-024 · Which roles may a Member invite?
- **Status:** answered
- **Blocks:** nothing
- **Who answers:** Mohammed6769
- **Question:** Which roles may a Member give an invitee?
- **Proposed answer:**
- **Answer:** (2026-12-01) Member or Guest. A Member may replace only a pending invite they made; the Coordinator invites any role.
- **Recorded as:** BOARD.md, CONTEXT.md, C-004
- **Confirmed:** 2026-12-01

## Q-025 · Who manages board labels?
- **Status:** answered
- **Blocks:** nothing
- **Who answers:** Mohammed6769
- **Question:** Who may create, rename, recolor and delete labels?
- **Proposed answer:**
- **Answer:** (2026-12-01) Coordinator and Member create, rename and recolor, from a fixed set of colors; only the Coordinator deletes, with confirmation. Deleting removes the label from every card, archived too. Guests only filter.
- **Recorded as:** BOARD.md, CONTEXT.md, DESIGN.md, C-004
- **Confirmed:** 2026-12-01

## Q-026 · Can columns be deleted?
- **Status:** answered
- **Blocks:** nothing
- **Who answers:** Mohammed6769
- **Question:** Which columns can be deleted, and what happens to their cards?
- **Proposed answer:**
- **Answer:** (2026-12-01) Only the Coordinator. Any column, including the three with rules, whose rules then stop applying; restore then uses the first non-delivered column. The last non-delivered column stays. A column must have no unarchived cards; its archived cards move to the first other non-delivered column.
- **Recorded as:** BOARD.md, CONTEXT.md, C-004
- **Confirmed:** 2026-12-01

## Q-027 · Does every sign-up share one board, or get its own workspace?
- **Status:** answered
- **Blocks:** nothing
- **Who answers:** Mohammed6769
- **Question:** The app should serve any team. Who sees the 40-truck demo data, and who owns a new user's board?
- **Proposed answer:**
- **Answer:** (2026-12-02) Each user gets their own workspace with default columns and labels and is its Coordinator. Several workspaces per user, with a switcher. An existing account may accept an invite to another workspace. A plain `done` column kind is added. The `.env` Coordinator owns the Demo Fleet workspace, the only place with the truck data. The summary strip shows Portfolio value only when cards carry a "Minimum price … EUR" amount.
- **Recorded as:** D-011, C-005
- **Confirmed:** 2026-12-02

## Q-028 · Should the Coordinator be able to deactivate or remove a workspace member?
- **Status:** open
- **Blocks:** a deactivate or remove control on the Admin Users table
- **Who answers:** Mohammed6769
- **Question:** The Admin redesign request mentions controls to "deactivate/manage the member". No such API or rule exists (D-011 has no removal). What should deactivate mean (cannot sign in, or leaves the workspace), what happens to their cards, comments and sessions, and who may do it?
- **Proposed answer:**

---

## Q-029 · May a person who can invite give themselves or others more permissions than they have?
- **Status:** answered
- **Blocks:** nothing
- **Who answers:** Mohammed6769
- **Proposed answer:** No. Someone who is not the Coordinator may not change their own role, and may assign a built-in or custom role only if every permission in it is one they hold, to a target whose current permissions they also all hold. Evidence: `apps/api/src/auth.ts` (`changeRole`) lets a plain Member assign themselves a custom role with every flag, including `can_manage_columns`; shown by the `todo` test in `apps/api/test/security.test.ts`.
- **Answer:** (2026-12-03) No. Nobody may give, by invite or role change, a role with permissions exceeding their own, and accepting an invite never raises a role already held. The stricter limits in the proposed answer (no change of own role at all; only targets weaker than oneself) were not asked for.
- **Recorded as:** D-015
- **Confirmed:** 2026-12-03
