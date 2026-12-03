# Contracts — p62-kanban-live

<!-- graffino-agentic:begin v1 -->
> Promises across a boundary. **Provided:** this repo owns the contract; the text
> lives here only. **Consumed:** a link to the provider's entry plus the fields this
> repo relies on. **External:** what we rely on from a third-party service.
> Changing a provided contract is a PROPOSAL (AGENTS.md → The gate) and the plan
> lists the consumers' files too. Status: `approved` · `proposed` · `superseded-by`.
<!-- graffino-agentic:end -->

## Index
- C-001 · HTTP and WebSocket protocol between the web client and the API · provided · _superseded-by C-002_
- C-002 · HTTP and WebSocket protocol between the web client and the API · provided · _superseded-by C-003_
- C-003 · HTTP and WebSocket protocol between the web client and the API · provided · _superseded-by C-004_
- C-004 · HTTP and WebSocket protocol between the web client and the API · provided · _superseded-by C-005_
- C-005 · HTTP and WebSocket protocol between the web client and the API · provided · _superseded-by C-006_
- C-010 · HTTP and WebSocket protocol between the web client and the API · provided
- C-009 · HTTP and WebSocket protocol between the web client and the API · provided · _superseded-by C-010_
- C-008 · HTTP and WebSocket protocol between the web client and the API · provided · _superseded-by C-009_
- C-007 · HTTP and WebSocket protocol between the web client and the API · provided · _superseded-by C-008_
- C-006 · HTTP and WebSocket protocol between the web client and the API · provided · _superseded-by C-007_

---

## Provided

### C-001 · HTTP and WebSocket protocol between the web client and the API
- **Status:** superseded-by C-002
- **Interface:** below. Consumer: `apps/web` (placeholder; uses none of it yet).
- **Evidence:** `apps/api/src/http.ts`, `apps/api/src/ws.ts`, `apps/api/test/`; approved by the user 2026-12-01, with D-009.

**Common.** JSON. HTTP auth is `Authorization: Bearer <token>`. Roles are `coordinator`, `member`, `guest`, read from the database on every request. Errors are `{error:{code,message,current?}}`; `current` is the server card.

| Code | HTTP | Meaning |
|---|---|---|
| `invalid` | 400 | bad input or message |
| `unauthorized` | 401 | missing, bad or expired session or invite, or wrong login |
| `forbidden` | 403 | the role may not do this |
| `not_found` | 404 | no such item |
| `conflict` | 409 | stale `version` (edit, archive, restore, delete); has `current` |
| `move_rejected` | 409 | stale `version` on a move, the `afterCardId` card left the column, or a move out of the delivered column; has `current` |
| `card_archived` | 409 | edit, move, comment or archive on an archived card; has `current` |
| `internal` | 500 | unexpected server error |

**Shapes.** `user` = `{id,username,email,role}`. `card` = `{id,columnId,title,description,assigneeId,dueDate,labels,position,version,archivedAt,deliveredAt}`; `dueDate` is `YYYY-MM-DD` or null; `position` is a fractional key, ordered bytewise. `column` = `{id,name,kind,position}`; `kind` is `ready`, `reserved`, `delivered` or null. `comment` = `{id,cardId,author:{id,username},body,mentions,createdAt}`; `mentions` is a list of user ids. `event` = `{seq,type,cardId,actor,at,data}`; `actor` is `{id,username}` or null (system).

**HTTP only.**
| Route | Body → result | Who |
|---|---|---|
| `GET /health` | → `{ok:true}` | anyone |
| `POST /api/auth/login` | `{login,password}` → `{token,user}`; `login` is username or email | anyone |
| `POST /api/auth/logout` | → 204 | signed in |
| `GET /api/me` | → `{user}` | signed in |
| `POST /api/invites` | `{username,email?,role}` → 201 `{user,inviteToken,invitePath,expiresAt}`; repeating it for a user with no password yet replaces the invite | Coordinator |
| `POST /api/invites/accept` | `{token,password}` → `{token,user}` | holder of the invite |
| `PATCH /api/users/:id/role` | `{role}` → `{user}`; the last Coordinator keeps the role | Coordinator |
| `GET /api/users` | → `{users}`; `email` is sent only to the Coordinator | signed in |
| `GET /api/board` | → `{board:{id,name,lastSeq},columns,cards}`, one consistent snapshot, no archived cards | signed in |
| `GET /api/cards/archived` | → `{cards}` | signed in |
| `GET /api/cards/:id` | → `{card,comments,history}` | signed in |
| `GET /api/notifications` | → `{notifications,unreadCount}`, own only | signed in |

**Changes.** The same action over HTTP (success 200, `{result}` unwrapped as the body) or WebSocket (`type` = action name). Guests are refused every one. `:id` in a route supplies `cardId`, `columnId` or `notificationId`.

| Action | HTTP route | Fields → result |
|---|---|---|
| `card.create` | `POST /api/cards` | `{columnId,title,description?,assigneeId?,dueDate?,labels?}` → `{card}`; not in the delivered column |
| `card.update` | `PATCH /api/cards/:id` | `{cardId,version,changes}` → `{card}` |
| `card.move` | `POST /api/cards/:id/move` | `{cardId,version,toColumnId,afterCardId}` → `{card}`; `afterCardId` null = top |
| `card.archive` | `POST /api/cards/:id/archive` | `{cardId,version}` → `{card}` |
| `card.restore` | `POST /api/cards/:id/restore` | `{cardId,version}` → `{card}`, in the ready column |
| `card.delete` | `DELETE /api/cards/:id` | `{cardId,version}` → `{cardId}` |
| `comment.add` | `POST /api/cards/:id/comments` | `{cardId,body}` → `{comment}`; does not change `version` |
| `column.create` | `POST /api/columns` | `{name}` → `{column}` |
| `column.rename` | `PATCH /api/columns/:id` | `{columnId,name}` → `{column}` |
| `column.move` | `POST /api/columns/:id/move` | `{columnId,afterColumnId}` → `{column}` |
| `notification.read` | `POST /api/notifications/:id/read` | `{notificationId}` → `{}` |
| `notification.readAll` | `POST /api/notifications/read-all` | `{}` → `{}` |

Coordinator only: `column.*`, `card.restore`, `card.delete`, moving into the delivered column, and `card.update`, `card.move`, `card.archive` on a delivered card.

**Events.** `card.created|updated|moved|archived|restored` with `data.card` (`updated` adds `data.changes` as `{field:{from,to}}`; `moved` adds `data.fromColumnId`); `card.deleted` with `data.title`; `comment.added` with `data.comment`; `column.created|renamed|moved` with `data.column`.

**WebSocket** at `/ws`, text JSON.
1. First client message: `{type:"hello",token,lastSeq?}`.
2. Server: `{type:"ready",user,lastSeq}`; then, if `lastSeq` was sent, each later `{type:"event",event}`; then `{type:"replay.done"}`. Live events follow. Each socket gets events once, in `seq` order, without gaps. A `lastSeq` above the server's is `invalid` and closes the socket.
3. Change: `{type:<action>,requestId,...fields}` → `{type:"ok",requestId,result}` or `{type:"error",requestId,error}`. A reply and its event can arrive in either order.
4. Presence: client sends `{type:"heartbeat"}` every 10 s (reply `heartbeat.ack`) and `{type:"presence.view",cardId|null}`; every role may. Server sends `{type:"presence",users:[{id,username,role,cardIds}]}` on change. A socket silent for 25 s is closed.
5. The recipient gets `{type:"notification",notification}`, where `notification` = `{id,type,cardId,createdAt,readAt}` and `type` is `mention`, `reserved` or `due_soon`.
6. Close codes: 4400 bad hello, 4401 no valid session (also on logout or expiry), 4408 heartbeat timeout.

### C-002 · HTTP and WebSocket protocol between the web client and the API
- **Status:** superseded-by C-003
- **Interface:** below. Consumer: `apps/web`.
- **Evidence:** `apps/api/src/http.ts`, `apps/api/src/ws.ts`, `apps/api/test/`; supersedes C-001 for Q-013; approved by the user 2026-12-01.

**Common.** JSON. HTTP auth is `Authorization: Bearer <token>`. Roles are `coordinator`, `member`, `guest`, read from the database on every request. Errors are `{error:{code,message,current?}}`; `current` is the server card.

| Code | HTTP | Meaning |
|---|---|---|
| `invalid` | 400 | bad input or message |
| `unauthorized` | 401 | missing, bad or expired session or invite, or wrong login |
| `forbidden` | 403 | the role may not do this |
| `not_found` | 404 | no such item |
| `conflict` | 409 | stale `version` (edit, archive, restore, delete); has `current` |
| `move_rejected` | 409 | stale `version` on a move, or the `afterCardId` card left the column; has `current` |
| `card_archived` | 409 | edit, move, comment or archive on an archived card; has `current` |
| `internal` | 500 | unexpected server error |

**Shapes.** `user` = `{id,username,email,role}`. `card` = `{id,columnId,title,description,assigneeId,dueDate,labels,position,version,archivedAt,deliveredAt}`; `dueDate` is `YYYY-MM-DD` or null; `position` is a fractional key, ordered bytewise. `column` = `{id,name,kind,position}`; `kind` is `ready`, `reserved`, `delivered` or null. `comment` = `{id,cardId,author:{id,username},body,mentions,createdAt}`; `mentions` is a list of user ids. `event` = `{seq,type,cardId,actor,at,data}`; `actor` is `{id,username}` or null (system).

**HTTP only.**
| Route | Body → result | Who |
|---|---|---|
| `GET /health` | → `{ok:true}` | anyone |
| `POST /api/auth/login` | `{login,password}` → `{token,user}`; `login` is username or email | anyone |
| `POST /api/auth/logout` | → 204 | signed in |
| `GET /api/me` | → `{user}` | signed in |
| `POST /api/invites` | `{username,email?,role}` → 201 `{user,inviteToken,invitePath,expiresAt}`; repeating it for a user with no password yet replaces the invite | Coordinator |
| `POST /api/invites/accept` | `{token,password}` → `{token,user}` | holder of the invite |
| `PATCH /api/users/:id/role` | `{role}` → `{user}`; the last Coordinator keeps the role | Coordinator |
| `GET /api/users` | → `{users}`; `email` is sent only to the Coordinator | signed in |
| `GET /api/board` | → `{board:{id,name,lastSeq},columns,cards}`, one consistent snapshot, no archived cards | signed in |
| `GET /api/cards/archived` | → `{cards}` | signed in |
| `GET /api/cards/:id` | → `{card,comments,history}` | signed in |
| `GET /api/notifications` | → `{notifications,unreadCount}`, own only | signed in |

**Changes.** The same action over HTTP (success 200, `{result}` unwrapped as the body) or WebSocket (`type` = action name). Guests are refused every one. `:id` in a route supplies `cardId`, `columnId` or `notificationId`.

| Action | HTTP route | Fields → result |
|---|---|---|
| `card.create` | `POST /api/cards` | `{columnId,title,description?,assigneeId?,dueDate?,labels?}` → `{card}`; not in the delivered column |
| `card.update` | `PATCH /api/cards/:id` | `{cardId,version,changes}` → `{card}` |
| `card.move` | `POST /api/cards/:id/move` | `{cardId,version,toColumnId,afterCardId}` → `{card}`; `afterCardId` null = top |
| `card.archive` | `POST /api/cards/:id/archive` | `{cardId,version}` → `{card}` |
| `card.restore` | `POST /api/cards/:id/restore` | `{cardId,version}` → `{card}`, in the ready column |
| `card.delete` | `DELETE /api/cards/:id` | `{cardId,version}` → `{cardId}` |
| `comment.add` | `POST /api/cards/:id/comments` | `{cardId,body}` → `{comment}`; does not change `version` |
| `column.create` | `POST /api/columns` | `{name}` → `{column}` |
| `column.rename` | `PATCH /api/columns/:id` | `{columnId,name}` → `{column}` |
| `column.move` | `POST /api/columns/:id/move` | `{columnId,afterColumnId}` → `{column}` |
| `notification.read` | `POST /api/notifications/:id/read` | `{notificationId}` → `{}` |
| `notification.readAll` | `POST /api/notifications/read-all` | `{}` → `{}` |

Coordinator only: `column.*`, `card.restore`, `card.delete`, moving into the delivered column, and `card.update`, `card.move`, `card.archive` on a delivered card. The Coordinator may move a delivered card to an active column, which clears `deliveredAt`; a Member gets `forbidden`, and a stale `version` is still `move_rejected`. The client asks for confirmation first; the protocol has no field for it.

**Events.** `card.created|updated|moved|archived|restored` with `data.card` (`updated` adds `data.changes` as `{field:{from,to}}`; `moved` adds `data.fromColumnId`); `card.deleted` with `data.title`; `comment.added` with `data.comment`; `column.created|renamed|moved` with `data.column`.

