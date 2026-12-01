# BOARD

## Team
Truck trading & fleet sales company. Roles: Coordinator, Member (sales / logistics), Guest (accountant / leasing partner).

## Columns
A new board starts with these five. The Coordinator can rename, move or delete them (see Workflow rules).

1. De verificat / Achiziție
2. În pregătire / Service & Acte
3. Gata de vânzare
4. Rezervat / Negociere
5. Vândut & Livrat

## Workflow rules
- Only the Coordinator can add, rename, reorder or delete columns. A column must have no unarchived cards before it is deleted, and one non-delivered column always stays. A deleted column's rules stop applying; without "Gata de vânzare", restored cards go to the first non-delivered column.
- The first four columns are active; "Vândut & Livrat" is final. Only the Coordinator can move a delivered card back to an active column, after confirming.
- Cards move freely between active columns. Only the Coordinator can move a card into "Vândut & Livrat".
- Delivered cards are editable and archivable only by the Coordinator; Members and the Coordinator can comment on them.
- Archiving: manual by a Coordinator or Member, or automatic 30 days after entering "Vândut & Livrat". Only the Coordinator restores; restored cards return to "Gata de vânzare".
- Concurrent moves of the same card are rejected with a clear message.
- Unsaved card edits are cached in localStorage and conflict-checked on reconnect.
- Notifications are marked read one at a time on click, or all with "Mark all read".
- In-app badge / bell: an @mention notifies the mentioned user (Guests cannot be mentioned); a card entering "Rezervat / Negociere" notifies the Coordinator; a due date within 48 hours notifies the assignee and the Coordinator.

## Cards
| Field | Content |
|---|---|
| Title | model + year + VIN |
| Description | km, specs, minimum price |
| Assignee | sales agent |
| Due date | documents / delivery |
| Labels | Board labels. A new board starts with "Urgent", "Leasing", "Fără RAR", "Export"; the demo data adds "Verificat". Coordinator and Member create, rename and recolor them; only the Coordinator deletes them |

## Accounts
Anyone can sign up, or accept an invite link. Sign-ups are Members, except the very first one when no Coordinator is set in `.env`. The Coordinator can invite any role; a Member can invite Members and Guests.

## Roles and permissions
| Role | Permissions |
|---|---|
| Coordinator | Full access; manages columns; invites users and assigns roles; deletes labels; moves cards into "Vândut & Livrat"; edits delivered cards; deletes, archives and restores cards |
| Member | Invites Members and Guests; creates, renames and recolors labels; creates, edits, comments on and archives cards (on delivered cards: comments only); moves them between active columns; cannot delete or restore cards, move into "Vândut & Livrat" or edit delivered cards |
| Guest | Read-only: views board, description and price, comments, history, archived cards and presence; cannot edit, move, comment or be @mentioned |
