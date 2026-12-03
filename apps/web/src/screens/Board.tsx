import { useState, type FormEvent } from 'react';
import { messageOf } from '../lib/api.ts';
import { activeFilters, isDueSoon, isOverdue, matches, noFilters, type Filters } from '../lib/filters.ts';
import { cardsIn, columnAnchor, dropAnchor } from '../lib/order.ts';
import { canCreateIn, canManageColumns, canManageLabels, canMove, canWrite, invitableRoles, moveTargets } from '../lib/permissions.ts';
import { navigate } from '../lib/route.ts';
import { checklistOf, formatEur, minimumPrice, summarize } from '../lib/summary.ts';
import type { Card, Column } from '../lib/types.ts';
import { useWorkspace } from '../workspace.tsx';
import { Bell } from '../components/Bell.tsx';
import { CardLabels } from '../components/CardLabels.tsx';
import { LabelManager } from '../components/LabelManager.tsx';
import { Link } from '../components/Link.tsx';
import { ProfileChip } from '../components/Profile.tsx';
import { ThemeToggle } from '../components/ThemeToggle.tsx';
import { MoveMenu } from '../components/MoveMenu.tsx';
import { ConnectionBanner, DraftNotices, RejectedBanner, useNow } from '../components/Notices.tsx';
import { Avatar, Avatars, Confirm, Dialog, ErrorBlock, formatDay, Icon, Popover, RoleBadge } from '../components/ui.tsx';
import { NewCard } from './NewCard.tsx';
import { useDrag, type Drag } from './useDrag.ts';

const KIND_ACCENTS = { ready: 'gata', reserved: 'rezervat', delivered: 'livrat', done: 'livrat' } as const;
const NAME_ACCENTS: Record<string, string> = { 'De verificat / Achiziție': 'verificare', 'În pregătire / Service & Acte': 'pregatire' };
const accentOf = (column: Column) => `accent-${column.kind ? KIND_ACCENTS[column.kind] : NAME_ACCENTS[column.name] ?? 'none'}`;

type ColumnDialog = { column?: Column };