**WebSocket** at `/ws`, text JSON.
1. First client message: `{type:"hello",token,lastSeq?}`.
2. Server: `{type:"ready",user,lastSeq}`; then, if `lastSeq` was sent, each later `{type:"event",event}`; then `{type:"replay.done"}`. Live events follow. Each socket gets events once, in `seq` order, without gaps. A `lastSeq` above the server's is `invalid` and closes the socket.
3. Change: `{type:<action>,requestId,...fields}` → `{type:"ok",requestId,result}` or `{type:"error",requestId,error}`. A reply and its event can arrive in either order.
4. Presence: client sends `{type:"heartbeat"}` every 10 s (reply `heartbeat.ack`) and `{type:"presence.view",cardId|null}`; every role may. Server sends `{type:"presence",users:[{id,username,role,cardIds}]}` on change. A socket silent for 25 s is closed.
5. The recipient gets `{type:"notification",notification}`, where `notification` = `{id,type,cardId,createdAt,readAt}` and `type` is `mention`, `reserved` or `due_soon`.
6. Close codes: 4400 bad hello, 4401 no valid session (also on logout or expiry), 4408 heartbeat timeout.

### C-003 · HTTP and WebSocket protocol between the web client and the API
- **Status:** superseded-by C-004
- **Interface:** below. Consumer: `apps/web`.
- **Evidence:** `apps/api/src/http.ts`, `apps/api/src/ws.ts`, `apps/api/test/`; `apps/api/src/login-limit.ts`; supersedes C-002 for Q-016; approved by the user 2026-12-01.

**Common.** JSON. HTTP auth is `Authorization: Bearer <token>`. Roles are `coordinator`, `member`, `guest`, read from the database on every request. Errors are `{error:{code,message,current?}}`; `current` is the server card.

| Code | HTTP | Meaning |
|---|---|---|
| `invalid` | 400 | bad input or message |
| `unauthorized` | 401 | missing, bad or expired session or invite, or wrong login |
| `forbidden` | 403 | the role may not do this |
| `not_found` | 404 | no such item |
| `conflict` | 409 | stale `version` (edit, archive, restore, delete); has `current` |
| `move_rejected` | 409 | stale `version` on a move, or the `afterCardId` card left the column; has `current` |
| `card_archived` | 409 | edit, move, comment or archive on an archived card; has `current` |
| `rate_limited` | 429 | sign-in refused after too many failures |
| `internal` | 500 | unexpected server error |

**Shapes.** `user` = `{id,username,email,role}`. `card` = `{id,columnId,title,description,assigneeId,dueDate,labels,position,version,archivedAt,deliveredAt}`; `dueDate` is `YYYY-MM-DD` or null; `position` is a fractional key, ordered bytewise. `column` = `{id,name,kind,position}`; `kind` is `ready`, `reserved`, `delivered` or null. `comment` = `{id,cardId,author:{id,username},body,mentions,createdAt}`; `mentions` is a list of user ids. `event` = `{seq,type,cardId,actor,at,data}`; `actor` is `{id,username}` or null (system).

**HTTP only.**
| Route | Body → result | Who |
|---|---|---|
| `GET /health` | → `{ok:true}` | anyone |
| `POST /api/auth/login` | `{login,password}` → `{token,user}`; `login` is username or email. After 5 failures in 15 minutes for one IP and `login` (any case), every attempt is `rate_limited` until 15 minutes after the first; success clears the count. The IP is `X-Real-IP` from the web proxy, else the socket address | anyone |
| `POST /api/auth/logout` | → 204 | signed in |
| `GET /api/me` | → `{user}` | signed in |
| `POST /api/invites` | `{username,email?,role}` → 201 `{user,inviteToken,invitePath,expiresAt}`; repeating it for a user with no password yet replaces the invite | Coordinator |
| `POST /api/invites/accept` | `{token,password}` → `{token,user}`; `password` has 8 to 200 characters | holder of the invite |
| `PATCH /api/users/:id/role` | `{role}` → `{user}`; the last Coordinator keeps the role | Coordinator |
| `GET /api/users` | → `{users}`; `email` is sent only to the Coordinator | signed in |
| `GET /api/board` | → `{board:{id,name,lastSeq},columns,cards}`, one consistent snapshot, no archived cards | signed in |
| `GET /api/cards/archived` | → `{cards}` | signed in |
| `GET /api/cards/:id` | → `{card,comments,history}` | signed in |
| `GET /api/notifications` | → `{notifications,unreadCount}`, own only | signed in |

**Changes.** The same action over HTTP (success 200, `{result}` unwrapped as the body) or WebSocket (`type` = action name). Guests are refused every one. `:id` in a route supplies `cardId`, `columnId` or `notificationId`.

| Action | HTTP route | Fields → result |
|---|---|---|
| `card.create` | `POST /api/cards` | `{columnId,title,description?,assigneeId?,dueDate?,labels?}` → `{card}`; not in the delivered column |
| `card.update` | `PATCH /api/cards/:id` | `{cardId,version,changes}` → `{card}` |
| `card.move` | `POST /api/cards/:id/move` | `{cardId,version,toColumnId,afterCardId}` → `{card}`; `afterCardId` null = top |
| `card.archive` | `POST /api/cards/:id/archive` | `{cardId,version}` → `{card}` |
| `card.restore` | `POST /api/cards/:id/restore` | `{cardId,version}` → `{card}`, in the ready column |
| `card.delete` | `DELETE /api/cards/:id` | `{cardId,version}` → `{cardId}` |
| `comment.add` | `POST /api/cards/:id/comments` | `{cardId,body}` → `{comment}`; does not change `version` |
| `column.create` | `POST /api/columns` | `{name}` → `{column}` |
| `column.rename` | `PATCH /api/columns/:id` | `{columnId,name}` → `{column}` |
| `column.move` | `POST /api/columns/:id/move` | `{columnId,afterColumnId}` → `{column}` |
| `notification.read` | `POST /api/notifications/:id/read` | `{notificationId}` → `{}` |
| `notification.readAll` | `POST /api/notifications/read-all` | `{}` → `{}` |

Coordinator only: `column.*`, `card.restore`, `card.delete`, moving into the delivered column, and `card.update`, `card.move`, `card.archive` on a delivered card. The Coordinator may move a delivered card to an active column, which clears `deliveredAt`; a Member gets `forbidden`, and a stale `version` is still `move_rejected`. The client asks for confirmation first; the protocol has no field for it.

**Events.** `card.created|updated|moved|archived|restored` with `data.card` (`updated` adds `data.changes` as `{field:{from,to}}`; `moved` adds `data.fromColumnId`); `card.deleted` with `data.title`; `comment.added` with `data.comment`; `column.created|renamed|moved` with `data.column`.

**WebSocket** at `/ws`, text JSON.
1. First client message: `{type:"hello",token,lastSeq?}`.
2. Server: `{type:"ready",user,lastSeq}`; then, if `lastSeq` was sent, each later `{type:"event",event}`; then `{type:"replay.done"}`. Live events follow. Each socket gets events once, in `seq` order, without gaps. A `lastSeq` above the server's is `invalid` and closes the socket.
3. Change: `{type:<action>,requestId,...fields}` → `{type:"ok",requestId,result}` or `{type:"error",requestId,error}`. A reply and its event can arrive in either order.
4. Presence: client sends `{type:"heartbeat"}` every 10 s (reply `heartbeat.ack`) and `{type:"presence.view",cardId|null}`; every role may. Server sends `{type:"presence",users:[{id,username,role,cardIds}]}` on change. A socket silent for 25 s is closed.
5. The recipient gets `{type:"notification",notification}`, where `notification` = `{id,type,cardId,createdAt,readAt}` and `type` is `mention`, `reserved` or `due_soon`.
6. Close codes: 4400 bad hello, 4401 no valid session (also on logout or expiry), 4408 heartbeat timeout.

### C-004 · HTTP and WebSocket protocol between the web client and the API
- **Status:** superseded-by C-005
- **Interface:** below. Consumer: `apps/web`.
- **Evidence:** `apps/api/src/http.ts`, `apps/api/src/ws.ts`, `apps/api/test/`; `apps/api/src/login-limit.ts`; supersedes C-003 for Q-023 to Q-026 (D-010); approved by the user 2026-12-01.

**Common.** JSON. HTTP auth is `Authorization: Bearer <token>`. Roles are `coordinator`, `member`, `guest`, read from the database on every request. Errors are `{error:{code,message,current?}}`; `current` is the server card.

| Code | HTTP | Meaning |
|---|---|---|
| `invalid` | 400 | bad input or message |
| `unauthorized` | 401 | missing, bad or expired session or invite, or wrong login |
| `forbidden` | 403 | the role may not do this |
| `not_found` | 404 | no such item |
| `conflict` | 409 | stale `version` (edit, archive, restore, delete); has `current` |
| `move_rejected` | 409 | stale `version` on a move, or the `afterCardId` card left the column; has `current` |
| `card_archived` | 409 | edit, move, comment or archive on an archived card; has `current` |
| `rate_limited` | 429 | sign-in refused after too many failures |
| `internal` | 500 | unexpected server error |

**Shapes.** `user` = `{id,username,displayName,email,role}`; `displayName` is the username for an invited user. `label` = `{id,name,color}`; `color` is `red`, `blue`, `amber`, `green`, `purple`, `teal`, `pink` or `gray`. A card's `labels` is a list of label ids in the order the labels were created; an unknown id is `invalid`. `card` = `{id,columnId,title,description,assigneeId,dueDate,labels,position,version,archivedAt,deliveredAt}`; `dueDate` is `YYYY-MM-DD` or null; `position` is a fractional key, ordered bytewise. `column` = `{id,name,kind,position}`; `kind` is `ready`, `reserved`, `delivered` or null. `comment` = `{id,cardId,author:{id,username},body,mentions,createdAt}`; `mentions` is a list of user ids. `event` = `{seq,type,cardId,actor,at,data}`; `actor` is `{id,username}` or null (system).

**HTTP only.**
| Route | Body → result | Who |
|---|---|---|
| `GET /health` | → `{ok:true}` | anyone |
| `POST /api/auth/login` | `{login,password}` → `{token,user}`; `login` is username or email. After 5 failures in 15 minutes for one IP and `login` (any case), every attempt is `rate_limited` until 15 minutes after the first; success clears the count. The IP is `X-Real-IP` from the web proxy, else the socket address | anyone |
| `POST /api/auth/signup` | `{username,displayName,password}` → 201 `{token,user}`; `displayName` has 1 to 100 characters, `password` 8 to 200; a taken username (any case, pending invites included) is `invalid`. The role is Coordinator only when no account has a password yet, else Member | anyone |
| `POST /api/auth/logout` | → 204 | signed in |
| `GET /api/me` | → `{user}` | signed in |
| `POST /api/invites` | `{username,email?,role}` → 201 `{user,inviteToken,invitePath,expiresAt}`; repeating it for a user with no password yet replaces the invite. A Member may give only `member` or `guest`, and may replace only an invite they made | Coordinator, Member |
| `POST /api/invites/accept` | `{token,password}` → `{token,user}`; `password` has 8 to 200 characters | holder of the invite |
| `PATCH /api/users/:id/role` | `{role}` → `{user}`; the last Coordinator keeps the role. A change cancels a pending user's invite made by someone else, and a demotion cancels the unused invites that user made | Coordinator |
| `GET /api/users` | → `{users}`; `email` is sent only to the Coordinator | signed in |
| `GET /api/board` | → `{board:{id,name,lastSeq},columns,cards,labels}`, one consistent snapshot, no archived cards | signed in |
| `GET /api/cards/archived` | → `{cards}` | signed in |
| `GET /api/cards/:id` | → `{card,comments,history}` | signed in |
| `GET /api/notifications` | → `{notifications,unreadCount}`, own only | signed in |

**Changes.** The same action over HTTP (success 200, `{result}` unwrapped as the body) or WebSocket (`type` = action name). Guests are refused every one. `:id` in a route supplies `cardId`, `columnId`, `labelId` or `notificationId`.

| Action | HTTP route | Fields → result |
|---|---|---|
| `card.create` | `POST /api/cards` | `{columnId,title,description?,assigneeId?,dueDate?,labels?}` → `{card}`; not in the delivered column |
| `card.update` | `PATCH /api/cards/:id` | `{cardId,version,changes}` → `{card}` |
| `card.move` | `POST /api/cards/:id/move` | `{cardId,version,toColumnId,afterCardId}` → `{card}`; `afterCardId` null = top |
| `card.archive` | `POST /api/cards/:id/archive` | `{cardId,version}` → `{card}` |
| `card.restore` | `POST /api/cards/:id/restore` | `{cardId,version}` → `{card}`, in the ready column, or the first non-delivered column if there is none |
| `card.delete` | `DELETE /api/cards/:id` | `{cardId,version}` → `{cardId}` |
| `comment.add` | `POST /api/cards/:id/comments` | `{cardId,body}` → `{comment}`; does not change `version` |
| `column.create` | `POST /api/columns` | `{name}` → `{column}` |
| `column.rename` | `PATCH /api/columns/:id` | `{columnId,name}` → `{column}` |
| `column.move` | `POST /api/columns/:id/move` | `{columnId,afterColumnId}` → `{column}` |
| `column.delete` | `DELETE /api/columns/:id` | `{columnId}` → `{columnId}`; `invalid` while it holds an unarchived card or is the last non-delivered column; its archived cards move to the first other non-delivered column |
| `label.create` | `POST /api/labels` | `{name,color}` → `{label}`; `name` has 1 to 50 characters, unique in any case |
| `label.update` | `PATCH /api/labels/:id` | `{labelId,name?,color?}` → `{label}`; card versions do not change |
| `label.delete` | `DELETE /api/labels/:id` | `{labelId}` → `{labelId}`; first each card with the label, archived too, loses it with a new `version` and a `card.updated` event |
| `notification.read` | `POST /api/notifications/:id/read` | `{notificationId}` → `{}` |
| `notification.readAll` | `POST /api/notifications/read-all` | `{}` → `{}` |

