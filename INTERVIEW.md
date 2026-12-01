# INTERVIEW

## Participants and date
Not given in the domain notes (provided 2026-12-01).

## Current workflow and columns
Truck trading & fleet sales company. Trucks were tracked in Excel + WhatsApp.

Columns, in order:
1. De verificat / Achiziție
2. În pregătire / Service & Acte
3. Gata de vânzare
4. Rezervat / Negociere
5. Vândut & Livrat

Only the Coordinator can add, rename or reorder columns.

- **Card title:** model + year + VIN
- **Description:** km, specs, minimum price
- **Assignee:** sales agent
- **Due date:** documents / delivery
- **Labels:** "Urgent", "Leasing", "Fără RAR", "Export"
- **Archive:** 30 days after delivery, with a restore option

## Role permissions
- **Coordinator:** full access; manages columns and roles; approves moving a card into "Vândut & Livrat"; deletes and archives cards.
- **Member (sales / logistics):** creates, edits and moves cards across active columns; cannot delete cards; cannot move a card into "Vândut & Livrat" without Coordinator approval.
- **Guest (accountant / leasing partner):** strictly read-only. Views the board, comments and presence. Cannot edit, move, comment or be @mentioned.

## Simultaneous edits and conflicts
- No silent last-write-wins.
- Optimistic concurrency with a version check. If two users edit the same card simultaneously, the second save triggers a conflict alert. The user's draft is preserved beside the server version, and the user chooses which to keep or merges manually.
- Concurrent moves of the same card are rejected with a clear message.
- Offline edits stay cached locally, then sync or trigger the conflict check on reconnect.

## Notifications and @mentions
In-app badge / bell:
- on @mentions (not for Guests)
- when a card enters "Rezervat / Negociere"
- near the due date

## Dealbreakers
- Manual refresh required.
- Silent data loss on concurrent edits.
- Guests modifying prices or statuses.

## Follow-ups
The sections above record the original domain notes. Later answers (Q-003 to Q-008 in `docs/agents/OPEN-QUESTIONS.md`) refine them, and BOARD.md has the current rules. Open points are in the same file. Participants and interview date are still to be filled in (roles only).