export function Board() {
  const w = useWorkspace();
  const { me, board } = w;
  const filters = activeFilters(w.filters, board?.labels ?? []);
  const [managing, setManaging] = useState(false);
  const now = useNow();
  const [picked, setPicked] = useState('');
  const [adding, setAdding] = useState<string | null>(null);
  const [columnDialog, setColumnDialog] = useState<ColumnDialog | null>(null);

  const cards = Object.values(board?.cards ?? {}).map((card) => ({ ...card, ...w.moving[card.id] }));
  const context = { userId: me.id, columns: board?.columns ?? [], now };
  const filtering = filters.mine || filters.overdue || filters.labels.length > 0;
  const shownIn = (columnId: string) => cardsIn(cards, columnId).filter((c) => matches(c, filters, context));

  const { drag, start } = useDrag((card, drop) => {
    if (!board || !w.online) return;
    if (drop.columnId !== card.columnId && !moveTargets(me, card, board.columns).some((c) => c.id === drop.columnId)) return;
    const visible = shownIn(drop.columnId).map((c) => c.id);
    if (drop.columnId === card.columnId && visible.indexOf(card.id) === drop.index) return;
    w.move(card, drop.columnId, dropAnchor(visible, card.id, drop.index));
  });

  const activeId = board?.columns.some((c) => c.id === picked) ? picked : board?.columns[0]?.id;

  return (
    <main className="page board-page">
      <header className="topbar topbar-board">
        <div className="topbar-group">
          <span className="brand">KanbanRO</span>
          <Link to="/workspaces" className="button">Boards</Link>
        </div>
        <h1 className="sr-only">Board</h1>
        <div className="topbar-group topbar-actions">
          <ProfileChip />
          <RoleBadge user={me} />
          <Avatars people={w.presence} label="Online now" />
          <Bell />
          <ThemeToggle />
          <Link to="/archived" className="button">Archived cards</Link>
          {invitableRoles(me).length > 0 && (
            <Link to="/admin" className="button">{me.role === 'coordinator' ? 'Admin' : 'Invite'}</Link>
          )}
          {me.siteAdmin && <Link to="/site-admin" className="button">Site admin</Link>}
          <button type="button" onClick={w.signOut}>Sign out</button>
        </div>
        <strong className="board-name" title={w.boardName}>{w.boardName}</strong>
      </header>
      <ConnectionBanner />
      <DraftNotices />
      <RejectedBanner />
      {w.disconnected && board && <p className="caption tone-warning">The Board may be out of date.</p>}

      <div className="filters" role="group" aria-label="Filters">
        <span className="caption muted">Filters</span>
        {canWrite(me) && (
          <label className="check">
            <input type="checkbox" checked={filters.mine} onChange={(e) => w.setFilters({ ...filters, mine: e.target.checked })} />Mine
          </label>
        )}
        <label className="check">
          <input type="checkbox" checked={filters.overdue} onChange={(e) => w.setFilters({ ...filters, overdue: e.target.checked })} />Overdue
        </label>
        {board?.labels.map(({ id, name }) => {
          const on = filters.labels.includes(id);
          return (
            <button key={id} type="button" aria-pressed={on}
              onClick={() => w.setFilters({ ...filters, labels: on ? filters.labels.filter((l) => l !== id) : [...filters.labels, id] })}>
              {name}
            </button>
          );
        })}
        {filtering && <button type="button" onClick={() => w.setFilters(noFilters)}>Clear filters</button>}
        {canManageLabels(me) && board && <button type="button" onClick={() => setManaging(true)}>Manage labels</button>}
      </div>

      {board && <SummaryStrip cards={cards} now={now} overdueOn={filters.overdue} onOverdue={() => w.setFilters({ ...filters, overdue: !filters.overdue })} />}

      {w.boardError && <ErrorBlock message="Could not load the Board." detail={w.boardError} onRetry={w.loadBoard} />}
      {!board && !w.boardError && (
        <div className="board" role="status" aria-label="Loading the Board">
          {Array.from({ length: 5 }, (_, i) => <div key={i} className="column skeleton" />)}
        </div>
      )}
      {board && (
        <>
          <label className="column-picker">Column
            <select value={activeId} onChange={(e) => setPicked(e.target.value)}>
              {board.columns.map((c) => <option key={c.id} value={c.id}>{c.name} ({shownIn(c.id).length})</option>)}
            </select>
          </label>
          <div className="board">
            {board.columns.map((column) => {
              const shown = shownIn(column.id);
              const dropping = drag?.drop?.columnId === column.id ? drag.drop : null;
              const others = shown.filter((c) => c.id !== drag?.card.id);
              return (
                <section key={column.id} className={`column ${accentOf(column)}`} aria-label={column.name}
                  data-column-id={column.id} data-active={column.id === activeId} data-drop={!!dropping}>
                  <div className="column-head">
                    <Icon name="column" />
                    <h2>{column.name} <span className="count">({shown.length})</span></h2>
                    {canManageColumns(me) && <ColumnMenu column={column} onRename={() => setColumnDialog({ column })} />}
                  </div>
                  <div className="column-body">
                    {shown.map((card) => (
                      <div key={card.id} style={{ display: 'contents' }}>
                        {dropping && others[dropping.index]?.id === card.id && <div className="drop-line" />}
                        <BoardCard card={card} now={now} drag={drag} filters={filters} onPointerDown={start} />
                      </div>
                    ))}
                    {dropping && dropping.index >= others.length && <div className="drop-line" />}
                    {!shown.length && <p className="muted">{filtering ? 'No matching cards.' : 'No cards. Cards in this stage appear here.'}</p>}
                    {canCreateIn(me, column) && (
                      <button type="button" className="column-add" disabled={!w.online} title={w.online ? undefined : 'Connect to add cards.'}
                        onClick={() => { w.loadUsers(); setAdding(column.id); }}>+ Add card</button>
                    )}
                  </div>
                </section>
              );
            })}
            {canManageColumns(me) && (
              <button type="button" className="column-ghost" disabled={!w.online} onClick={() => setColumnDialog({})}>+ Add column</button>
            )}
          </div>
        </>
      )}
      {drag && <div className="drag-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">{drag.card.title}</div>}
      {adding && <NewCard columnId={adding} onClose={() => setAdding(null)} />}
      {managing && canManageLabels(me) && <LabelManager onClose={() => setManaging(false)} />}
      {columnDialog && <ColumnForm column={columnDialog.column} onClose={() => setColumnDialog(null)} />}
    </main>
  );
}

function BoardCard({ card, now, drag, filters, onPointerDown }: {
  card: Card; now: Date; drag: Drag | null; filters: Filters; onPointerDown: ReturnType<typeof useDrag>['start'];
}) {
  const { me, board, users, presence, online, moving } = useWorkspace();
  const movable = canMove(me, card, board!.columns) && !moving[card.id];
  const overdue = isOverdue(card, board!.columns, now);
  const assignee = users.find((u) => u.id === card.assigneeId);
  return (
    <article className="card" aria-label={card.title} data-card-id={card.id} data-dragging={drag?.card.id === card.id}
      data-due={overdue ? 'overdue' : isDueSoon(card, now) ? 'soon' : undefined}
      onPointerDown={movable && online ? (e) => onPointerDown(e, card) : undefined}
      onDragStart={(e) => e.preventDefault()}>
      <CardLabels ids={card.labels} />
      <button type="button" className="link card-title" title={card.title} onClick={() => navigate(`/cards/${card.id}`)}>{card.title}</button>
      <div className="row caption muted">
        <span className="assignee">{assignee && <Avatar size="sm" user={assignee} />}{assignee?.displayName ?? (card.assigneeId ? 'Assigned' : 'Unassigned')}</span>
        {card.dueDate && (
          <span className={`note ${overdue ? 'tone-danger' : isDueSoon(card, now) ? 'tone-warning' : ''}`}>
            <Icon name="clock" />{formatDay(card.dueDate)}{overdue ? ' · Overdue' : isDueSoon(card, now) ? ' · Due soon' : ''}
          </span>
        )}
      </div>
      <CardFacts card={card} />
      <Avatars people={presence.filter((p) => p.cardIds.includes(card.id))} label="Viewing" />
      {movable && (
        <div className="row">
          <button type="button" className="drag-handle" aria-label="Drag card" tabIndex={-1} disabled={!online}
            title={online ? 'Drag card' : 'Connect to move cards.'}><Icon name="grip" /></button>
          <MoveMenu card={card} filters={filters} />
        </div>
      )}
    </article>
  );
}