Coordinator only: `column.*`, `label.delete`, `card.restore`, `card.delete`, moving into the delivered column, and `card.update`, `card.move`, `card.archive` on a delivered card. The Coordinator may move a delivered card to an active column, which clears `deliveredAt`; a Member gets `forbidden`, and a stale `version` is still `move_rejected`. The client asks for confirmation first; the protocol has no field for it.

**Events.** `card.created|updated|moved|archived|restored` with `data.card` (`updated` adds `data.changes` as `{field:{from,to}}`, with label names, not ids, for `labels`; `moved` adds `data.fromColumnId`, `data.fromColumnName` and `data.toColumnName`); `card.deleted` with `data.title`; `comment.added` with `data.comment`; `column.created|renamed|moved` with `data.column`; `column.deleted` with `data.columnId` and `data.name`; `label.created|updated` with `data.label`; `label.deleted` with `data.labelId`.

**WebSocket** at `/ws`, text JSON.
1. First client message: `{type:"hello",token,lastSeq?}`.
2. Server: `{type:"ready",user,lastSeq}`; then, if `lastSeq` was sent, each later `{type:"event",event}`; then `{type:"replay.done"}`. Live events follow. Each socket gets events once, in `seq` order, without gaps. A `lastSeq` above the server's is `invalid` and closes the socket.
3. Change: `{type:<action>,requestId,...fields}` → `{type:"ok",requestId,result}` or `{type:"error",requestId,error}`. A reply and its event can arrive in either order.
4. Presence: client sends `{type:"heartbeat"}` every 10 s (reply `heartbeat.ack`) and `{type:"presence.view",cardId|null}`; every role may. Server sends `{type:"presence",users:[{id,username,displayName,role,cardIds}]}` on change. A socket silent for 25 s is closed.
5. The recipient gets `{type:"notification",notification}`, where `notification` = `{id,type,cardId,createdAt,readAt}` and `type` is `mention`, `reserved` or `due_soon`.
6. Close codes: 4400 bad hello, 4401 no valid session (also on logout or expiry), 4408 heartbeat timeout.

### C-005 · HTTP and WebSocket protocol between the web client and the API
- **Status:** superseded-by C-006
- **Interface:** below. Consumer: `apps/web`.
- **Evidence:** `apps/api/src/http.ts`, `apps/api/src/ws.ts`, `apps/api/src/workspaces.ts`, `apps/api/test/workspaces.test.ts`; `apps/api/src/login-limit.ts`; supersedes C-004 for workspaces (D-011); approved by the user 2026-12-02.
- **Confirmed:** 2026-12-02

**Common.** JSON. HTTP auth is `Authorization: Bearer <token>`. Roles are `coordinator`, `member`, `guest`, held per workspace and read from the database on every request. A user may be in several workspaces. HTTP requests may send `X-Workspace: <board id>`; without it the user's first workspace is used, and a workspace the user is not in is `forbidden`. Every route and action reads and changes only that workspace: an id from another workspace is `not_found` or `invalid`. Errors are `{error:{code,message,current?}}`; `current` is the server card.

| Code | HTTP | Meaning |
|---|---|---|
| `invalid` | 400 | bad input or message |
| `unauthorized` | 401 | missing, bad or expired session or invite, or wrong login |
| `forbidden` | 403 | the role may not do this |
| `not_found` | 404 | no such item |
| `conflict` | 409 | stale `version` (edit, archive, restore, delete); has `current` |
| `move_rejected` | 409 | stale `version` on a move, or the `afterCardId` card left the column; has `current` |
| `card_archived` | 409 | edit, move, comment or archive on an archived card; has `current` |
| `rate_limited` | 429 | sign-in refused after too many failures |
| `internal` | 500 | unexpected server error |

**Shapes.** `user` = `{id,username,displayName,email,role,boardId}`; `role` is the role in workspace `boardId`; `displayName` is the username for an invited user. `workspace` = `{id,name,slug,role}`; `slug` is `demo-fleet` for the Demo Fleet workspace, else null. `label` = `{id,name,color}`; `color` is `red`, `blue`, `amber`, `green`, `purple`, `teal`, `pink` or `gray`. A card's `labels` is a list of label ids in the order the labels were created; an unknown id is `invalid`. `card` = `{id,columnId,title,description,assigneeId,dueDate,labels,position,version,archivedAt,deliveredAt}`; `dueDate` is `YYYY-MM-DD` or null; `position` is a fractional key, ordered bytewise. `column` = `{id,name,kind,position}`; `kind` is `ready`, `reserved`, `delivered`, `done` or null; `done` is an ordinary finished column with no extra rules. `comment` = `{id,cardId,author:{id,username},body,mentions,createdAt}`; `mentions` is a list of user ids. `event` = `{seq,type,cardId,actor,at,data}`; `actor` is `{id,username}` or null (system).

**HTTP only.**
| Route | Body → result | Who |
|---|---|---|
| `GET /health` | → `{ok:true}` | anyone |
| `POST /api/auth/login` | `{login,password}` → `{token,user}`; `login` is username or email. After 5 failures in 15 minutes for one IP and `login` (any case), every attempt is `rate_limited` until 15 minutes after the first; success clears the count. The IP is `X-Real-IP` from the web proxy, else the socket address | anyone |
| `POST /api/auth/signup` | `{username,displayName,password}` → 201 `{token,user}`; `displayName` has 1 to 100 characters, `password` 8 to 200; a taken username (any case, pending invites included) is `invalid`. Creates the user and a personal workspace named `<displayName>'s workspace` with columns To Do, In Progress, Done (`done`) and labels Bug (red), Feature (blue), Urgent (amber), Blocked (gray); the user is its Coordinator | anyone |
| `POST /api/auth/logout` | → 204 | signed in |
| `GET /api/me` | → `{user}` | signed in |
| `GET /api/workspaces` | → `{workspaces}`, the user's own, oldest first | signed in |
| `POST /api/invites` | `{username,email?,role}` → 201 `{user,inviteToken,invitePath,expiresAt}`; repeating it for a user with no password yet replaces the invite. The invite is for the active workspace. A Member may give only `member` or `guest`, and may replace only an invite they made. A username that already has a password and is in the workspace is `invalid`; one that has a password but is not in it gets a link that adds it | Coordinator, Member |
| `POST /api/invites/accept` | `{token,password}` → `{token,user}`. A pending account sets `password` (8 to 200 characters) and joins the invite's workspace; an account with a password gives that password (same sign-in limit as login, else `unauthorized`) and joins; `user.boardId` is the invite's workspace only for a pending account, else the user's first | holder of the invite |
| `PATCH /api/users/:id/role` | `{role}` → `{user}`; the last Coordinator keeps the role. A change cancels a pending user's invite made by someone else, and a demotion cancels the unused invites that user made | Coordinator |
| `GET /api/users` | → `{users}` of the active workspace; `email` is sent only to the Coordinator | signed in |
| `GET /api/board` | → `{board:{id,name,lastSeq},columns,cards,labels}` for the active workspace, one consistent snapshot, no archived cards | signed in |
| `GET /api/cards/archived` | → `{cards}` | signed in |
| `GET /api/cards/:id` | → `{card,comments,history}` | signed in |
| `GET /api/notifications` | → `{notifications,unreadCount}`, own only, for cards of the active workspace | signed in |

**Changes.** The same action over HTTP (success 200, `{result}` unwrapped as the body) or WebSocket (`type` = action name). Guests are refused every one. `:id` in a route supplies `cardId`, `columnId`, `labelId` or `notificationId`.

| Action | HTTP route | Fields → result |
|---|---|---|
| `card.create` | `POST /api/cards` | `{columnId,title,description?,assigneeId?,dueDate?,labels?}` → `{card}`; not in the delivered column |
| `card.update` | `PATCH /api/cards/:id` | `{cardId,version,changes}` → `{card}` |
| `card.move` | `POST /api/cards/:id/move` | `{cardId,version,toColumnId,afterCardId}` → `{card}`; `afterCardId` null = top |
| `card.archive` | `POST /api/cards/:id/archive` | `{cardId,version}` → `{card}` |
| `card.restore` | `POST /api/cards/:id/restore` | `{cardId,version}` → `{card}`, in the ready column, or the first non-delivered column if there is none |
| `card.delete` | `DELETE /api/cards/:id` | `{cardId,version}` → `{cardId}` |
| `comment.add` | `POST /api/cards/:id/comments` | `{cardId,body}` → `{comment}`; does not change `version` |
| `column.create` | `POST /api/columns` | `{name}` → `{column}` |
| `column.rename` | `PATCH /api/columns/:id` | `{columnId,name}` → `{column}` |
| `column.move` | `POST /api/columns/:id/move` | `{columnId,afterColumnId}` → `{column}` |
| `column.delete` | `DELETE /api/columns/:id` | `{columnId}` → `{columnId}`; `invalid` while it holds an unarchived card or is the last non-delivered column; its archived cards move to the first other non-delivered column |
| `label.create` | `POST /api/labels` | `{name,color}` → `{label}`; `name` has 1 to 50 characters, unique in any case |
| `label.update` | `PATCH /api/labels/:id` | `{labelId,name?,color?}` → `{label}`; card versions do not change |
| `label.delete` | `DELETE /api/labels/:id` | `{labelId}` → `{labelId}`; first each card with the label, archived too, loses it with a new `version` and a `card.updated` event |
| `notification.read` | `POST /api/notifications/:id/read` | `{notificationId}` → `{}` |
| `notification.readAll` | `POST /api/notifications/read-all` | `{}` → `{}` |

Coordinator only (in that workspace): `column.*`, `label.delete`, `card.restore`, `card.delete`, moving into the delivered column, and `card.update`, `card.move`, `card.archive` on a delivered card. The Coordinator may move a delivered card to an active column, which clears `deliveredAt`; a Member gets `forbidden`, and a stale `version` is still `move_rejected`. The client asks for confirmation first; the protocol has no field for it.

**Events.** `card.created|updated|moved|archived|restored` with `data.card` (`updated` adds `data.changes` as `{field:{from,to}}`, with label names, not ids, for `labels`; `moved` adds `data.fromColumnId`, `data.fromColumnName` and `data.toColumnName`); `card.deleted` with `data.title`; `comment.added` with `data.comment`; `column.created|renamed|moved` with `data.column`; `column.deleted` with `data.columnId` and `data.name`; `label.created|updated` with `data.label`; `label.deleted` with `data.labelId`.

