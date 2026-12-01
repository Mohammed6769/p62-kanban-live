# CONTEXT — p62-kanban-live vocabulary

<!-- graffino-agentic:begin v1 -->
> The approved terms for this project. Use each term exactly as defined, in the part
> of speech given. Never swap in a synonym; never use a word on an _Avoid_ line.
<!-- graffino-agentic:end -->

**Board** (noun) — Workspace holding ordered columns and cards for one team (`Tablă`).
_Avoid_: project, canvas, workspace

**Column** (noun) — Vertical workflow stage inside a board containing ordered cards. A new board has five: the first four are active; "Vândut & Livrat" is final (`Coloană`).
_Avoid_: list, lane, status group

**Card** (noun) — Work item for a truck, with title (model + year + VIN), description (km, specs, minimum price), assignee (sales agent), due date (documents / delivery), labels, comments, and history.
_Avoid_: task, ticket, issue

**Presence** (noun) — Live indicator showing avatars of online users on a board or open card (`Prezență live`).
_Avoid_: online badge, status dot

**Conflict** (noun) — Simultaneous change to the same card by two users, detected by a per-card version check; never resolved by silent last-write-wins.
_Avoid_: collision, overwrite, race

**Coordinator** (noun) — Role with full access: manages columns (including deleting empty ones), invites users and assigns roles, deletes labels, moves cards into "Vândut & Livrat" and (after confirming) back to an active column, alone edits and archives delivered cards and restores archived cards, deletes and archives cards (`Coordonator`).
_Avoid_: admin, owner, manager

**Member** (noun) — Sales or logistics role that creates, edits, comments on, archives, and moves cards between active columns; invites Members and Guests; creates, renames and recolors labels; cannot delete or restore cards, move cards into "Vândut & Livrat", or edit or archive delivered cards; can comment on them (`Membru`).
_Avoid_: editor, contributor

**Guest** (noun) — Strictly read-only role for an accountant or leasing partner: views the board, cards (including description and price), comments, card history, archived cards, and presence; cannot edit, move, comment, or be @mentioned, over HTTP or WebSocket (`Invitat`).
_Avoid_: viewer, visitor

**Card history** (noun) — Append-only audit trail recording who changed what and when on a card (`Istoric`).
_Avoid_: activity feed, changelog

**Archived card** (noun) — Card removed from the columns, manually by a Coordinator or Member or automatically 30 days after entering "Vândut & Livrat"; only a Coordinator can restore it, to "Gata de vânzare"; its move events are rejected while archived (`Card arhivat`).
_Avoid_: deleted card, closed card

**Draft** (noun) — A user's unsaved card changes, preserved beside the server version when a conflict is detected.

**Label** (noun) — Card tag with a name and a color, managed on the board. A new board starts with "Urgent", "Leasing", "Fără RAR" and "Export".