function ColumnMenu({ column, onRename }: { column: Column; onRename(): void }) {
  const { api, board, online } = useWorkspace();
  const [failure, setFailure] = useState('');
  const [asking, setAsking] = useState(false);
  function remove() {
    setAsking(false);
    setFailure('');
    api('DELETE', `/api/columns/${column.id}`).catch((e) => setFailure(messageOf(e)));
  }
  return (
    <>
    <Popover label={`Column menu: ${column.name}`} triggerLabel={`Column menu: ${column.name}`} trigger="⋯"
      disabled={!online} reason="Connect to change columns.">
      {(close) => (
        <div className="stack">
          <button type="button" onClick={() => { close(); onRename(); }}>Rename</button>
          {(['left', 'right'] as const).map((step) => {
            const anchor = columnAnchor(board!.columns, column.id, step);
            return (
              <button key={step} type="button" disabled={!anchor} onClick={() => {
                setFailure('');
                api('POST', `/api/columns/${column.id}/move`, anchor).then(close, (e) => setFailure(messageOf(e)));
              }}>{step === 'left' ? 'Move left' : 'Move right'}</button>
            );
          })}
          <button type="button" className="danger" onClick={() => { close(); setAsking(true); }}>Delete column</button>
        </div>
      )}
    </Popover>
    {asking && (
      <Confirm title="Delete column" action="Delete column" danger disabled={!online}
        message={`Delete "${column.name}"?${column.kind ? ' The rules tied to this column stop applying.' : ''}`}
        onCancel={() => setAsking(false)} onConfirm={remove} />
    )}
    {failure && (
      <Dialog title="Column" narrow onClose={() => setFailure('')}>
        <ErrorBlock message={failure} />
        <button type="button" onClick={() => setFailure('')}>Close</button>
      </Dialog>
    )}
    </>
  );
}

function ColumnForm({ column, onClose }: { column?: Column; onClose(): void }) {
  const { api, online } = useWorkspace();
  const [name, setName] = useState(column?.name ?? '');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const action = column ? 'Rename column' : 'Add column';
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFailure('');
    try {
      if (column) await api('PATCH', `/api/columns/${column.id}`, { name });
      else await api('POST', '/api/columns', { name });
      onClose();
    } catch (error) {
      setFailure(messageOf(error));
      setBusy(false);
    }
  }
  return (
    <Dialog title={column ? 'Rename column' : 'New column'} narrow onClose={onClose}>
      <form className="stack" onSubmit={(e) => void submit(e)}>
        <label className="field">Name<input value={name} maxLength={100} autoFocus onChange={(e) => setName(e.target.value)} /></label>
        {failure && <ErrorBlock message={failure} />}
        <div className="row">
          <button type="submit" className="primary" disabled={!name.trim() || !online || busy}>{busy ? 'Saving…' : action}</button>
          <button type="button" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Dialog>
  );
}

function SummaryStrip({ cards, now, overdueOn, onOverdue }: { cards: Card[]; now: Date; overdueOn: boolean; onOverdue(): void }) {
  const { board } = useWorkspace();
  const sum = summarize(cards, board!.columns, now);
  return (
    <ul className="summary" aria-label="Board summary">
      <li className="kpi"><span className="kpi-label">Active cards</span><strong>{sum.active}</strong></li>
      <li className="kpi"><span className="kpi-label">Done</span><strong>{sum.done}</strong></li>
      <li>
        <button type="button" className="kpi kpi-button" data-alert={sum.overdue > 0} aria-pressed={overdueOn}
          aria-label={`Overdue alerts: ${sum.overdue}. Show only overdue cards`} onClick={onOverdue}>
          <span className="kpi-label">Overdue alerts</span><strong>{sum.overdue}</strong>
        </button>
      </li>
      {sum.priced > 0 && (
        <li className="kpi"><span className="kpi-label">Portfolio value</span><strong>{formatEur(sum.value)}</strong>
          <span className="caption muted">{sum.priced} of {sum.active} priced</span></li>
      )}
    </ul>
  );
}

function CardFacts({ card }: { card: Card }) {
  const list = checklistOf(card.description);
  const price = minimumPrice(card.description);
  if (!list && price === null) return null;
  return (
    <div className="facts">
      {list && (
        <span className="checklist" title="Checklist">
          <progress value={list.done} max={list.total} aria-label={`Checklist: ${list.done} of ${list.total} done`} />
          <span className="caption" aria-hidden="true">{list.done}/{list.total}</span>
        </span>
      )}
      {price !== null && <span className="price caption" title="Minimum price">Min {formatEur(price)}</span>}
    </div>
  );
}