**WebSocket** at `/ws`, text JSON.
1. First client message: `{type:"hello",token,boardId?,lastSeq?}`; `boardId` picks the workspace (default: the user's first). `seq` numbers, replay, presence and notifications are per workspace.
2. Server: `{type:"ready",user,lastSeq}`; then, if `lastSeq` was sent, each later `{type:"event",event}`; then `{type:"replay.done"}`. Live events follow. Each socket gets events once, in `seq` order, without gaps. A `lastSeq` above the server's is `invalid` and closes the socket.
3. Change: `{type:<action>,requestId,...fields}` → `{type:"ok",requestId,result}` or `{type:"error",requestId,error}`. A reply and its event can arrive in either order.
4. Presence: client sends `{type:"heartbeat"}` every 10 s (reply `heartbeat.ack`) and `{type:"presence.view",cardId|null}`; every role may. Server sends `{type:"presence",users:[{id,username,displayName,role,cardIds}]}` on change. A socket silent for 25 s is closed.
5. The recipient gets `{type:"notification",notification}`, where `notification` = `{id,type,cardId,createdAt,readAt}` and `type` is `mention`, `reserved` or `due_soon`.
6. Close codes: 4400 bad hello, 4401 no valid session or not in the `boardId` workspace (also on logout or expiry), 4408 heartbeat timeout.

### C-010 · HTTP and WebSocket protocol between the web client and the API
- **Status:** approved
- **Interface:** below. Consumer: `apps/web`.
- **Evidence:** `apps/api/src/http.ts`, `apps/api/test/site-admin.test.ts`; supersedes C-009: site administration moved to `/api/site-admin/*` (D-016); requested by the user 2026-12-03.

**Common.** JSON. HTTP auth is `Authorization: Bearer <token>`. Roles are `coordinator`, `member`, `guest`, held per workspace and read from the database on every request. A user may be in several workspaces or none. Without one, only logout, `/api/me`, `GET` and `POST /api/workspaces`, join, avatar and `/api/site-admin/*` work; other routes are `forbidden`. `/api/site-admin/*` ignores `X-Workspace`. HTTP requests may send `X-Workspace: <board id>`; without it the user's first workspace is used, and a workspace the user is not in is `forbidden`. Every route and action reads and changes only that workspace: an id from another workspace is `not_found` or `invalid`. Errors are `{error:{code,message,current?}}`; `current` is the server card.

| Code | HTTP | Meaning |
|---|---|---|
| `invalid` | 400 | bad input or message |
| `unauthorized` | 401 | missing, bad or expired session or invite, or wrong login |
| `forbidden` | 403 | the role may not do this |
| `not_found` | 404 | no such item |
| `conflict` | 409 | stale `version` (edit, archive, restore, delete); has `current` |
| `move_rejected` | 409 | stale `version` on a move, or the `afterCardId` card left the column; has `current` |
| `card_archived` | 409 | edit, move, comment or archive on an archived card; has `current` |
| `rate_limited` | 429 | sign-in refused after too many failures |
| `internal` | 500 | unexpected server error |

**Shapes.** `user` = `{id,username,displayName,email,avatarUrl,role,boardId,permissions,customRole,siteAdmin}`; an account in no workspace has `boardId` null, role `guest` and no permissions; `siteAdmin` is not sent in `GET /api/users`; `avatarUrl` is a `data:image/png|jpeg|webp;base64,…` URL or null; `role` is the role in workspace `boardId` (a holder of a custom role has `member`); `permissions` is `{can_create_cards,can_move_cards,can_edit_cards,can_delete_or_archive_cards,can_manage_labels,can_manage_columns,can_comment,can_invite}`, all booleans, of the built-in role or the custom role; `customRole` is `{id,name,color}` or null; `workspaceRole` = `{id,name,color,permissions,memberCount}`; `displayName` is the username for an invited user. `workspace` = `{id,name,slug,role,cardCount,memberCount}` (plus `joinCode` from `GET /api/workspaces/current` and only for people who can invite); `cardCount` excludes archived cards; `slug` is `demo-fleet` for the Demo Fleet workspace, else null. `label` = `{id,name,color}`; `color` is `red`, `blue`, `amber`, `green`, `purple`, `teal`, `pink` or `gray`. A card's `labels` is a list of label ids in the order the labels were created; an unknown id is `invalid`. `card` = `{id,columnId,title,description,assigneeId,dueDate,labels,position,version,archivedAt,deliveredAt}`; `dueDate` is `YYYY-MM-DD` or null; `position` is a fractional key, ordered bytewise. `column` = `{id,name,kind,position}`; `kind` is `ready`, `reserved`, `delivered`, `done` or null; `done` is an ordinary finished column with no extra rules. `comment` = `{id,cardId,author:{id,username},body,mentions,createdAt}`; `mentions` is a list of user ids. `event` = `{seq,type,cardId,actor,at,data}`; `actor` is `{id,username}` or null (system).

**HTTP only.**
| Route | Body → result | Who |
|---|---|---|
| `GET /health` | → `{ok:true}` | anyone |
| `POST /api/auth/login` | `{login,password}` → `{token,user}`; `login` is username or email. After 5 failures in 15 minutes for one IP and `login` (any case), every attempt is `rate_limited` until 15 minutes after the first; success clears the count. The IP is `X-Real-IP` from the web proxy, else the socket address | anyone |
| `POST /api/auth/signup` | `{username,displayName,password,createWorkspace?,workspaceName?}` → 201 `{token,user}`; `displayName` 1 to 100 characters, `password` 8 to 200; a taken username (any case, pending and deleted accounts included) is `invalid`. `createWorkspace` defaults to true and makes a workspace named `workspaceName` (2 to 60) or `<displayName>'s workspace` with columns To Do, In Progress, Done (`done`) and labels Bug (red), Feature (blue), Urgent (amber), Blocked (gray), the user Coordinator; false makes the account only | anyone |
| `GET /api/site-admin/overview` | → `{users,workspaces,invites}` across the site; a user has `{id,username,displayName,email,siteAdmin,createdAt,active,passwordStatus:'hashed'\|'not_set',workspaces:[{id,name,role,customRole}]}`; a workspace `{id,name,slug,memberCount,cardCount}`; an unused, unexpired invite `{userId,username,workspaceId,workspaceName,role,createdBy,expiresAt}`. No password or token hash is sent | site administrator |
| `POST /api/site-admin/users/:id/password` | `{password}` (8 to 200) → `{userId}`; ends the account's other sessions and sockets and its unused invites | site administrator |
| `DELETE /api/site-admin/users/:id` | → `{userId}`; deactivates: no sign-in, sessions, memberships, invites, email or picture; history keeps the username, which stays taken. The site administrator is `forbidden`; the only Coordinator of a workspace with other members is `invalid`; workspaces where they were alone are deleted | site administrator |
| `DELETE /api/site-admin/workspaces/:id` | → `{workspaceId}`; removes memberships and invites and hides the workspace; its cards and history stay | site administrator |
| `PATCH /api/site-admin/workspaces/:id/members` | `{userId,role}` (built-in; clears a custom role) → `{userId,workspaceId,role}`; the last Coordinator keeps the role | site administrator |
| Grant limit | `POST /api/invites` is `forbidden` for a role above the caller's permissions; `POST /api/invites/accept` is `unauthorized` when the invite's creator may no longer grant its role | |
| `POST /api/auth/logout` | → 204 | signed in |
| `GET /api/me` | → `{user}` | signed in |
| `GET /api/workspaces` | → `{workspaces}`, the user's own, oldest first | signed in |
| `POST /api/workspaces` | `{name}` → 201 `{workspace}`; `name` has 2 to 60 characters after trimming. Makes the default columns and labels as at sign-up; the caller is Coordinator. Does not need `X-Workspace` | signed in |
| `GET /api/workspaces/current` | → `{workspace}` of the active workspace, with `joinCode` (`KRO-` and 4 characters) | signed in; `joinCode` only with `can_invite` |
| `PATCH /api/workspaces/current` | `{name}` (2 to 60) → `{workspace}` | Coordinator |
| `POST /api/workspaces/join` | `{code}` (any case, trimmed) → `{workspace}`; adds the caller as `guest`; already a member changes nothing; unknown code is `not_found` | signed in |
| `POST /api/workspaces/join-code/regenerate` | → `{joinCode}`; the old code stops working | Coordinator |
| `PUT /api/me/avatar` | `{avatarUrl}` → `{user}`; a base64 data URL of a PNG, JPEG or WebP (signature checked) of at most 1,000,000 bytes, else `invalid`; this route accepts a body up to 1.6 MB | signed in |
| `DELETE /api/me/avatar` | → `{user}` with `avatarUrl` null | signed in |
| `POST /api/invites` | `{username,email?,role}` → 201 `{user,inviteToken,invitePath,expiresAt}`; repeating it for a user with no password yet replaces the invite. The invite is for the active workspace. A Member may give only `member` or `guest`, and may replace only an invite they made. A username that already has a password and is in the workspace is `invalid`; one that has a password but is not in it gets a link that adds it | Coordinator, Member |
| `POST /api/invites/accept` | `{token,password}` → `{token,user}`. A pending account sets `password` (8 to 200 characters) and joins the invite's workspace; an account with a password gives that password (same sign-in limit as login, else `unauthorized`) and joins; `user.boardId` is the invite's workspace only for a pending account, else the user's first | holder of the invite |
| `PATCH /api/users/:id/role` | `{role}` or `{customRoleId}` (exactly one) → `{user}`; `customRoleId` of another workspace is `not_found`, and it sets `role` to `member`; the last Coordinator keeps the role. A change cancels a pending user's invite made by someone else, and a demotion cancels the unused invites that user made. A person with `can_invite` who is not Coordinator may not change a Coordinator or give `coordinator`, and may not give anyone a role with more permissions than their own (D-015) (`forbidden`) | Coordinator, `can_invite` |
| `GET /api/roles` | → `{roles}` of the active workspace, oldest first | Coordinator |
| `GET /api/roles/assignable` | → `{roles}` as `{id,name,color}`, oldest first | `can_invite` |
| `POST /api/roles` | `{name,color,permissions}` → 201 `{role}`; `name` has 1 to 50 characters, unique in any case; `color` as for labels; `permissions` has all eight flags and no others | Coordinator |
| `PATCH /api/roles/:id` | `{name?,color?,permissions?}` → `{role}` | Coordinator |
| `DELETE /api/roles/:id` | → `{roleId}`; its members become plain `member` | Coordinator |
| `GET /api/users` | → `{users}` of the active workspace; `email` is sent only to the Coordinator | signed in |
| `GET /api/board` | → `{board:{id,name,lastSeq},columns,cards,labels}` for the active workspace, one consistent snapshot, no archived cards | signed in |
| `GET /api/cards/archived` | → `{cards}` | signed in |
| `GET /api/cards/:id` | → `{card,comments,history}` | signed in |
| `GET /api/notifications` | → `{notifications,unreadCount}`, own only, for cards of the active workspace | signed in |

**Changes.** The same action over HTTP (success 200, `{result}` unwrapped as the body) or WebSocket (`type` = action name). Guests are refused every one. `:id` in a route supplies `cardId`, `columnId`, `labelId` or `notificationId`.

| Action | HTTP route | Fields → result |
|---|---|---|
| `card.create` | `POST /api/cards` | `{columnId,title,description?,assigneeId?,dueDate?,labels?}` → `{card}`; not in the delivered column |
| `card.update` | `PATCH /api/cards/:id` | `{cardId,version,changes}` → `{card}` |
| `card.move` | `POST /api/cards/:id/move` | `{cardId,version,toColumnId,afterCardId}` → `{card}`; `afterCardId` null = top |
| `card.archive` | `POST /api/cards/:id/archive` | `{cardId,version}` → `{card}` |
| `card.restore` | `POST /api/cards/:id/restore` | `{cardId,version}` → `{card}`, in the ready column, or the first non-delivered column if there is none |
| `card.delete` | `DELETE /api/cards/:id` | `{cardId,version}` → `{cardId}` |
| `comment.add` | `POST /api/cards/:id/comments` | `{cardId,body}` → `{comment}`; does not change `version` |
| `column.create` | `POST /api/columns` | `{name}` → `{column}` |
| `column.rename` | `PATCH /api/columns/:id` | `{columnId,name}` → `{column}` |
| `column.move` | `POST /api/columns/:id/move` | `{columnId,afterColumnId}` → `{column}` |
| `column.delete` | `DELETE /api/columns/:id` | `{columnId}` → `{columnId}`; `invalid` while it holds an unarchived card or is the last non-delivered column; its archived cards move to the first other non-delivered column |
| `label.create` | `POST /api/labels` | `{name,color}` → `{label}`; `name` has 1 to 50 characters, unique in any case |
| `label.update` | `PATCH /api/labels/:id` | `{labelId,name?,color?}` → `{label}`; card versions do not change |
| `label.delete` | `DELETE /api/labels/:id` | `{labelId}` → `{labelId}`; first each card with the label, archived too, loses it with a new `version` and a `card.updated` event |
| `notification.read` | `POST /api/notifications/:id/read` | `{notificationId}` → `{}` |
| `notification.readAll` | `POST /api/notifications/read-all` | `{}` → `{}` |

Custom role permissions (checked on every HTTP route and WebSocket message, read from the database each time): `card.create` needs `can_create_cards`; `card.update` `can_edit_cards`; `card.move` `can_move_cards`; `card.archive` `can_delete_or_archive_cards`; `comment.add` `can_comment`; `label.create` and `label.update` `can_manage_labels`; `POST /api/invites` `can_invite` (only `member` or `guest`). A built-in Member holds every flag except `can_manage_columns`; a Guest none. Coordinator only, or a custom role holding the flag: `column.*` (`can_manage_columns`), `card.delete` and `card.restore` (`can_delete_or_archive_cards`), `label.delete` (`can_manage_labels`).

Coordinator only (in that workspace): moving into the delivered column, and `card.update`, `card.move`, `card.archive` on a delivered card; for custom roles too. The Coordinator may move a delivered card to an active column, which clears `deliveredAt`; a Member gets `forbidden`, and a stale `version` is still `move_rejected`. The client asks for confirmation first; the protocol has no field for it.

**Events.** `card.created|updated|moved|archived|restored` with `data.card` (`updated` adds `data.changes` as `{field:{from,to}}`, with label names, not ids, for `labels`; `moved` adds `data.fromColumnId`, `data.fromColumnName` and `data.toColumnName`); `card.deleted` with `data.title`; `comment.added` with `data.comment`; `column.created|renamed|moved` with `data.column`; `column.deleted` with `data.columnId` and `data.name`; `label.created|updated` with `data.label`; `label.deleted` with `data.labelId`.

**WebSocket** at `/ws`, text JSON.
1. First client message: `{type:"hello",token,boardId?,lastSeq?}`; `boardId` picks the workspace (default: the user's first). `seq` numbers, replay, presence and notifications are per workspace.
2. Server: `{type:"ready",user,lastSeq}`; then, if `lastSeq` was sent, each later `{type:"event",event}`; then `{type:"replay.done"}`. Live events follow. Each socket gets events once, in `seq` order, without gaps. A `lastSeq` above the server's is `invalid` and closes the socket.
3. Change: `{type:<action>,requestId,...fields}` → `{type:"ok",requestId,result}` or `{type:"error",requestId,error}`. A reply and its event can arrive in either order.
4. Presence: client sends `{type:"heartbeat"}` every 10 s (reply `heartbeat.ack`) and `{type:"presence.view",cardId|null}`; every role may. Server sends `{type:"presence",users:[{id,username,displayName,role,cardIds}]}` on change. A socket silent for 25 s is closed.
5. The recipient gets `{type:"notification",notification}`, where `notification` = `{id,type,cardId,createdAt,readAt}` and `type` is `mention`, `reserved` or `due_soon`.
6. Close codes: 4400 bad hello, 4401 no valid session or not in the `boardId` workspace (also on logout or expiry), 4408 heartbeat timeout.

### C-009 · HTTP and WebSocket protocol between the web client and the API
- **Status:** superseded-by C-010
- **Interface:** below. Consumer: `apps/web`.
- **Evidence:** `apps/api/src/permissions.ts`, `apps/api/src/auth.ts`, `apps/api/test/security.test.ts`; supersedes C-008 for the grant limit (D-015); requested by the user 2026-12-03.

**Common.** JSON. HTTP auth is `Authorization: Bearer <token>`. Roles are `coordinator`, `member`, `guest`, held per workspace and read from the database on every request. A user may be in several workspaces or none. Without one, only logout, `/api/me`, `GET` and `POST /api/workspaces`, join, avatar and `/api/admin/*` work; other routes are `forbidden`. `/api/admin/*` ignores `X-Workspace`. HTTP requests may send `X-Workspace: <board id>`; without it the user's first workspace is used, and a workspace the user is not in is `forbidden`. Every route and action reads and changes only that workspace: an id from another workspace is `not_found` or `invalid`. Errors are `{error:{code,message,current?}}`; `current` is the server card.

| Code | HTTP | Meaning |
|---|---|---|
| `invalid` | 400 | bad input or message |
| `unauthorized` | 401 | missing, bad or expired session or invite, or wrong login |
| `forbidden` | 403 | the role may not do this |
| `not_found` | 404 | no such item |
| `conflict` | 409 | stale `version` (edit, archive, restore, delete); has `current` |
| `move_rejected` | 409 | stale `version` on a move, or the `afterCardId` card left the column; has `current` |
| `card_archived` | 409 | edit, move, comment or archive on an archived card; has `current` |
| `rate_limited` | 429 | sign-in refused after too many failures |
| `internal` | 500 | unexpected server error |

**Shapes.** `user` = `{id,username,displayName,email,avatarUrl,role,boardId,permissions,customRole,siteAdmin}`; an account in no workspace has `boardId` null, role `guest` and no permissions; `siteAdmin` is not sent in `GET /api/users`; `avatarUrl` is a `data:image/png|jpeg|webp;base64,…` URL or null; `role` is the role in workspace `boardId` (a holder of a custom role has `member`); `permissions` is `{can_create_cards,can_move_cards,can_edit_cards,can_delete_or_archive_cards,can_manage_labels,can_manage_columns,can_comment,can_invite}`, all booleans, of the built-in role or the custom role; `customRole` is `{id,name,color}` or null; `workspaceRole` = `{id,name,color,permissions,memberCount}`; `displayName` is the username for an invited user. `workspace` = `{id,name,slug,role,cardCount,memberCount}` (plus `joinCode` from `GET /api/workspaces/current` and only for people who can invite); `cardCount` excludes archived cards; `slug` is `demo-fleet` for the Demo Fleet workspace, else null. `label` = `{id,name,color}`; `color` is `red`, `blue`, `amber`, `green`, `purple`, `teal`, `pink` or `gray`. A card's `labels` is a list of label ids in the order the labels were created; an unknown id is `invalid`. `card` = `{id,columnId,title,description,assigneeId,dueDate,labels,position,version,archivedAt,deliveredAt}`; `dueDate` is `YYYY-MM-DD` or null; `position` is a fractional key, ordered bytewise. `column` = `{id,name,kind,position}`; `kind` is `ready`, `reserved`, `delivered`, `done` or null; `done` is an ordinary finished column with no extra rules. `comment` = `{id,cardId,author:{id,username},body,mentions,createdAt}`; `mentions` is a list of user ids. `event` = `{seq,type,cardId,actor,at,data}`; `actor` is `{id,username}` or null (system).

**HTTP only.**
| Route | Body → result | Who |
|---|---|---|
| `GET /health` | → `{ok:true}` | anyone |
| `POST /api/auth/login` | `{login,password}` → `{token,user}`; `login` is username or email. After 5 failures in 15 minutes for one IP and `login` (any case), every attempt is `rate_limited` until 15 minutes after the first; success clears the count. The IP is `X-Real-IP` from the web proxy, else the socket address | anyone |
| `POST /api/auth/signup` | `{username,displayName,password,createWorkspace?,workspaceName?}` → 201 `{token,user}`; `displayName` 1 to 100 characters, `password` 8 to 200; a taken username (any case, pending and deleted accounts included) is `invalid`. `createWorkspace` defaults to true and makes a workspace named `workspaceName` (2 to 60) or `<displayName>'s workspace` with columns To Do, In Progress, Done (`done`) and labels Bug (red), Feature (blue), Urgent (amber), Blocked (gray), the user Coordinator; false makes the account only | anyone |
| `GET /api/admin/overview` | → `{users,workspaces,invites}` across the site; a user has `{id,username,displayName,email,siteAdmin,createdAt,active,passwordStatus:'hashed'\|'not_set',workspaces:[{id,name,role,customRole}]}`; a workspace `{id,name,slug,memberCount,cardCount}`; an unused, unexpired invite `{userId,username,workspaceId,workspaceName,role,createdBy,expiresAt}`. No password or token hash is sent | site administrator |
| `POST /api/admin/users/:id/password` | `{password}` (8 to 200) → `{userId}`; ends the account's other sessions and sockets and its unused invites | site administrator |
| `DELETE /api/admin/users/:id` | → `{userId}`; deactivates: no sign-in, sessions, memberships, invites, email or picture; history keeps the username, which stays taken. The site administrator is `forbidden`; the only Coordinator of a workspace with other members is `invalid`; workspaces where they were alone are deleted | site administrator |
| `DELETE /api/admin/workspaces/:id` | → `{workspaceId}`; removes memberships and invites and hides the workspace; its cards and history stay | site administrator |
| `PATCH /api/admin/workspaces/:id/members` | `{userId,role}` (built-in; clears a custom role) → `{userId,workspaceId,role}`; the last Coordinator keeps the role | site administrator |
| Grant limit | `POST /api/invites` is `forbidden` for a role above the caller's permissions; `POST /api/invites/accept` is `unauthorized` when the invite's creator may no longer grant its role | |
| `POST /api/auth/logout` | → 204 | signed in |
| `GET /api/me` | → `{user}` | signed in |
| `GET /api/workspaces` | → `{workspaces}`, the user's own, oldest first | signed in |
| `POST /api/workspaces` | `{name}` → 201 `{workspace}`; `name` has 2 to 60 characters after trimming. Makes the default columns and labels as at sign-up; the caller is Coordinator. Does not need `X-Workspace` | signed in |
| `GET /api/workspaces/current` | → `{workspace}` of the active workspace, with `joinCode` (`KRO-` and 4 characters) | signed in; `joinCode` only with `can_invite` |
| `PATCH /api/workspaces/current` | `{name}` (2 to 60) → `{workspace}` | Coordinator |
| `POST /api/workspaces/join` | `{code}` (any case, trimmed) → `{workspace}`; adds the caller as `guest`; already a member changes nothing; unknown code is `not_found` | signed in |
| `POST /api/workspaces/join-code/regenerate` | → `{joinCode}`; the old code stops working | Coordinator |
| `PUT /api/me/avatar` | `{avatarUrl}` → `{user}`; a base64 data URL of a PNG, JPEG or WebP (signature checked) of at most 1,000,000 bytes, else `invalid`; this route accepts a body up to 1.6 MB | signed in |
| `DELETE /api/me/avatar` | → `{user}` with `avatarUrl` null | signed in |
| `POST /api/invites` | `{username,email?,role}` → 201 `{user,inviteToken,invitePath,expiresAt}`; repeating it for a user with no password yet replaces the invite. The invite is for the active workspace. A Member may give only `member` or `guest`, and may replace only an invite they made. A username that already has a password and is in the workspace is `invalid`; one that has a password but is not in it gets a link that adds it | Coordinator, Member |
| `POST /api/invites/accept` | `{token,password}` → `{token,user}`. A pending account sets `password` (8 to 200 characters) and joins the invite's workspace; an account with a password gives that password (same sign-in limit as login, else `unauthorized`) and joins; `user.boardId` is the invite's workspace only for a pending account, else the user's first | holder of the invite |
| `PATCH /api/users/:id/role` | `{role}` or `{customRoleId}` (exactly one) → `{user}`; `customRoleId` of another workspace is `not_found`, and it sets `role` to `member`; the last Coordinator keeps the role. A change cancels a pending user's invite made by someone else, and a demotion cancels the unused invites that user made. A person with `can_invite` who is not Coordinator may not change a Coordinator or give `coordinator`, and may not give anyone a role with more permissions than their own (D-015) (`forbidden`) | Coordinator, `can_invite` |
| `GET /api/roles` | → `{roles}` of the active workspace, oldest first | Coordinator |
| `GET /api/roles/assignable` | → `{roles}` as `{id,name,color}`, oldest first | `can_invite` |
| `POST /api/roles` | `{name,color,permissions}` → 201 `{role}`; `name` has 1 to 50 characters, unique in any case; `color` as for labels; `permissions` has all eight flags and no others | Coordinator |
| `PATCH /api/roles/:id` | `{name?,color?,permissions?}` → `{role}` | Coordinator |
| `DELETE /api/roles/:id` | → `{roleId}`; its members become plain `member` | Coordinator |
| `GET /api/users` | → `{users}` of the active workspace; `email` is sent only to the Coordinator | signed in |
| `GET /api/board` | → `{board:{id,name,lastSeq},columns,cards,labels}` for the active workspace, one consistent snapshot, no archived cards | signed in |
| `GET /api/cards/archived` | → `{cards}` | signed in |
| `GET /api/cards/:id` | → `{card,comments,history}` | signed in |
| `GET /api/notifications` | → `{notifications,unreadCount}`, own only, for cards of the active workspace | signed in |

**Changes.** The same action over HTTP (success 200, `{result}` unwrapped as the body) or WebSocket (`type` = action name). Guests are refused every one. `:id` in a route supplies `cardId`, `columnId`, `labelId` or `notificationId`.

| Action | HTTP route | Fields → result |
|---|---|---|
| `card.create` | `POST /api/cards` | `{columnId,title,description?,assigneeId?,dueDate?,labels?}` → `{card}`; not in the delivered column |
| `card.update` | `PATCH /api/cards/:id` | `{cardId,version,changes}` → `{card}` |
| `card.move` | `POST /api/cards/:id/move` | `{cardId,version,toColumnId,afterCardId}` → `{card}`; `afterCardId` null = top |
| `card.archive` | `POST /api/cards/:id/archive` | `{cardId,version}` → `{card}` |
| `card.restore` | `POST /api/cards/:id/restore` | `{cardId,version}` → `{card}`, in the ready column, or the first non-delivered column if there is none |
| `card.delete` | `DELETE /api/cards/:id` | `{cardId,version}` → `{cardId}` |
| `comment.add` | `POST /api/cards/:id/comments` | `{cardId,body}` → `{comment}`; does not change `version` |
| `column.create` | `POST /api/columns` | `{name}` → `{column}` |
| `column.rename` | `PATCH /api/columns/:id` | `{columnId,name}` → `{column}` |
| `column.move` | `POST /api/columns/:id/move` | `{columnId,afterColumnId}` → `{column}` |
| `column.delete` | `DELETE /api/columns/:id` | `{columnId}` → `{columnId}`; `invalid` while it holds an unarchived card or is the last non-delivered column; its archived cards move to the first other non-delivered column |
| `label.create` | `POST /api/labels` | `{name,color}` → `{label}`; `name` has 1 to 50 characters, unique in any case |
| `label.update` | `PATCH /api/labels/:id` | `{labelId,name?,color?}` → `{label}`; card versions do not change |
| `label.delete` | `DELETE /api/labels/:id` | `{labelId}` → `{labelId}`; first each card with the label, archived too, loses it with a new `version` and a `card.updated` event |
| `notification.read` | `POST /api/notifications/:id/read` | `{notificationId}` → `{}` |
| `notification.readAll` | `POST /api/notifications/read-all` | `{}` → `{}` |

Custom role permissions (checked on every HTTP route and WebSocket message, read from the database each time): `card.create` needs `can_create_cards`; `card.update` `can_edit_cards`; `card.move` `can_move_cards`; `card.archive` `can_delete_or_archive_cards`; `comment.add` `can_comment`; `label.create` and `label.update` `can_manage_labels`; `POST /api/invites` `can_invite` (only `member` or `guest`). A built-in Member holds every flag except `can_manage_columns`; a Guest none. Coordinator only, or a custom role holding the flag: `column.*` (`can_manage_columns`), `card.delete` and `card.restore` (`can_delete_or_archive_cards`), `label.delete` (`can_manage_labels`).

Coordinator only (in that workspace): moving into the delivered column, and `card.update`, `card.move`, `card.archive` on a delivered card; for custom roles too. The Coordinator may move a delivered card to an active column, which clears `deliveredAt`; a Member gets `forbidden`, and a stale `version` is still `move_rejected`. The client asks for confirmation first; the protocol has no field for it.

**Events.** `card.created|updated|moved|archived|restored` with `data.card` (`updated` adds `data.changes` as `{field:{from,to}}`, with label names, not ids, for `labels`; `moved` adds `data.fromColumnId`, `data.fromColumnName` and `data.toColumnName`); `card.deleted` with `data.title`; `comment.added` with `data.comment`; `column.created|renamed|moved` with `data.column`; `column.deleted` with `data.columnId` and `data.name`; `label.created|updated` with `data.label`; `label.deleted` with `data.labelId`.

**WebSocket** at `/ws`, text JSON.
1. First client message: `{type:"hello",token,boardId?,lastSeq?}`; `boardId` picks the workspace (default: the user's first). `seq` numbers, replay, presence and notifications are per workspace.
2. Server: `{type:"ready",user,lastSeq}`; then, if `lastSeq` was sent, each later `{type:"event",event}`; then `{type:"replay.done"}`. Live events follow. Each socket gets events once, in `seq` order, without gaps. A `lastSeq` above the server's is `invalid` and closes the socket.
3. Change: `{type:<action>,requestId,...fields}` → `{type:"ok",requestId,result}` or `{type:"error",requestId,error}`. A reply and its event can arrive in either order.
4. Presence: client sends `{type:"heartbeat"}` every 10 s (reply `heartbeat.ack`) and `{type:"presence.view",cardId|null}`; every role may. Server sends `{type:"presence",users:[{id,username,displayName,role,cardIds}]}` on change. A socket silent for 25 s is closed.
5. The recipient gets `{type:"notification",notification}`, where `notification` = `{id,type,cardId,createdAt,readAt}` and `type` is `mention`, `reserved` or `due_soon`.
6. Close codes: 4400 bad hello, 4401 no valid session or not in the `boardId` workspace (also on logout or expiry), 4408 heartbeat timeout.

### C-008 · HTTP and WebSocket protocol between the web client and the API
- **Status:** superseded-by C-009
- **Interface:** below. Consumer: `apps/web`.
- **Evidence:** `apps/api/src/admin.ts`, `apps/api/src/http.ts`, `apps/api/test/site-admin.test.ts`; supersedes C-007 for optional workspaces and site administration (D-014); requested by the user 2026-12-03.

**Common.** JSON. HTTP auth is `Authorization: Bearer <token>`. Roles are `coordinator`, `member`, `guest`, held per workspace and read from the database on every request. A user may be in several workspaces or none. Without one, only logout, `/api/me`, `GET` and `POST /api/workspaces`, join, avatar and `/api/admin/*` work; other routes are `forbidden`. `/api/admin/*` ignores `X-Workspace`. HTTP requests may send `X-Workspace: <board id>`; without it the user's first workspace is used, and a workspace the user is not in is `forbidden`. Every route and action reads and changes only that workspace: an id from another workspace is `not_found` or `invalid`. Errors are `{error:{code,message,current?}}`; `current` is the server card.

| Code | HTTP | Meaning |
|---|---|---|
| `invalid` | 400 | bad input or message |
| `unauthorized` | 401 | missing, bad or expired session or invite, or wrong login |
| `forbidden` | 403 | the role may not do this |
| `not_found` | 404 | no such item |
| `conflict` | 409 | stale `version` (edit, archive, restore, delete); has `current` |
| `move_rejected` | 409 | stale `version` on a move, or the `afterCardId` card left the column; has `current` |
| `card_archived` | 409 | edit, move, comment or archive on an archived card; has `current` |
| `rate_limited` | 429 | sign-in refused after too many failures |
| `internal` | 500 | unexpected server error |

**Shapes.** `user` = `{id,username,displayName,email,avatarUrl,role,boardId,permissions,customRole,siteAdmin}`; an account in no workspace has `boardId` null, role `guest` and no permissions; `siteAdmin` is not sent in `GET /api/users`; `avatarUrl` is a `data:image/png|jpeg|webp;base64,…` URL or null; `role` is the role in workspace `boardId` (a holder of a custom role has `member`); `permissions` is `{can_create_cards,can_move_cards,can_edit_cards,can_delete_or_archive_cards,can_manage_labels,can_manage_columns,can_comment,can_invite}`, all booleans, of the built-in role or the custom role; `customRole` is `{id,name,color}` or null; `workspaceRole` = `{id,name,color,permissions,memberCount}`; `displayName` is the username for an invited user. `workspace` = `{id,name,slug,role,cardCount,memberCount}` (plus `joinCode` from `GET /api/workspaces/current` and only for people who can invite); `cardCount` excludes archived cards; `slug` is `demo-fleet` for the Demo Fleet workspace, else null. `label` = `{id,name,color}`; `color` is `red`, `blue`, `amber`, `green`, `purple`, `teal`, `pink` or `gray`. A card's `labels` is a list of label ids in the order the labels were created; an unknown id is `invalid`. `card` = `{id,columnId,title,description,assigneeId,dueDate,labels,position,version,archivedAt,deliveredAt}`; `dueDate` is `YYYY-MM-DD` or null; `position` is a fractional key, ordered bytewise. `column` = `{id,name,kind,position}`; `kind` is `ready`, `reserved`, `delivered`, `done` or null; `done` is an ordinary finished column with no extra rules. `comment` = `{id,cardId,author:{id,username},body,mentions,createdAt}`; `mentions` is a list of user ids. `event` = `{seq,type,cardId,actor,at,data}`; `actor` is `{id,username}` or null (system).

**HTTP only.**
| Route | Body → result | Who |
|---|---|---|
| `GET /health` | → `{ok:true}` | anyone |
| `POST /api/auth/login` | `{login,password}` → `{token,user}`; `login` is username or email. After 5 failures in 15 minutes for one IP and `login` (any case), every attempt is `rate_limited` until 15 minutes after the first; success clears the count. The IP is `X-Real-IP` from the web proxy, else the socket address | anyone |
| `POST /api/auth/signup` | `{username,displayName,password,createWorkspace?,workspaceName?}` → 201 `{token,user}`; `displayName` 1 to 100 characters, `password` 8 to 200; a taken username (any case, pending and deleted accounts included) is `invalid`. `createWorkspace` defaults to true and makes a workspace named `workspaceName` (2 to 60) or `<displayName>'s workspace` with columns To Do, In Progress, Done (`done`) and labels Bug (red), Feature (blue), Urgent (amber), Blocked (gray), the user Coordinator; false makes the account only | anyone |
| `GET /api/admin/overview` | → `{users,workspaces,invites}` across the site; a user has `{id,username,displayName,email,siteAdmin,createdAt,active,passwordStatus:'hashed'\|'not_set',workspaces:[{id,name,role,customRole}]}`; a workspace `{id,name,slug,memberCount,cardCount}`; an unused, unexpired invite `{userId,username,workspaceId,workspaceName,role,createdBy,expiresAt}`. No password or token hash is sent | site administrator |
| `POST /api/admin/users/:id/password` | `{password}` (8 to 200) → `{userId}`; ends the account's other sessions and sockets and its unused invites | site administrator |
| `DELETE /api/admin/users/:id` | → `{userId}`; deactivates: no sign-in, sessions, memberships, invites, email or picture; history keeps the username, which stays taken. The site administrator is `forbidden`; the only Coordinator of a workspace with other members is `invalid`; workspaces where they were alone are deleted | site administrator |
| `DELETE /api/admin/workspaces/:id` | → `{workspaceId}`; removes memberships and invites and hides the workspace; its cards and history stay | site administrator |
| `PATCH /api/admin/workspaces/:id/members` | `{userId,role}` (built-in; clears a custom role) → `{userId,workspaceId,role}`; the last Coordinator keeps the role | site administrator |
| `POST /api/auth/logout` | → 204 | signed in |
| `GET /api/me` | → `{user}` | signed in |
| `GET /api/workspaces` | → `{workspaces}`, the user's own, oldest first | signed in |
| `POST /api/workspaces` | `{name}` → 201 `{workspace}`; `name` has 2 to 60 characters after trimming. Makes the default columns and labels as at sign-up; the caller is Coordinator. Does not need `X-Workspace` | signed in |
| `GET /api/workspaces/current` | → `{workspace}` of the active workspace, with `joinCode` (`KRO-` and 4 characters) | signed in; `joinCode` only with `can_invite` |
| `PATCH /api/workspaces/current` | `{name}` (2 to 60) → `{workspace}` | Coordinator |
| `POST /api/workspaces/join` | `{code}` (any case, trimmed) → `{workspace}`; adds the caller as `guest`; already a member changes nothing; unknown code is `not_found` | signed in |
| `POST /api/workspaces/join-code/regenerate` | → `{joinCode}`; the old code stops working | Coordinator |
| `PUT /api/me/avatar` | `{avatarUrl}` → `{user}`; a base64 data URL of a PNG, JPEG or WebP (signature checked) of at most 1,000,000 bytes, else `invalid`; this route accepts a body up to 1.6 MB | signed in |
| `DELETE /api/me/avatar` | → `{user}` with `avatarUrl` null | signed in |
| `POST /api/invites` | `{username,email?,role}` → 201 `{user,inviteToken,invitePath,expiresAt}`; repeating it for a user with no password yet replaces the invite. The invite is for the active workspace. A Member may give only `member` or `guest`, and may replace only an invite they made. A username that already has a password and is in the workspace is `invalid`; one that has a password but is not in it gets a link that adds it | Coordinator, Member |
| `POST /api/invites/accept` | `{token,password}` → `{token,user}`. A pending account sets `password` (8 to 200 characters) and joins the invite's workspace; an account with a password gives that password (same sign-in limit as login, else `unauthorized`) and joins; `user.boardId` is the invite's workspace only for a pending account, else the user's first | holder of the invite |
| `PATCH /api/users/:id/role` | `{role}` or `{customRoleId}` (exactly one) → `{user}`; `customRoleId` of another workspace is `not_found`, and it sets `role` to `member`; the last Coordinator keeps the role. A change cancels a pending user's invite made by someone else, and a demotion cancels the unused invites that user made. A person with `can_invite` who is not Coordinator may not change a Coordinator or give `coordinator` (`forbidden`) | Coordinator, `can_invite` |
| `GET /api/roles` | → `{roles}` of the active workspace, oldest first | Coordinator |
| `GET /api/roles/assignable` | → `{roles}` as `{id,name,color}`, oldest first | `can_invite` |
| `POST /api/roles` | `{name,color,permissions}` → 201 `{role}`; `name` has 1 to 50 characters, unique in any case; `color` as for labels; `permissions` has all eight flags and no others | Coordinator |
| `PATCH /api/roles/:id` | `{name?,color?,permissions?}` → `{role}` | Coordinator |
| `DELETE /api/roles/:id` | → `{roleId}`; its members become plain `member` | Coordinator |
| `GET /api/users` | → `{users}` of the active workspace; `email` is sent only to the Coordinator | signed in |
| `GET /api/board` | → `{board:{id,name,lastSeq},columns,cards,labels}` for the active workspace, one consistent snapshot, no archived cards | signed in |
| `GET /api/cards/archived` | → `{cards}` | signed in |
| `GET /api/cards/:id` | → `{card,comments,history}` | signed in |
| `GET /api/notifications` | → `{notifications,unreadCount}`, own only, for cards of the active workspace | signed in |

**Changes.** The same action over HTTP (success 200, `{result}` unwrapped as the body) or WebSocket (`type` = action name). Guests are refused every one. `:id` in a route supplies `cardId`, `columnId`, `labelId` or `notificationId`.

| Action | HTTP route | Fields → result |
|---|---|---|
| `card.create` | `POST /api/cards` | `{columnId,title,description?,assigneeId?,dueDate?,labels?}` → `{card}`; not in the delivered column |
| `card.update` | `PATCH /api/cards/:id` | `{cardId,version,changes}` → `{card}` |
| `card.move` | `POST /api/cards/:id/move` | `{cardId,version,toColumnId,afterCardId}` → `{card}`; `afterCardId` null = top |
| `card.archive` | `POST /api/cards/:id/archive` | `{cardId,version}` → `{card}` |
| `card.restore` | `POST /api/cards/:id/restore` | `{cardId,version}` → `{card}`, in the ready column, or the first non-delivered column if there is none |
| `card.delete` | `DELETE /api/cards/:id` | `{cardId,version}` → `{cardId}` |
| `comment.add` | `POST /api/cards/:id/comments` | `{cardId,body}` → `{comment}`; does not change `version` |
| `column.create` | `POST /api/columns` | `{name}` → `{column}` |
| `column.rename` | `PATCH /api/columns/:id` | `{columnId,name}` → `{column}` |
| `column.move` | `POST /api/columns/:id/move` | `{columnId,afterColumnId}` → `{column}` |
| `column.delete` | `DELETE /api/columns/:id` | `{columnId}` → `{columnId}`; `invalid` while it holds an unarchived card or is the last non-delivered column; its archived cards move to the first other non-delivered column |
| `label.create` | `POST /api/labels` | `{name,color}` → `{label}`; `name` has 1 to 50 characters, unique in any case |
| `label.update` | `PATCH /api/labels/:id` | `{labelId,name?,color?}` → `{label}`; card versions do not change |
| `label.delete` | `DELETE /api/labels/:id` | `{labelId}` → `{labelId}`; first each card with the label, archived too, loses it with a new `version` and a `card.updated` event |
| `notification.read` | `POST /api/notifications/:id/read` | `{notificationId}` → `{}` |
| `notification.readAll` | `POST /api/notifications/read-all` | `{}` → `{}` |

Custom role permissions (checked on every HTTP route and WebSocket message, read from the database each time): `card.create` needs `can_create_cards`; `card.update` `can_edit_cards`; `card.move` `can_move_cards`; `card.archive` `can_delete_or_archive_cards`; `comment.add` `can_comment`; `label.create` and `label.update` `can_manage_labels`; `POST /api/invites` `can_invite` (only `member` or `guest`). A built-in Member holds every flag except `can_manage_columns`; a Guest none. Coordinator only, or a custom role holding the flag: `column.*` (`can_manage_columns`), `card.delete` and `card.restore` (`can_delete_or_archive_cards`), `label.delete` (`can_manage_labels`).

Coordinator only (in that workspace): moving into the delivered column, and `card.update`, `card.move`, `card.archive` on a delivered card; for custom roles too. The Coordinator may move a delivered card to an active column, which clears `deliveredAt`; a Member gets `forbidden`, and a stale `version` is still `move_rejected`. The client asks for confirmation first; the protocol has no field for it.

**Events.** `card.created|updated|moved|archived|restored` with `data.card` (`updated` adds `data.changes` as `{field:{from,to}}`, with label names, not ids, for `labels`; `moved` adds `data.fromColumnId`, `data.fromColumnName` and `data.toColumnName`); `card.deleted` with `data.title`; `comment.added` with `data.comment`; `column.created|renamed|moved` with `data.column`; `column.deleted` with `data.columnId` and `data.name`; `label.created|updated` with `data.label`; `label.deleted` with `data.labelId`.

**WebSocket** at `/ws`, text JSON.
1. First client message: `{type:"hello",token,boardId?,lastSeq?}`; `boardId` picks the workspace (default: the user's first). `seq` numbers, replay, presence and notifications are per workspace.
2. Server: `{type:"ready",user,lastSeq}`; then, if `lastSeq` was sent, each later `{type:"event",event}`; then `{type:"replay.done"}`. Live events follow. Each socket gets events once, in `seq` order, without gaps. A `lastSeq` above the server's is `invalid` and closes the socket.
3. Change: `{type:<action>,requestId,...fields}` → `{type:"ok",requestId,result}` or `{type:"error",requestId,error}`. A reply and its event can arrive in either order.
4. Presence: client sends `{type:"heartbeat"}` every 10 s (reply `heartbeat.ack`) and `{type:"presence.view",cardId|null}`; every role may. Server sends `{type:"presence",users:[{id,username,displayName,role,cardIds}]}` on change. A socket silent for 25 s is closed.
5. The recipient gets `{type:"notification",notification}`, where `notification` = `{id,type,cardId,createdAt,readAt}` and `type` is `mention`, `reserved` or `due_soon`.
6. Close codes: 4400 bad hello, 4401 no valid session or not in the `boardId` workspace (also on logout or expiry), 4408 heartbeat timeout.

### C-007 · HTTP and WebSocket protocol between the web client and the API
- **Status:** superseded-by C-008
- **Interface:** below. Consumer: `apps/web`.
- **Evidence:** `apps/api/src/workspaces.ts`, `apps/api/migrations/005_join_codes_avatars.sql`, `apps/api/test/hub.test.ts`; supersedes C-006 for named boards, join codes, avatars and role changes by people who can invite (D-013); requested by the user 2026-12-03. Earlier: `apps/api/src/roles.ts`, `apps/api/src/permissions.ts`, `apps/api/migrations/004_custom_roles.sql`, `apps/api/test/custom-roles.test.ts`; supersedes C-005 for custom roles (D-012).

**Common.** JSON. HTTP auth is `Authorization: Bearer <token>`. Roles are `coordinator`, `member`, `guest`, held per workspace and read from the database on every request. A user may be in several workspaces. HTTP requests may send `X-Workspace: <board id>`; without it the user's first workspace is used, and a workspace the user is not in is `forbidden`. Every route and action reads and changes only that workspace: an id from another workspace is `not_found` or `invalid`. Errors are `{error:{code,message,current?}}`; `current` is the server card.

| Code | HTTP | Meaning |
|---|---|---|
| `invalid` | 400 | bad input or message |
| `unauthorized` | 401 | missing, bad or expired session or invite, or wrong login |
| `forbidden` | 403 | the role may not do this |
| `not_found` | 404 | no such item |
| `conflict` | 409 | stale `version` (edit, archive, restore, delete); has `current` |
| `move_rejected` | 409 | stale `version` on a move, or the `afterCardId` card left the column; has `current` |
| `card_archived` | 409 | edit, move, comment or archive on an archived card; has `current` |
| `rate_limited` | 429 | sign-in refused after too many failures |
| `internal` | 500 | unexpected server error |

**Shapes.** `user` = `{id,username,displayName,email,avatarUrl,role,boardId,permissions,customRole}`; `avatarUrl` is a `data:image/png|jpeg|webp;base64,…` URL or null; `role` is the role in workspace `boardId` (a holder of a custom role has `member`); `permissions` is `{can_create_cards,can_move_cards,can_edit_cards,can_delete_or_archive_cards,can_manage_labels,can_manage_columns,can_comment,can_invite}`, all booleans, of the built-in role or the custom role; `customRole` is `{id,name,color}` or null; `workspaceRole` = `{id,name,color,permissions,memberCount}`; `displayName` is the username for an invited user. `workspace` = `{id,name,slug,role,cardCount,memberCount}` (plus `joinCode` from `GET /api/workspaces/current` and only for people who can invite); `cardCount` excludes archived cards; `slug` is `demo-fleet` for the Demo Fleet workspace, else null. `label` = `{id,name,color}`; `color` is `red`, `blue`, `amber`, `green`, `purple`, `teal`, `pink` or `gray`. A card's `labels` is a list of label ids in the order the labels were created; an unknown id is `invalid`. `card` = `{id,columnId,title,description,assigneeId,dueDate,labels,position,version,archivedAt,deliveredAt}`; `dueDate` is `YYYY-MM-DD` or null; `position` is a fractional key, ordered bytewise. `column` = `{id,name,kind,position}`; `kind` is `ready`, `reserved`, `delivered`, `done` or null; `done` is an ordinary finished column with no extra rules. `comment` = `{id,cardId,author:{id,username},body,mentions,createdAt}`; `mentions` is a list of user ids. `event` = `{seq,type,cardId,actor,at,data}`; `actor` is `{id,username}` or null (system).

**HTTP only.**
| Route | Body → result | Who |
|---|---|---|
| `GET /health` | → `{ok:true}` | anyone |
| `POST /api/auth/login` | `{login,password}` → `{token,user}`; `login` is username or email. After 5 failures in 15 minutes for one IP and `login` (any case), every attempt is `rate_limited` until 15 minutes after the first; success clears the count. The IP is `X-Real-IP` from the web proxy, else the socket address | anyone |
| `POST /api/auth/signup` | `{username,displayName,password}` → 201 `{token,user}`; `displayName` has 1 to 100 characters, `password` 8 to 200; a taken username (any case, pending invites included) is `invalid`. Creates the user and a personal workspace named `<displayName>'s workspace` with columns To Do, In Progress, Done (`done`) and labels Bug (red), Feature (blue), Urgent (amber), Blocked (gray); the user is its Coordinator | anyone |
| `POST /api/auth/logout` | → 204 | signed in |
| `GET /api/me` | → `{user}` | signed in |
| `GET /api/workspaces` | → `{workspaces}`, the user's own, oldest first | signed in |
| `POST /api/workspaces` | `{name}` → 201 `{workspace}`; `name` has 2 to 60 characters after trimming. Makes the default columns and labels as at sign-up; the caller is Coordinator. Does not need `X-Workspace` | signed in |
| `GET /api/workspaces/current` | → `{workspace}` of the active workspace, with `joinCode` (`KRO-` and 4 characters) | signed in; `joinCode` only with `can_invite` |
| `PATCH /api/workspaces/current` | `{name}` (2 to 60) → `{workspace}` | Coordinator |
| `POST /api/workspaces/join` | `{code}` (any case, trimmed) → `{workspace}`; adds the caller as `guest`; already a member changes nothing; unknown code is `not_found` | signed in |
| `POST /api/workspaces/join-code/regenerate` | → `{joinCode}`; the old code stops working | Coordinator |
| `PUT /api/me/avatar` | `{avatarUrl}` → `{user}`; a base64 data URL of a PNG, JPEG or WebP (signature checked) of at most 1,000,000 bytes, else `invalid`; this route accepts a body up to 1.6 MB | signed in |
| `DELETE /api/me/avatar` | → `{user}` with `avatarUrl` null | signed in |
| `POST /api/invites` | `{username,email?,role}` → 201 `{user,inviteToken,invitePath,expiresAt}`; repeating it for a user with no password yet replaces the invite. The invite is for the active workspace. A Member may give only `member` or `guest`, and may replace only an invite they made. A username that already has a password and is in the workspace is `invalid`; one that has a password but is not in it gets a link that adds it | Coordinator, Member |
| `POST /api/invites/accept` | `{token,password}` → `{token,user}`. A pending account sets `password` (8 to 200 characters) and joins the invite's workspace; an account with a password gives that password (same sign-in limit as login, else `unauthorized`) and joins; `user.boardId` is the invite's workspace only for a pending account, else the user's first | holder of the invite |
| `PATCH /api/users/:id/role` | `{role}` or `{customRoleId}` (exactly one) → `{user}`; `customRoleId` of another workspace is `not_found`, and it sets `role` to `member`; the last Coordinator keeps the role. A change cancels a pending user's invite made by someone else, and a demotion cancels the unused invites that user made. A person with `can_invite` who is not Coordinator may not change a Coordinator or give `coordinator` (`forbidden`) | Coordinator, `can_invite` |
| `GET /api/roles` | → `{roles}` of the active workspace, oldest first | Coordinator |
| `GET /api/roles/assignable` | → `{roles}` as `{id,name,color}`, oldest first | `can_invite` |
| `POST /api/roles` | `{name,color,permissions}` → 201 `{role}`; `name` has 1 to 50 characters, unique in any case; `color` as for labels; `permissions` has all eight flags and no others | Coordinator |
| `PATCH /api/roles/:id` | `{name?,color?,permissions?}` → `{role}` | Coordinator |
| `DELETE /api/roles/:id` | → `{roleId}`; its members become plain `member` | Coordinator |
| `GET /api/users` | → `{users}` of the active workspace; `email` is sent only to the Coordinator | signed in |
| `GET /api/board` | → `{board:{id,name,lastSeq},columns,cards,labels}` for the active workspace, one consistent snapshot, no archived cards | signed in |
| `GET /api/cards/archived` | → `{cards}` | signed in |
| `GET /api/cards/:id` | → `{card,comments,history}` | signed in |
| `GET /api/notifications` | → `{notifications,unreadCount}`, own only, for cards of the active workspace | signed in |

**Changes.** The same action over HTTP (success 200, `{result}` unwrapped as the body) or WebSocket (`type` = action name). Guests are refused every one. `:id` in a route supplies `cardId`, `columnId`, `labelId` or `notificationId`.

| Action | HTTP route | Fields → result |
|---|---|---|
| `card.create` | `POST /api/cards` | `{columnId,title,description?,assigneeId?,dueDate?,labels?}` → `{card}`; not in the delivered column |
| `card.update` | `PATCH /api/cards/:id` | `{cardId,version,changes}` → `{card}` |
| `card.move` | `POST /api/cards/:id/move` | `{cardId,version,toColumnId,afterCardId}` → `{card}`; `afterCardId` null = top |
| `card.archive` | `POST /api/cards/:id/archive` | `{cardId,version}` → `{card}` |
| `card.restore` | `POST /api/cards/:id/restore` | `{cardId,version}` → `{card}`, in the ready column, or the first non-delivered column if there is none |
| `card.delete` | `DELETE /api/cards/:id` | `{cardId,version}` → `{cardId}` |
| `comment.add` | `POST /api/cards/:id/comments` | `{cardId,body}` → `{comment}`; does not change `version` |
| `column.create` | `POST /api/columns` | `{name}` → `{column}` |
| `column.rename` | `PATCH /api/columns/:id` | `{columnId,name}` → `{column}` |
| `column.move` | `POST /api/columns/:id/move` | `{columnId,afterColumnId}` → `{column}` |
| `column.delete` | `DELETE /api/columns/:id` | `{columnId}` → `{columnId}`; `invalid` while it holds an unarchived card or is the last non-delivered column; its archived cards move to the first other non-delivered column |
| `label.create` | `POST /api/labels` | `{name,color}` → `{label}`; `name` has 1 to 50 characters, unique in any case |
| `label.update` | `PATCH /api/labels/:id` | `{labelId,name?,color?}` → `{label}`; card versions do not change |
| `label.delete` | `DELETE /api/labels/:id` | `{labelId}` → `{labelId}`; first each card with the label, archived too, loses it with a new `version` and a `card.updated` event |
| `notification.read` | `POST /api/notifications/:id/read` | `{notificationId}` → `{}` |
| `notification.readAll` | `POST /api/notifications/read-all` | `{}` → `{}` |

Custom role permissions (checked on every HTTP route and WebSocket message, read from the database each time): `card.create` needs `can_create_cards`; `card.update` `can_edit_cards`; `card.move` `can_move_cards`; `card.archive` `can_delete_or_archive_cards`; `comment.add` `can_comment`; `label.create` and `label.update` `can_manage_labels`; `POST /api/invites` `can_invite` (only `member` or `guest`). A built-in Member holds every flag except `can_manage_columns`; a Guest none. Coordinator only, or a custom role holding the flag: `column.*` (`can_manage_columns`), `card.delete` and `card.restore` (`can_delete_or_archive_cards`), `label.delete` (`can_manage_labels`).

Coordinator only (in that workspace): moving into the delivered column, and `card.update`, `card.move`, `card.archive` on a delivered card; for custom roles too. The Coordinator may move a delivered card to an active column, which clears `deliveredAt`; a Member gets `forbidden`, and a stale `version` is still `move_rejected`. The client asks for confirmation first; the protocol has no field for it.

**Events.** `card.created|updated|moved|archived|restored` with `data.card` (`updated` adds `data.changes` as `{field:{from,to}}`, with label names, not ids, for `labels`; `moved` adds `data.fromColumnId`, `data.fromColumnName` and `data.toColumnName`); `card.deleted` with `data.title`; `comment.added` with `data.comment`; `column.created|renamed|moved` with `data.column`; `column.deleted` with `data.columnId` and `data.name`; `label.created|updated` with `data.label`; `label.deleted` with `data.labelId`.

**WebSocket** at `/ws`, text JSON.
1. First client message: `{type:"hello",token,boardId?,lastSeq?}`; `boardId` picks the workspace (default: the user's first). `seq` numbers, replay, presence and notifications are per workspace.
2. Server: `{type:"ready",user,lastSeq}`; then, if `lastSeq` was sent, each later `{type:"event",event}`; then `{type:"replay.done"}`. Live events follow. Each socket gets events once, in `seq` order, without gaps. A `lastSeq` above the server's is `invalid` and closes the socket.
3. Change: `{type:<action>,requestId,...fields}` → `{type:"ok",requestId,result}` or `{type:"error",requestId,error}`. A reply and its event can arrive in either order.
4. Presence: client sends `{type:"heartbeat"}` every 10 s (reply `heartbeat.ack`) and `{type:"presence.view",cardId|null}`; every role may. Server sends `{type:"presence",users:[{id,username,displayName,role,cardIds}]}` on change. A socket silent for 25 s is closed.
5. The recipient gets `{type:"notification",notification}`, where `notification` = `{id,type,cardId,createdAt,readAt}` and `type` is `mention`, `reserved` or `due_soon`.
6. Close codes: 4400 bad hello, 4401 no valid session or not in the `boardId` workspace (also on logout or expiry), 4408 heartbeat timeout.

### C-006 · HTTP and WebSocket protocol between the web client and the API
- **Status:** superseded-by C-007
- **Interface:** below. Consumer: `apps/web`.
- **Evidence:** `apps/api/src/roles.ts`, `apps/api/src/permissions.ts`, `apps/api/migrations/004_custom_roles.sql`, `apps/api/test/custom-roles.test.ts`; supersedes C-005 for custom roles (D-012); requested by the user 2026-12-03.

**Common.** JSON. HTTP auth is `Authorization: Bearer <token>`. Roles are `coordinator`, `member`, `guest`, held per workspace and read from the database on every request. A user may be in several workspaces. HTTP requests may send `X-Workspace: <board id>`; without it the user's first workspace is used, and a workspace the user is not in is `forbidden`. Every route and action reads and changes only that workspace: an id from another workspace is `not_found` or `invalid`. Errors are `{error:{code,message,current?}}`; `current` is the server card.

| Code | HTTP | Meaning |
|---|---|---|
| `invalid` | 400 | bad input or message |
| `unauthorized` | 401 | missing, bad or expired session or invite, or wrong login |
| `forbidden` | 403 | the role may not do this |
| `not_found` | 404 | no such item |
| `conflict` | 409 | stale `version` (edit, archive, restore, delete); has `current` |
| `move_rejected` | 409 | stale `version` on a move, or the `afterCardId` card left the column; has `current` |
| `card_archived` | 409 | edit, move, comment or archive on an archived card; has `current` |
| `rate_limited` | 429 | sign-in refused after too many failures |
| `internal` | 500 | unexpected server error |

**Shapes.** `user` = `{id,username,displayName,email,role,boardId,permissions,customRole}`; `role` is the role in workspace `boardId` (a holder of a custom role has `member`); `permissions` is `{can_create_cards,can_move_cards,can_edit_cards,can_delete_or_archive_cards,can_manage_labels,can_manage_columns,can_comment,can_invite}`, all booleans, of the built-in role or the custom role; `customRole` is `{id,name,color}` or null; `workspaceRole` = `{id,name,color,permissions,memberCount}`; `displayName` is the username for an invited user. `workspace` = `{id,name,slug,role}`; `slug` is `demo-fleet` for the Demo Fleet workspace, else null. `label` = `{id,name,color}`; `color` is `red`, `blue`, `amber`, `green`, `purple`, `teal`, `pink` or `gray`. A card's `labels` is a list of label ids in the order the labels were created; an unknown id is `invalid`. `card` = `{id,columnId,title,description,assigneeId,dueDate,labels,position,version,archivedAt,deliveredAt}`; `dueDate` is `YYYY-MM-DD` or null; `position` is a fractional key, ordered bytewise. `column` = `{id,name,kind,position}`; `kind` is `ready`, `reserved`, `delivered`, `done` or null; `done` is an ordinary finished column with no extra rules. `comment` = `{id,cardId,author:{id,username},body,mentions,createdAt}`; `mentions` is a list of user ids. `event` = `{seq,type,cardId,actor,at,data}`; `actor` is `{id,username}` or null (system).

**HTTP only.**
| Route | Body → result | Who |
|---|---|---|
| `GET /health` | → `{ok:true}` | anyone |
| `POST /api/auth/login` | `{login,password}` → `{token,user}`; `login` is username or email. After 5 failures in 15 minutes for one IP and `login` (any case), every attempt is `rate_limited` until 15 minutes after the first; success clears the count. The IP is `X-Real-IP` from the web proxy, else the socket address | anyone |
| `POST /api/auth/signup` | `{username,displayName,password}` → 201 `{token,user}`; `displayName` has 1 to 100 characters, `password` 8 to 200; a taken username (any case, pending invites included) is `invalid`. Creates the user and a personal workspace named `<displayName>'s workspace` with columns To Do, In Progress, Done (`done`) and labels Bug (red), Feature (blue), Urgent (amber), Blocked (gray); the user is its Coordinator | anyone |
| `POST /api/auth/logout` | → 204 | signed in |
| `GET /api/me` | → `{user}` | signed in |
| `GET /api/workspaces` | → `{workspaces}`, the user's own, oldest first | signed in |
| `POST /api/invites` | `{username,email?,role}` → 201 `{user,inviteToken,invitePath,expiresAt}`; repeating it for a user with no password yet replaces the invite. The invite is for the active workspace. A Member may give only `member` or `guest`, and may replace only an invite they made. A username that already has a password and is in the workspace is `invalid`; one that has a password but is not in it gets a link that adds it | Coordinator, Member |
| `POST /api/invites/accept` | `{token,password}` → `{token,user}`. A pending account sets `password` (8 to 200 characters) and joins the invite's workspace; an account with a password gives that password (same sign-in limit as login, else `unauthorized`) and joins; `user.boardId` is the invite's workspace only for a pending account, else the user's first | holder of the invite |
| `PATCH /api/users/:id/role` | `{role}` or `{customRoleId}` (exactly one) → `{user}`; `customRoleId` of another workspace is `not_found`, and it sets `role` to `member`; the last Coordinator keeps the role. A change cancels a pending user's invite made by someone else, and a demotion cancels the unused invites that user made | Coordinator |
| `GET /api/roles` | → `{roles}` of the active workspace, oldest first | Coordinator |
| `POST /api/roles` | `{name,color,permissions}` → 201 `{role}`; `name` has 1 to 50 characters, unique in any case; `color` as for labels; `permissions` has all eight flags and no others | Coordinator |
| `PATCH /api/roles/:id` | `{name?,color?,permissions?}` → `{role}` | Coordinator |
| `DELETE /api/roles/:id` | → `{roleId}`; its members become plain `member` | Coordinator |
| `GET /api/users` | → `{users}` of the active workspace; `email` is sent only to the Coordinator | signed in |
| `GET /api/board` | → `{board:{id,name,lastSeq},columns,cards,labels}` for the active workspace, one consistent snapshot, no archived cards | signed in |
| `GET /api/cards/archived` | → `{cards}` | signed in |
| `GET /api/cards/:id` | → `{card,comments,history}` | signed in |
| `GET /api/notifications` | → `{notifications,unreadCount}`, own only, for cards of the active workspace | signed in |

**Changes.** The same action over HTTP (success 200, `{result}` unwrapped as the body) or WebSocket (`type` = action name). Guests are refused every one. `:id` in a route supplies `cardId`, `columnId`, `labelId` or `notificationId`.

| Action | HTTP route | Fields → result |
|---|---|---|
| `card.create` | `POST /api/cards` | `{columnId,title,description?,assigneeId?,dueDate?,labels?}` → `{card}`; not in the delivered column |
| `card.update` | `PATCH /api/cards/:id` | `{cardId,version,changes}` → `{card}` |
| `card.move` | `POST /api/cards/:id/move` | `{cardId,version,toColumnId,afterCardId}` → `{card}`; `afterCardId` null = top |
| `card.archive` | `POST /api/cards/:id/archive` | `{cardId,version}` → `{card}` |
| `card.restore` | `POST /api/cards/:id/restore` | `{cardId,version}` → `{card}`, in the ready column, or the first non-delivered column if there is none |
| `card.delete` | `DELETE /api/cards/:id` | `{cardId,version}` → `{cardId}` |
| `comment.add` | `POST /api/cards/:id/comments` | `{cardId,body}` → `{comment}`; does not change `version` |
| `column.create` | `POST /api/columns` | `{name}` → `{column}` |
| `column.rename` | `PATCH /api/columns/:id` | `{columnId,name}` → `{column}` |
| `column.move` | `POST /api/columns/:id/move` | `{columnId,afterColumnId}` → `{column}` |
| `column.delete` | `DELETE /api/columns/:id` | `{columnId}` → `{columnId}`; `invalid` while it holds an unarchived card or is the last non-delivered column; its archived cards move to the first other non-delivered column |
| `label.create` | `POST /api/labels` | `{name,color}` → `{label}`; `name` has 1 to 50 characters, unique in any case |
| `label.update` | `PATCH /api/labels/:id` | `{labelId,name?,color?}` → `{label}`; card versions do not change |
| `label.delete` | `DELETE /api/labels/:id` | `{labelId}` → `{labelId}`; first each card with the label, archived too, loses it with a new `version` and a `card.updated` event |
| `notification.read` | `POST /api/notifications/:id/read` | `{notificationId}` → `{}` |
| `notification.readAll` | `POST /api/notifications/read-all` | `{}` → `{}` |

Custom role permissions (checked on every HTTP route and WebSocket message, read from the database each time): `card.create` needs `can_create_cards`; `card.update` `can_edit_cards`; `card.move` `can_move_cards`; `card.archive` `can_delete_or_archive_cards`; `comment.add` `can_comment`; `label.create` and `label.update` `can_manage_labels`; `POST /api/invites` `can_invite` (only `member` or `guest`). A built-in Member holds every flag except `can_manage_columns`; a Guest none. Coordinator only, or a custom role holding the flag: `column.*` (`can_manage_columns`), `card.delete` and `card.restore` (`can_delete_or_archive_cards`), `label.delete` (`can_manage_labels`).

Coordinator only (in that workspace): moving into the delivered column, and `card.update`, `card.move`, `card.archive` on a delivered card; for custom roles too. The Coordinator may move a delivered card to an active column, which clears `deliveredAt`; a Member gets `forbidden`, and a stale `version` is still `move_rejected`. The client asks for confirmation first; the protocol has no field for it.

**Events.** `card.created|updated|moved|archived|restored` with `data.card` (`updated` adds `data.changes` as `{field:{from,to}}`, with label names, not ids, for `labels`; `moved` adds `data.fromColumnId`, `data.fromColumnName` and `data.toColumnName`); `card.deleted` with `data.title`; `comment.added` with `data.comment`; `column.created|renamed|moved` with `data.column`; `column.deleted` with `data.columnId` and `data.name`; `label.created|updated` with `data.label`; `label.deleted` with `data.labelId`.

**WebSocket** at `/ws`, text JSON.
1. First client message: `{type:"hello",token,boardId?,lastSeq?}`; `boardId` picks the workspace (default: the user's first). `seq` numbers, replay, presence and notifications are per workspace.
2. Server: `{type:"ready",user,lastSeq}`; then, if `lastSeq` was sent, each later `{type:"event",event}`; then `{type:"replay.done"}`. Live events follow. Each socket gets events once, in `seq` order, without gaps. A `lastSeq` above the server's is `invalid` and closes the socket.
3. Change: `{type:<action>,requestId,...fields}` → `{type:"ok",requestId,result}` or `{type:"error",requestId,error}`. A reply and its event can arrive in either order.
4. Presence: client sends `{type:"heartbeat"}` every 10 s (reply `heartbeat.ack`) and `{type:"presence.view",cardId|null}`; every role may. Server sends `{type:"presence",users:[{id,username,displayName,role,cardIds}]}` on change. A socket silent for 25 s is closed.
5. The recipient gets `{type:"notification",notification}`, where `notification` = `{id,type,cardId,createdAt,readAt}` and `type` is `mention`, `reserved` or `due_soon`.
6. Close codes: 4400 bad hello, 4401 no valid session or not in the `boardId` workspace (also on logout or expiry), 4408 heartbeat timeout.

## Consumed

## External
